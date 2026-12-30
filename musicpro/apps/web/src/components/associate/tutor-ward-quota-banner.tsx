import Link from "next/link";

import type { TutorWardSummary } from "@musicpro/database";

type TutorWardQuotaBannerProps = {
  tutorFirstName: string;
  fiscalYear: number;
  wards: Pick<TutorWardSummary, "firstName" | "lastName">[];
  /** Dove versare (rette con Nexi per tutorato iscritto a corso). */
  href: string;
};

function wardLabel(ward: Pick<TutorWardSummary, "firstName" | "lastName">): string {
  return `${ward.firstName} ${ward.lastName}`.trim();
}

export function TutorWardQuotaBanner({
  tutorFirstName,
  fiscalYear,
  wards,
  href,
}: TutorWardQuotaBannerProps) {
  if (wards.length === 0) return null;

  const name = tutorFirstName.trim();
  const lead =
    wards.length === 1 ? (
      <>
        {name ? `Ciao ${name}, ` : "Ciao, "}
        serve il versamento della quota associativa{" "}
        <strong>{fiscalYear}</strong> per{" "}
        <strong>{wardLabel(wards[0]!)}</strong>.
      </>
    ) : (
      <>
        {name ? `Ciao ${name}, ` : "Ciao, "}
        ci sono quote associative <strong>{fiscalYear}</strong> da versare per i
        tutorati:
      </>
    );

  return (
    <div
      role="status"
      className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{lead}</p>
          {wards.length > 1 ? (
            <ul className="mt-1.5 list-inside list-disc text-xs font-normal text-amber-900/95">
              {wards.map((ward) => (
                <li key={`${ward.firstName}-${ward.lastName}`}>
                  {wardLabel(ward)}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-1.5 text-xs font-normal text-amber-900/90">
            È urgente: senza quota non si possono usare i servizi dell&apos;anno in
            corso.
          </p>
        </div>
        <Link
          href={href}
          className="shrink-0 rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand)]/90"
        >
          Vai a versare
        </Link>
      </div>
    </div>
  );
}