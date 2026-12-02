import type { Metadata } from "next";
import Link from "next/link";

import { SCHOOL_SITE_URL } from "@musicpro/shared";

import { BrandLogo } from "@/components/brand/brand-logo";
import { AppStoreBadges } from "@/components/marketing/app-store-badges";

export const metadata: Metadata = {
  title: "Scarica l'app — MusicPro School",
  description:
    "App MusicPro School per associati e docenti: lezioni, presenze, area riservata e prenotazione sale. Scarica su App Store e Google Play.",
  openGraph: {
    title: "Scarica MusicPro School",
    description:
      "Lezioni, presenze e sale prove dal telefono. App per associati e docenti MusicPro.",
    url: "https://school.musicproeventi.it/app",
    type: "website",
  },
};

export default function SchoolAppLandingPage() {
  return (
    <main className="min-w-0 max-w-full overflow-x-clip bg-gradient-to-b from-[var(--brand)]/8 to-[var(--background)] px-4 py-10 sm:px-6">
      <div className="mx-auto flex min-w-0 max-w-lg flex-col items-center gap-6 text-center">
        <BrandLogo href="/app" size="lg" />

        <div className="min-w-0 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
            Associati e docenti
          </p>
          <h1 className="text-2xl font-semibold text-[var(--brand)] sm:text-3xl">
            MusicPro School sul telefono
          </h1>
          <p className="text-sm leading-relaxed text-neutral-600 sm:text-base">
            Calendario lezioni, area riservata, presenze e prenotazione sale
            prove. Stesso account che usi su{" "}
            <span className="font-medium text-neutral-800">
              school.musicproeventi.it
            </span>
            .
          </p>
        </div>

        <AppStoreBadges className="w-full" />

        <p className="text-xs text-neutral-500">
          Sul browser funziona uguale: dopo il download accedi con la tua email
          MusicPro.
        </p>

        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-center gap-2">
          <Link
            href="/login"
            className="btn-brand rounded-lg px-4 py-2 text-sm font-semibold text-white"
          >
            Accedi sul web
          </Link>
          <Link
            href="https://iscrizione.musicproeventi.it"
            className="rounded-lg border border-[var(--brand)] px-4 py-2 text-sm font-semibold text-[var(--brand)]"
          >
            Iscriviti alla scuola
          </Link>
        </div>

        <Link
          href={SCHOOL_SITE_URL}
          className="text-xs font-medium text-neutral-500 underline-offset-2 hover:text-[var(--brand)] hover:underline"
        >
          Torna a musicproeventi.it
        </Link>
      </div>
    </main>
  );
}