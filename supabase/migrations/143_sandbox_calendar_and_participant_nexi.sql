-- Sala test lezioni: colorId smoke + calendario Google dedicato (creato via scripts/create-sandbox-lesson-calendar.mjs).
-- Musica di Insieme fase 3: pagamento Nexi per booking_participants.

-- ---------------------------------------------------------------------------
-- Sandbox lesson room — google color + calendario esterno
-- ---------------------------------------------------------------------------

UPDATE public.rooms
SET
  google_calendar_color_id = coalesce(google_calendar_color_id, '9'),
  updated_at = now()
WHERE slug = 'sandbox-test';

INSERT INTO public.room_external_calendars (
  room_id,
  name,
  google_calendar_id,
  enabled
)
SELECT
  r.id,
  'Calendario sala test lezioni',
  'a3b96186c75186ba647b2d17a510cca29857c229e9e8e039dfa6c208a6bdc81d@group.calendar.google.com',
  true
FROM public.rooms r
WHERE r.slug = 'sandbox-test'
  AND NOT EXISTS (
    SELECT 1
    FROM public.room_external_calendars c
    WHERE c.room_id = r.id
      AND c.google_calendar_id LIKE '%sala%test%'
  );

-- ---------------------------------------------------------------------------
-- booking_participants — campi pagamento
-- ---------------------------------------------------------------------------

ALTER TABLE public.booking_participants
  ADD COLUMN IF NOT EXISTS payment_link_url text,
  ADD COLUMN IF NOT EXISTS payment_link_id text,
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS nexi_cod_trans text;

-- ---------------------------------------------------------------------------
-- nexi_payment_orders — flow partecipante
-- ---------------------------------------------------------------------------

ALTER TABLE public.nexi_payment_orders
  DROP CONSTRAINT IF EXISTS nexi_payment_orders_flow_check;

ALTER TABLE public.nexi_payment_orders
  ADD CONSTRAINT nexi_payment_orders_flow_check
  CHECK (flow IN (
    'quota_associativa',
    'quota_multi_pay',
    'room_booking',
    'room_booking_participant',
    'shop_credit_package',
    'lesson_pack',
    'market'
  ));

ALTER TABLE public.nexi_payment_orders
  ADD COLUMN IF NOT EXISTS booking_participant_id uuid
    REFERENCES public.booking_participants (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS nexi_payment_orders_participant_idx
  ON public.nexi_payment_orders (booking_participant_id)
  WHERE booking_participant_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Conferma pagamento partecipante e host Musica di Insieme
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sync_musica_insieme_host_after_participants(
  p_booking_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_pending integer;
  v_total integer;
BEGIN
  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Prenotazione non trovata.');
  END IF;

  IF v_booking.booking_kind IS DISTINCT FROM 'musica_insieme' THEN
    RETURN jsonb_build_object('success', true, 'skipped', true);
  END IF;

  SELECT count(*)::integer
  INTO v_total
  FROM public.booking_participants bp
  WHERE bp.booking_id = p_booking_id;

  SELECT count(*)::integer
  INTO v_pending
  FROM public.booking_participants bp
  WHERE bp.booking_id = p_booking_id
    AND bp.status = 'pending_payment';

  IF v_total > 0 AND v_pending = 0
     AND v_booking.status = 'pending_guests'::public.booking_status THEN
    UPDATE public.bookings
    SET
      status = 'confirmed'::public.booking_status,
      payment_status = 'not_required',
      updated_at = now()
    WHERE id = p_booking_id;

    RETURN jsonb_build_object('success', true, 'host_confirmed', true);
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'host_confirmed', false,
    'pending_participants', v_pending,
    'total_participants', v_total
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_nexi_booking_participant_payment(
  p_participant_id uuid,
  p_event_id text,
  p_event_type text,
  p_payment_intent_id text,
  p_payment_link_id text,
  p_amount_cents integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_participant public.booking_participants%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
  v_amount_eur numeric(10, 2);
  v_sync jsonb;
BEGIN
  IF p_participant_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'participant_id mancante.');
  END IF;

  SELECT * INTO v_participant
  FROM public.booking_participants
  WHERE id = p_participant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Partecipante non trovato.');
  END IF;

  IF v_participant.status = 'paid' THEN
    RETURN jsonb_build_object('success', true, 'duplicate', true, 'participant_id', p_participant_id);
  END IF;

  v_amount_eur := round(coalesce(p_amount_cents, 0)::numeric / 100, 2);
  IF v_amount_eur + 0.01 < v_participant.price_eur THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Importo pagamento insufficiente.',
      'expected_eur', v_participant.price_eur,
      'received_eur', v_amount_eur
    );
  END IF;

  UPDATE public.booking_participants
  SET
    status = 'paid',
    payment_method = 'nexi',
    paid_at = coalesce(paid_at, now()),
    payment_link_id = coalesce(payment_link_id, p_payment_link_id),
    nexi_cod_trans = coalesce(nexi_cod_trans, p_payment_link_id)
  WHERE id = p_participant_id;

  v_sync := public.sync_musica_insieme_host_after_participants(v_participant.booking_id);

  RETURN jsonb_build_object(
    'success', true,
    'participant_id', p_participant_id,
    'booking_id', v_participant.booking_id,
    'host_sync', v_sync
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_nexi_booking_participant_payment(
  uuid, text, text, text, text, integer
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.apply_nexi_booking_participant_payment(
  uuid, text, text, text, text, integer
) TO service_role;

-- Patch apply_nexi_payment: aggiunge branch room_booking_participant prima del ELSE finale.
DO $patch$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_functiondef(
    'public.apply_nexi_payment(text, text, text, integer)'::regprocedure
  ) INTO v_def;

  IF v_def IS NULL THEN
    RAISE EXCEPTION 'apply_nexi_payment non trovata';
  END IF;

  IF v_def LIKE '%room_booking_participant%' THEN
    RAISE NOTICE 'apply_nexi_payment: branch participant già presente — skip';
    RETURN;
  END IF;

  IF v_def NOT LIKE '%ELSIF v_order.flow = ''market''%' THEN
    RAISE EXCEPTION 'apply_nexi_payment: anchor market non trovato';
  END IF;

  v_def := replace(
    v_def,
    $anchor$  ELSIF v_order.flow = 'market' THEN$anchor$,
    $insert$  ELSIF v_order.flow = 'room_booking_participant' THEN
    v_inner := public.apply_nexi_booking_participant_payment(
      coalesce(
        v_order.booking_participant_id,
        nullif(trim(coalesce(v_order.metadata->>'booking_participant_id', '')), '')::uuid
      ),
      v_event_id,
      'nexi.xpay.notify',
      v_cod,
      v_cod,
      v_amount
    );
  ELSIF v_order.flow = 'market' THEN$insert$
  );

  EXECUTE v_def;
END;
$patch$;

NOTIFY pgrst, 'reload schema';