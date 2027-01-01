-- Dopo 168: non sovrascrivere importo 2027 se lo staff lo ha già modificato.
INSERT INTO public.annual_quota_settings (fiscal_year, amount_eur)
VALUES (2027, 15.00)
ON CONFLICT (fiscal_year) DO NOTHING;