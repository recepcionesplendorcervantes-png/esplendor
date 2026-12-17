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
let token = "";
async function api(path, method = "GET", body, auth = false) {
  const headers = {
    apikey: "sb_publishable_wBIhe6uLsiqqgRffaA2cHA_KjUeivsN",
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = "Bearer " + token;
  if (method === "PATCH") headers.Prefer = "return=representation";
  const response = await fetch(
    "https://twxpnuvffjacugusdukj.supabase.co/" +
      (auth ? "auth" : "rest") +
      "/v1/" +
      path,
    { method, headers, body: JSON.stringify(body), cache: "no-store" },
  );
  if (!response.ok) throw Error(response.status);
  const text = await response.text(),
    rows = text ? JSON.parse(text) : null;
  if (method === "PATCH" && !rows.length) throw Error("Sin acceso");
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
