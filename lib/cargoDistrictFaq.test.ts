// SEO kazısı iş 8 (14 Ara 2026): İstanbul dışı ilçe SSS pilotu — gerçek veri, metin kuralları.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cargoDistrictFaq, cargoFaqJsonLd, isCargoFaqPilot, neighborhoodLabel, CARGO_FAQ_PILOT } from "./cargoDistrictFaq.ts";

const sample = () => cargoDistrictFaq({
  district: "Hassa", city: "Hatay",
  neighborhoods: ["Aktepe Mah", "Bintaş Mah", "Aktepe Mah", "Ardıçlı Mah", "Gazelli Mah", "Karaçağıl Mah", "Kırıkhan Yolu Mah", "Söğütlüöz Mah", "Yeşilpınar Mah", "Zeytinoba Mah"],
  products: ["Prestige Beyaz Orkide", "Pembe Zambak Rüyası", "Dekoratif Lilyum Saksı Serisi", "Dördüncü"],
});

test("pilot tam 10 ilçe, İstanbul yok", () => {
  assert.equal(CARGO_FAQ_PILOT.size, 10);
  for (const p of CARGO_FAQ_PILOT) assert.ok(!p.startsWith("/istanbul"));
  assert.equal(isCargoFaqPilot("/hatay/hassa/"), true);
  assert.equal(isCargoFaqPilot("/hatay/antakya"), false);
});

test("4 soru; mahalle sayısı gerçek ve tekilleştirilmiş, ürün en çok 3", () => {
  const f = sample();
  assert.equal(f.length, 4);
  assert.match(f[0].q, /^Hassa'ya çiçek siparişi/);
  assert.match(f[2].a, /9 mahallenin tümüne/);
  assert.match(f[2].a, /Aktepe Mahallesi/);
  assert.doesNotMatch(f[3].a, /Dördüncü/);
});

test("metin kuralları: anahtar kelimeler var, yasaklılar yok", () => {
  const all = sample().map((x) => x.q + " " + x.a).join(" ");
  for (const w of ["çiçekçi", "çiçek siparişi", "taze çiçek", "1–3 iş günü"]) assert.ok(all.includes(w), w);
  for (const bad of [/₺/, /\bTL\b/, /ücretsiz/i, /çiçek sepeti/i, /en iyi/i, /dakika/i]) assert.doesNotMatch(all, bad);
});

test("veri yoksa uydurma yok: mahalle/ürün sorusu düşer", () => {
  const f = cargoDistrictFaq({ district: "Genç", city: "Bingöl", neighborhoods: [], products: [] });
  assert.equal(f.length, 2);
  assert.equal(cargoDistrictFaq({ district: "", city: "X", neighborhoods: [], products: [] }).length, 0);
  assert.equal(cargoFaqJsonLd([]), null);
  assert.match(cargoFaqJsonLd(f)!, /"FAQPage"/);
});

test("mahalle etiketi", () => {
  assert.equal(neighborhoodLabel("Aksorguç Mah"), "Aksorguç Mahallesi");
  assert.equal(neighborhoodLabel("Yeşilköy Köyü"), "Yeşilköy Köyü");
  assert.equal(neighborhoodLabel("Abdoğlu Mah (cennet Köyü)"), "Abdoğlu Mahallesi (Cennet Köyü)");
  assert.equal(neighborhoodLabel("Aile Mah (ıhlamur Köyü)"), "Aile Mahallesi (Ihlamur Köyü)");
});

test("sayfa bağlantısı: yalnız kargo + ilçe + operatör SSS yokken + pilot", () => {
  const src = readFileSync(join(process.cwd(), "app/[...slug]/page.tsx"), "utf8");
  assert.ok(src.includes("(showcase?.items ?? []).map((p) => p.name)"));
  assert.ok(src.includes("cargoMode && parts.length === 2 && !(page.faq && page.faq.length > 0) && isCargoFaqPilot("));
});
