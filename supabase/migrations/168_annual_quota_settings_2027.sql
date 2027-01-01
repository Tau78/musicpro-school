-- Quota associativa 2027 (anno solare / fiscal_year Europe-Rome)
INSERT INTO public.annual_quota_settings (fiscal_year, amount_eur)
VALUES (2027, 15.00)
ON CONFLICT (fiscal_year) DO UPDATE
SET amount_eur = EXCLUDED.amount_eur;