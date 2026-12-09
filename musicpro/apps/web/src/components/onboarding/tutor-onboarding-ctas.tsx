import Link from "next/link";

/** Testo obbligatorio per chi vuole diventare associato oltre al ruolo tutore. */
export const ASSOCIATO_UPGRADE_COPY =
  "Per l'accesso completo ai servizi MusicPro, diventa anche tu associato: completa l'anagrafica, firma l'iscrizione e versa la quota associativa.";

export function TutorDashboardCta({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/dashboard"
      className={`btn-brand inline-flex rounded-lg px-5 py-2.5 text-sm font-semibold text-white ${className}`}
    >
      Accedi come tutore
    </Link>
  );
}

export function AssociatoUpgradeNotice({ className = "" }: { className?: string }) {
  return (
    <p className={`text-sm text-neutral-700 ${className}`}>
      Per l&apos;accesso completo ai servizi MusicPro, diventa anche tu
      associato:{" "}
      <Link href="/onboarding/form" className="font-medium text-[var(--brand)] underline">
        completa l&apos;anagrafica
      </Link>
      ,{" "}
      <Link href="/onboarding/modulo" className="font-medium text-[var(--brand)] underline">
        firma l&apos;iscrizione
      </Link>{" "}
      e{" "}
      <Link href="/onboarding/quota" className="font-medium text-[var(--brand)] underline">
        versa la quota associativa
      </Link>
      .
    </p>
  );
}