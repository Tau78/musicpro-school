-- Admin: toggle PROVI DA SOLO e override importo in admin_update_booking_safe.

DO $$
DECLARE
  src text;
  patched text;
  sig_old text := 'p_settlement_method text DEFAULT NULL::text';
  sig_new text := 'p_settlement_method text DEFAULT NULL::text,
  p_provi_da_solo boolean DEFAULT NULL::boolean,
  p_total_price_override numeric DEFAULT NULL::numeric';
  needle_provi text := 'IF v_booking.status = ''cancelled''::public.booking_status THEN';
  insert_provi text :=
    'IF p_provi_da_solo IS NOT NULL THEN
    v_booking.provi_da_solo := p_provi_da_solo;
  END IF;

  IF v_booking.status = ''cancelled''::public.booking_status THEN';
  needle_price text := 'v_price_delta := ROUND((v_price_new - v_price_old)::NUMERIC, 2);';
  insert_price text :=
    'IF p_total_price_override IS NOT NULL THEN
    IF p_total_price_override < 0 THEN
      RETURN jsonb_build_object(
        ''success'', false,
        ''error_code'', ''INVALID_INPUT'',
        ''error_message'', ''Importo non valido.''
      );
    END IF;
    v_price_new := ROUND(p_total_price_override::numeric, 2);
  END IF;

  v_price_delta := ROUND((v_price_new - v_price_old)::NUMERIC, 2);';
  needle_update text := 'duration_minutes = p_duration_minutes,';
  insert_update text :=
    'duration_minutes = p_duration_minutes,
      provi_da_solo = COALESCE(p_provi_da_solo, provi_da_solo),
      band_id = CASE
        WHEN p_provi_da_solo IS TRUE THEN NULL
        ELSE band_id
      END,';
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO src
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'admin_update_booking_safe'
  ORDER BY p.oid DESC
  LIMIT 1;

  IF src IS NULL THEN
    RAISE EXCEPTION 'admin_update_booking_safe mancante';
  END IF;

  IF position('p_total_price_override' IN src) = 0 THEN
    patched := replace(src, sig_old, sig_new);
    IF patched = src THEN
      patched := replace(src, 'p_settlement_method TEXT DEFAULT NULL', sig_new);
    END IF;
    IF patched = src THEN
      RAISE EXCEPTION 'admin_update_booking_safe: firma settlement non trovata';
    END IF;

    IF position(needle_provi IN patched) = 0 THEN
      RAISE EXCEPTION 'admin_update_booking_safe: blocco status cancelled non trovato';
    END IF;
    patched := replace(patched, needle_provi, insert_provi);

    IF position(needle_price IN patched) = 0 THEN
      RAISE EXCEPTION 'admin_update_booking_safe: blocco v_price_delta non trovato';
    END IF;
    patched := replace(patched, needle_price, insert_price);

    IF position(needle_update IN patched) = 0 THEN
      RAISE EXCEPTION 'admin_update_booking_safe: UPDATE duration_minutes non trovato';
    END IF;
    patched := replace(patched, needle_update, insert_update);

    EXECUTE patched;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_booking_safe(
  UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, TEXT, TEXT, BOOLEAN, NUMERIC
) TO authenticated;

NOTIFY pgrst, 'reload schema';