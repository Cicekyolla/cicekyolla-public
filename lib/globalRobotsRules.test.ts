// GLOBAL TARAMA TUZAĞI (14 Ara 2026) — robots.txt süzgeç kuralları.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { globalFilterDisallows } from "./global/robotsRules.ts";
import { GLOBAL_LOCALES } from "./global/config.ts";

/** Google robots eşleşmesi (yalnız * joker, önek eşleşmesi). */
function blocked(path: string, rules: string[]): boolean {
  return rules.some((r) => new RegExp("^" + r.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")).test(path));
}

test("13 dilin her birinde ?category= ve &category= kapalı", () => {
  const rules = globalFilterDisallows();
  assert.equal(rules.length, GLOBAL_LOCALES.length * 2);
  for (const l of GLOBAL_LOCALES) {
    assert.ok(blocked(`/${l}/flower-delivery-kadikoy-istanbul?category=bouquets`, rules), `${l} ?category`);
    assert.ok(blocked(`/${l}/x?page=2&category=roses`, rules), `${l} &category`);
  }
});

test("sayfalama, süzgeçsiz sayfa ve TR adresleri açık kalır", () => {
  const rules = globalFilterDisallows();
  for (const p of [
    "/en/flower-delivery-kadikoy-istanbul",
    "/en/flower-delivery-kadikoy-istanbul?page=2",
    "/ru/dostavka-tsvetov-kadikoy-stambul",
    "/kadikoy-cicek-siparisi",
    "/kadikoy-cicek-siparisi?category=guller",
    "/kategori/guller?page=2",
    "/en/product/101-red-roses",
  ]) assert.ok(!blocked(p, rules), p);
});

test("app/robots.ts kuralları kullanır; allow '/' ve sitemap korunur", () => {
  const src = readFileSync(new URL("../app/robots.ts", import.meta.url), "utf8");
  assert.match(src, /allow: "\/"/);
  assert.match(src, /disallow: globalFilterDisallows\(\)/);
  assert.match(src, /sitemap: absoluteUrl\("\/sitemap\.xml"\)/);
});
