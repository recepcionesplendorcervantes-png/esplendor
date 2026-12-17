const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(
  path.join(__dirname, "..", "demo-backend.js"),
  "utf8",
);
const guideSource = fs.readFileSync(
  path.join(__dirname, "..", "guide.js"),
  "utf8",
);

class MemoryStorage {
  #items = new Map();
  getItem(key) {
    return this.#items.get(key) ?? null;
  }
  setItem(key, value) {
    this.#items.set(key, String(value));
  }
  removeItem(key) {
    this.#items.delete(key);
  }
}

function startDemo(
  hostname = "localhost",
  search = "",
  localStorage = new MemoryStorage(),
  sessionStorage = new MemoryStorage(),
) {
  let nextId = 1;
  const context = {
    window: {},
    location: { hostname, search },
    URLSearchParams,
    localStorage,
    sessionStorage,
    Date,
    Math,
    crypto: {
      randomUUID: () =>
        `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`,
    },
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return context;
}

test("local and Arena preview hosts are isolated from the live database", () => {
  for (const hostname of ["localhost", "app.localhost", "127.0.0.1", "127.0.4.8", "::1", "[::1]", "8080-sandbox.e2b.app"]) {
    const context = startDemo(hostname);
    assert.equal(context.window.APP_DEMO, true, hostname);
  }

  for (const hostname of ["esplendor-nine.vercel.app", "hotel.example.com", "evil-e2b.app.example.net"]) {
    const context = startDemo(hostname);
    assert.equal(context.window.APP_DEMO, false, hostname);
    assert.equal(context.window.demoApi, undefined);
  }
  const productionWithDemoQuery = startDemo("esplendor-nine.vercel.app", "?demo=1");
  assert.equal(productionWithDemoQuery.window.APP_DEMO, false);
});

test("the app routes demo requests to local storage instead of fetch", async () => {
  const context = startDemo();
  vm.runInContext(guideSource, context);
  const id = await vm.runInContext(
    'api("rpc/hotel_request", "POST", { guest_name: "Test", room_number: "1", details: "Demo only" })',
    context,
  );
  assert.match(id, /^[0-9a-f-]{36}$/);
});

test("demo requests can be created, listed and tracked without Supabase", async () => {
  const context = startDemo();
  const demoApi = context.window.demoApi;
  const id = await demoApi("rpc/hotel_request", "POST", {
    guest_name: "Huésped de prueba",
    room_number: "808",
    details: "Solicito toallas de prueba.",
  });

  assert.match(id, /^[0-9a-f-]{36}$/);
  const [order] = await demoApi(
    "hotel_orders?order=created_at.desc,id.desc&limit=500&offset=0",
  );
  assert.equal(order.id, id);
  assert.equal(order.status, "Pendiente");
  assert.equal(order.assigned_to, null);

  const [staff] = await demoApi("hotel_staff");
  const user = await demoApi("user", "GET", undefined, true);
  assert.equal(staff.id, user.id);
  const [assigned] = await demoApi(`hotel_orders?id=eq.${id}`, "PATCH", {
    assigned_to: user.id,
  });
  assert.equal(assigned.assigned_to, user.id);
  const [released] = await demoApi(`hotel_orders?id=eq.${id}`, "PATCH", {
    assigned_to: null,
  });
  assert.equal(released.assigned_to, null);

  await demoApi(`hotel_orders?id=eq.${id}`, "PATCH", { status: "En curso" });
  const [tracked] = await demoApi("rpc/hotel_track", "POST", {
    receipts: [id],
  });
  assert.equal(tracked.receipt, id);
  assert.equal(tracked.state, "En curso");
});

test("demo staff accounts are separate while sharing the same order store", async () => {
  const sharedStorage = new MemoryStorage();
  const first = startDemo("localhost", "", sharedStorage);
  const second = startDemo("localhost", "", sharedStorage);

  await first.window.demoApi("token?grant_type=password", "POST", {
    email: "one@example.test",
    password: "demo-only",
  });
  await second.window.demoApi("token?grant_type=password", "POST", {
    email: "two@example.test",
    password: "demo-only",
  });
  const firstUser = await first.window.demoApi("user");
  const secondUser = await second.window.demoApi("user");
  assert.notEqual(firstUser.id, secondUser.id);

  const id = await first.window.demoApi("rpc/hotel_request", "POST", {
    guest_name: "Huésped demo",
    room_number: "12",
    details: "Prueba multiusuario",
  });
  await first.window.demoApi(`hotel_orders?id=eq.${id}`, "PATCH", {
    assigned_to: firstUser.id,
  });
  const [visibleToSecondWorker] = await second.window.demoApi("hotel_orders");
  assert.equal(visibleToSecondWorker.id, id);
  assert.equal(visibleToSecondWorker.assigned_to, firstUser.id);
  assert.notEqual(visibleToSecondWorker.assigned_to, secondUser.id);
});

test("demo mode enforces order limits and supports guide drafts", async () => {
  const context = startDemo();
  const demoApi = context.window.demoApi;

  await assert.rejects(
    demoApi("rpc/hotel_request", "POST", {
      guest_name: "Test",
      room_number: "",
      details: "Pedido",
    }),
  );

  await demoApi("hotel_guide?id=eq.1", "PATCH", {
    content: { "0,0,1": "Horario de demostración" },
  });
  const [guide] = await demoApi("hotel_guide");
  assert.equal(guide.content["0,0,1"], "Horario de demostración");

  context.localStorage.setItem("esplendor.demo.receipts", "[]");
  context.localStorage.setItem("esplendor.demo.guideDraft.v1", "draft");
  context.window.resetDemoData();
  assert.equal(context.localStorage.getItem("esplendor.demo.receipts"), null);
  assert.equal(context.localStorage.getItem("esplendor.demo.guideDraft.v1"), null);
  const [emptyGuide] = await demoApi("hotel_guide");
  const orders = await demoApi("hotel_orders?limit=500&offset=0");
  assert.deepEqual(JSON.parse(JSON.stringify(emptyGuide.content)), {});
  assert.equal(orders.length, 0);
});
