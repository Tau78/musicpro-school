-- Staff prenotazioni: nessun vincolo di orario sala né fascia PROVI DA SOLO.
-- Gli associati restano soggetti a open/close e alla griglia settimanale.

CREATE OR REPLACE FUNCTION public.bookings_guard_lock_and_hours()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- System / service_role (no JWT member): used by smoke, webhooks, SECURITY DEFINER jobs.
  IF public.current_member_id() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Front desk e docenti: calendario admin / lezioni possono prenotare a qualsiasi ora.
  IF public.is_front_desk()
     OR public.has_member_role('docente'::public.member_role) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.room_id IS NOT DISTINCT FROM OLD.room_id
     AND NEW.start_at IS NOT DISTINCT FROM OLD.start_at
     AND NEW.end_at IS NOT DISTINCT FROM OLD.end_at THEN
    RETURN NEW;
  END IF;

  IF public.get_booking_setting_bool('booking_locked', false) THEN
    RAISE EXCEPTION 'BOOKING_LOCKED'
      USING ERRCODE = 'P0001';
  END IF;

  IF NOT public.booking_slot_within_room_hours(NEW.room_id, NEW.start_at, NEW.end_at) THEN
    RAISE EXCEPTION 'OUTSIDE_HOURS'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
DECLARE
  src text;
  patched text;
  create_sig regprocedure :=
    'public.create_booking_safe(uuid, uuid, timestamptz, timestamptz, boolean, uuid, uuid[], text, integer)'::regprocedure;
  create_needle text :=
    'IF NOT public.slot_in_provi_schedule(p_room_id, p_start_at, p_end_at) THEN';
  create_insert text :=
    'IF NOT public.is_front_desk()
       AND NOT public.slot_in_provi_schedule(p_room_id, p_start_at, p_end_at) THEN';
  modify_sig regprocedure :=
    'public.modify_booking_safe(uuid, timestamptz, timestamptz, integer)'::regprocedure;
  modify_needle text :=
    'IF v_booking.provi_da_solo
     AND NOT public.slot_in_provi_schedule(v_booking.room_id, p_start_at, p_end_at) THEN';
  modify_insert text :=
    'IF v_booking.provi_da_solo
     AND NOT public.is_front_desk()
     AND NOT public.slot_in_provi_schedule(v_booking.room_id, p_start_at, p_end_at) THEN';
BEGIN
  src := pg_get_functiondef(create_sig);
  IF position(create_insert IN src) > 0 THEN
    RAISE NOTICE 'create_booking_safe: bypass PROVI staff già presente';
  ELSIF position(create_needle IN src) = 0 THEN
    RAISE EXCEPTION 'create_booking_safe: controllo PROVI DA SOLO non trovato';
  ELSE
    patched := replace(src, create_needle, create_insert);
    EXECUTE patched;
  END IF;

  src := pg_get_functiondef(modify_sig);
  IF position(modify_insert IN src) > 0 THEN
    RAISE NOTICE 'modify_booking_safe: bypass PROVI staff già presente';
  ELSIF position(modify_needle IN src) = 0 THEN
    RAISE EXCEPTION 'modify_booking_safe: controllo PROVI DA SOLO non trovato';
  ELSE
    patched := replace(src, modify_needle, modify_insert);
    EXECUTE patched;
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
