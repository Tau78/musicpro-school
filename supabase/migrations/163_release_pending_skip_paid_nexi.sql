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

-- Lo slot resta bloccato finché il checkout Nexi è paid o aggiornato da meno di 30 minuti,
-- anche dopo la scadenza del hold. Altrimenti un altro socio prende la sala e il pagamento
-- già avviato fallisce con SLOT_TAKEN.
CREATE OR REPLACE FUNCTION public.booking_blocks_room(
  p_status public.booking_status,
  p_payment_status text,
  p_credits_held numeric,
  p_created_at timestamptz,
  p_booking_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
BEGIN
  IF public.booking_occupies_slot(p_status, p_payment_status, p_credits_held) THEN
    RETURN true;
  END IF;

  IF p_status IS DISTINCT FROM 'pending'::public.booking_status THEN
    RETURN false;
  END IF;
  IF p_payment_status IS NULL OR p_payment_status NOT IN ('unpaid', 'link_sent') THEN
    RETURN false;
  END IF;
  IF COALESCE(p_credits_held, 0) <> 0 THEN
    RETURN false;
  END IF;
  IF NOT public.get_booking_setting_bool('booking_pending_blocks_slot', true) THEN
    RETURN false;
  END IF;
  IF p_created_at IS NULL THEN
    RETURN true;
  END IF;

  IF p_created_at + make_interval(hours => public.booking_pending_hold_hours()) > now() THEN
    RETURN true;
  END IF;

  IF p_booking_id IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.nexi_payment_orders o
    WHERE o.booking_id = p_booking_id
      AND o.flow = 'room_booking'
      AND (
        o.status = 'paid'
        OR (
          o.status = 'pending'
          AND o.updated_at > now() - interval '30 minutes'
        )
      )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.booking_blocks_room(public.booking_status, text, numeric, timestamptz, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.booking_blocks_room(public.booking_status, text, numeric, timestamptz, uuid)
  TO authenticated, service_role;

-- La firma a 4 argomenti resta solo finché i chiamanti non passano l'id.
-- Poi si elimina: due overload renderebbero ambigue le chiamate a 4 argomenti.
DO $$
DECLARE
  r record;
  src text;
  patched text;
BEGIN
  FOR r IN
    SELECT p.oid
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND p.proname <> 'booking_blocks_room'
      AND pg_get_functiondef(p.oid) LIKE '%booking_blocks_room(%'
  LOOP
    src := pg_get_functiondef(r.oid);
    patched := regexp_replace(
      src,
      'booking_blocks_room\(\s*([a-zA-Z_][a-zA-Z0-9_]*)\.status,\s*\1\.payment_status,\s*\1\.credits_held,\s*\1\.created_at\s*\)',
      'booking_blocks_room(\1.status, \1.payment_status, \1.credits_held, \1.created_at, \1.id)',
      'g'
    );
    IF patched <> src THEN
      EXECUTE patched;
    END IF;
  END LOOP;
END;
$$;

DROP FUNCTION IF EXISTS public.booking_blocks_room(public.booking_status, text, numeric, timestamptz);
