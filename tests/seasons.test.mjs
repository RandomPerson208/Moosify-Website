import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { CATALOG } from "../catalog.js";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const loader = html.match(/<script>([\s\S]*?SEASONS[\s\S]*?)<\/script>/)[1];

// Runs the page's own season loader as if it were the given day.
function seasonsOn(day, search = "") {
  const on = [], written = [];
  class FakeDate extends Date { constructor() { super(`${day}T12:00:00`); } }
  new Function("Date", "location", "document", loader)(
    FakeDate, { search },
    { documentElement: { classList: { add: (name) => on.push(name) } }, write: (tag) => written.push(tag) }
  );
  assert.equal(written.length, on.length);
  return on.join("+");
}

test("Christmas ends Jan 10 and winter carries on to Jan 25", () => {
  assert.equal(seasonsOn("2026-11-30"), "");
  assert.equal(seasonsOn("2026-12-01"), "winter+christmas");
  assert.equal(seasonsOn("2026-12-25"), "winter+christmas");
  assert.equal(seasonsOn("2027-01-01"), "winter+christmas");
  assert.equal(seasonsOn("2027-01-10"), "winter+christmas");
  assert.equal(seasonsOn("2027-01-11"), "winter");
  assert.equal(seasonsOn("2027-01-25"), "winter");
  assert.equal(seasonsOn("2027-01-26"), "");
  assert.equal(seasonsOn("2027-07-04"), "");
});

test("?season= turns seasons off or forces one", () => {
  assert.equal(seasonsOn("2026-12-25", "?season=none"), "");
  assert.equal(seasonsOn("2027-07-04", "?season=winter"), "winter");
  assert.equal(seasonsOn("2027-07-04", "?season=christmas"), "winter+christmas");
});

test("every season has its files", () => {
  for (const [, name] of loader.matchAll(/name: "([\w-]+)"/g)) {
    for (const file of ["theme.css", "theme.js"]) assert.ok(existsSync(new URL(`../${name}/${file}`, import.meta.url)), `${name}/${file}`);
  }
});

// An id the server does not know makes it refuse the whole cart, so a typo here would stop carts from saving.
test("presents that go in the sack are real, free products", async () => {
  const theme = await readFile(new URL("../christmas/theme.js", import.meta.url), "utf8");
  const ids = [...theme.matchAll(/"(gift-[\w-]+)"/g)].map(([, id]) => id);
  assert.equal(ids.length, 2);
  for (const id of ids) assert.equal(CATALOG.get(id)?.price, 0, id);
});
