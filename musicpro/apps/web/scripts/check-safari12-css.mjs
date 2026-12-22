#!/usr/bin/env node
/**
 * Dopo next build: il CSS pubblicato non deve contenere costrutti che Safari 12 scarta.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const cssDir = path.join(webDir, ".next/static/css");

if (!fs.existsSync(cssDir)) {
  console.error("check-safari12-css: manca", cssDir);
  process.exit(1);
}

const files = fs.readdirSync(cssDir).filter((name) => name.endsWith(".css"));
if (!files.length) {
  console.error("check-safari12-css: nessun CSS in", cssDir);
  process.exit(1);
}

const banned = [
  ["@layer", /@layer\b/],
  ["oklch(", /oklch\(/i],
  ["oklab(", /oklab\(/i],
  ["lab(", /(?<![\w-])lab\(/i],
  ["display-p3", /display-p3/i],
  [":where(", /:where\(/],
];

/** Tailwind mette `color-mix(in oklab, …)` solo dentro @supports che Safari 12 non applica. */
function stripColorMixSupports(css) {
  let out = "";
  let i = 0;
  const marker = "@supports (color:color-mix";
  while (i < css.length) {
    const start = css.indexOf(marker, i);
    if (start === -1) {
      out += css.slice(i);
      break;
    }
    out += css.slice(i, start);
    const open = css.indexOf("{", start);
    if (open === -1) {
      out += css.slice(start);
      break;
    }
    let depth = 0;
    let end = open;
    for (; end < css.length; end += 1) {
      if (css[end] === "{") depth += 1;
      else if (css[end] === "}") {
        depth -= 1;
        if (depth === 0) {
          end += 1;
          break;
        }
      }
    }
    i = end;
  }
  return out;
}

let failed = false;
for (const file of files) {
  const css = fs.readFileSync(path.join(cssDir, file), "utf8");
  for (const [label, re] of banned) {
    if (re.test(css)) {
      console.error(`check-safari12-css: ${file} contiene ancora ${label}`);
      failed = true;
    }
  }
  const outside = stripColorMixSupports(css);
  if (/oklab|oklch|(?<![\w-])lab\(|\sin\s+(oklab|oklch)\b/i.test(outside)) {
    console.error(`check-safari12-css: ${file} ha oklab/oklch/lab fuori da @supports color-mix`);
    failed = true;
  }
  if (!css.includes("overflow-x:hidden") && !css.includes("overflow-x: hidden")) {
    console.error(`check-safari12-css: ${file} senza fallback overflow-x:hidden`);
    failed = true;
  }
  const insetRule = css.match(/\.inset-0\{[^}]+\}/);
  if (insetRule && !/\btop:/.test(insetRule[0])) {
    console.error(`check-safari12-css: ${file} senza fallback top/right/bottom/left per inset-0`);
    failed = true;
  }
}

if (failed) process.exit(1);
console.log(`check-safari12-css: ok (${files.length} file)`);
