const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");

const source = fs.readFileSync(path.join(__dirname, "..", "staff-auth.js"), "utf8");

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

function loadStaffAuth({ location, storage = new MemoryStorage(), fetchImpl }) {
  const replacements = [];
  const browser = {
    crypto: webcrypto,
    location: {
      origin: "https://hotel.example",
      pathname: "/recepcion.html",
      search: "",
      hash: "",
      assign(url) {
        this.assignedUrl = url;
      },
      ...location,
    },
    history: {
      replaceState(_state, _title, url) {
        replacements.push(url);
      },
    },
  };
  const context = {
    window: browser,
    sessionStorage: storage,
    fetch: fetchImpl,
    URL,
    URLSearchParams,
    Uint8Array,
    TextEncoder,
    btoa,
    Date,
    Error,
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return { auth: browser.StaffAuth, browser, storage, replacements };
}

test("Google sign-in creates an S256 PKCE challenge and a fixed callback", async () => {
  const { auth, browser, storage } = loadStaffAuth({});
  await auth.beginGoogleLogin({
    supabaseUrl: "https://project.supabase.co/",
    redirectTo: "https://hotel.example/recepcion.html",
    browser,
    storage,
  });

  const authorize = new URL(browser.location.assignedUrl);
  const verifier = storage.getItem("esplendor.staff.oauth.pkce.v1");
  const digest = await webcrypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  const expectedChallenge = Buffer.from(digest)
    .toString("base64url");

  assert.equal(authorize.origin + authorize.pathname, "https://project.supabase.co/auth/v1/authorize");
  assert.equal(authorize.searchParams.get("provider"), "google");
  assert.equal(authorize.searchParams.has("apikey"), false);
  assert.equal(authorize.searchParams.get("redirect_to"), "https://hotel.example/recepcion.html");
  assert.equal(authorize.searchParams.get("code_challenge_method"), "s256");
  assert.equal(authorize.searchParams.get("code_challenge"), expectedChallenge);
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/);
});

test("Google callback exchanges the authorization code and removes it from browser history", async () => {
  const storage = new MemoryStorage({
    "esplendor.staff.oauth.pkce.v1": "saved-verifier",
  });
  let request;
  const { auth, browser, replacements } = loadStaffAuth({
    location: { search: "?code=one-time-code" },
    storage,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        json: async () => ({
          access_token: "staff-access",
          refresh_token: "staff-refresh",
          expires_in: 3600,
        }),
      };
    },
  });

  const session = await auth.finishGoogleLogin({
    supabaseUrl: "https://project.supabase.co",
    apiKey: "public-key",
    browser,
    storage,
  });
  assert.equal(session.access_token, "staff-access");
  assert.equal(session.refresh_token, "staff-refresh");
  assert.equal(request.url, "https://project.supabase.co/auth/v1/token?grant_type=pkce");
  assert.equal(request.options.headers.apikey, "public-key");
  assert.deepEqual(JSON.parse(request.options.body), {
    auth_code: "one-time-code",
    code_verifier: "saved-verifier",
  });
  assert.equal(storage.getItem("esplendor.staff.oauth.pkce.v1"), null);
  assert.deepEqual(replacements, ["/recepcion.html"]);
});

test("OAuth error callback clears its verifier and URL without creating a session", async () => {
  const storage = new MemoryStorage({
    "esplendor.staff.oauth.pkce.v1": "saved-verifier",
  });
  const { auth, browser, replacements } = loadStaffAuth({
    location: { search: "?error=access_denied&error_description=cancelled" },
    storage,
  });

  await assert.rejects(
    auth.finishGoogleLogin({
      supabaseUrl: "https://project.supabase.co",
      apiKey: "public-key",
      browser,
      storage,
    }),
    /not completed/i,
  );
  assert.equal(storage.getItem("esplendor.staff.oauth.pkce.v1"), null);
  assert.deepEqual(replacements, ["/recepcion.html"]);
});
