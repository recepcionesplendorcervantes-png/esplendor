const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const migrationDirectory = path.join(__dirname, "..", "supabase", "migrations");
const migration = fs.readFileSync(
  path.join(migrationDirectory, "20261217190000_order_assignment.sql"),
  "utf8",
);
const draftMigration = fs.readFileSync(
  path.join(migrationDirectory, "20261217200000_staff_guide_drafts.sql"),
  "utf8",
);
const guestPage = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const guestScript = fs.readFileSync(path.join(__dirname, "..", "index.js"), "utf8");
const staffPage = fs.readFileSync(path.join(__dirname, "..", "recepcion.html"), "utf8");

test("order assignment is nullable and restricted to authorized staff", () => {
  assert.match(migration, /add column assigned_to uuid/i);
  assert.match(migration, /references public\.hotel_staff\s*\(id\)/i);
  assert.match(migration, /on delete set null/i);
  assert.match(migration, /create index hotel_orders_assigned_to_idx/i);
  assert.doesNotMatch(migration, /\b(drop table|truncate|delete from)\b/i);
});

test("guide drafts are persisted per staff user behind row-level security", () => {
  assert.match(draftMigration, /create table public\.hotel_guide_drafts/i);
  assert.match(draftMigration, /staff_id uuid primary key/i);
  assert.match(draftMigration, /references public\.hotel_staff\s*\(id\)/i);
  assert.match(draftMigration, /enable row level security/i);
  assert.match(draftMigration, /for all\s+to authenticated/i);
  assert.match(draftMigration, /staff_id = \(select auth\.uid\(\)\)/i);
  assert.match(draftMigration, /revoke all .* from anon, public/i);
  assert.doesNotMatch(draftMigration, /grant .* to anon/i);
});

test("staff order alerts are isolated to the reception page", () => {
  assert.doesNotMatch(
    guestPage,
    /recepcion\.js|id="(?:newCount|markSeen|assignmentNotice|sound)"/i,
  );
  assert.doesNotMatch(guestScript, /newCount|markSeen|assignmentNotice|soundEnabled/i);
  assert.match(staffPage, /src="recepcion\.js"/i);
  assert.match(staffPage, /id="newCount"/i);
  assert.match(staffPage, /id="markSeen"/i);
});
