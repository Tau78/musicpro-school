import Link from "next/link";
import type { ReactNode } from "react";

import {
  SCHOOL_APP_STORE_URL,
  SCHOOL_PLAY_STORE_URL,
} from "@musicpro/shared";

type AppStoreBadgesProps = {
  layout?: "column" | "row";
  className?: string;
};

function badgeShell(className: string, children: ReactNode) {
  return (
    <span
      className={`inline-flex min-w-0 max-w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-neutral-900 px-4 py-3 text-white shadow-sm transition hover:bg-neutral-800 ${className}`}
    >
      {children}
    </span>
  );
}

export function AppStoreBadges({
  layout = "column",
  className = "",
}: AppStoreBadgesProps) {
  const stack =
    layout === "row"
      ? "flex min-w-0 max-w-full flex-wrap justify-center gap-3"
      : "flex min-w-0 max-w-full flex-col gap-3 sm:mx-auto sm:max-w-xs";

  return (
    <div className={`${stack} ${className}`}>
      <Link
        href={SCHOOL_APP_STORE_URL}
        className="min-w-0 max-w-full"
        rel="noopener noreferrer"
        target="_blank"
      >
        {badgeShell("w-full", (
          <>
            <AppleIcon />
            <span className="min-w-0 text-left leading-tight">
              <span className="block text-[10px] uppercase tracking-wide text-neutral-300">
                Scarica su
              </span>
              <span className="block text-base font-semibold">App Store</span>
            </span>
          </>
        ))}
      </Link>
      <Link
        href={SCHOOL_PLAY_STORE_URL}
        className="min-w-0 max-w-full"
        rel="noopener noreferrer"
        target="_blank"
      >
        {badgeShell("w-full", (
          <>
            <PlayIcon />
            <span className="min-w-0 text-left leading-tight">
              <span className="block text-[10px] uppercase tracking-wide text-neutral-300">
                Disponibile su
              </span>
              <span className="block text-base font-semibold">Google Play</span>
            </span>
          </>
        ))}
      </Link>
    </div>
  );
}

function AppleIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      aria-hidden
      className="shrink-0 fill-current"
    >
      <path d="M16.365 1.43c.06 1.262-.403 2.43-1.18 3.312-.84.96-2.223 1.706-3.565 1.608-.138-1.21.445-2.396 1.184-3.19.848-.905 2.316-1.555 3.561-1.73zM20.89 17.22c-.697 1.007-1.03 1.437-1.929 2.307-1.25 1.195-3.015 2.688-5.2 2.688-1.953 0-2.43-1.256-4.505-1.243-2.075.013-2.507 1.256-4.464 1.243-2.183 0-3.845-1.337-5.095-2.532-3.471-3.63-3.83-9.936-1.683-14.75 1.07-2.248 2.977-3.653 5.05-3.653 1.879 0 3.06 1.256 4.614 1.256 1.52 0 2.455-1.256 4.622-1.256 1.823 0 3.445 1.117 4.5 2.83-3.965 2.156-3.313 7.765.65 9.195z" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      aria-hidden
      className="shrink-0"
    >
      <path
        fill="#34A853"
        d="M3.6 2.4l12.2 7.1c.9.5.9 1.6 0 2.1L3.6 18.7c-1 .6-2.2-.1-2.2-1.3V3.7c0-1.2 1.2-1.9 2.2-1.3z"
      />
      <path
        fill="#FBBC04"
        d="M20.5 12l-4.7 2.7v-5.4L20.5 12z"
        opacity="0"
      />
      <path fill="#4285F4" d="M15.8 9.3l4.7 2.7-4.7 2.7V9.3z" />
      <path fill="#EA4335" d="M15.8 14.7l-4.7 2.7 4.7-8.1v5.4z" opacity="0.85" />
    </svg>
  );
}