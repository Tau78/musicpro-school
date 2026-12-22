import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const plugin = require("./postcss-safari12.cjs");

const red50 = plugin.convertColorFn("oklch", "97.1% 0.013 17.38");
assert.match(red50, /^rgb\(/);
const [r, g, b] = red50.match(/\d+/g).map(Number);
assert.ok(r > 240 && g > 220 && b > 220, red50);

const navy = plugin.replaceColors("color:oklab(34.6182% -0.0177443 -0.0713795 / 0.15)");
assert.match(navy, /rgb\(\d+ \d+ \d+ \/ 0\.15\)/);
assert.equal(navy.includes("oklab"), false);

const pair = plugin.replaceColors("--a:oklch(93.6% .032 17.717);--b:oklch(80.8% .114 19.571)");
assert.equal(pair.includes("oklch"), false, pair);
assert.equal(plugin.replaceColors("oklch(93.6% .032 17.717)").includes("oklch"), false);
assert.equal(plugin.replaceColors("oklch(80.8% .114 19.571)").includes("oklch"), false);

assert.equal(
  plugin.unwrapWhere(":where(.space-y-4>:not(:last-child))"),
  ".space-y-4>:not(:last-child)",
);
assert.equal(plugin.unwrapWhere("button,input:where([type=submit])"), "button,input[type=submit]");

console.log("check-safari12-css.test: ok", red50, navy);
