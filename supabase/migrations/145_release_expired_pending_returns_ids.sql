-- Ritorna gli ID annullati così l'app può eliminare l'evento Google (ghost calendar).

DROP FUNCTION IF EXISTS public.release_expired_pending_bookings();

CREATE OR REPLACE FUNCTION public.release_expired_pending_bookings()
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n integer;
  ids uuid[];
BEGIN
  IF NOT public.get_booking_setting_bool('booking_pending_blocks_slot', true) THEN
    RETURN jsonb_build_object('count', 0, 'booking_ids', '[]'::jsonb);
  END IF;

  WITH updated AS (
    UPDATE public.bookings
    SET
      status = 'cancelled'::public.booking_status,
      cancelled_at = now(),
      updated_at = now()
    WHERE status = 'pending'::public.booking_status
      AND payment_status IN ('unpaid', 'link_sent')
      AND COALESCE(credits_held, 0) = 0
      AND created_at <= now() - make_interval(hours => public.booking_pending_hold_hours())
    RETURNING id
  )
  SELECT count(*)::integer, coalesce(array_agg(id), ARRAY[]::uuid[])
  INTO n, ids
  FROM updated;

  RETURN jsonb_build_object(
    'count', COALESCE(n, 0),
    'booking_ids', COalesce(to_jsonb(ids), '[]'::jsonb)
  );
END;
$$;

COMMENT ON FUNCTION public.release_expired_pending_bookings() IS
  'Annulla pending non pagati oltre booking_pending_hold_hours; ritorna count e booking_ids per sync Google delete.';

REVOKE ALL ON FUNCTION public.release_expired_pending_bookings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.release_expired_pending_bookings() TO authenticated, service_role;