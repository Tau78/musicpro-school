-- Regalo musica: email programmata al beneficiario + tracciamento invii

ALTER TABLE public.music_gift_orders
  ADD COLUMN IF NOT EXISTS beneficiary_notify_scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS beneficiary_notify_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS beneficiary_notify_error text,
  ADD COLUMN IF NOT EXISTS buyer_email_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS staff_email_sent_at timestamptz;

CREATE INDEX IF NOT EXISTS music_gift_orders_beneficiary_notify_idx
  ON public.music_gift_orders (status, beneficiary_notify_scheduled_at)
  WHERE beneficiary_notify_sent_at IS NULL;

NOTIFY pgrst, 'reload schema';