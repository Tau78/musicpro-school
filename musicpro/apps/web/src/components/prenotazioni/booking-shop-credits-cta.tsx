import Link from "next/link";

/** CTA shop crediti sotto il passo scelta sala (prenotazioni). */
export function BookingShopCreditsCta() {
  return (
    <div className="mt-4 rounded-xl border border-amber-200/90 bg-gradient-to-b from-amber-50 to-white px-3 py-3 text-center sm:px-4">
      <p className="text-sm font-semibold leading-snug text-amber-950">
        💰 VUOI RISPARMIARE? 💰
      </p>
      <Link
        href="/dashboard/shop"
        className="btn-brand mt-2 inline-flex max-w-full items-center justify-center rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90"
      >
        Compra crediti scontati nello Shop
      </Link>
    </div>
  );
}