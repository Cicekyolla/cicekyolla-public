// lib/globalMahalleTopla.test.ts — MAHALLE TOPLAMA (19 Ara 2026): az talep gören 8 dilde (fr nl it es pt zh ja ko)
// İstanbul mahalle sayfası ilçe sayfasına toplanır: tek adım 301, hreflang kümesinde yok, ızgarada yok, sitemap'te yok.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CONSOLIDATED_NEIGHBORHOOD_LOCALES, districtKeyOf, isConsolidatedNeighborhood, isNeighborhoodKey,
  limitNeighborhoodTiles, NEIGHBORHOOD_CATEGORY_TILE_LIMIT,
} from "./global/neighborhoodConsolidation.ts";
import { commercialRedirectTarget } from "./global/commercialUrl.ts";
import { locationHreflangFamily } from "./global/hreflangFamily.ts";

const oku = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const ACIK = new Set(["en", "de", "fr", "it", "nl", "es", "pt", "ru"]);
const LIVE = new Set(["istanbul", "istanbul/kadikoy", "istanbul/kadikoy/caferaga-mah", "istanbul/maltepe/zumrutevler-mah"]);
const abs = (p: string) => `https://www.cicekyolla.com.tr${p}`;

test("toplanan diller: yalnız 8 az talepli dil; EN RU DE AR AZ değişmez", () => {
  assert.deepEqual([...CONSOLIDATED_NEIGHBORHOOD_LOCALES].sort(), ["es", "fr", "it", "ja", "ko", "nl", "pt", "zh"]);
  for (const l of ["en", "ru", "de", "ar", "az"]) assert.equal(isConsolidatedNeighborhood(l, "istanbul/kadikoy/caferaga-mah"), false, l);
  assert.equal(isConsolidatedNeighborhood("fr", "istanbul/kadikoy/caferaga-mah"), true);
  assert.equal(isConsolidatedNeighborhood("fr", "istanbul/kadikoy"), false, "ilçe toplanmaz");
  assert.equal(isConsolidatedNeighborhood("fr", "istanbul"), false, "şehir toplanmaz");
  assert.equal(isConsolidatedNeighborhood("fr", "hotel-delivery"), false, "niyet sayfası toplanmaz");
  assert.equal(isNeighborhoodKey("istanbul/kadikoy/Caferaga"), false, "geçersiz parça");
  assert.equal(districtKeyOf("istanbul/kadikoy/caferaga-mah"), "istanbul/kadikoy");
  assert.equal(districtKeyOf("istanbul/kadikoy"), null);
});

test("301: toplanan açık dilde eski ve ticari mahalle adresi → ilçenin ticari adresi (tek adım)", () => {
  assert.equal(commercialRedirectTarget("/fr/istanbul/kadikoy/caferaga-mah", LIVE, ACIK), "/fr/livraison-fleurs-kadikoy-istanbul");
  assert.equal(commercialRedirectTarget("/fr/livraison-fleurs-caferaga-kadikoy-istanbul", LIVE, ACIK), "/fr/livraison-fleurs-kadikoy-istanbul");
  assert.equal(commercialRedirectTarget("/es/envio-de-flores-zumrutevler-maltepe-estambul", LIVE, ACIK), null, "ilçe yayında değil → yönlendirme yok (301→404 yok)");
  assert.equal(commercialRedirectTarget("/pt/istanbul/kadikoy/caferaga-mah/", LIVE, ACIK), "/pt/entrega-de-flores-kadikoy-istambul");
  // Hedef bir daha yönlenmez.
  assert.equal(commercialRedirectTarget("/fr/livraison-fleurs-kadikoy-istanbul", LIVE, ACIK), null, "ilçe ticari adresi kendi sayfası");
  assert.equal(commercialRedirectTarget("/fr/livraison-fleurs-istanbul", LIVE, ACIK), null, "merkez kendi sayfası");
});

test("301: toplanmayan diller bugünkü gibi (EN/DE/RU mahalle ticari adrese, ticari adres kendi sayfası)", () => {
  assert.equal(commercialRedirectTarget("/en/istanbul/kadikoy/caferaga-mah", LIVE, ACIK), "/en/flower-delivery-caferaga-kadikoy-istanbul");
  assert.equal(commercialRedirectTarget("/de/istanbul/kadikoy/caferaga-mah", LIVE, ACIK), "/de/blumen-verschicken-caferaga-kadikoy-istanbul");
  assert.equal(commercialRedirectTarget("/en/flower-delivery-caferaga-kadikoy-istanbul", LIVE, ACIK), null);
  assert.equal(commercialRedirectTarget("/ru/dostavka-tsvetov-caferaga-kadikoy-stambul", LIVE, ACIK), null);
});

test("301: kapalı toplanan dilde ticari mahalle adresi → eski ilçe adresi; boş küme → bugünkü davranış", () => {
  const kapali = new Set(["en"]);
  assert.equal(commercialRedirectTarget("/it/consegna-fiori-caferaga-kadikoy-istanbul", LIVE, kapali), "/it/istanbul/kadikoy");
  assert.equal(commercialRedirectTarget("/it/istanbul/kadikoy/caferaga-mah", LIVE, kapali), null, "kapalı dil eski adresi middleware'de yönlenmez (sayfa 301'i)");
  const yok = new Set<string>();
  assert.equal(commercialRedirectTarget("/fr/istanbul/kadikoy/caferaga-mah", LIVE, ACIK, yok), "/fr/livraison-fleurs-caferaga-kadikoy-istanbul");
  assert.equal(commercialRedirectTarget("/fr/livraison-fleurs-caferaga-kadikoy-istanbul", LIVE, ACIK, yok), null);
});

test("hreflang: mahalle kümesinde toplanan dillerin sürümü yok; ilçe kümesi tam", () => {
  const locales = ["en", "de", "fr", "ja", "ru", "ko"].map((locale) => ({ locale, indexable: true }));
  const mahalle = locationHreflangFamily("istanbul/kadikoy/caferaga-mah", "/kadikoy/caferaga-cicek-siparisi", locales, abs)!;
  assert.deepEqual(Object.keys(mahalle).sort(), ["de", "en", "ru", "tr", "x-default"].sort());
  const ilce = locationHreflangFamily("istanbul/kadikoy", "/kadikoy-cicek-siparisi", locales, abs)!;
  for (const l of ["en", "de", "fr", "ja", "ru", "ko", "tr"]) assert.ok(ilce[l], `ilçe kümesinde ${l}`);
});

test("kaynak bağları: sitemap, ızgara, sayfa 301'i ve pageLanguages toplamayı kullanır", () => {
  const sitemap = oku("./global/sitemap.ts");
  assert.match(sitemap, /filter\(\(g\) => !isConsolidatedNeighborhood\(locale, g\.page_key\)\)/);
  const nav = oku("./global/locationNav.tsx");
  assert.match(nav, /visible = items\.filter\(\(it\) => !isConsolidatedNeighborhood/);
  assert.match(nav, /\{visible\.map\(/);
  const page = oku("./global/page.tsx");
  assert.match(page, /parsed\.kind === "page" && isConsolidatedNeighborhood\(locale, parsed\.key\)/);
  assert.match(page, /permanentRedirect\(withQuery\(canonicalLocationPath\(locale, districtRow\)/);
  assert.match(page, /!isConsolidatedNeighborhood\(alt\.locale, row\.page_key\)/);
  const mw = oku("./global/commercialRedirect.ts");
  assert.match(mw, /CONSOLIDATED_NEIGHBORHOOD_LOCALES\.has\(m\[1\]\)\) return isCommercialSlugCandidate/);
});

test("mahalle sayfası kategori kartı: en çok ürünlü 12, sıra korunur; diğer sayfalar aynen", () => {
  const tiles = Array.from({ length: 20 }, (_, i) => ({ slug: `k${i}`, count: i % 5 === 0 ? 1 : 100 - i }));
  const out = limitNeighborhoodTiles("neighborhood", tiles);
  assert.equal(out.length, NEIGHBORHOOD_CATEGORY_TILE_LIMIT);
  assert.ok(out.every((t) => t.count > 1), "en az ürünlüler düşer");
  const idx = out.map((t) => tiles.indexOf(t));
  assert.deepEqual(idx, [...idx].sort((a, b) => a - b), "gelen sıra korunur");
  assert.equal(limitNeighborhoodTiles("district", tiles).length, 20);
  assert.equal(limitNeighborhoodTiles("city", tiles).length, 20);
  assert.equal(limitNeighborhoodTiles(undefined, tiles).length, 20);
  assert.equal(limitNeighborhoodTiles("neighborhood", tiles.slice(0, 5)).length, 5);
  assert.match(oku("./global/page.tsx"), /const tiles = limitNeighborhoodTiles\(loc\?\.kind, locationTiles\(catalog, plan, cargo\)\);/);
});
