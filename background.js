const DEF = { enabled: true, mode: "all", sites: [] };
const api = globalThis.browser || globalThis.chrome;

async function load() {
  const d = await api.storage.local.get(DEF);
  if (!Array.isArray(d.sites)) d.sites = [];
  if (!["all", "listed", "except"].includes(d.mode)) d.mode = "all";
  d.enabled = !!d.enabled;
  return d;
}

function hostOf(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    return u.hostname.toLowerCase();
  } catch (e) {
    return "";
  }
}

function norm(h) {
  h = (h || "").trim().toLowerCase();
  if (h.startsWith("www.")) h = h.slice(4);
  return h;
}

function listed(host, sites) {
  host = norm(host);
  for (const s of sites) {
    const e = norm(s);
    if (!e) continue;
    if (host === e || host.endsWith("." + e)) return true;
  }
  return false;
}

function decide(url, st) {
  if (!st.enabled) return false;
  const h = hostOf(url);
  if (!h) return false;
  if (st.mode === "all") return true;
  const hit = listed(h, st.sites);
  if (st.mode === "listed") return hit;
  return !hit;
}

async function push(tabId, url) {
  const st = await load();
  const on = decide(url, st);
  api.tabs.sendMessage(tabId, { on, type: "DARK_APPLY" }).catch(() => {});
}

async function refreshAll() {
  const st = await load();
  const tabs = await api.tabs.query({});
  for (const t of tabs) {
    if (!t.url) continue;
    const on = decide(t.url, st);
    api.tabs.sendMessage(t.id, { on, type: "DARK_APPLY" }).catch(() => {});
  }
}

api.runtime.onInstalled.addListener(async () => {
  const cur = await api.storage.local.get(null);
  if (cur.enabled === undefined || cur.mode === undefined || cur.sites === undefined) {
    await api.storage.local.set(DEF);
  }
});

api.runtime.onMessage.addListener((m, sender, sendResponse) => {
  if (m && m.type === "DARK_QUERY") {
    (async () => {
      let u = m.url || "";
      if (u === "inherit") {
        try {
          const tab = sender.tab && (await api.tabs.get(sender.tab.id));
          u = (tab && tab.url) || "";
        } catch (e) {
          u = "";
        }
      }
      const st = await load();
      return { on: decide(u, st) };
    })().then(sendResponse, () => sendResponse({ on: false }));
    return true;
  }
});

api.storage.onChanged.addListener(() => {
  refreshAll();
});

api.tabs.onUpdated.addListener((id, info, tab) => {
  if (info.status === "loading" || info.url || info.status === "complete") {
    if (tab && tab.url) push(id, tab.url);
  }
});

api.webNavigation.onCommitted.addListener((d) => {
  if (d.frameId === 0) push(d.tabId, d.url);
});
