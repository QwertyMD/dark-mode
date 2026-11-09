const SID = "di-style";
const FLAG = "data-di";
const PH = new Set();
const GL = new Map();
const BL = new Map();

function base() {
  return "html{background-color:#111!important;color-scheme:dark}body{background-color:#111!important}*{scrollbar-color:#444 #111!important}";
}

function ensure() {
  let el = document.getElementById(SID);
  if (!el) {
    el = document.createElement("style");
    el.id = SID;
    el.textContent = base();
    (document.head || document.documentElement).appendChild(el);
  }
  return el;
}

function lum(r, g, b) {
  const f = (c) => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function parse(c) {
  if (!c) return null;
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const p = m[1].split(",").map((x) => parseFloat(x));
  if (p.length < 3 || isNaN(p[0])) return null;
  const a = p.length === 4 ? p[3] : 1;
  if (a < 0.05) return null;
  return [p[0], p[1], p[2], a];
}

function toHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const x = Math.max(r, g, b), n = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (x + n) / 2;
  if (x !== n) {
    const d = x - n;
    s = l > 0.5 ? d / (2 - x - n) : d / (x + n);
    if (x === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (x === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}

function toRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)];
}

function darkBg(r, g, b) {
  const v = toHsl(r, g, b);
  const l = v[2];
  const t = l > 0.85 ? 0.09 : l > 0.6 ? 0.1 : Math.max(0.07, l * 0.22);
  const c = toRgb(v[0], Math.min(1, v[1] * 0.75), t);
  return "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")";
}

function textLight(r, g, b) {
  const v = toHsl(r, g, b);
  if (v[1] < 0.15) return "#f0f0f0";
  const c = toRgb(v[0], Math.min(1, v[1] * 0.9), 0.72);
  return "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")";
}

function hexLum(x) {
  if (x.length === 3) x = x[0] + x[0] + x[1] + x[1] + x[2] + x[2];
  if (x.length >= 6) {
    const r = parseInt(x.slice(0, 2), 16);
    const g = parseInt(x.slice(2, 4), 16);
    const b = parseInt(x.slice(4, 6), 16);
    if (!isNaN(r) && !isNaN(g) && !isNaN(b)) return lum(r, g, b);
  }
  return -1;
}

function gradLum(s) {
  const vs = [];
  let m;
  const r = /rgba?\(([^)]+)\)/g;
  while ((m = r.exec(s))) {
    const p = m[1].split(",").map((x) => parseFloat(x));
    if (p.length >= 3 && !isNaN(p[0])) {
      if (p.length === 4 && p[3] < 0.05) continue;
      vs.push(lum(p[0], p[1], p[2]));
    }
  }
  const h = /#([0-9a-f]{3,8})/gi;
  while ((m = h.exec(s))) {
    const v = hexLum(m[1]);
    if (v >= 0) vs.push(v);
  }
  if (!vs.length) return 0.6;
  return vs.reduce((a, b) => a + b, 0) / vs.length;
}

function mark(el) {
  el.setAttribute(FLAG, "1");
}

function effBg(el) {
  let p = el;
  let d = 0;
  while (p && d < 24) {
    if (PH.has(p)) return 9;
    if (GL.has(p)) return GL.get(p);
    if (BL.has(p)) {
      const l = BL.get(p);
      if (l >= 0) return l;
    }
    p = p.parentElement;
    d++;
  }
  return 0;
}

function fix(el) {
  if (!(el instanceof Element)) return;
  const t = el.tagName;
  if (t === "SCRIPT" || t === "STYLE" || t === "NOSCRIPT" || t === "TEMPLATE") return;
  let cs;
  try {
    cs = getComputedStyle(el);
  } catch (e) {
    return;
  }
  const bi = cs.backgroundImage;
  if (bi && bi !== "none") {
    if (bi.indexOf("url(") !== -1) PH.add(el);
    if (bi.indexOf("gradient(") !== -1) GL.set(el, gradLum(bi));
  }
  const bg = parse(cs.backgroundColor);
  let bl = -1;
  if (bg && bg[3] >= 0.85) bl = lum(bg[0], bg[1], bg[2]);
  BL.set(el, bl);
  if (effBg(el.parentElement) > 0.4) return;
  if (bl > 0.5) {
    let col = darkBg(bg[0], bg[1], bg[2]);
    if (PH.has(el) || el.textContent.trim() === "") col = "#111111";
    el.style.setProperty("background-color", col, "important");
    BL.set(el, 0.02);
    mark(el);
  }
  const fg = parse(cs.color);
  if (fg && lum(fg[0], fg[1], fg[2]) < 0.22 && effBg(el) <= 0.4) {
    el.style.setProperty("color", textLight(fg[0], fg[1], fg[2]), "important");
    mark(el);
  }
  const bc = parse(cs.borderTopColor);
  if (bc && lum(bc[0], bc[1], bc[2]) > 0.5) {
    el.style.setProperty("border-color", "#333", "important");
    mark(el);
  }
}

function scan() {
  PH.clear();
  GL.clear();
  BL.clear();
  const all = document.getElementsByTagName("*");
  for (let i = 0; i < all.length; i++) fix(all[i]);
}

function clear() {
  PH.clear();
  GL.clear();
  BL.clear();
  const s = document.getElementById(SID);
  if (s) s.remove();
  const all = document.querySelectorAll("[" + FLAG + "]");
  for (const el of all) {
    el.style.removeProperty("background-color");
    el.style.removeProperty("color");
    el.style.removeProperty("border-color");
    el.style.removeProperty("box-shadow");
    el.removeAttribute(FLAG);
  }
  const r = document.documentElement;
  if (r) {
    r.style.removeProperty("background-color");
    r.style.removeProperty("filter");
  }
  if (document.body) document.body.style.removeProperty("background-color");
}

let want = false;
let tm = 0;

async function init() {
  try {
    const res = await browser.runtime.sendMessage({ type: "DARK_QUERY", url: location.href });
    want = !!(res && res.on);
  } catch (e) {
    want = false;
  }
  if (want) {
    ensure();
    scan();
  } else clear();
}

browser.runtime.onMessage.addListener((m) => {
  if (m && m.type === "DARK_APPLY") {
    want = !!m.on;
    if (want) {
      ensure();
      scan();
    } else clear();
  }
});

new MutationObserver(() => {
  if (!want) return;
  if (!document.getElementById(SID)) ensure();
  clearTimeout(tm);
  tm = setTimeout(scan, 250);
}).observe(document.documentElement || document, { attributes: true, attributeFilter: ["style", "class"], childList: true, subtree: true });

document.addEventListener("DOMContentLoaded", () => {
  if (want) {
    ensure();
    scan();
  }
});

init();
