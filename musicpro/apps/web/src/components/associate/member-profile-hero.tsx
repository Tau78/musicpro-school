import { memberInitials } from "@/lib/ui/associate-theme";

type MemberProfileHeroProps = {
  firstName: string;
  lastName: string;
  memberNumber: number | string | null;
  quotaPaid?: boolean | null;
  fiscalYear?: number | null;
};

/** Fascia identità compatta in cima a «La mia scheda». */
export function MemberProfileHero({
  firstName,
  lastName,
  memberNumber,
  quotaPaid,
  fiscalYear,
}: MemberProfileHeroProps) {
  const fullName = `${firstName} ${lastName}`.trim();

  return (
    <div className="glass-card flex min-w-0 max-w-full items-center gap-3 p-4 sm:gap-4 sm:p-5">
      <div
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--brand)]/10 text-base font-semibold text-[var(--brand)] sm:h-16 sm:w-16 sm:text-lg"
        aria-hidden
      >
        {memberInitials(firstName, lastName)}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-xl font-semibold text-[var(--brand)] sm:text-2xl">
          {fullName}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {memberNumber ? (
            <span className="rounded-full bg-[var(--brand-accent)]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand)] sm:text-xs">
              N. {memberNumber}
            </span>
          ) : null}
          {quotaPaid != null && fiscalYear != null ? (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium sm:text-xs ${
                quotaPaid
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-amber-100 text-amber-900"
              }`}
            >
              {quotaPaid ? `Quota ${fiscalYear} ok` : `Quota ${fiscalYear} da versare`}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}