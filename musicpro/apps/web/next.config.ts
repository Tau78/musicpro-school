import type { NextConfig } from "next";
import { loadEnvConfig } from "@next/env";
import { execSync } from "node:child_process";
import path from "path";
import { fileURLToPath } from "url";

import pkg from "./package.json";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const monorepoRoot = path.join(__dirname, "../..");
const workspaceRoot = path.join(monorepoRoot, "..");
loadEnvConfig(monorepoRoot);
loadEnvConfig(__dirname);

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const appBuildTime = new Date().toISOString();

function resolveAppBuildId(): string {
  const vercelSha = process.env.VERCEL_GIT_COMMIT_SHA;
  if (vercelSha) return vercelSha.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", {
      cwd: monorepoRoot,
      encoding: "utf8",
    }).trim();
  } catch {
    return "dev";
  }
}

const nextConfig: NextConfig = {
  env: {
    ...(supabaseUrl ? { NEXT_PUBLIC_SUPABASE_URL: supabaseUrl } : {}),
    ...(supabaseAnonKey ? { NEXT_PUBLIC_SUPABASE_ANON_KEY: supabaseAnonKey } : {}),
    NEXT_PUBLIC_APP_VERSION: pkg.version,
    NEXT_PUBLIC_APP_BUILD_ID: resolveAppBuildId(),
    NEXT_PUBLIC_APP_BUILD_TIME: appBuildTime,
    NEXT_PUBLIC_APP_ENV:
      process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
  },
  transpilePackages: [
    "@musicpro/database",
    "@musicpro/shared",
    "@supabase/ssr",
    "@supabase/supabase-js",
    "@supabase/auth-js",
    "@supabase/realtime-js",
    "@supabase/postgrest-js",
    "@supabase/storage-js",
    "@supabase/functions-js",
    "@supabase/phoenix",
    "cookie",
    "iceberg-js",
  ],
  outputFileTracingRoot: workspaceRoot,
  outputFileTracingIncludes: {
    "/*": [
      "musicpro/node_modules/next/dist/compiled/**/*",
      "musicpro/node_modules/next/dist/server/**/*",
    ],
    "/api/**/*": [
      "musicpro/node_modules/next/dist/compiled/**/*",
      "musicpro/node_modules/next/dist/server/**/*",
      "musicpro/apps/web/src/lib/reimbursements/assets/**/*",
      // Copia sotto rootDirectory Vercel (apps/web) — obbligatoria per anteprima Sharp
      "musicpro/apps/web/assets/regalo-natale/**/*",
      // Fallback repo root (script / tracing ampio)
      "assets/regalo-natale/templates/**/*",
      "assets/regalo-natale/voucher-layout.json",
      "assets/regalo-natale/fonts/**/*",
    ],
  },
  serverExternalPackages: ["nodemailer", "sharp", "@resvg/resvg-js"],
  async rewrites() {
    // /app è la landing statica (Safari 12 / iOS 12.5.8). Non aggiungere page.tsx su /app: vincerebbe sul rewrite.
    return [{ source: "/app", destination: "/musicproschoolapp.html" }];
  },
  // Evita HTML “stale” che punta a CSS/_next già purgati dopo un deploy.
  async headers() {
    // Ordine conta: la prima regola che matcha vince.
    return [
      {
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "private, no-cache, no-store, max-age=0, must-revalidate",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
