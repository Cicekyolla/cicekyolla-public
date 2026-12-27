import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

// Şehir dışı kargo ücretsizdir (API deliveryDecision.CARGO_FEE_MINOR = 0). İstanbul içi uzak bölgelerde araç ücreti
// olabildiği için şerit "ücretsiz kargo" sözünü yalnız şehir dışına bağlar.
test("ana sayfa şeridi ücretsiz kargoyu yalnız şehir dışı için söyler", () => {
  const s = src("components/home/UrgencyStrip.tsx");
  assert.ok(s.includes('"Şehir dışına ücretsiz kargo · '));
  assert.ok(!s.includes('"Ücretsiz kargo · '));
});

test("Türkiye Geneli Kargo sayfası ücretsiz kargoyu açıklamada ve üst metinde söyler", () => {
  const meta = /description: "([^"]+)"/.exec(src("app/kategori/turkiye-geneli-kargo/page.tsx"))?.[1] ?? "";
  assert.match(meta, /Türkiye geneline ücretsiz kargo/);
  assert.ok(meta.length >= 140 && meta.length <= 155, `açıklama uzunluğu ${meta.length}`);
  assert.ok(src("components/category/CargoCategoryExperience.tsx").includes("ücretsiz ve güvenli kargo"));
});
