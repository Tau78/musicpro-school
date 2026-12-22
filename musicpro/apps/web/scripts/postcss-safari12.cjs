/**
 * Tailwind v4 emette @layer, oklch/oklab/lab, overflow-x:clip e dvh.
 * Safari 12 (iOS 12.5.8) scarta @layer con tutto il blocco e ignora quei valori.
 * Questo plugin gira dopo @tailwindcss/postcss e rende il CSS leggibile lì.
 */

const COLOR_FN = /\b(oklch|oklab|lab)\(/gi;

function clamp01(n) {
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

function srgbEncode(channel) {
  const c = clamp01(channel);
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
}

function xyzD65ToSrgb(x, y, z) {
  const r = 3.2404542 * x - 1.5371385 * y - 0.4985314 * z;
  const g = -0.969266 * x + 1.8760108 * y + 0.041556 * z;
  const b = 0.0556434 * x - 0.2040259 * y + 1.0572252 * z;
  return [srgbEncode(r), srgbEncode(g), srgbEncode(b)];
}

function oklabToSrgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  const x = 1.2270138511 * l - 0.5577999807 * m + 0.281256149 * s;
  const y = -0.0405801784 * l + 1.1122568696 * m - 0.0716766787 * s;
  const z = -0.0763812845 * l - 0.4214819784 * m + 1.5861632239 * s;
  return xyzD65ToSrgb(x, y, z);
}

function labD50ToSrgb(L, a, b) {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const eps = 216 / 24389;
  const kappa = 24389 / 27;
  const xr = fx ** 3 > eps ? fx ** 3 : (116 * fx - 16) / kappa;
  const yr = L > kappa * eps ? ((L + 16) / 116) ** 3 : L / kappa;
  const zr = fz ** 3 > eps ? fz ** 3 : (116 * fz - 16) / kappa;
  // D50 white
  let x = xr * 0.96422;
  let y = yr * 1;
  let z = zr * 0.82521;
  // Bradford D50 → D65
  const x65 = 0.9555766 * x - 0.0230393 * y + 0.0631636 * z;
  const y65 = -0.0282895 * x + 1.0099416 * y + 0.0210077 * z;
  const z65 = 0.0122982 * x - 0.020483 * y + 1.3299098 * z;
  return xyzD65ToSrgb(x65, y65, z65);
}

function parseNumber(token, percentBase) {
  const raw = token.trim();
  if (!raw || raw === "none") return 0;
  if (raw.endsWith("%")) return (Number(raw.slice(0, -1)) / 100) * percentBase;
  return Number(raw);
}

function splitArgs(body) {
  const parts = [];
  let current = "";
  let depth = 0;
  for (const ch of body) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if ((ch === " " || ch === "/") && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      if (ch === "/") parts.push("/");
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function formatRgb(rgb, alpha) {
  const [r, g, b] = rgb.map((c) => Math.round(clamp01(c) * 255));
  if (alpha == null || alpha >= 0.999) return `rgb(${r} ${g} ${b})`;
  const a = Math.round(clamp01(alpha) * 1000) / 1000;
  return `rgb(${r} ${g} ${b} / ${a})`;
}

function convertColorFn(name, body) {
  const parts = splitArgs(body);
  const slash = parts.indexOf("/");
  const comps = slash === -1 ? parts : parts.slice(0, slash);
  const alphaToken = slash === -1 ? null : parts[slash + 1];
  if (comps.length < 3) return null;
  const alpha = alphaToken == null ? null : parseNumber(alphaToken, 1);
  const kind = name.toLowerCase();
  if (kind === "oklch") {
    const L = parseNumber(comps[0], 1);
    const C = parseNumber(comps[1], 0.4);
    const H = parseNumber(comps[2].replace(/deg$/i, ""), 1);
    const hr = (H * Math.PI) / 180;
    return formatRgb(oklabToSrgb(L, C * Math.cos(hr), C * Math.sin(hr)), alpha);
  }
  if (kind === "oklab") {
    const L = parseNumber(comps[0], 1);
    const a = parseNumber(comps[1], 0.4);
    const b = parseNumber(comps[2], 0.4);
    return formatRgb(oklabToSrgb(L, a, b), alpha);
  }
  if (kind === "lab") {
    const L = parseNumber(comps[0], 100);
    const a = parseNumber(comps[1], 125);
    const b = parseNumber(comps[2], 125);
    return formatRgb(labD50ToSrgb(L, a, b), alpha);
  }
  return null;
}

function replaceColors(value) {
  if (!value) return value;
  COLOR_FN.lastIndex = 0;
  if (!COLOR_FN.test(value)) {
    COLOR_FN.lastIndex = 0;
    return value;
  }
  COLOR_FN.lastIndex = 0;
  let out = "";
  let i = 0;
  while (i < value.length) {
    COLOR_FN.lastIndex = i;
    const match = COLOR_FN.exec(value);
    if (!match) {
      out += value.slice(i);
      break;
    }
    out += value.slice(i, match.index);
    const open = match.index + match[0].length - 1;
    let depth = 0;
    let end = open;
    for (; end < value.length; end += 1) {
      if (value[end] === "(") depth += 1;
      else if (value[end] === ")") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    const body = value.slice(open + 1, end);
    const converted = convertColorFn(match[1], body);
    out += converted ?? value.slice(match.index, end + 1);
    i = end + 1;
  }
  COLOR_FN.lastIndex = 0;
  return out;
}

function unwrapWhere(selector) {
  let out = selector;
  while (true) {
    const start = out.indexOf(":where(");
    if (start === -1) return out;
    let depth = 0;
    let end = start + 6;
    for (; end < out.length; end += 1) {
      if (out[end] === "(") depth += 1;
      else if (out[end] === ")") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) return out;
    out = out.slice(0, start) + out.slice(start + 7, end) + out.slice(end + 1);
  }
}

function splitCssValues(value) {
  const parts = [];
  let current = "";
  let depth = 0;
  for (const ch of value.trim()) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === " " && depth === 0) {
      if (current) parts.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  if (current) parts.push(current);
  return parts;
}

function insetSides(value) {
  const parts = splitCssValues(value);
  if (parts.length === 1) return [parts[0], parts[0], parts[0], parts[0]];
  if (parts.length === 2) return [parts[0], parts[1], parts[0], parts[1]];
  if (parts.length === 3) return [parts[0], parts[1], parts[2], parts[1]];
  if (parts.length === 4) return parts;
  return null;
}

function unwrapLayers(root) {
  let found = true;
  while (found) {
    found = false;
    root.walkAtRules("layer", (atRule) => {
      found = true;
      if (atRule.nodes && atRule.nodes.length) atRule.replaceWith(atRule.nodes);
      else atRule.remove();
    });
  }
}

function addFallbacks(root) {
  root.walkRules((rule) => {
    if (rule.selector && rule.selector.includes(":where(")) {
      rule.selector = unwrapWhere(rule.selector);
    }
  });
  root.walkDecls((decl) => {
    if (/\sin\s+(oklab|oklch|lab)\b/i.test(decl.value)) {
      decl.value = decl.value.replace(/\s+in\s+(oklab|oklch|lab)\b/gi, "");
    }
    if (decl.prop === "overflow-x" && decl.value.trim() === "clip") {
      decl.cloneBefore({ value: "hidden" });
    }
    if (decl.prop === "inset") {
      const sides = insetSides(decl.value);
      if (sides) {
        const [top, right, bottom, left] = sides;
        decl.cloneBefore({ prop: "left", value: left });
        decl.cloneBefore({ prop: "bottom", value: bottom });
        decl.cloneBefore({ prop: "right", value: right });
        decl.cloneBefore({ prop: "top", value: top });
      }
    }
    if (decl.value.includes("dvh")) {
      decl.cloneBefore({ value: decl.value.replace(/dvh/g, "vh") });
    }
  });
}

const plugin = () => ({
  postcssPlugin: "postcss-safari12",
  Once(root) {
    unwrapLayers(root);
    root.walkDecls((decl) => {
      const next = replaceColors(decl.value);
      if (next !== decl.value) decl.value = next;
    });
    addFallbacks(root);
  },
});

plugin.postcss = true;

plugin.convertColorFn = convertColorFn;
plugin.replaceColors = replaceColors;
plugin.unwrapWhere = unwrapWhere;
module.exports = plugin;
