-- Musica di Insieme: staff può impostare docente host (admin calendario).

DROP FUNCTION IF EXISTS public.create_musica_insieme_booking(
  uuid, timestamptz, timestamptz, uuid, jsonb
);

CREATE OR REPLACE FUNCTION public.create_musica_insieme_booking(
  p_room_id uuid,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_band_id uuid DEFAULT NULL,
  p_participants jsonb DEFAULT '[]'::jsonb,
  p_host_member_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_host uuid;
  v_booking_id uuid;
  v_room public.rooms%ROWTYPE;
  v_duration_minutes integer;
  v_room_total numeric(10, 2);
  v_participant_count integer;
  v_base_share numeric(10, 2);
  v_last_share numeric(10, 2);
  v_part jsonb;
  v_idx integer := 0;
  v_out_participants jsonb := '[]'::jsonb;
  v_fn text;
  v_ln text;
  v_email text;
  v_member uuid;
  v_participant_id uuid;
  v_token text;
  v_share numeric(10, 2);
  v_band_required boolean;
BEGIN
  IF p_host_member_id IS NOT NULL THEN
    IF NOT public.is_front_desk() THEN
      RETURN jsonb_build_object(
        'success', false,
        'error_code', 'NOT_AUTHORIZED',
        'error_message', 'Solo lo sportello può creare Musica di Insieme per conto di un docente.'
      );
    END IF;
    IF NOT public.member_teaches_subject_slug(p_host_member_id, 'musica-di-insieme') THEN
      RETURN jsonb_build_object(
        'success', false,
        'error_code', 'NOT_MUSICA_DOCENTE',
        'error_message', 'Il docente host deve essere titolare di Musica di Insieme.'
      );
    END IF;
    v_host := p_host_member_id;
  ELSE
    v_host := public.current_member_id();
    IF v_host IS NULL THEN
      RETURN jsonb_build_object(
        'success', false,
        'error_code', 'NOT_AUTHENTICATED',
        'error_message', 'Devi effettuare l''accesso.'
      );
    END IF;

    IF NOT (
      public.is_admin_or_segreteria()
      OR public.member_teaches_subject_slug(v_host, 'musica-di-insieme')
    ) THEN
      RETURN jsonb_build_object(
        'success', false,
        'error_code', 'NOT_AUTHORIZED',
        'error_message', 'Solo il docente Musica di Insieme o lo staff può aprire questa prenotazione.'
      );
    END IF;
  END IF;

  IF p_end_at <= p_start_at THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'INVALID_TIME',
      'error_message', 'L''orario di fine deve essere successivo all''inizio.'
    );
  END IF;

  IF jsonb_typeof(p_participants) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_participants) < 1 THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'INVALID_PARTICIPANTS',
      'error_message', 'Aggiungi almeno un invitato.'
    );
  END IF;

  v_band_required := public.get_booking_setting_bool('booking_band_required', false);

  IF p_band_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.band_members bm
      WHERE bm.band_id = p_band_id
        AND bm.member_id = v_host
        AND bm.status = 'active'::public.band_member_status
    )
       AND NOT public.is_admin_or_segreteria() THEN
      RETURN jsonb_build_object(
        'success', false,
        'error_code', 'NOT_BAND_MEMBER',
        'error_message', 'Non sei membro attivo di questa band.'
      );
    END IF;
  ELSIF v_band_required THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'BAND_REQUIRED',
      'error_message', 'Seleziona una band per questa prenotazione.'
    );
  END IF;

  SELECT * INTO v_room
  FROM public.rooms r
  WHERE r.id = p_room_id
    AND r.is_active = true;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'ROOM_NOT_FOUND',
      'error_message', 'Sala non trovata o non disponibile.'
    );
  END IF;

  v_duration_minutes := (EXTRACT(EPOCH FROM (p_end_at - p_start_at)) / 60)::integer;

  IF v_duration_minutes < v_room.min_duration_minutes
     OR v_duration_minutes > v_room.max_duration_minutes THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'INVALID_DURATION',
      'error_message', format(
        'Durata non valida per questa sala (%s–%s minuti).',
        v_room.min_duration_minutes,
        v_room.max_duration_minutes
      )
    );
  END IF;

  PERFORM public.release_expired_pending_bookings();
  PERFORM public.booking_room_slot_lock(p_room_id);

  IF EXISTS (
    SELECT 1
    FROM public.bookings b
    WHERE b.room_id = p_room_id
      AND public.booking_blocks_room(
        b.status,
        b.payment_status,
        b.credits_held,
        b.created_at
      )
      AND b.start_at < p_end_at
      AND b.end_at > p_start_at
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'SLOT_TAKEN',
      'error_message', 'Questo slot è già prenotato. Scegli un altro orario.'
    );
  END IF;

  v_room_total := public.booking_total_price_eur(
    p_room_id,
    v_duration_minutes,
    false,
    ARRAY[]::uuid[]
  );

  v_room_total := public.booking_apply_last_minute_price(
    v_room_total,
    p_room_id,
    p_start_at,
    p_end_at,
    v_host
  );

  v_participant_count := jsonb_array_length(p_participants);
  v_base_share := floor((v_room_total * 100) / v_participant_count) / 100;
  v_last_share := round(
    v_room_total - (v_base_share * (v_participant_count - 1)),
    2
  );

  IF v_base_share < 0 OR v_last_share < 0 THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'INVALID_PRICE',
      'error_message', 'Impossibile calcolare la quota partecipanti.'
    );
  END IF;

  FOR v_part IN SELECT value FROM jsonb_array_elements(p_participants)
  LOOP
    v_fn := btrim(COALESCE(v_part ->> 'first_name', ''));
    v_ln := btrim(COALESCE(v_part ->> 'last_name', ''));
    v_email := btrim(COALESCE(v_part ->> 'email', ''));

    IF char_length(v_fn) = 0 OR char_length(v_ln) = 0 OR char_length(v_email) = 0 THEN
      RETURN jsonb_build_object(
        'success', false,
        'error_code', 'INVALID_PARTICIPANTS',
        'error_message', 'Ogni invitato deve avere nome, cognome e email.'
      );
    END IF;

    IF v_part ? 'member_id' AND v_part ->> 'member_id' IS NOT NULL THEN
      v_member := (v_part ->> 'member_id')::uuid;
      IF NOT EXISTS (SELECT 1 FROM public.members m WHERE m.id = v_member) THEN
        RETURN jsonb_build_object(
          'success', false,
          'error_code', 'INVALID_PARTICIPANTS',
          'error_message', 'Un invitato ha member_id non valido.'
        );
      END IF;
    ELSE
      v_member := NULL;
    END IF;
  END LOOP;

  BEGIN
    INSERT INTO public.bookings (
      room_id,
      member_id,
      start_at,
      end_at,
      status,
      booking_kind,
      total_price_eur,
      duration_minutes,
      payment_status,
      payment_method,
      provi_da_solo,
      band_id
    )
    VALUES (
      p_room_id,
      v_host,
      p_start_at,
      p_end_at,
      'pending_guests'::public.booking_status,
      'musica_insieme',
      0,
      v_duration_minutes,
      'not_required',
      'musica_insieme_host',
      false,
      p_band_id
    )
    RETURNING id INTO v_booking_id;

    v_idx := 0;
    FOR v_part IN SELECT value FROM jsonb_array_elements(p_participants)
    LOOP
      v_idx := v_idx + 1;
      v_fn := btrim(v_part ->> 'first_name');
      v_ln := btrim(v_part ->> 'last_name');
      v_email := btrim(v_part ->> 'email');
      v_member := CASE
        WHEN v_part ? 'member_id' AND v_part ->> 'member_id' IS NOT NULL
        THEN (v_part ->> 'member_id')::uuid
        ELSE NULL
      END;

      v_share := CASE
        WHEN v_idx = v_participant_count THEN v_last_share
        ELSE v_base_share
      END;

      v_token := encode(extensions.gen_random_bytes(32), 'hex');

      INSERT INTO public.booking_participants (
        booking_id,
        member_id,
        first_name,
        last_name,
        email,
        price_eur,
        status,
        invite_token
      )
      VALUES (
        v_booking_id,
        v_member,
        v_fn,
        v_ln,
        v_email,
        v_share,
        'pending_payment',
        v_token
      )
      RETURNING id INTO v_participant_id;

      v_out_participants := v_out_participants || jsonb_build_array(
        jsonb_build_object(
          'participant_id', v_participant_id,
          'first_name', v_fn,
          'last_name', v_ln,
          'email', v_email,
          'member_id', v_member,
          'price_eur', v_share,
          'invite_token', v_token
        )
      );
    END LOOP;

    RETURN jsonb_build_object(
      'success', true,
      'booking_id', v_booking_id,
      'status', 'pending_guests',
      'booking_kind', 'musica_insieme',
      'room_total_eur', v_room_total,
      'host_total_price_eur', 0,
      'participant_count', v_participant_count,
      'participants', v_out_participants
    );
  EXCEPTION
    WHEN unique_violation THEN
      RETURN jsonb_build_object(
        'success', false,
        'error_code', 'SLOT_TAKEN',
        'error_message', 'Questo slot è già prenotato. Scegli un altro orario.'
      );
  END;
END;
$$;


COMMENT ON FUNCTION public.create_musica_insieme_booking(
  uuid, timestamptz, timestamptz, uuid, jsonb, uuid
) IS
  'Musica di Insieme: host a €0; p_host_member_id (solo staff) per creazione da admin.';

REVOKE ALL ON FUNCTION public.create_musica_insieme_booking(
  uuid, timestamptz, timestamptz, uuid, jsonb, uuid
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_musica_insieme_booking(
  uuid, timestamptz, timestamptz, uuid, jsonb, uuid
) TO authenticated;

NOTIFY pgrst, 'reload schema';
