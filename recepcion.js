const el = (tag, parent, text = "") => {
  const item = document.createElement(tag);
  item.textContent = text;
  parent.append(item);
  return item;
};
const byId = (id) => document.getElementById(id);
const loginForm = byId("login");
const googleLogin = byId("googleLogin");
const googleLoginButton = byId("googleLoginButton");
const staffPanel = byId("panel");
const loginNotice = byId("notice");
const ordersView = byId("orders");
const editorForm = byId("editor");
const guideFields = byId("guideFields");
const guidePreview = byId("guidePreview");
const previewContent = byId("previewContent");
const demoMode = Boolean(window.APP_DEMO);
const draftKey = "esplendor.demo.guideDraft.v1";

let editorReady = false;
let draftExists = false;
let dashboardTimer = null;
let historyRows = [];
let ready = false;
let currentStaffId = "";
let currentStaffLabel = "mi cuenta";
let assignmentAvailable = false;
const newRequestIds = new Set();
let audio;
let soundEnabled = false;
let version = 0;
const zone = { timeZone: "America/Montevideo" };
const day = (date) => new Date(date).toLocaleDateString("es-UY", zone);
const tones = ["#865c36", "#ac3830", "#926100", "#237056"];

loginForm.hidden = !demoMode;
googleLogin.hidden = demoMode;

if (demoMode) {
  byId("demoNotice").hidden = false;
  byId("resetDemo").onclick = () => {
    if (confirm("¿Borrar los pedidos y cambios locales de esta demostración?")) {
      window.resetDemoData();
      clearStaffSession();
      location.reload();
    }
  };
}

function buildGuideEditor() {
  if (editorReady) return;
  guideFields.replaceChildren();
  groups.forEach((group, groupIndex) => {
    const section = document.createElement("details");
    section.open = groupIndex === 0;
    el("summary", section, groupIndex === 0 ? "Horarios y servicios" : tabs[groupIndex]);
    group.forEach((row, rowIndex) => {
      const titleIndex = groupIndex === 0 ? 1 : 0;
      const block = el("div", section);
      block.className = "guide-editor-item";
      row.forEach((value, fieldIndex) => {
        if (groupIndex === 0 && fieldIndex === 0) return;
        const field = document.createElement(
          fieldIndex === titleIndex ? "input" : "textarea",
        );
        const fieldId = `guide-${groupIndex}-${rowIndex}-${fieldIndex}`;
        const label = el(
          "label",
          block,
          fieldIndex === titleIndex
            ? "Título"
            : `Detalle ${fieldIndex > titleIndex ? fieldIndex - titleIndex : fieldIndex}`,
        );
        label.htmlFor = fieldId;
        field.id = fieldId;
        field.name = [groupIndex, rowIndex, fieldIndex].join(",");
        field.value = value;
        field.maxLength = 600;
        field.required = true;
        block.append(field);
      });
      section.append(block);
    });
    guideFields.append(section);
  });
  editorReady = true;
}

function readGuideContent() {
  return Object.fromEntries(new FormData(editorForm).entries());
}

function getPreviewGroups() {
  const formContent = readGuideContent();
  return groups.map((group, groupIndex) =>
    group.map((row, rowIndex) =>
      row.map(
        (value, fieldIndex) =>
          formContent[[groupIndex, rowIndex, fieldIndex].join(",")] ?? value,
      ),
    ),
  );
}

async function restoreGuideDraft() {
  draftExists = false;
  try {
    let draft;
    if (demoMode) {
      draft = JSON.parse(localStorage.getItem(draftKey) || "null");
    } else {
      [draft] = await api(
        `hotel_guide_drafts?staff_id=eq.${currentStaffId}&select=content,updated_at`,
      );
    }
    if (!draft?.content) return;
    draftExists = true;
    for (const [name, value] of Object.entries(draft.content)) {
      const field = editorForm.elements.namedItem(name);
      if (field) field.value = value;
    }
    byId("draftStatus").textContent = demoMode
      ? "Se recuperó un borrador local de demostración."
      : "Se recuperó tu borrador desde Supabase.";
  } catch (error) {
    byId("draftStatus").textContent =
      !demoMode && [400, 404].includes(error.status)
        ? "Falta la tabla de borradores en Supabase; aplicá la migración indicada en el README."
        : "No se pudo leer el borrador guardado.";
  }
}

async function saveGuideDraft() {
  const content = readGuideContent();
  const savedAt = new Date().toISOString();
  try {
    if (demoMode) {
      localStorage.setItem(draftKey, JSON.stringify({ savedAt, content }));
    } else {
      await api(
        "hotel_guide_drafts?on_conflict=staff_id",
        "POST",
        { staff_id: currentStaffId, content, updated_at: savedAt },
        false,
        "resolution=merge-duplicates,return=representation",
      );
    }
    draftExists = true;
    byId("draftStatus").textContent = demoMode
      ? "Borrador guardado solo en esta demostración local; todavía no está publicado."
      : "Borrador guardado en Supabase para tu usuario; todavía no está publicado.";
  } catch (error) {
    byId("draftStatus").textContent =
      !demoMode && [400, 404].includes(error.status)
        ? "No se pudo guardar: falta aplicar la migración de borradores de Supabase."
        : "No se pudo guardar el borrador. Revisá la conexión y volvé a intentar.";
  }
}

async function discardGuideDraft() {
  if (!confirm("¿Descartar el borrador y volver al último contenido publicado?"))
    return;
  try {
    if (demoMode) localStorage.removeItem(draftKey);
    else if (draftExists)
      await api(
        `hotel_guide_drafts?staff_id=eq.${currentStaffId}`,
        "DELETE",
      );
  } catch {
    byId("draftStatus").textContent = demoMode
      ? "No se pudo borrar el borrador local de demostración."
      : "No se pudo borrar el borrador de Supabase.";
    return;
  }
  draftExists = false;
  for (const [name] of Object.entries(readGuideContent())) {
    const field = editorForm.elements.namedItem(name);
    const [groupIndex, rowIndex, fieldIndex] = name.split(",").map(Number);
    if (field) field.value = groups[groupIndex][rowIndex][fieldIndex];
  }
  byId("draftStatus").textContent = "Borrador descartado.";
  byId("saved").textContent = "";
}

function renderGuidePreview() {
  previewContent.replaceChildren();
  getPreviewGroups().forEach((group, groupIndex) => {
    const section = el("section", previewContent);
    section.className = "guide-preview-section";
    el(
      "h4",
      section,
      groupIndex === 0 ? "Horarios y servicios" : tabs[groupIndex],
    );
    group.forEach((row, rowIndex) => {
      const card = el("article", section);
      card.className = "guide-preview-item";
      const titleIndex = groupIndex === 0 ? 1 : 0;
      el("h5", card, row[titleIndex] || `Opción ${rowIndex + 1}`);
      row.forEach((line, fieldIndex) => {
        if (fieldIndex === titleIndex || (groupIndex === 0 && fieldIndex === 0))
          return;
        el("p", card, line);
      });
    });
  });
  guidePreview.showModal();
}

async function checkAssignmentSupport() {
  const notice = byId("assignmentNotice");
  const ownerFilter = byId("ownerFilter");
  if (demoMode) {
    assignmentAvailable = true;
    notice.hidden = true;
    ownerFilter.disabled = false;
    return;
  }
  try {
    await api("hotel_orders?select=assigned_to&limit=1");
    assignmentAvailable = true;
    notice.hidden = true;
    ownerFilter.disabled = false;
  } catch (error) {
    assignmentAvailable = false;
    ownerFilter.disabled = true;
    notice.hidden = false;
    notice.textContent =
      error.status === 400
        ? "La asignación requiere la migración supabase/migrations/20261217220254_order_assignment.sql; verificá que se haya aplicado en este proyecto."
        : "No se pudo verificar la disponibilidad de asignación; por seguridad queda desactivada.";
  }
}

async function openStaffPanel() {
  const [staff, user] = await Promise.all([
    api("hotel_staff"),
    api("user", "GET", undefined, true),
  ]);
  if (
    !Array.isArray(staff) ||
    !user?.id ||
    !staff.some((member) => member.id === user.id)
  ) {
    const error = Error("Esta cuenta no está autorizada para el panel.");
    error.code = "STAFF_UNAUTHORIZED";
    throw error;
  }
  currentStaffId = user.id;
  currentStaffLabel =
    user.user_metadata?.full_name || user.email || "mi cuenta";
  const [guideRow] = await api("hotel_guide");
  if (!guideRow) throw Error("No se encontró la guía del hotel.");
  apply(guideRow.content || {});
  buildGuideEditor();
  await restoreGuideDraft();
  loginForm.reset();
  loginForm.hidden = true;
  googleLogin.hidden = true;
  staffPanel.hidden = false;
  loginNotice.textContent = "";
  await checkAssignmentSupport();
  await load();
  if (!dashboardTimer) dashboardTimer = setInterval(load, 15000);
}

loginForm.onsubmit = async (event) => {
  event.preventDefault();
  if (!demoMode) return;
  loginNotice.textContent = "Verificando la sesión de demostración…";
  try {
    const session = await api(
      "token?grant_type=password",
      "POST",
      Object.fromEntries(new FormData(loginForm)),
      true,
    );
    setStaffSession(session);
    await openStaffPanel();
  } catch {
    clearStaffSession();
    loginForm.hidden = false;
    staffPanel.hidden = true;
    loginNotice.textContent = "No se pudo ingresar a la demostración local.";
  }
};

googleLoginButton.onclick = async () => {
  if (demoMode) return;
  googleLoginButton.disabled = true;
  loginNotice.textContent = "Conectando con Google…";
  try {
    await window.StaffAuth.beginGoogleLogin({
      supabaseUrl: SUPABASE_URL,
      redirectTo: `${location.origin}/recepcion.html`,
    });
  } catch {
    googleLoginButton.disabled = false;
    loginNotice.textContent =
      "No se pudo iniciar el acceso con Google. Verificá que Google OAuth esté habilitado en Supabase.";
  }
};

async function restoreStaffAccess() {
  try {
    if (!demoMode) {
      const session = await window.StaffAuth.finishGoogleLogin({
        supabaseUrl: SUPABASE_URL,
        apiKey: SUPABASE_KEY,
      });
      if (session) setStaffSession(session);
    }
    if (!token) return;
    loginForm.hidden = true;
    googleLogin.hidden = true;
    loginNotice.textContent = "Restaurando sesión…";
    await openStaffPanel();
  } catch (error) {
    clearStaffSession();
    staffPanel.hidden = true;
    loginForm.hidden = !demoMode;
    googleLogin.hidden = demoMode;
    googleLoginButton.disabled = false;
    loginNotice.textContent =
      error?.code === "STAFF_UNAUTHORIZED"
        ? "Esta cuenta de Google no está habilitada para Recepción. Pedí al administrador del hotel que la autorice."
        : "No se pudo completar el acceso. Revisá la configuración de Google y que tu cuenta esté habilitada.";
  }
}

restoreStaffAccess();

const navButtons = Array.from(staffPanel.querySelectorAll("nav button"));
const views = [ordersView, editorForm, byId("code")];
navButtons.slice(0, 3).forEach((button, index) => {
  button.onclick = () => {
    views.forEach((view, viewIndex) => {
      view.hidden = index !== viewIndex;
      navButtons[viewIndex].classList.toggle("active", index === viewIndex);
    });
    if (index === 0) load();
  };
});

byId("logout").onclick = async () => {
  try {
    await api("logout", "POST", undefined, true);
  } finally {
    clearStaffSession();
    location.reload();
  }
};

byId("saveDraft").onclick = saveGuideDraft;
byId("previewGuide").onclick = renderGuidePreview;
byId("discardDraft").onclick = discardGuideDraft;
editorForm.addEventListener("input", () => {
  byId("draftStatus").textContent = "Hay cambios sin guardar.";
});
editorForm.onsubmit = async (event) => {
  event.preventDefault();
  if (!confirm("¿Publicar estos cambios en la guía del huésped?")) return;
  byId("saved").textContent = "Guardando…";
  let content;
  try {
    content = readGuideContent();
    await api("hotel_guide?id=eq.1", "PATCH", { content });
    apply(content);
  } catch {
    byId("saved").textContent =
      "No se pudo publicar. Revisá tu sesión y volvé a intentar.";
    return;
  }

  byId("saved").textContent = demoMode
    ? "Cambios guardados solo en esta demostración local."
    : "Publicado en Supabase. Recargá la guía del huésped para ver los cambios.";
  try {
    if (demoMode) localStorage.removeItem(draftKey);
    else if (draftExists)
      await api(
        `hotel_guide_drafts?staff_id=eq.${currentStaffId}`,
        "DELETE",
      );
    draftExists = false;
    byId("draftStatus").textContent = "";
  } catch {
    byId("draftStatus").textContent = demoMode
      ? "La guía se publicó, pero no se pudo borrar el borrador local de demostración."
      : "La guía se publicó, pero no se pudo borrar el borrador guardado en Supabase.";
  }
};

function chime() {
  if (!soundEnabled || !audio) return;
  [660, 880].forEach((frequency, index) => {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const start = audio.currentTime + index * 0.2;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.1, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.4);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.41);
  });
}

byId("sound").onclick = async () => {
  try {
    audio ??= new AudioContext();
    await audio.resume();
    soundEnabled = !soundEnabled;
    byId("sound").setAttribute("aria-pressed", String(soundEnabled));
    byId("sound").textContent = soundEnabled
      ? "Desactivar sonido"
      : "Activar sonido";
    chime();
  } catch {
    byId("sound").textContent = "Audio no disponible";
  }
};

byId("filter").onchange =
  byId("period").onchange =
  byId("ownerFilter").onchange =
  byId("roomQuery").oninput = render;
byId("refreshOrders").onclick = load;
byId("markSeen").onclick = () => {
  newRequestIds.clear();
  render();
};

function requireStaffLogin() {
  clearStaffSession();
  if (dashboardTimer) clearInterval(dashboardTimer);
  dashboardTimer = null;
  staffPanel.hidden = true;
  loginForm.hidden = false;
  loginNotice.textContent = "La sesión venció. Ingresá otra vez para continuar.";
}

async function load() {
  const request = ++version;
  try {
    const incoming = [];
    for (let offset = 0; ; offset += 500) {
      const page = await api(
        `hotel_orders?order=created_at.desc,id.desc&limit=500&offset=${offset}`,
      );
      if (request !== version) return;
      incoming.push(...page);
      if (page.length < 500) break;
    }
    const known = new Set(historyRows.map((row) => row.id));
    const arrivals = ready ? incoming.filter((row) => !known.has(row.id)) : [];
    arrivals.forEach((row) => newRequestIds.add(row.id));
    if (arrivals.length) chime();
    ready = true;
    historyRows = incoming;
    byId("sync").textContent =
      "Actualizado " +
      new Date().toLocaleTimeString("es-UY", zone) +
      " · próxima revisión en 15 s";
    if (!byId("list").contains(document.activeElement)) render();
  } catch (error) {
    if (error.status === 401) {
      requireStaffLogin();
      return;
    }
    byId("sync").textContent =
      "Sin actualizar. Revisá la conexión e intentá de nuevo.";
  }
}

function render() {
  const today = day(Date.now());
  const stats = byId("stats");
  const filter = byId("filter");
  const period = byId("period");
  const ownerFilter = byId("ownerFilter");
  const roomQuery = byId("roomQuery");
  const list = byId("list");
  stats.replaceChildren();
  ["Recibidos hoy", "Pendientes", "En curso", "Resueltos"].forEach(
    (label, index) => {
      const button = el("button", stats, label);
      button.type = "button";
      button.style.setProperty("--tone", tones[index]);
      const amount = historyRows.filter((row) =>
        index
          ? row.status === filter.options[index].value
          : day(row.created_at) === today,
      ).length;
      el("b", button, String(amount));
      button.onclick = () => {
        filter.selectedIndex = index;
        period.selectedIndex = index ? 0 : 1;
        ownerFilter.value = "all";
        roomQuery.value = "";
        render();
      };
    },
  );

  const query = roomQuery.value.trim().toLocaleLowerCase("es-UY");
  const rows = historyRows.filter((row) => {
    const searchable = [row.room, row.guest, row.message]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase("es-UY");
    const assignee = row.assigned_to || null;
    const ownerMatches =
      ownerFilter.value === "all" ||
      (ownerFilter.value === "unassigned" && !assignee) ||
      (ownerFilter.value === "mine" && assignee === currentStaffId) ||
      (ownerFilter.value === "other" && assignee && assignee !== currentStaffId);
    return (
      (!query || searchable.includes(query)) &&
      (!period.selectedIndex || day(row.created_at) === today) &&
      (!filter.selectedIndex || row.status === filter.value) &&
      ownerMatches
    );
  });
  byId("count").textContent = `${rows.length} de ${historyRows.length} pedidos`;
  const unseen = historyRows.filter((row) => newRequestIds.has(row.id)).length;
  byId("newCount").hidden = unseen === 0;
  byId("newCount").textContent = `${unseen} nuevos`;
  byId("markSeen").hidden = unseen === 0;
  list.replaceChildren();
  if (!rows.length) {
    el(
      "p",
      list,
      historyRows.length
        ? "No hay pedidos que coincidan con estos filtros."
        : "Todavía no hay solicitudes.",
    );
    return;
  }

  for (const row of rows) {
    const card = el("article", list);
    const info = el("div", card);
    el("b", info, `Hab. ${row.room} · ${row.guest}`);
    el(
      "span",
      info,
      new Date(row.created_at).toLocaleString("es-UY", zone),
    );
    if (newRequestIds.has(row.id)) {
      const badge = el("span", info, "Nuevo");
      badge.className = "new-badge";
    }
    el("p", card, row.message);
    const controls = el("div", card);
    controls.className = "order-controls";
    const state = el("select", controls);
    for (const option of Array.from(filter.options).slice(1))
      state.add(new Option(option.value, option.value));
    state.value = row.status;
    card.style.setProperty("--tone", tones[state.selectedIndex + 1]);
    state.setAttribute("aria-label", `Estado · habitación ${row.room}`);
    state.onchange = async () => {
      const previous = row.status;
      const next = state.value;
      state.disabled = true;
      try {
        await api(`hotel_orders?id=eq.${row.id}`, "PATCH", { status: next });
        row.status = next;
        byId("notice").textContent = "Estado actualizado.";
        state.blur();
        await load();
      } catch (error) {
        state.value = previous;
        state.disabled = false;
        if (error.status === 401) return requireStaffLogin();
        byId("notice").textContent =
          "No se pudo cambiar el estado. Revisá la conexión o tu sesión.";
      }
    };

    const assignee = row.assigned_to || null;
    const ownerTools = el("div", controls);
    ownerTools.className = "assignment-tools";
    const ownerState = el(
      "span",
      ownerTools,
      !assignmentAvailable
        ? "Asignación no disponible"
        : assignee === currentStaffId
          ? `A cargo: ${currentStaffLabel}`
          : assignee
            ? "Asignado a otra persona"
            : "Sin responsable",
    );
    ownerState.className = "assignment-state";
    const assign = el(
      "button",
      ownerTools,
      assignee === currentStaffId
        ? "Liberar"
        : assignee
          ? "Asignármelo"
          : "Tomar pedido",
    );
    assign.type = "button";
    assign.disabled = !assignmentAvailable;
    assign.onclick = async () => {
      const next = assignee === currentStaffId ? null : currentStaffId;
      assign.disabled = true;
      try {
        await api(`hotel_orders?id=eq.${row.id}`, "PATCH", {
          assigned_to: next,
        });
        row.assigned_to = next;
        byId("notice").textContent = next
          ? "Pedido asignado a tu usuario."
          : "Asignación liberada.";
        await load();
      } catch (error) {
        assign.disabled = false;
        if (error.status === 401) return requireStaffLogin();
        byId("notice").textContent =
          "No se pudo cambiar el responsable. Revisá la conexión o tu sesión.";
      }
    };
  }
}

function buildQrPanel() {
  const code = byId("code");
  const localPreview = Boolean(window.APP_DEMO);
  if (localPreview)
    el(
      "p",
      code,
      "Vista previa: este QR es temporal. Para imprimirlo, abrí este panel desde el dominio definitivo.",
    );
  const sign = el("div", code);
  sign.id = "sign";
  const logo = el("img", sign);
  logo.src = "brand.png";
  logo.alt = "Esplendor by Wyndham";
  el("h3", sign, "Montevideo Cervantes");
  el("p", sign, "Guía del huésped · Guia do hóspede · Guest guide");
  const qr = qrcode(0, "M");
  qr.addData(location.origin + "/");
  qr.make();
  const svg = qr.createSvgTag(7, 30);
  sign.insertAdjacentHTML("beforeend", svg);
  el("p", sign, location.origin + "/");
  const download = el("a", code, "Descargar QR");
  download.href = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  download.download = "guia.svg";
  download.className = "pill dark";
  if (!localPreview) {
    const print = el("button", code, "Imprimir cartel");
    print.type = "button";
    print.className = "pill dark";
    print.onclick = () => window.print();
  }
}

buildQrPanel();
