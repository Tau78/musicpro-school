-- Testi sotto il picker sale (associati).
UPDATE public.rooms
SET description = 'La nostra sala più intima, completamente attrezzata.'
WHERE slug = 'sala-1'
   OR lower(name) LIKE '%rossa%';

UPDATE public.rooms
SET description = 'La nostra ultima creazione, completa e di un bel verde rilassante.'
WHERE slug = 'sala-2'
   OR lower(name) LIKE '%verde%';

UPDATE public.rooms
SET description = 'La nostra sala più grande, completa e spaziosa.'
WHERE slug = 'sala-3'
   OR lower(name) LIKE '%arancio%';