-- Fase 1 — Prenotazione sala «Musica di Insieme»
-- Piano: docs/PIANO_PRENOTAZIONE_MUSICA_INSIEME.md
-- Decisioni: docs/PRENOTAZIONI_PRODOTTO_DECISIONS.md

-- ---------------------------------------------------------------------------
-- bookings.booking_kind
-- ---------------------------------------------------------------------------

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS booking_kind TEXT NOT NULL DEFAULT 'standard';

ALTER TABLE public.bookings
  DROP CONSTRAINT IF EXISTS bookings_booking_kind_check;

ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_booking_kind_check
  CHECK (booking_kind IN ('standard', 'provi_da_solo_legacy', 'musica_insieme'));

COMMENT ON COLUMN public.bookings.booking_kind IS
  'Tipo prenotazione: standard | provi_da_solo_legacy | musica_insieme. '
  'Le righe storiche con provi_da_solo=true restano mappabili a provi_da_solo_legacy '
  '(UPDATE manuale opzionale: SET booking_kind = ''provi_da_solo_legacy'' WHERE provi_da_solo). '
  'La colonna boolean provi_da_solo resta fonte di verità per il wizard legacy.';

-- ---------------------------------------------------------------------------
-- booking_status — attesa pagamento invitati
-- ---------------------------------------------------------------------------

ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'pending_guests';

COMMENT ON TYPE public.booking_status IS
  'pending | pending_approval | pending_guests (Musica di Insieme) | confirmed | cancelled';

-- ---------------------------------------------------------------------------
-- payment_method — host Musica di Insieme (€0)
-- ---------------------------------------------------------------------------

ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_payment_method_check;

ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_payment_method_check
  CHECK (
    payment_method IS NULL
    OR payment_method IN (
      'stripe',
      'credits',
      'nexi',
      'cash',
      'musica_insieme_host'
    )
  );

COMMENT ON COLUMN public.bookings.payment_method IS
  'musica_insieme_host = docente host a €0; gli invitati pagano su booking_participants.';

-- ---------------------------------------------------------------------------
-- Helper docente × materia
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.member_teaches_subject_slug(
  p_member_id uuid,
  p_slug text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.teacher_subjects ts
    JOIN public.lesson_subjects ls ON ls.id = ts.subject_id
    WHERE ts.member_id = p_member_id
      AND lower(btrim(ls.slug)) = lower(btrim(p_slug))
      AND ls.is_active
  );
$$;

COMMENT ON FUNCTION public.member_teaches_subject_slug(uuid, text) IS
  'True se il membro insegna la materia (slug lesson_subjects), es. musica-di-insieme.';

REVOKE ALL ON FUNCTION public.member_teaches_subject_slug(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.member_teaches_subject_slug(uuid, text)
  TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- booking_participants
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.booking_participants (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id      uuid NOT NULL REFERENCES public.bookings (id) ON DELETE CASCADE,
  member_id       uuid REFERENCES public.members (id) ON DELETE SET NULL,
  first_name      text NOT NULL,
  last_name       text NOT NULL,
  email           text NOT NULL,
  price_eur       numeric(10, 2) NOT NULL CHECK (price_eur >= 0),
  status          text NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'paid', 'waived')),
  payment_method  text
    CHECK (
      payment_method IS NULL
      OR payment_method IN ('stripe', 'credits', 'nexi', 'cash')
    ),
  invite_token    text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(32), 'hex'),
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_participants_names_not_blank CHECK (
    char_length(btrim(first_name)) > 0
    AND char_length(btrim(last_name)) > 0
  ),
  CONSTRAINT booking_participants_email_not_blank CHECK (
    char_length(btrim(email)) > 0
  )
);

COMMENT ON TABLE public.booking_participants IS
  'Invitati Musica di Insieme: quota sala individuale; pagamento Nexi/crediti in fase 3.';

COMMENT ON COLUMN public.booking_participants.invite_token IS
  'Token monouso per landing pagamento partecipante (fase 3).';

CREATE INDEX IF NOT EXISTS idx_booking_participants_booking
  ON public.booking_participants (booking_id);

CREATE INDEX IF NOT EXISTS idx_booking_participants_member
  ON public.booking_participants (member_id)
  WHERE member_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_booking_participants_email_lower
  ON public.booking_participants (booking_id, lower(btrim(email)));

-- Lettura per token: scope transazionale (RPC sotto) + policy RLS.
CREATE OR REPLACE FUNCTION public.current_booking_participant_invite_token()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT nullif(btrim(current_setting('app.booking_participant_invite_token', true)), '');
$$;

COMMENT ON FUNCTION public.current_booking_participant_invite_token() IS
  'Token invito impostato da booking_participant_read_by_token (scope locale).';

REVOKE ALL ON FUNCTION public.current_booking_participant_invite_token() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_booking_participant_invite_token()
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.booking_participant_read_by_token(p_token text)
RETURNS SETOF public.booking_participants
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_token IS NULL OR char_length(btrim(p_token)) = 0 THEN
    RETURN;
  END IF;

  PERFORM set_config(
    'app.booking_participant_invite_token',
    btrim(p_token),
    true
  );

  RETURN QUERY
  SELECT bp.*
  FROM public.booking_participants bp
  WHERE bp.invite_token = btrim(p_token);
END;
$$;

COMMENT ON FUNCTION public.booking_participant_read_by_token(text) IS
  'Lettura partecipante per token invito (anche pre-auth). Imposta scope RLS transazionale.';

REVOKE ALL ON FUNCTION public.booking_participant_read_by_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.booking_participant_read_by_token(text)
  TO anon, authenticated, service_role;

ALTER TABLE public.booking_participants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "booking_participants_select_host" ON public.booking_participants;
CREATE POLICY "booking_participants_select_host"
  ON public.booking_participants FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.bookings b
      WHERE b.id = booking_participants.booking_id
        AND b.member_id = public.current_member_id()
    )
  );

DROP POLICY IF EXISTS "booking_participants_select_staff" ON public.booking_participants;
CREATE POLICY "booking_participants_select_staff"
  ON public.booking_participants FOR SELECT
  TO authenticated
  USING (public.is_admin_or_segreteria());

DROP POLICY IF EXISTS "booking_participants_select_member" ON public.booking_participants;
CREATE POLICY "booking_participants_select_member"
  ON public.booking_participants FOR SELECT
  TO authenticated
  USING (
    member_id IS NOT NULL
    AND member_id = public.current_member_id()
  );

DROP POLICY IF EXISTS "booking_participants_select_token_scope" ON public.booking_participants;
CREATE POLICY "booking_participants_select_token_scope"
  ON public.booking_participants FOR SELECT
  TO authenticated, anon
  USING (
    invite_token IS NOT NULL
    AND invite_token = public.current_booking_participant_invite_token()
  );

-- INSERT/UPDATE: solo RPC SECURITY DEFINER e service_role (pagamenti Nexi).
GRANT SELECT ON TABLE public.booking_participants TO authenticated, anon;
GRANT ALL ON TABLE public.booking_participants TO service_role;

-- ---------------------------------------------------------------------------
-- RPC create_musica_insieme_booking
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_musica_insieme_booking(
  p_room_id uuid,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_band_id uuid DEFAULT NULL,
  p_participants jsonb DEFAULT '[]'::jsonb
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
  uuid, timestamptz, timestamptz, uuid, jsonb
) IS
  'Musica di Insieme: host a €0, status pending_guests, quote sala ripartite su booking_participants.';

REVOKE ALL ON FUNCTION public.create_musica_insieme_booking(
  uuid, timestamptz, timestamptz, uuid, jsonb
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_musica_insieme_booking(
  uuid, timestamptz, timestamptz, uuid, jsonb
) TO authenticated;

-- pending_guests blocca lo slot (status ≠ cancelled e non è pending unpaid senza hold).
-- Fase 3: confirm_booking_participant_payment + hook Nexi su participant_id, non booking_id.

NOTIFY pgrst, 'reload schema';