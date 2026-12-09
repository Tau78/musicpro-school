-- Fascia serata operativa fino alle 00:30 (giorno dopo) + sale aperte fino a quell’orario.

CREATE OR REPLACE FUNCTION public.booking_operational_band_end_minutes(
  p_band_start text,
  p_band_end text
)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_start integer;
  v_end integer;
BEGIN
  v_start := public.booking_hhmm_to_minutes(p_band_start);
  v_end := public.booking_hhmm_to_minutes(p_band_end);

  IF v_start IS NULL OR v_end IS NULL THEN
    RETURN NULL;
  END IF;

  IF btrim(p_band_end) = '24:00' THEN
    RETURN 1440;
  END IF;

  IF v_end <= v_start THEN
    RETURN v_end + 1440;
  END IF;

  RETURN v_end;
END;
$$;

CREATE OR REPLACE FUNCTION public.booking_operational_day_config(p_day date)
RETURNS TABLE (
  weekday_key text,
  enabled boolean,
  band_start_minute integer,
  band_end_minute integer,
  approval_min_hours_operational integer,
  auto_confirm_min_hours_operational integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key text;
  v_node jsonb;
  v_band_start text;
  v_band_end text;
  v_start_min integer;
  v_end_min integer;
BEGIN
  v_key := public.booking_operational_weekday_key(p_day);
  v_node := public.booking_operational_week_schedule() -> v_key;

  enabled := COALESCE((v_node ->> 'enabled')::boolean, false);
  v_band_start := COALESCE(v_node ->> 'bandStart', '18:00');
  v_band_end := COALESCE(v_node ->> 'bandEnd', '00:30');
  v_start_min := public.booking_hhmm_to_minutes(v_band_start);
  v_end_min := public.booking_operational_band_end_minutes(v_band_start, v_band_end);

  IF v_start_min IS NULL OR v_end_min IS NULL OR v_end_min <= v_start_min THEN
    v_start_min := 18 * 60;
    v_end_min := 24 * 60;
  END IF;

  weekday_key := v_key;
  band_start_minute := v_start_min;
  band_end_minute := v_end_min;
  approval_min_hours_operational :=
    COALESCE((v_node ->> 'approvalMinHoursOperational')::integer, 0);
  auto_confirm_min_hours_operational :=
    COALESCE((v_node ->> 'autoConfirmMinHoursOperational')::integer, 0);

  RETURN NEXT;
END;
$$;

UPDATE public.app_settings AS s
SET value = (
  jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(
          jsonb_set(
            jsonb_set(
              jsonb_set(
                COALESCE(s.value::jsonb, '{}'::jsonb),
                '{mon,bandEnd}',
                CASE
                  WHEN COALESCE((s.value::jsonb -> 'mon' ->> 'enabled')::boolean, false)
                  THEN '"00:30"'::jsonb
                  ELSE COALESCE(s.value::jsonb -> 'mon' -> 'bandEnd', '"00:30"'::jsonb)
                END,
                true
              ),
              '{tue,bandEnd}',
              CASE
                WHEN COALESCE((s.value::jsonb -> 'tue' ->> 'enabled')::boolean, false)
                THEN '"00:30"'::jsonb
                ELSE COALESCE(s.value::jsonb -> 'tue' -> 'bandEnd', '"00:30"'::jsonb)
              END,
              true
            ),
            '{wed,bandEnd}',
            CASE
              WHEN COALESCE((s.value::jsonb -> 'wed' ->> 'enabled')::boolean, false)
              THEN '"00:30"'::jsonb
              ELSE COALESCE(s.value::jsonb -> 'wed' -> 'bandEnd', '"00:30"'::jsonb)
            END,
            true
          ),
          '{thu,bandEnd}',
          CASE
            WHEN COALESCE((s.value::jsonb -> 'thu' ->> 'enabled')::boolean, false)
            THEN '"00:30"'::jsonb
            ELSE COALESCE(s.value::jsonb -> 'thu' -> 'bandEnd', '"00:30"'::jsonb)
          END,
          true
        ),
        '{fri,bandEnd}',
        CASE
          WHEN COALESCE((s.value::jsonb -> 'fri' ->> 'enabled')::boolean, false)
          THEN '"00:30"'::jsonb
          ELSE COALESCE(s.value::jsonb -> 'fri' -> 'bandEnd', '"00:30"'::jsonb)
        END,
        true
      ),
      '{sat,bandEnd}',
      CASE
        WHEN COALESCE((s.value::jsonb -> 'sat' ->> 'enabled')::boolean, false)
        THEN '"00:30"'::jsonb
        ELSE COALESCE(s.value::jsonb -> 'sat' -> 'bandEnd', '"00:30"'::jsonb)
      END,
      true
    ),
    '{sun,bandEnd}',
    CASE
      WHEN COALESCE((s.value::jsonb -> 'sun' ->> 'enabled')::boolean, false)
      THEN '"00:30"'::jsonb
      ELSE COALESCE(s.value::jsonb -> 'sun' -> 'bandEnd', '"00:30"'::jsonb)
    END,
    true
  )::text
)
WHERE s.key = 'booking_operational_week_schedule';

UPDATE public.rooms
SET close_minute = 1470
WHERE is_active = true
  AND close_minute = 1440;

REVOKE ALL ON FUNCTION public.booking_operational_band_end_minutes(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.booking_operational_band_end_minutes(text, text)
  TO authenticated, service_role;