-- Campagna «Regala musica»: ordini regalo + flow Nexi music_gift

CREATE TABLE public.music_gift_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_code text NOT NULL,
  status text NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'paid', 'cancelled')),
  buyer_first_name text NOT NULL,
  buyer_last_name text NOT NULL,
  buyer_email text NOT NULL,
  buyer_phone text NOT NULL,
  recipient_first_name text NOT NULL,
  recipient_last_name text NOT NULL,
  recipient_email text NOT NULL,
  recipient_phone text NOT NULL,
  beneficiary_member_id uuid NOT NULL REFERENCES public.members (id) ON DELETE RESTRICT,
  pack_count integer NOT NULL CHECK (pack_count >= 1 AND pack_count <= 10),
  lesson_count integer NOT NULL CHECK (lesson_count >= 4),
  instrument_slug text NOT NULL,
  instrument_label text NOT NULL,
  personal_message text,
  delivery_mode text NOT NULL CHECK (delivery_mode IN ('email', 'pickup')),
  fiscal_year integer NOT NULL,
  quota_centesimi integer NOT NULL CHECK (quota_centesimi > 0),
  packs_centesimi integer NOT NULL CHECK (packs_centesimi > 0),
  total_centesimi integer NOT NULL CHECK (total_centesimi > 0),
  pending_pack_count integer NOT NULL CHECK (pending_pack_count >= 1),
  nexi_cod_trans text,
  paid_at timestamptz,
  emails_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT music_gift_orders_voucher_code_unique UNIQUE (voucher_code)
);

CREATE INDEX music_gift_orders_beneficiary_idx
  ON public.music_gift_orders (beneficiary_member_id);

CREATE INDEX music_gift_orders_status_idx
  ON public.music_gift_orders (status, created_at DESC);

ALTER TABLE public.music_gift_orders ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- nexi_payment_orders — flow music_gift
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
    'market',
    'music_gift'
  ));

-- ---------------------------------------------------------------------------
-- apply_music_gift_payment
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.apply_music_gift_payment(
  p_gift_order_id uuid,
  p_amount_cents integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.music_gift_orders%ROWTYPE;
  v_paid_date date;
BEGIN
  IF p_gift_order_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'ID ordine regalo mancante.');
  END IF;

  SELECT * INTO v_order
  FROM public.music_gift_orders
  WHERE id = p_gift_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Ordine regalo non trovato.');
  END IF;

  IF v_order.status = 'paid' THEN
    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'music_gift_order_id', v_order.id,
      'member_id', v_order.beneficiary_member_id
    );
  END IF;

  IF p_amount_cents IS NOT NULL AND p_amount_cents <> v_order.total_centesimi THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Importo pagamento non corrisponde all''ordine regalo.'
    );
  END IF;

  UPDATE public.music_gift_orders
  SET
    status = 'paid',
    paid_at = coalesce(paid_at, now()),
    updated_at = now()
  WHERE id = v_order.id;

  v_paid_date := (timezone('Europe/Rome', now()))::date;

  INSERT INTO public.member_annual_quotas (
    member_id,
    fiscal_year,
    paid_at,
    amount_paid_eur,
    amount_due_eur,
    notes
  )
  VALUES (
    v_order.beneficiary_member_id,
    v_order.fiscal_year,
    v_paid_date,
    (v_order.quota_centesimi::numeric / 100),
    (v_order.quota_centesimi::numeric / 100),
    'regalo musica — pagamento Nexi'
  )
  ON CONFLICT (member_id, fiscal_year) DO UPDATE SET
    paid_at = EXCLUDED.paid_at,
    amount_paid_eur = EXCLUDED.amount_paid_eur,
    amount_due_eur = coalesce(public.member_annual_quotas.amount_due_eur, EXCLUDED.amount_due_eur),
    notes = coalesce(public.member_annual_quotas.notes, '') || ' · regalo musica',
    updated_at = now();

  RETURN jsonb_build_object(
    'success', true,
    'duplicate', false,
    'music_gift_order_id', v_order.id,
    'member_id', v_order.beneficiary_member_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_music_gift_payment(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.apply_music_gift_payment(uuid, integer) TO service_role;

-- ---------------------------------------------------------------------------
-- Patch apply_nexi_payment: branch music_gift
-- ---------------------------------------------------------------------------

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

  IF v_def LIKE '%music_gift%' THEN
    RAISE NOTICE 'apply_nexi_payment: branch music_gift già presente — skip';
    RETURN;
  END IF;

  IF v_def NOT LIKE '%ELSIF v_order.flow = ''market''%' THEN
    RAISE EXCEPTION 'apply_nexi_payment: anchor market non trovato';
  END IF;

  v_def := replace(
    v_def,
    $anchor$  ELSIF v_order.flow = 'market' THEN$anchor$,
    $insert$  ELSIF v_order.flow = 'music_gift' THEN
    BEGIN
      v_inner := public.apply_music_gift_payment(
        nullif(trim(coalesce(v_order.metadata->>'music_gift_order_id', '')), '')::uuid,
        v_amount
      );
    EXCEPTION
      WHEN invalid_text_representation THEN
        v_inner := jsonb_build_object('success', false, 'message', 'music_gift_order_id non valido.');
    END;
  ELSIF v_order.flow = 'market' THEN$insert$
  );

  EXECUTE v_def;
END;
$patch$;

NOTIFY pgrst, 'reload schema';