const $ = (id) => document.getElementById(id);
const DEF = { enabled: true, mode: "all", sites: [] };
const api = globalThis.browser || globalThis.chrome;

function norm(h) {
  h = (h || "").trim().toLowerCase();
  if (h.startsWith("www.")) h = h.slice(4);
  return h.replace(/\.$/, "");
}

function hostOf(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    return norm(u.hostname);
  } catch (e) {
    return "";
  }
}

function hit(host, sites) {
  for (const s of sites) {
    const e = norm(s);
    if (!e) continue;
    if (host === e || host.endsWith("." + e)) return true;
  }
  return false;
}

function active(url, st) {
  if (!st.enabled) return false;
  const h = hostOf(url);
  if (!h) return false;
  if (st.mode === "all") return true;
  const f = hit(h, st.sites);
  return st.mode === "listed" ? f : !f;
}

async function load() {
  const d = await api.storage.local.get(DEF);
  if (!Array.isArray(d.sites)) d.sites = [];
  return d;
}

async function cur() {
  const t = await api.tabs.query({ active: true, currentWindow: true });
  return t[0] || null;
}

async function paint() {
  const st = await load();
  const t = await cur();
  const url = (t && t.url) || "";
  const h = hostOf(url) || "-";
  $("host").textContent = h;
  $("title").textContent = (t && t.title) || "-";
  $("enabled").checked = !!st.enabled;
  document.querySelectorAll(".seg button").forEach((b) => {
    b.classList.toggle("sel", b.dataset.mode === st.mode);
  });
  const on = active(url, st);
  $("dot").classList.toggle("on", on);
  $("status").textContent = on ? "dark" : "off";
  const ul = $("list");
  ul.textContent = "";
  [...st.sites].sort().forEach((s) => {
    const li = document.createElement("li");
    const sp = document.createElement("span");
    sp.textContent = s;
    const b = document.createElement("button");
    b.textContent = "x";
    b.onclick = async () => {
      const d = await load();
      d.sites = d.sites.filter((x) => norm(x) !== norm(s));
      await api.storage.local.set({ sites: d.sites });
      paint();
    };
    li.appendChild(sp);
    li.appendChild(b);
    ul.appendChild(li);
  });
}

async function addSite(v) {
  v = norm(v);
  if (!v || v.includes(" ") || !v.includes(".")) return;
  const d = await load();
  if (!d.sites.map(norm).includes(v)) {
    d.sites.push(v);
    await api.storage.local.set({ sites: d.sites });
  }
  $("site").value = "";
  paint();
}

$("enabled").onchange = async (e) => {
  await api.storage.local.set({ enabled: e.target.checked });
  paint();
};

document.querySelectorAll(".seg button").forEach((b) => {
  b.onclick = async () => {
    await api.storage.local.set({ mode: b.dataset.mode });
    paint();
  };
});

$("add").onclick = () => addSite($("site").value);
$("site").onkeydown = (e) => {
  if (e.key === "Enter") addSite($("site").value);
};

$("cur").onclick = async () => {
  const t = await cur();
  if (t && t.url) addSite(hostOf(t.url));
};

api.tabs.onActivated.addListener(paint);
api.tabs.onUpdated.addListener((id, info) => {
  if (info.status || info.url || info.title) paint();
});
api.storage.onChanged.addListener(paint);

paint();
