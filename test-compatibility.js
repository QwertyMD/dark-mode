const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "background.js"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "manifest.json")));
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.background.service_worker, "background.js");
assert.deepEqual(manifest.background.scripts, ["background.js"]);
assert.deepEqual(manifest.host_permissions, ["<all_urls>"]);
assert.ok(manifest.action.default_popup);
assert.equal(manifest.browser_specific_settings.gecko.strict_min_version, "121.0");
assert.equal(manifest.minimum_chrome_version, "121");

async function test(namespace) {
  const listeners = {};
  const state = { enabled: true, mode: "listed", sites: ["example.com"] };
  const event = (name) => ({ addListener: (listener) => { listeners[name] = listener; } });
  const api = {
    storage: {
      local: {
        get: async () => ({ ...state }),
        set: async (value) => Object.assign(state, value),
      },
      onChanged: event("storage"),
    },
    runtime: { onInstalled: event("installed"), onMessage: event("message") },
    tabs: {
      get: async () => ({ url: "https://sub.example.com/" }),
      query: async () => [],
      sendMessage: async () => {},
      onUpdated: event("updated"),
    },
    webNavigation: { onCommitted: event("committed") },
  };
  vm.runInNewContext(source, { [namespace]: api, URL });

  async function query(url) {
    return new Promise((resolve) => {
      assert.equal(listeners.message({ type: "DARK_QUERY", url }, { tab: { id: 1 } }, resolve), true);
    });
  }
  assert.equal((await query("https://example.com/")).on, true);
  assert.equal((await query("https://other.com/")).on, false);
  assert.equal((await query("inherit")).on, true);
  state.enabled = false;
  assert.equal((await query("https://example.com/")).on, false);
  assert.equal(listeners.message({ type: "OTHER" }, {}, () => {}), undefined);
}

(async () => {
  await test("browser");
  await test("chrome");
  console.log("Firefox and Chromium API compatibility checks passed.");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
