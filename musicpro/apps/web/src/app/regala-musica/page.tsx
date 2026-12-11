import Link from "next/link";
import { notFound } from "next/navigation";

import { BrandLogo } from "@/components/brand/brand-logo";
import { GiftWizard } from "@/components/regala-musica/gift-wizard";
import { getGiftCampaignCopy } from "@/lib/regalo-musica/campaign-copy";
import { isGiftMusicCampaignEnabled } from "@/lib/regalo-musica/config";

const META_DESCRIPTION =
  "Regala ore di lezione in scuola: buono personalizzato, quota associativa e pacchetti da 4 ore.";

export function generateMetadata() {
  const copy = getGiftCampaignCopy();
  return {
    title: copy.metaTitle,
    description: META_DESCRIPTION,
  };
}

export default function RegalaMusicaPage() {
  if (!isGiftMusicCampaignEnabled()) {
    notFound();
  }

  const copy = getGiftCampaignCopy();

  return (
    <main className="min-h-screen bg-gradient-to-b from-red-50/80 to-white">
      <header className="border-b border-red-100/80 bg-white/90">
        <div className="mx-auto flex max-w-5xl min-w-0 items-center justify-between gap-2 px-4 py-4 sm:px-6">
          <BrandLogo size="sm" />
          <Link
            href="/login"
            className="text-sm font-medium text-[var(--brand)] underline-offset-2 hover:underline"
          >
            Area associati
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-5xl min-w-0 px-4 py-8 sm:px-6 sm:py-12">
        <div className="mx-auto max-w-lg min-w-0 text-center">
          <p className="text-sm font-semibold uppercase tracking-wide text-[#9d0400]">
            {copy.eyebrow}
          </p>
          <h1 className="mt-2 text-2xl font-bold text-[var(--brand)] sm:text-3xl">
            {copy.headline}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-neutral-700 sm:text-base">
            Regala ore di lezione MusicPro con un buono personalizzato: per chi è
            già in scuola o per chi non si è ancora iscritto.
          </p>
        </div>

        <section className="mx-auto mt-8 max-w-lg min-w-0 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm sm:p-6">
          <GiftWizard />
        </section>
      </div>
    </main>
  );
}