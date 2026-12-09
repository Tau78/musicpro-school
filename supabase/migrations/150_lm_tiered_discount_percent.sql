-- Sconto LM a 3 fasce (Roma): oggi 30%, domani 15%, resto entro finestra 48h 10%.

CREATE OR REPLACE FUNCTION public.booking_last_minute_discount_percent_for_start(
  p_start_at timestamptz
)
RETURNS integer
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_today date;
  v_slot_day date;
BEGIN
  v_today := (timezone('Europe/Rome', now()))::date;
  v_slot_day := (timezone('Europe/Rome', p_start_at))::date;

  IF v_slot_day < v_today THEN
    RETURN 0;
  END IF;

  IF v_slot_day = v_today THEN
    RETURN 30;
  END IF;

  IF v_slot_day = v_today + 1 THEN
    RETURN 15;
  END IF;

  IF p_start_at <= now() + interval '48 hours' THEN
    RETURN 10;
  END IF;

  RETURN 0;
END;
$$;

COMMENT ON FUNCTION public.booking_last_minute_discount_percent_for_start(timestamptz) IS
  'Percentuale sconto LM per giorno calendario Roma: oggi 30, domani 15, entro 48h 10.';

CREATE OR REPLACE FUNCTION public.booking_apply_last_minute_price(
  p_base numeric,
  p_room_id uuid,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_member_id uuid
)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_base numeric(10, 2);
  v_blocked timestamptz;
  v_pct integer;
  v_campaign_id uuid;
  v_anchor_min integer;
  v_total_min integer;
  v_anchor_end timestamptz;
  v_anchor_base numeric(10, 2);
  v_remainder numeric(10, 2);
BEGIN
  v_base := COALESCE(p_base, 0)::numeric(10, 2);
  IF v_base <= 0 THEN
    RETURN v_base;
  END IF;

  SELECT e.price_blocked_until
  INTO v_blocked
  FROM public.member_last_minute_eligibility e
  WHERE e.member_id = p_member_id;

  IF v_blocked IS NOT NULL AND v_blocked > now() THEN
    RETURN v_base;
  END IF;

  IF NOT public.booking_is_lm_anchor_start(p_start_at, p_room_id) THEN
    RETURN v_base;
  END IF;

  v_anchor_min := public.booking_lm_anchor_duration_minutes(p_room_id);
  v_total_min := GREATEST(
    1,
    (EXTRACT(EPOCH FROM (p_end_at - p_start_at)) / 60)::integer
  );
  v_anchor_end := p_start_at + make_interval(mins => v_anchor_min);

  SELECT c.id
  INTO v_campaign_id
  FROM public.last_minute_campaigns c
  WHERE c.room_id = p_room_id
    AND c.start_at = p_start_at
    AND c.end_at = v_anchor_end
    AND c.phase IN ('phase1', 'phase2')
  LIMIT 1;

  IF v_campaign_id IS NULL THEN
    RETURN v_base;
  END IF;

  v_pct := public.booking_last_minute_discount_percent_for_start(p_start_at);
  IF v_pct <= 0 THEN
    RETURN v_base;
  END IF;

  IF v_total_min <= v_anchor_min THEN
    RETURN round(v_base * (1 - v_pct::numeric / 100), 2);
  END IF;

  v_anchor_base := round(v_base * (v_anchor_min::numeric / v_total_min), 2);
  v_remainder := v_base - v_anchor_base;
  RETURN round(v_anchor_base * (1 - v_pct::numeric / 100), 2) + v_remainder;
END;
$$;

REVOKE ALL ON FUNCTION public.booking_last_minute_discount_percent_for_start(timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.booking_last_minute_discount_percent_for_start(timestamptz) TO authenticated, service_role;