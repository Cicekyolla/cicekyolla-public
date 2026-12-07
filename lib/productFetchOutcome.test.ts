import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isDefinitiveMiss, ProductApiUnavailableError } from "./productFetchOutcome.ts";

const oku = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");

test("kesin 'yok': 404, 410, 422 (geçersiz slug), 400", () => {
  for (const s of [400, 404, 410, 422]) assert.equal(isDefinitiveMiss(s), true, String(s));
});

test("'yok' değil: sunucu hatası, yetki, süre aşımı, hız sınırı, başarılı yanıt", () => {
  for (const s of [200, 304, 401, 403, 408, 425, 429, 500, 502, 503, 504]) {
    assert.equal(isDefinitiveMiss(s), false, String(s));
  }
});

test("hata nesnesi slug'ı taşır ve adıyla ayırt edilir", () => {
  const e = new ProductApiUnavailableError("beyaz-pembe-gul");
  assert.ok(e instanceof Error);
  assert.equal(e.name, "ProductApiUnavailableError");
  assert.equal(e.slug, "beyaz-pembe-gul");
});

test("kaynak nöbeti: ürün okuması ulaşılamama durumunu ayırır, varsayılan davranış null kalır", () => {
  const src = oku("./api.ts");
  const start = src.indexOf("export async function fetchProductBySlug(");
  const body = src.slice(start, src.indexOf("\n}\n", start));
  assert.match(body, /isDefinitiveMiss\(res\.status\)/, "kesin 'yok' yanıtı ayrılır");
  assert.match(body, /opts\?\.strict === true && unreachable/, "hata yalnız strict çağrıda fırlatılır");
  assert.match(body, /return null;\s*$/, "varsayılan sonuç null (diğer çağıranlar değişmez)");
});

test("kaynak nöbeti: ürün sayfası strict okumayı kullanır", () => {
  const src = oku("../app/urun/[slug]/page.tsx");
  const start = src.indexOf("export default async function ProductPage");
  assert.match(src.slice(start, start + 900), /fetchProductBySlugStrict\(params\.slug\)/);
});
