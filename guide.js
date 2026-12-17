const tabs = ["Servicios", "Cena show", "City tours", "Movilidad", "Bodegas"],
  services = [
    ["clock", "Check out", "Hasta las 11:00"],
    ["coffee", "Desayuno buffet", "7:00 a 10:30 · Piso 6"],
    ["waves", "Piscina climatizada, sauna y gym", "8:30 a 22:00 · Planta baja"],
    ["bike", "Bicicletas", "2 horas de cortesía"],
    ["droplet", "Dispenser de agua", "24 horas · Planta baja"],
    ["wifi", "Wi-Fi", "Ver código QR →"],
  ],
  data = [
    [],
    [
      [
        "Primuseum",
        "Tango en vivo en una casona de 1870 en Ciudad Vieja. Menú de cinco pasos con maridaje de vinos nacionales.",
        "Jueves a domingos · 20:30",
        "Cena show · USD 85",
        "Incluye transporte de ida y vuelta.",
      ],
      [
        "El Milongón",
        "Milonga, folklore y candombe con artistas nacionales.",
        "Lunes a sábados · 20:30",
        "Cena show · USD 80",
        "Copa show · USD 40",
        "No incluye transporte.",
      ],
    ],
    [
      [
        "Bus o micro con guía",
        "Montevideo · USD 30 / tarjeta USD 33",
        "Punta del Este · USD 50 / tarjeta USD 55",
        "Colonia del Sacramento · USD 75 / tarjeta USD 80",
      ],
      [
        "Tours privados",
        "Con chofer guía. Consultá tarifas y disponibilidad en recepción.",
      ],
    ],
    [
      [
        "Autos y traslados",
        "Alquiler de autos con tarifas preferenciales.",
        "Traslados en la ciudad, a terminales y al aeropuerto. Consultá al interno 0.",
      ],
      [
        "Alquiler de bicicletas",
        "2 horas de cortesía",
        "24 horas · USD 18 / $ 800",
      ],
    ],
    [
      [
        "Pizzorno",
        "Visita y degustación · USD 52",
        "Con almuerzo · USD 95",
        "One Day Tour · USD 145: visita guiada y degustación Master Class en Pizzorno y Spinoglio con almuerzo.",
        "Las tres opciones incluyen traslado ida y vuelta en bus. Consultá por traslados privados.",
      ],
      [
        "Bouza",
        "Visita guiada · $ 800",
        "Visita y degustación · $ 1950",
        "Traslado por persona · $ 770",
        "Almuerzo a la carta",
      ],
    ],
  ];
const SUPABASE_URL = "https://twxpnuvffjacugusdukj.supabase.co";
const SUPABASE_KEY = "sb_publishable_wBIhe6uLsiqqgRffaA2cHA_KjUeivsN";
const STAFF_SESSION_KEY = "esplendor.staff.session.v1";
let token = "";
let staffSession = null;
let refreshPromise = null;

function clearStaffSession() {
  token = "";
  staffSession = null;
  try {
    sessionStorage.removeItem(STAFF_SESSION_KEY);
  } catch {}
}

function setStaffSession(response) {
  if (!response?.access_token || !response?.refresh_token)
    throw Error("No se recibió una sesión válida.");
  const expiry = Number(response.expires_at || 0);
  staffSession = {
    access_token: response.access_token,
    refresh_token: response.refresh_token,
    expiresAt:
      expiry > 0
        ? expiry < 1e12
          ? expiry * 1000
          : expiry
        : Date.now() + Number(response.expires_in || 3600) * 1000,
  };
  token = staffSession.access_token;
  try {
    sessionStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(staffSession));
  } catch {}
}

function restoreStaffSession() {
  try {
    const stored = JSON.parse(sessionStorage.getItem(STAFF_SESSION_KEY) || "null");
    if (stored?.access_token && stored?.refresh_token) {
      staffSession = stored;
      token = stored.access_token;
    }
  } catch {
    clearStaffSession();
  }
}
restoreStaffSession();

async function refreshStaffSession() {
  if (!staffSession?.refresh_token) return false;
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const response = await fetch(
        `${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`,
        {
          method: "POST",
          headers: {
            apikey: SUPABASE_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ refresh_token: staffSession.refresh_token }),
          cache: "no-store",
        },
      );
      if (!response.ok) throw Error("No se pudo renovar la sesión.");
      setStaffSession(await response.json());
      return true;
    } catch {
      clearStaffSession();
      return false;
    }
  })().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

async function api(path, method = "GET", body, auth = false, prefer = "") {
  if (window.APP_DEMO) return window.demoApi(path, method, body, auth);

  const passwordGrant = auth && path.startsWith("token?grant_type=password");
  const refreshGrant = auth && path.startsWith("token?grant_type=refresh_token");
  if (
    token &&
    staffSession &&
    !passwordGrant &&
    !refreshGrant &&
    staffSession.expiresAt - Date.now() < 60_000
  )
    await refreshStaffSession();

  const request = () => {
    const headers = {
      apikey: SUPABASE_KEY,
      "Content-Type": "application/json",
    };
    if (token && !passwordGrant && !refreshGrant)
      headers.Authorization = "Bearer " + token;
    if (method === "PATCH") headers.Prefer = "return=representation";
    else if (prefer) headers.Prefer = prefer;
    return fetch(
      `${SUPABASE_URL}/${auth ? "auth" : "rest"}/v1/${path}`,
      { method, headers, body: JSON.stringify(body), cache: "no-store" },
    );
  };

  let response = await request();
  if (
    response.status === 401 &&
    token &&
    staffSession?.refresh_token &&
    !passwordGrant &&
    !refreshGrant &&
    (await refreshStaffSession())
  )
    response = await request();
  if (!response.ok) {
    const error = Error(`La solicitud falló (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  const text = await response.text();
  const rows = text ? JSON.parse(text) : null;
  if (method === "PATCH" && (!Array.isArray(rows) || !rows.length))
    throw Error("Sin acceso");
  return rows;
}

const groups = [services, ...data.slice(1)];
function apply(content) {
  groups.forEach((group, i) =>
    group.forEach((row, j) =>
      row.forEach((_, k) => {
        const value = content[[i, j, k]];
        if (value && (i || k))
          row[k] = location.pathname.endsWith("recepcion.html")
            ? value
            : value
                .replaceAll("&", "&amp;")
                .replaceAll("<", "&lt;")
                .replaceAll(">", "&gt;");
      }),
    ),
  );
}
