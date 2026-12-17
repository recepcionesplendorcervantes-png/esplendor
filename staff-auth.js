(() => {
  const verifierKey = "esplendor.staff.oauth.pkce.v1";

  function toBase64Url(bytes) {
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  async function beginGoogleLogin({
    supabaseUrl,
    redirectTo,
    browser = window,
    storage = sessionStorage,
    cryptoApi = window.crypto,
  }) {
    if (!cryptoApi?.subtle || !cryptoApi?.getRandomValues)
      throw new Error("Secure browser cryptography is required for Google sign-in.");

    const random = new Uint8Array(32);
    cryptoApi.getRandomValues(random);
    const verifier = toBase64Url(random);
    const challengeBytes = await cryptoApi.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(verifier),
    );
    const challenge = toBase64Url(new Uint8Array(challengeBytes));
    storage.setItem(verifierKey, verifier);

    const authorize = new URL(`${supabaseUrl.replace(/\/$/, "")}/auth/v1/authorize`);
    authorize.searchParams.set("provider", "google");
    authorize.searchParams.set("redirect_to", redirectTo);
    authorize.searchParams.set("code_challenge", challenge);
    authorize.searchParams.set("code_challenge_method", "s256");
    browser.location.assign(authorize.toString());
  }

  function clearCallbackUrl(location, history) {
    history.replaceState(null, "", location.pathname || "/recepcion.html");
  }

  async function finishGoogleLogin({
    supabaseUrl,
    apiKey,
    browser = window,
    storage = sessionStorage,
    fetchImpl = fetch,
  }) {
    const location = browser.location;
    const query = new URLSearchParams(location.search || "");
    const fragment = new URLSearchParams((location.hash || "").replace(/^#/, ""));
    const oauthError =
      query.get("error_description") ||
      query.get("error") ||
      fragment.get("error_description") ||
      fragment.get("error");

    if (oauthError) {
      storage.removeItem(verifierKey);
      clearCallbackUrl(location, browser.history);
      throw new Error("Google sign-in was not completed.");
    }

    const code = query.get("code");
    if (code) {
      const verifier = storage.getItem(verifierKey);
      storage.removeItem(verifierKey);
      clearCallbackUrl(location, browser.history);
      if (!verifier) throw new Error("Google sign-in expired. Please try again.");

      const response = await fetchImpl(
        `${supabaseUrl.replace(/\/$/, "")}/auth/v1/token?grant_type=pkce`,
        {
          method: "POST",
          headers: {
            apikey: apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
          cache: "no-store",
        },
      );
      if (!response.ok) throw new Error("Google sign-in could not be exchanged.");
      const session = await response.json();
      if (!session?.access_token || !session?.refresh_token)
        throw new Error("Google sign-in returned an incomplete session.");
      return session;
    }

    const accessToken = fragment.get("access_token");
    const refreshToken = fragment.get("refresh_token");
    if (accessToken && refreshToken) {
      const expiresIn = Number(fragment.get("expires_in") || 3600);
      const expiresAt = Number(fragment.get("expires_at") || 0);
      clearCallbackUrl(location, browser.history);
      return {
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: expiresIn,
        expires_at: expiresAt || Math.floor(Date.now() / 1000) + expiresIn,
      };
    }

    return null;
  }

  window.StaffAuth = { beginGoogleLogin, finishGoogleLogin };
})();
