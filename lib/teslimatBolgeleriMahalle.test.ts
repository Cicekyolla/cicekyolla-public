// lib/teslimatBolgeleriMahalle.test.ts — Teslimat bölgeleri: İstanbul'da sayfası olmayan mahalleye bağ verilmez (19 Ara 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { neighborhoodHref } from "./internalHref.ts";

const harita: Record<string, string> = { "/istanbul/kadikoy/caferaga-mah": "/kadikoy/caferaga-cicek-siparisi" };
const to = (p: string) => harita[p] ?? p;

test("İstanbul: taşınmış mahalle yeni adrese, haritada olmayan (sayfası yok) → bağ yok", () => {
  assert.equal(neighborhoodHref("İstanbul", "/istanbul/kadikoy/caferaga-mah", to), "/kadikoy/caferaga-cicek-siparisi");
  assert.equal(neighborhoodHref("İstanbul", "/istanbul/besiktas/nisantasi-mah", to), null);
  assert.equal(neighborhoodHref("İstanbul", "/istanbul/sisli/bomonti-mah", to), null);
});

test("diğer şehirler aynen", () => {
  assert.equal(neighborhoodHref("Ankara", "/ankara/cankaya/kizilay-mah", to), "/ankara/cankaya/kizilay-mah");
});
