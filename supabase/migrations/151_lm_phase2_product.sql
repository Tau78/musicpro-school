-- Fase 2 LM: campagne dinamiche (no anchor gate), settings %, cooldown post-acquisto.

INSERT INTO public.app_settings (key, value)
VALUES (
  'last_minute_product_settings',
  '{"discountTodayPercent":30,"discountTomorrowPercent":15,"discountLaterPercent":10,"cooldownDays":14,"chipMaxTonight":6,"chipMaxUpcoming":6}'
)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.last_minute_product_setting_int(
  p_field text,
  p_default integer
)
RETURNS integer
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_raw text;
  v_json jsonb;
  v_val integer;
BEGIN
  SELECT s.value INTO v_raw FROM public.app_settings s WHERE s.key = 'last_minute_product_settings';
  IF v_raw IS NULL OR btrim(v_raw) = '' THEN
    RETURN p_default;
  END IF;
  BEGIN
    v_json := v_raw::jsonb;
  EXCEPTION WHEN OTHERS THEN
    RETURN p_default;
  END;
  v_val := (v_json ->> p_field)::integer;
  IF v_val IS NULL OR v_val < 0 OR v_val > 90 THEN
    RETURN p_default;
  END IF;
  RETURN v_val;
END;
$$;

CREATE OR REPLACE FUNCTION public.booking_lm_active_campaign_id(
  p_room_id uuid,
  p_start_at timestamptz,
  p_end_at timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_anchor_min integer;
  v_anchor_end timestamptz;
  v_campaign_id uuid;
BEGIN
  v_anchor_min := public.booking_lm_anchor_duration_minutes(p_room_id);
  v_anchor_end := p_start_at + make_interval(mins => v_anchor_min);

  SELECT c.id
  INTO v_campaign_id
  FROM public.last_minute_campaigns c
  WHERE c.room_id = p_room_id
    AND c.start_at = p_start_at
    AND c.end_at = v_anchor_end
    AND c.phase IN ('phase1', 'phase2')
  LIMIT 1;

  RETURN v_campaign_id;
END;
$$;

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

  IF p_start_at <= now() OR p_start_at > now() + interval '48 hours' THEN
    RETURN 0;
  END IF;

  IF v_slot_day = v_today THEN
    RETURN public.last_minute_product_setting_int('discountTodayPercent', 30);
  END IF;

  IF v_slot_day = v_today + 1 THEN
    RETURN public.last_minute_product_setting_int('discountTomorrowPercent', 15);
  END IF;

  RETURN public.last_minute_product_setting_int('discountLaterPercent', 10);
END;
$$;

CREATE OR REPLACE FUNCTION public.booking_resolve_last_minute_campaign_id(
  p_room_id uuid,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_member_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_blocked timestamptz;
BEGIN
  SELECT e.price_blocked_until
  INTO v_blocked
  FROM public.member_last_minute_eligibility e
  WHERE e.member_id = p_member_id;

  IF v_blocked IS NOT NULL AND v_blocked > now() THEN
    RETURN NULL;
  END IF;

  RETURN public.booking_lm_active_campaign_id(p_room_id, p_start_at, p_end_at);
END;
$$;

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

  v_campaign_id := public.booking_lm_active_campaign_id(p_room_id, p_start_at, p_end_at);
  IF v_campaign_id IS NULL THEN
    RETURN v_base;
  END IF;

  v_pct := public.booking_last_minute_discount_percent_for_start(p_start_at);
  IF v_pct <= 0 THEN
    RETURN v_base;
  END IF;

  v_anchor_min := public.booking_lm_anchor_duration_minutes(p_room_id);
  v_total_min := GREATEST(
    1,
    (EXTRACT(EPOCH FROM (p_end_at - p_start_at)) / 60)::integer
  );

  IF v_total_min <= v_anchor_min THEN
    RETURN round(v_base * (1 - v_pct::numeric / 100), 2);
  END IF;

  v_anchor_base := round(v_base * (v_anchor_min::numeric / v_total_min), 2);
  v_remainder := v_base - v_anchor_base;
  RETURN round(v_anchor_base * (1 - v_pct::numeric / 100), 2) + v_remainder;
END;
$$;

CREATE OR REPLACE FUNCTION public.member_last_minute_apply_cooldown_on_booking()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days integer;
BEGIN
  IF NEW.last_minute_campaign_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM 'confirmed'::public.booking_status THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
    AND OLD.last_minute_campaign_id IS NOT DISTINCT FROM NEW.last_minute_campaign_id
    AND OLD.status = 'confirmed'::public.booking_status THEN
    RETURN NEW;
  END IF;

  v_days := public.last_minute_product_setting_int('cooldownDays', 14);

  INSERT INTO public.member_last_minute_eligibility (
    member_id,
    price_blocked_until,
    last_discounted_at,
    discounted_count_window
  )
  VALUES (
    NEW.member_id,
    now() + make_interval(days => v_days),
    now(),
    1
  )
  ON CONFLICT (member_id) DO UPDATE
  SET
    price_blocked_until = EXCLUDED.price_blocked_until,
    last_discounted_at = now(),
    discounted_count_window = public.member_last_minute_eligibility.discounted_count_window + 1;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bookings_last_minute_cooldown_trg ON public.bookings;
CREATE TRIGGER bookings_last_minute_cooldown_trg
  AFTER INSERT OR UPDATE OF last_minute_campaign_id, status, member_id
  ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.member_last_minute_apply_cooldown_on_booking();

COMMENT ON FUNCTION public.booking_lm_active_campaign_id(uuid, timestamptz, timestamptz) IS
  'Campagna LM attiva per start/end (include slot dinamici fuori griglia anchor).';

REVOKE ALL ON FUNCTION public.last_minute_product_setting_int(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.last_minute_product_setting_int(text, integer) TO service_role;