#!/usr/bin/env node
/**
 * Blocca import/export TypeScript con estensione .ts/.tsx sotto musicpro/.
 * Next.js (Vercel) typechecka senza allowImportingTsExtensions e il build fallisce.
 * Deno in supabase/functions/ richiede .ts: fuori scope.
 *
 * Uso: node scripts/check-no-ts-import-extensions.mjs
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(SCRIPT_DIR, "..", "..", "..", "..");
const SCAN_ROOTS = [
  join(REPO_ROOT, "musicpro", "apps", "web"),
  join(REPO_ROOT, "musicpro", "apps", "mobile"),
  join(REPO_ROOT, "musicpro", "packages"),
];

const SKIP_DIRS = new Set([
  "node_modules",
  ".next",
  "dist",
  "dist-ios",
  "coverage",
  "ios",
  "android",
  "DerivedData",
  "Pods",
  ".expo",
]);
const IMPORT_RE =
  /(?:from|import)\s*\(?\s*['"]([^'"]+\.tsx?)['"]/g;

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

const hits = [];
for (const root of SCAN_ROOTS) {
  for (const file of walk(root)) {
    const source = readFileSync(file, "utf8");
    IMPORT_RE.lastIndex = 0;
    let match;
    while ((match = IMPORT_RE.exec(source))) {
      const spec = match[1];
      if (spec.startsWith("node:")) continue;
      hits.push({ file: relative(REPO_ROOT, file), spec });
    }
  }
}

if (hits.length > 0) {
  console.error(
    "Import con estensione .ts/.tsx vietati in musicpro/ (rompono next build su Vercel):\n",
  );
  for (const hit of hits) {
    console.error(`  ${hit.file}: ${hit.spec}`);
  }
  console.error(
    "\nTogli l'estensione (es. from \"./rome-wall-clock\"). Deno in supabase/functions/ resta con .ts.",
  );
  process.exit(1);
}

console.log("check-no-ts-import-extensions: ok");
