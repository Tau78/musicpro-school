-- Listino shop: crediti interi e sconto mostrato arrotondato (5 / 10 / 15 / 20 %).
-- Nuove installazioni: 129 inserisce i decimali, questa migration li allinea.

UPDATE public.credit_packages
SET
  credits = 84,
  description = 'Paghi 80 € e ricevi 84 crediti. Sconto 5%.'
WHERE name = 'Pacchetto 80 €'
  AND price_eur = 80;

UPDATE public.credit_packages
SET
  credits = 167,
  description = 'Paghi 150 € e ricevi 167 crediti. Sconto 10%.'
WHERE name = 'Pacchetto 150 €'
  AND price_eur = 150;

UPDATE public.credit_packages
SET
  credits = 294,
  description = 'Paghi 250 € e ricevi 294 crediti. Sconto 15%.'
WHERE name = 'Pacchetto 250 €'
  AND price_eur = 250;

UPDATE public.credit_packages
SET
  credits = 438,
  description = 'Paghi 350 € e ricevi 438 crediti. Sconto 20%.'
WHERE name = 'Pacchetto 350 €'
  AND price_eur = 350;