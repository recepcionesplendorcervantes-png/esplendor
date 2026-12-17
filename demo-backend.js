(() => {
  const hostname = String(location.hostname || "")
    .toLowerCase()
    .replace(/^\[|\]$/g, "");
  const localHost =
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    /^127(?:\.\d{1,3}){3}$/.test(hostname) ||
    hostname === "::1" ||
    hostname.endsWith(".e2b.app");
  // Arena previews and local development are always isolated from the live DB.
  window.APP_DEMO = localHost;
  if (!window.APP_DEMO) return;

  const databaseKey = "esplendor.demo.database.v1";
  const demoIdentityKey = "esplendor.demo.staff.v1";
  const statuses = ["Pendiente", "En curso", "Resuelto"];

  function identityForEmail(value) {
    const email = String(value || "recepcion@example.test").trim().toLowerCase();
    let hash = 2166136261;
    for (const character of email) {
      hash ^= character.charCodeAt(0);
      hash = Math.imul(hash, 16777619);
    }
    return {
      id: `demo-staff-${(hash >>> 0).toString(16).padStart(8, "0")}`,
      email,
    };
  }

  function currentIdentity() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(demoIdentityKey) || "null");
      if (saved?.id?.startsWith("demo-staff-") && saved.email) return saved;
    } catch {}
    return identityForEmail("recepcion@example.test");
  }

  function copy(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function readDatabase() {
    try {
      const saved = JSON.parse(localStorage.getItem(databaseKey) || "null");
      if (saved && Array.isArray(saved.orders) && saved.guide) return saved;
    } catch {}
    return { guide: {}, orders: [] };
  }

  let database = readDatabase();

  function persist() {
    localStorage.setItem(databaseKey, JSON.stringify(database));
  }

  function makeId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (part) => {
      const value = Math.floor(Math.random() * 16);
      return (part === "x" ? value : (value & 3) | 8).toString(16);
    });
  }

  function validateRequest(body) {
    const guest = String(body?.guest_name || "").trim();
    const room = String(body?.room_number || "").trim();
    const message = String(body?.details || "").trim();
    if (guest.length < 1 || guest.length > 80) throw Error("guest_name");
    if (room.length < 1 || room.length > 10) throw Error("room_number");
    if (message.length < 1 || message.length > 600) throw Error("details");
    return { guest, room, message };
  }

  window.demoApi = async (path, method = "GET", body) => {
    database = readDatabase();
    const [resource, query = ""] = path.split("?", 2);
    const params = new URLSearchParams(query);

    if (resource === "token" && params.get("grant_type") === "password") {
      const identity = identityForEmail(body?.email);
      try {
        sessionStorage.setItem(demoIdentityKey, JSON.stringify(identity));
      } catch {}
      return {
        access_token: `${identity.id}-access-token`,
        refresh_token: `${identity.id}-refresh-token`,
        expires_in: 3600,
      };
    }
    if (resource === "token" && params.get("grant_type") === "refresh_token") {
      const identity = currentIdentity();
      return {
        access_token: `${identity.id}-refreshed-token`,
        refresh_token: `${identity.id}-refresh-token`,
        expires_in: 3600,
      };
    }
    if (resource === "logout") {
      try {
        sessionStorage.removeItem(demoIdentityKey);
      } catch {}
      return null;
    }
    if (resource === "user" && method === "GET") return currentIdentity();
    if (resource === "hotel_staff" && method === "GET")
      return [{ id: currentIdentity().id }];
    if (resource === "hotel_guide" && method === "GET")
      return [{ id: 1, content: copy(database.guide) }];
    if (resource === "hotel_guide" && method === "PATCH") {
      database.guide = copy(body?.content || {});
      persist();
      return [{ id: 1, content: copy(database.guide) }];
    }
    if (resource === "rpc/hotel_request" && method === "POST") {
      const { guest, room, message } = validateRequest(body);
      const order = {
        id: makeId(),
        created_at: new Date().toISOString(),
        guest,
        room,
        message,
        status: "Pendiente",
        assigned_to: null,
      };
      database.orders.unshift(order);
      persist();
      return order.id;
    }
    if (resource === "rpc/hotel_track" && method === "POST") {
      const receipts = Array.isArray(body?.receipts) ? body.receipts : [];
      if (receipts.length > 50) throw Error("too_many_receipts");
      const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
      return receipts.flatMap((id) => {
        const order = database.orders.find(
          (item) => item.id === id && Date.parse(item.created_at) > cutoff,
        );
        return order ? [{ receipt: order.id, state: order.status }] : [];
      });
    }
    if (resource === "hotel_orders" && method === "GET") {
      const offset = Math.max(0, Number(params.get("offset") || 0));
      const limit = Math.min(500, Math.max(1, Number(params.get("limit") || 500)));
      return copy(database.orders)
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        .slice(offset, offset + limit);
    }
    if (resource === "hotel_orders" && method === "PATCH") {
      const id = params.get("id")?.replace(/^eq\./, "");
      const order = database.orders.find((item) => item.id === id);
      if (!order) return [];
      let changed = false;
      if (Object.prototype.hasOwnProperty.call(body || {}, "status")) {
        if (!statuses.includes(body.status)) return [];
        order.status = body.status;
        changed = true;
      }
      if (Object.prototype.hasOwnProperty.call(body || {}, "assigned_to")) {
        const assignee = body.assigned_to || null;
        if (assignee !== null && !String(assignee).startsWith("demo-staff-")) return [];
        order.assigned_to = assignee;
        changed = true;
      }
      if (!changed) return [];
      persist();
      return [copy(order)];
    }

    throw Error(`Demo endpoint not implemented: ${method} ${path}`);
  };

  window.resetDemoData = () => {
    localStorage.removeItem(databaseKey);
    localStorage.removeItem("esplendor.demo.receipts");
    localStorage.removeItem("esplendor.demo.guideDraft.v1");
    try {
      sessionStorage.removeItem("esplendor.staff.session.v1");
      sessionStorage.removeItem(demoIdentityKey);
    } catch {}
    database = { guide: {}, orders: [] };
  };
})();
