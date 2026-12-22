-- Disponibilità sala: stessi booking id che booking_blocks_room tiene
-- oltre il hold perché il pagamento Nexi sala è paid o il checkout
-- pending è stato aggiornato negli ultimi 30 minuti.
-- Restituisce solo id, senza dati dell'ordine.

CREATE OR REPLACE FUNCTION public.booking_ids_with_active_room_payment(p_ids uuid[])
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT b.id), ARRAY[]::uuid[])
  FROM public.bookings b
  WHERE b.id = ANY (COALESCE(p_ids, ARRAY[]::uuid[]))
    AND b.status = 'pending'::public.booking_status
    AND b.payment_status IN ('unpaid', 'link_sent')
    AND COALESCE(b.credits_held, 0) = 0
    AND EXISTS (
      SELECT 1
      FROM public.nexi_payment_orders o
      WHERE o.booking_id = b.id
        AND o.flow = 'room_booking'
        AND (
          o.status = 'paid'
          OR (
            o.status = 'pending'
            AND o.updated_at > now() - interval '30 minutes'
          )
        )
    );
$$;

COMMENT ON FUNCTION public.booking_ids_with_active_room_payment(uuid[]) IS
  'Id pending unpaid il cui slot resta bloccato per pagamento Nexi sala paid o checkout aggiornato negli ultimi 30 minuti.';

REVOKE ALL ON FUNCTION public.booking_ids_with_active_room_payment(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.booking_ids_with_active_room_payment(uuid[])
  TO anon, authenticated, service_role;
