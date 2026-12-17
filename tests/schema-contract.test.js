const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const migration = fs.readFileSync(
  path.join(
    __dirname,
    "..",
    "supabase",
    "migrations",
    "20261217190000_order_assignment.sql",
  ),
  "utf8",
);

test("order assignment is nullable and restricted to authorized staff", () => {
  assert.match(migration, /add column assigned_to uuid/i);
  assert.match(migration, /references public\.hotel_staff\s*\(id\)/i);
  assert.match(migration, /on delete set null/i);
  assert.match(migration, /create index hotel_orders_assigned_to_idx/i);
  assert.doesNotMatch(migration, /\b(drop table|truncate|delete from)\b/i);
});
