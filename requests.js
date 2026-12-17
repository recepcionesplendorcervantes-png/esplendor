const presets = [
  ["layers", "Toallas", "Necesito toallas adicionales."],
  ["brush", "Limpieza", "Solicito limpieza de la habitación."],
  ["wrench", "Mantenimiento", "Quisiera reportar un problema: "],
  ["car", "Taxi", "Necesito un taxi para "],
  ["bed", "Almohadas", "Necesito almohadas adicionales."],
  ["wine", "Experiencias", "Quisiera reservar "],
  ["ellipsis", "Otro", ""],
];
let choice = 6,
  busy = false,
  receipts = [];
const key = window.APP_DEMO ? "esplendor.demo.receipts" : "esplendor.receipts";
try {
  receipts = JSON.parse(localStorage.getItem(key) || "[]").filter(
    (r) => Date.now() - r.time < 604800000,
  );
} catch {}
function save() {
  mine.hidden = !receipts.length;
  try {
    localStorage.setItem(key, JSON.stringify(receipts));
  } catch {
    warning.textContent = tr(
      "Historial disponible solo mientras esta página siga abierta.",
    );
  }
}
function pruneExpired() {
  const current = receipts.filter((receipt) => Date.now() - receipt.time < 604800000);
  if (current.length !== receipts.length) {
    receipts = current;
    save();
  }
}
save();
function choose(i, title = "") {
  choice = i;
  Array.from(quick.children).forEach((btn, k) =>
    btn.setAttribute("aria-pressed", i === k),
  );
  send.elements.message.value = tr(presets[i][2]) + title;
}
presets.forEach(([icon, label], i) => {
  const btn = document.createElement("button");
  btn.innerHTML = `<img alt="" src="icons/${icon}.svg">${tr(label)}`;
  btn.onclick = () => choose(i);
  quick.append(btn);
});
function newRequest(i = 6, title = "") {
  if (!busy) {
    send.reset();
    choose(i, title);
    result.textContent = "";
  }
  order.showModal();
  order.scrollTop = 0;
}
send.onsubmit = async (e) => {
  e.preventDefault();
  if (busy) return;
  const [guest_name, room_number, details] = Array.from(
    new FormData(send).values(),
    (v) => v.trim(),
  );
  if (
    !guest_name ||
    !room_number ||
    !details ||
    ([2, 3, 5].includes(choice) && details === tr(presets[choice][2]).trim())
  ) {
    result.textContent = tr(
      "Completá el nombre, la habitación y los detalles del pedido.",
    );
    return;
  }
  busy = true;
  result.textContent = tr("Enviando…");
  const label = presets[choice][1];
  order
    .querySelectorAll("form button,#quick button")
    .forEach((b) => (b.disabled = true));
  try {
    const id = await api("rpc/hotel_request", "POST", {
      guest_name,
      room_number,
      details,
    });
    receipts.unshift({ id, label, time: Date.now(), state: "Pendiente" });
    receipts = receipts.slice(0, 50);
    save();
    if (order.open) {
      order.close();
      openHistory(
        tr("Pedido enviado. Las reservas requieren confirmación de recepción."),
      );
    }
  } catch {
    result.textContent = tr(
      "No se pudo confirmar el envío. Consultá al interno 0.",
    );
  } finally {
    busy = false;
    order
      .querySelectorAll("form button,#quick button")
      .forEach((b) => (b.disabled = false));
  }
};
function draw() {
  tickets.replaceChildren();
  for (const r of receipts) {
    const row = document.createElement("article");
    row.textContent =
      tr(r.label) +
      " · " +
      new Date(r.time).toLocaleString(language, {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
    const badge = document.createElement("strong");
    badge.textContent = tr(r.state);
    badge.dataset.state = r.state;
    row.append(badge);
    tickets.append(row);
  }
}
async function refresh() {
  pruneExpired();
  if (!tracking.open || !receipts.length) return;
  try {
    const rows = await api("rpc/hotel_track", "POST", {
      receipts: receipts.map((r) => r.id),
    });
    for (const r of receipts)
      r.state =
        rows.find((row) => row.receipt === r.id)?.state || "No disponible";
    warning.textContent = "";
    save();
    draw();
  } catch {
    warning.textContent = tr(
      "Mostrando el último estado conocido. Reintentando…",
    );
  }
}
function openHistory(message = "") {
  warning.textContent = "";
  tracking.querySelector("p").textContent =
    message ||
    tr(
      "Últimos 50 pedidos de este navegador durante 7 días. Actualización cada 15 segundos.",
    );
  draw();
  tracking.showModal();
  refresh();
}
setInterval(refresh, 15000);
forget.onclick = () => {
  if (
    confirm(
      tr(
        "¿Olvidar el seguimiento en este dispositivo? Los pedidos no se cancelan.",
      ),
    )
  ) {
    receipts = [];
    save();
    tracking.close();
  }
};
