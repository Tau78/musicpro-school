-- Le email di annullo per mancanza di pagamento partono solo per cancellazioni
-- successive a questa migration. Niente invio retroattivo sulle 48 ore precedenti.

INSERT INTO public.app_settings (key, value, description)
VALUES (
  'booking_unpaid_cancel_email_since',
  to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'Da questo istante il job pending-payment-reminder può inviare l''email di annullo per mancanza di pagamento.'
)
ON CONFLICT (key) DO NOTHING;
