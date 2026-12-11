-- Regalo musica: tre modalità consegna + riferimenti ricevute fiscali

ALTER TABLE public.music_gift_orders
  DROP CONSTRAINT IF EXISTS music_gift_orders_delivery_mode_check;

UPDATE public.music_gift_orders
SET delivery_mode = 'musicpro_print'
WHERE delivery_mode = 'pickup';

UPDATE public.music_gift_orders
SET delivery_mode = 'buyer_print'
WHERE delivery_mode = 'email';

ALTER TABLE public.music_gift_orders
  ADD CONSTRAINT music_gift_orders_delivery_mode_check
  CHECK (
    delivery_mode IN ('musicpro_print', 'buyer_print', 'email_recipient')
  );

ALTER TABLE public.music_gift_orders
  ADD COLUMN IF NOT EXISTS quota_fiscal_receipt_id uuid
    REFERENCES public.fiscal_receipts (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS pack_fiscal_receipt_id uuid
    REFERENCES public.fiscal_receipts (id) ON DELETE SET NULL;

NOTIFY pgrst, 'reload schema';