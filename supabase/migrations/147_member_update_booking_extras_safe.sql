-- Associato: aggiorna microfoni e note (stessa soglia booking_modify_min_hours).

CREATE OR REPLACE FUNCTION public.update_booking_extras_safe(
  p_booking_id UUID,
  p_microphone_count INTEGER,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_member UUID;
  v_booking public.bookings%ROWTYPE;
  v_modify_hours INTEGER;
  v_lead_hours NUMERIC;
  v_mics INTEGER;
  v_notes TEXT;
BEGIN
  v_current_member := public.current_member_id();

  IF v_current_member IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'NOT_AUTHENTICATED',
      'error_message', 'Devi effettuare l''accesso.'
    );
  END IF;

  v_mics := COALESCE(p_microphone_count, 0);
  IF v_mics < 0 OR v_mics > 4 THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'INVALID_INPUT',
      'error_message', 'Numero microfoni non valido (0–4).'
    );
  END IF;

  v_notes := nullif(trim(COALESCE(p_notes, '')), '');
  IF v_notes IS NOT NULL AND length(v_notes) > 500 THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'INVALID_INPUT',
      'error_message', 'Le note non possono superare 500 caratteri.'
    );
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings b
  WHERE b.id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'NOT_FOUND',
      'error_message', 'Prenotazione non trovata.'
    );
  END IF;

  IF v_booking.member_id IS DISTINCT FROM v_current_member
     AND NOT public.is_admin_or_segreteria() THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'NOT_AUTHORIZED',
      'error_message', 'Non puoi modificare questa prenotazione.'
    );
  END IF;

  IF v_booking.status = 'cancelled'::public.booking_status THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'ALREADY_CANCELLED',
      'error_message', 'Prenotazione già annullata.'
    );
  END IF;

  IF NOT public.is_admin_or_segreteria() THEN
    v_modify_hours := public.get_booking_setting_int('booking_modify_min_hours', 6);
    v_lead_hours := public.booking_lead_time_hours(v_booking.start_at);

    IF v_lead_hours < v_modify_hours THEN
      RETURN jsonb_build_object(
        'success', false,
        'error_code', 'MODIFY_TOO_LATE',
        'error_message', format(
          'Modifica non consentita a meno di %s ore dall''inizio. Contatta la segreteria.',
          v_modify_hours
        )
      );
    END IF;
  END IF;

  UPDATE public.bookings
  SET
    microphone_count = v_mics,
    notes = v_notes,
    updated_at = now()
  WHERE id = p_booking_id;

  RETURN jsonb_build_object(
    'success', true,
    'booking_id', p_booking_id,
    'microphone_count', v_mics,
    'notes', v_notes
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_booking_extras_safe(UUID, INTEGER, TEXT)
  TO authenticated;

COMMENT ON FUNCTION public.update_booking_extras_safe IS
  'Aggiorna microfoni e note per l''associato (soglia booking_modify_min_hours).';