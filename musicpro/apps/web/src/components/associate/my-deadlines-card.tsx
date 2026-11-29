import Link from "next/link";

import { formatEuro } from "@musicpro/database";

export type DeadlinePreview = {
  id: string;
  title: string;
  dueOnLabel: string;
  overdue: boolean;
  remainingEur: number;
  studentSuffix?: string;
};

function formatShortDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

export function deadlinePreviewFromFee(fee: {
  id: string;
  kind: "pack" | "quota";
  courseName: string;
  dueOn: string;
  remainingEur: number;
  studentLabel?: string;
}, today: string, showStudent: boolean): DeadlinePreview {
  const title =
    fee.kind === "quota" ? "Quota associativa" : fee.courseName || "Pacchetto lezioni";
  return {
    id: fee.id,
    title,
    dueOnLabel: formatShortDate(fee.dueOn),
    overdue: fee.dueOn < today,
    remainingEur: fee.remainingEur,
    studentSuffix:
      showStudent && fee.studentLabel ? fee.studentLabel : undefined,
  };
}

type MyDeadlinesCardProps = {
  deadlines: DeadlinePreview[];
  totalOpenEur: number;
};

export function MyDeadlinesCard({ deadlines, totalOpenEur }: MyDeadlinesCardProps) {
  if (deadlines.length === 0) return null;

  const overdueCount = deadlines.filter((d) => d.overdue).length;

  return (
    <section className="glass-card overflow-hidden p-0">
      <div className="border-b border-white/60 bg-gradient-to-br from-red-600/[0.07] to-transparent px-5 py-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-red-800">
          Le mie scadenze
        </p>
        <p className="mt-0.5 text-sm text-neutral-700">
          {deadlines.length === 1
            ? "1 importo da saldare"
            : `${deadlines.length} importi da saldare`}
          {overdueCount > 0
            ? ` · ${overdueCount} scadut${overdueCount === 1 ? "a" : "e"}`
            : ""}
        </p>
      </div>
      <ul className="divide-y divide-neutral-200/80">
        {deadlines.slice(0, 3).map((item) => (
          <li key={item.id}>
            <Link
              href={`/dashboard/rette/${item.id}`}
              className="flex min-w-0 items-center gap-3 px-5 py-3.5 transition hover:bg-black/[0.02]"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[var(--brand)]">
                  {item.title}
                  {item.studentSuffix ? (
                    <span className="font-normal text-neutral-600">
                      {" "}
                      · {item.studentSuffix}
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-xs text-neutral-600">
                  Scadenza{" "}
                  <span className={item.overdue ? "font-medium text-red-700" : ""}>
                    {item.dueOnLabel}
                    {item.overdue ? " · scaduta" : ""}
                  </span>
                </p>
              </div>
              <p className="shrink-0 text-sm font-semibold tabular-nums text-neutral-900">
                {formatEuro(item.remainingEur)}
              </p>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200/80 bg-neutral-50/50 px-5 py-3">
        <p className="text-xs text-neutral-600">
          Totale da saldare{" "}
          <span className="font-semibold text-neutral-900 tabular-nums">
            {formatEuro(totalOpenEur)}
          </span>
        </p>
        <Link
          href="/dashboard/rette"
          className="text-sm font-medium text-[var(--brand)] hover:underline"
        >
          Vedi tutte →
        </Link>
      </div>
    </section>
  );
}