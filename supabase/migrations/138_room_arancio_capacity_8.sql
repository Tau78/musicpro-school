-- Sala Arancio (sala-3): capacità associati 2/8 persone (prima seed 2).
UPDATE public.rooms
SET capacity = 8
WHERE slug = 'sala-3'
   OR lower(name) LIKE '%arancio%';