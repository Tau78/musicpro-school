-- Regalo musica: quota_centesimi può essere 0 se il beneficiario ha già versato
-- la quota dell'anno campagna; apply_music_gift_payment non riscrive paid_at.

ALTER TABLE public.music_gift_orders
  DROP CONSTRAINT IF EXISTS music_gift_orders_quota_centesimi_check;

ALTER TABLE public.music_gift_orders
  ADD CONSTRAINT music_gift_orders_quota_centesimi_check
  CHECK (quota_centesimi >= 0);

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
  v_already_paid boolean;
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

  -- Solo se l'ordine include la quota e il beneficiario non l'ha già pagata.
  IF coalesce(v_order.quota_centesimi, 0) > 0 THEN
    v_already_paid := public.member_quota_ok(
      v_order.beneficiary_member_id,
      v_order.fiscal_year
    );

    IF NOT v_already_paid THEN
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
        paid_at = coalesce(public.member_annual_quotas.paid_at, EXCLUDED.paid_at),
        amount_paid_eur = coalesce(
          public.member_annual_quotas.amount_paid_eur,
          EXCLUDED.amount_paid_eur
        ),
        amount_due_eur = coalesce(
          public.member_annual_quotas.amount_due_eur,
          EXCLUDED.amount_due_eur
        ),
        notes = CASE
          WHEN public.member_annual_quotas.paid_at IS NOT NULL THEN
            public.member_annual_quotas.notes
          ELSE
            coalesce(public.member_annual_quotas.notes, '') || ' · regalo musica'
        END,
        updated_at = now()
      WHERE public.member_annual_quotas.paid_at IS NULL;
    END IF;
  END IF;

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
