import fs from "node:fs";
import path from "node:path";

import Link from "next/link";
import { notFound } from "next/navigation";

import { BrandLogo } from "@/components/brand/brand-logo";
import { GiftWizard } from "@/components/regala-musica/gift-wizard";
import { getGiftCampaignCopy } from "@/lib/regalo-musica/campaign-copy";
import { isGiftMusicCampaignEnabled } from "@/lib/regalo-musica/config";

const META_DESCRIPTION =
  "Regala ore di lezione in scuola: buono personalizzato, quota associativa e pacchetti da 4 ore.";

const HERO_GIFT_SRC = "/images/regala-musica/hero-gift-3d.png";
const VOUCHER_TEMPLATE_SRC = "/images/regala-musica/buono-template-email.jpg";

function hasPublicHeroGift(): boolean {
  const filePath = path.join(
    process.cwd(),
    "public/images/regala-musica/hero-gift-3d.png",
  );
  return fs.existsSync(filePath);
}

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
  const showHeroGift = hasPublicHeroGift();

  return (
    <main className="min-h-screen bg-gradient-to-b from-red-50/70 to-white bg-[radial-gradient(ellipse_at_top,_rgba(201,162,39,0.12),_rgba(157,4,0,0.05)_45%,_transparent_75%)]">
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
          <p className="inline-block rounded-full border border-red-200 bg-white px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-[#9d0400] shadow-xs">
            {copy.eyebrow}
          </p>
          <h1 className="mt-3 text-2xl font-bold text-[var(--brand)] sm:text-3xl">
            {copy.headline}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-neutral-700 sm:text-base">
            Regala ore di lezione MusicPro con un buono personalizzato: per chi è
            già in scuola o per chi non si è ancora iscritto.
          </p>

          {showHeroGift ? (
            <img
              src={HERO_GIFT_SRC}
              alt=""
              className="mx-auto mt-6 h-auto w-40 mix-blend-multiply sm:w-52"
            />
          ) : (
            <div className="mx-auto mt-6 w-40 -rotate-1 rounded-xl border border-[#c9a227]/60 bg-gradient-to-b from-[#1e3a5f] to-[#152a45] p-1.5 shadow-lg sm:w-52">
              <img
                src={VOUCHER_TEMPLATE_SRC}
                alt="Anteprima buono regalo MusicPro"
                className="h-auto w-full rounded-lg"
              />
            </div>
          )}
        </div>

        <section className="mx-auto mt-8 max-w-lg min-w-0">
          <GiftWizard />
        </section>
      </div>
    </main>
  );
}
