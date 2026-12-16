const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");

async function main() {
  const events = {}, data = new Map([["theBoxOSNotesOwnerId", "a"]]);
  const wide = {}, compact = {};
  const badge = { querySelector: (selector) => selector.endsWith("wide") ? wide : compact };
  let authChange, fail = false, beforeNotesRead;
  const client = {
    auth: {
      getSession: async () => ({data: {session: null}}),
      onAuthStateChange: callback => { authChange = callback; }
    },
    from(table) {
      const query = {
        select: () => table === "tasks" && query.updated ? Promise.resolve({data: [{id: "1"}]}) : query,
        update: () => { query.updated = true; return query; },
        eq: () => query, order: () => query,
        range: async () => ({data: [], error: fail ? Error("offline server") : null}),
        maybeSingle: async () => {
          if (beforeNotesRead) await beforeNotesRead();
          return {data: null, error: null};
        }
      };
      return query;
    }
  };
  const window = {
    BOX_SUPABASE_CONFIG: {url: "https://example.invalid", publishableKey: "public"},
    supabase: {createClient: () => client},
    BoxOSCloudHydrate() {},
    dispatchEvent() {},
    addEventListener: (event, callback) => { events[event] = callback; }
  };
  const navigator = {onLine: true};
  vm.runInNewContext(fs.readFileSync("cloud.js", "utf8"), {
    window, navigator,
    document: {getElementById: () => badge, addEventListener() {}},
    localStorage: {
      getItem: key => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
      removeItem: key => data.delete(key)
    },
    setTimeout() {}, clearTimeout() {}, setInterval() {},
    CustomEvent: class { constructor(type) {this.type = type;} }
  });
  const cloud = window.BoxCloud;
  await cloud.start();
  assert.equal(wide.textContent, "Local only");
  authChange("SIGNED_IN", {user: {id: "a"}});
  assert.equal(wide.textContent, "Not synced yet");
  let enterNotes;
  let release;
  const notesEntered = new Promise(resolve => { enterNotes = resolve; });
  beforeNotesRead = () => new Promise(resolve => { release = resolve; enterNotes(); });
  const first = cloud.refreshTasksAndNotes();
  await notesEntered;
  assert.equal(wide.textContent, "Syncing…");
  cloud.recordTaskChanges([], [{id: "1", text: "Edit while syncing"}]);
  release();
  assert.equal((await first).pending, true);
  assert.equal(wide.textContent, "Waiting to sync");
  beforeNotesRead = null;
  assert.equal((await cloud.refreshTasksAndNotes()).pending, false);
  assert.match(wide.textContent, /^Synced at /);
  cloud.recordTaskChanges([], [{id: "1", text: "New local edit"}]);
  assert.equal(wide.textContent, "Waiting to sync");
  fail = true;
  assert.ok((await cloud.refreshTasksAndNotes()).error);
  assert.equal(wide.textContent, "Sync failed");
  navigator.onLine = false;
  events.offline();
  assert.equal(wide.textContent, "Offline");
  fail = false;
  navigator.onLine = true;
  assert.equal((await cloud.refreshTasksAndNotes()).pending, false);
  assert.match(wide.textContent, /^Synced at /);
  authChange("SIGNED_OUT", null);
  assert.equal(wide.textContent, "Local only");
  authChange("SIGNED_IN", {user: {id: "b"}});
  assert.equal(wide.textContent, "Not synced yet");
  console.log("Workspace sync status checks passed.");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
