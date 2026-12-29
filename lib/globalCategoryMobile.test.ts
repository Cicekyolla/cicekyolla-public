// GLOBAL — kategori sayfası telefonda ürünü üste alır; pasta "Taze Çiçek" etiketi taşımaz.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isCakeProduct } from "./cakeProduct.ts";
import { GLOBAL_LOCALES } from "./global/config.ts";
import { GLOBAL_DICTS } from "./i18n/dicts.ts";
import tr from "./i18n/dict/tr.ts";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("pasta: yalnız gift tipi + TR slug'da pasta kelimesi", () => {
  assert.equal(isCakeProduct({ productType: "gift", slug: "valeria-cikolata-akitmali-krem-rozetli-pasta" }), true);
  assert.equal(isCakeProduct({ productType: "flower", slug: "jana-kirmizi-gul-katli-pasta-aranjmani" }), false, "çiçek aranjmanı");
  assert.equal(isCakeProduct({ productType: "gift", slug: "pastel-hediye-kutusu" }), false, "pastel ≠ pasta");
  assert.equal(isCakeProduct({ slug: "kremali-pasta" }), false, "tip bilinmiyorsa eski davranış");
});

test("pasta etiketi gül/taze çiçek kuralından önce; 14 dilde metin var", () => {
  const card = read("../components/home/ProductCard.tsx");
  const cake = card.indexOf('t("card.tag.cake")');
  assert.ok(cake > 0 && cake < card.indexOf('t("card.tag.roses")') && cake < card.indexOf('t("card.tag.fresh")'));
  assert.equal((tr as Record<string, string>)["card.tag.cake"], "Pasta");
  for (const l of GLOBAL_LOCALES) assert.ok((GLOBAL_DICTS[l] as Record<string, string>)["card.tag.cake"]?.length > 0, l);
});

test("kategori bağlantıları telefonda tek satır kayar, sm ve üstünde ızgara; DOM sırası aynı", () => {
  const page = read("./global/page.tsx");
  const at = page.indexOf("data-category-discovery");
  const block = page.slice(at, page.indexOf("<GlobalPagination locale={locale} pagination={locationPagination(categoryBase", at));
  assert.match(block, /flex gap-2 overflow-x-auto[^"]*sm:grid sm:grid-cols-3[^"]*md:grid-cols-4/);
  assert.match(block, /max-sm:sr-only/);
  assert.ok(block.indexOf("ilgili.map") < block.indexOf("cards.map"));
});
