-- Non annullare un pending se il pagamento Nexi della sala è già paid
-- o se il checkout è stato aggiornato negli ultimi 30 minuti.
-- cancelled_by resta NULL: è l'annullo di sistema per scadenza hold.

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
    UPDATE public.bookings b
    SET
      status = 'cancelled'::public.booking_status,
      cancelled_at = now(),
      updated_at = now()
    WHERE b.status = 'pending'::public.booking_status
      AND b.payment_status IN ('unpaid', 'link_sent')
      AND COALESCE(b.credits_held, 0) = 0
      AND b.created_at <= now() - make_interval(hours => public.booking_pending_hold_hours())
      AND NOT EXISTS (
        SELECT 1
        FROM public.nexi_payment_orders o
        WHERE o.booking_id = b.id
          AND o.flow = 'room_booking'
          AND o.status = 'paid'
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.nexi_payment_orders o
        WHERE o.booking_id = b.id
          AND o.flow = 'room_booking'
          AND o.status = 'pending'
          AND o.updated_at > now() - interval '30 minutes'
      )
    RETURNING b.id
  )
  SELECT count(*)::integer, coalesce(array_agg(id), ARRAY[]::uuid[])
  INTO n, ids
  FROM updated;

  RETURN jsonb_build_object(
    'count', COALESCE(n, 0),
    'booking_ids', COALESCE(to_jsonb(ids), '[]'::jsonb)
  );
END;
$$;

COMMENT ON FUNCTION public.release_expired_pending_bookings() IS
  'Annulla pending non pagati oltre il hold, esclusi pagamenti Nexi sala già paid o checkout aggiornato negli ultimi 30 minuti. cancelled_by resta NULL.';

REVOKE ALL ON FUNCTION public.release_expired_pending_bookings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.release_expired_pending_bookings() TO authenticated, service_role;
