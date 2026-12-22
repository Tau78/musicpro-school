#!/usr/bin/env node
/**
 * Dopo next build: i chunk client non devono usare ?. o ?? (Safari 12 non li legge).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const chunksDir = path.join(webDir, ".next/static/chunks");

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, out);
    else if (name.endsWith(".js") && !name.includes("polyfill")) out.push(full);
  }
  return out;
}

if (!fs.existsSync(chunksDir)) {
  console.error("check-safari12-js: manca", chunksDir);
  process.exit(1);
}

const optional = /\?\.[A-Za-z_\[\(]/;
const nullish = /\?\?/;
let failed = false;
for (const file of walk(chunksDir)) {
  const src = fs.readFileSync(file, "utf8");
  if (optional.test(src) || nullish.test(src)) {
    console.error("check-safari12-js:", path.relative(chunksDir, file), "usa ?. o ??");
    failed = true;
  }
}

if (failed) process.exit(1);
console.log("check-safari12-js: ok");
