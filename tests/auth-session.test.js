const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "guide.js"), "utf8");

class MemoryStorage {
  constructor(initial = {}) {
    this.values = new Map(Object.entries(initial));
  }
  getItem(key) {
    return this.values.get(key) ?? null;
  }
  setItem(key, value) {
    this.values.set(key, String(value));
  }
  removeItem(key) {
    this.values.delete(key);
  }
}

function response(value, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => value,
    text: async () => (value === null ? "" : JSON.stringify(value)),
  };
}

function loadGuide({ sessionStorage, fetch }) {
  const context = {
    window: { APP_DEMO: false },
    sessionStorage,
    fetch,
    Date,
    JSON,
    Error,
    URLSearchParams,
    console,
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return context;
}

test("an expired staff access token refreshes before a REST call", async () => {
  const storage = new MemoryStorage({
    "esplendor.staff.session.v1": JSON.stringify({
      access_token: "old-token",
      refresh_token: "refresh-me",
      expiresAt: Date.now() - 1,
    }),
  });
  const calls = [];
  const context = loadGuide({
    sessionStorage: storage,
    fetch: async (url, options) => {
      calls.push({ url, options });
      if (String(url).includes("grant_type=refresh_token"))
        return response({
          access_token: "new-token",
          refresh_token: "new-refresh",
          expires_in: 3600,
        });
      return response([{ id: 1, content: {} }]);
    },
  });

  const rows = await vm.runInContext('api("hotel_guide")', context);
  assert.equal(rows.length, 1);
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /grant_type=refresh_token/);
  assert.equal(calls[1].options.headers.Authorization, "Bearer new-token");
  assert.equal(
    JSON.parse(storage.getItem("esplendor.staff.session.v1")).refresh_token,
    "new-refresh",
  );
});

test("a 401 retries once with a rotated staff session", async () => {
  const storage = new MemoryStorage({
    "esplendor.staff.session.v1": JSON.stringify({
      access_token: "old-token",
      refresh_token: "refresh-me",
      expiresAt: Date.now() + 60 * 60 * 1000,
    }),
  });
  const calls = [];
  const context = loadGuide({
    sessionStorage: storage,
    fetch: async (url, options) => {
      calls.push({ url, options });
      if (String(url).includes("grant_type=refresh_token"))
        return response({
          access_token: "rotated-token",
          refresh_token: "rotated-refresh",
          expires_in: 3600,
        });
      return calls.filter((call) => call.url.includes("/rest/v1/")).length === 1
        ? response({ message: "expired" }, 401)
        : response([{ id: 1, content: {} }]);
    },
  });

  const rows = await vm.runInContext('api("hotel_guide")', context);
  assert.equal(rows.length, 1);
  assert.equal(calls.length, 3);
  assert.equal(calls[2].options.headers.Authorization, "Bearer rotated-token");
});

test("logout sends the active bearer token and clears the tab session", async () => {
  const storage = new MemoryStorage({
    "esplendor.staff.session.v1": JSON.stringify({
      access_token: "staff-token",
      refresh_token: "staff-refresh",
      expiresAt: Date.now() + 60 * 60 * 1000,
    }),
  });
  let logoutRequest;
  const context = loadGuide({
    sessionStorage: storage,
    fetch: async (url, options) => {
      logoutRequest = { url, options };
      return response(null);
    },
  });

  await vm.runInContext('api("logout", "POST", undefined, true)', context);
  assert.match(logoutRequest.url, /auth\/v1\/logout/);
  assert.equal(logoutRequest.options.headers.Authorization, "Bearer staff-token");
  vm.runInContext("clearStaffSession()", context);
  assert.equal(storage.getItem("esplendor.staff.session.v1"), null);
});

test("Supabase upserts can request merge-duplicates without changing other API calls", async () => {
  const storage = new MemoryStorage();
  let draftRequest;
  const context = loadGuide({
    sessionStorage: storage,
    fetch: async (url, options) => {
      draftRequest = { url, options };
      return response([{ staff_id: "staff-id", content: {} }]);
    },
  });

  const [draft] = await vm.runInContext(
    'api("hotel_guide_drafts?on_conflict=staff_id", "POST", { staff_id: "staff-id", content: {} }, false, "resolution=merge-duplicates,return=representation")',
    context,
  );
  assert.equal(draft.staff_id, "staff-id");
  assert.equal(
    draftRequest.options.headers.Prefer,
    "resolution=merge-duplicates,return=representation",
  );
});

test("password login does not send an old bearer token", async () => {
  const storage = new MemoryStorage({
    "esplendor.staff.session.v1": JSON.stringify({
      access_token: "old-token",
      refresh_token: "refresh-me",
      expiresAt: Date.now() + 60 * 60 * 1000,
    }),
  });
  let loginRequest;
  const context = loadGuide({
    sessionStorage: storage,
    fetch: async (url, options) => {
      loginRequest = { url, options };
      return response({ access_token: "fresh-login", refresh_token: "fresh-refresh", expires_in: 3600 });
    },
  });

  const session = await vm.runInContext(
    'api("token?grant_type=password", "POST", { email: "staff@example.test", password: "test" }, true)',
    context,
  );
  assert.equal(session.access_token, "fresh-login");
  assert.match(loginRequest.url, /auth\/v1\/token\?grant_type=password/);
  assert.equal(loginRequest.options.headers.Authorization, undefined);
});
