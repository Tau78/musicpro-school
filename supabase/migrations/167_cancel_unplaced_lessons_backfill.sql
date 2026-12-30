-- Backfill: code da piazzare / da recuperare non esposti al docente; cestina le righe legacy.

UPDATE public.bookings b
SET
  status = 'cancelled',
  cancelled_at = COALESCE(b.cancelled_at, now())
FROM public.lessons l
WHERE l.booking_id = b.id
  AND b.status IS DISTINCT FROM 'cancelled'
  AND l.placement IN ('da_piazzare', 'da_recuperare')
  AND l.cancelled_at IS NULL;

UPDATE public.lessons
SET
  cancelled_at = COALESCE(cancelled_at, now()),
  booking_id = NULL,
  starts_at = NULL,
  ends_at = NULL,
  room_id = NULL
WHERE placement IN ('da_piazzare', 'da_recuperare')
  AND cancelled_at IS NULL;