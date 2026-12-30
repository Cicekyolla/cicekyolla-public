// "Kayıt yok" ile "okunamadı" ayrımı: blog yazısı, yer sayfası ve /sayfa/N (30 Ara 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ContentApiUnavailableError } from "./productFetchOutcome.ts";

const oku = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8").replace(/\r\n/g, "\n");

test("hata nesnesi neyin okunamadığını taşır", () => {
  const e = new ContentApiUnavailableError("/blog/x");
  assert.ok(e instanceof Error);
  assert.equal(e.name, "ContentApiUnavailableError");
  assert.match(e.message, /icerik_api_ulasilamadi: \/blog\/x/);
});

test("blog: panel kaydı okunamadıysa bulunamayan yazı 404 değil hata", () => {
  const src = oku("./blog.ts");
  assert.match(src, /fetchSeoPageChecked\("\/blog"\)/);
  assert.match(src, /if \(!post\) \{\n\s+if \(!ok\) throw new ContentApiUnavailableError/);
});

test("yer sayfası: kayıt okunamadıysa 404 değil hata", () => {
  const src = oku("../components/place/PlacePage.tsx");
  assert.match(src, /const \{ ok, page \} = await fetchSeoPageChecked\(path\);\n\s+if \(!ok\) throw new ContentApiUnavailableError\(path\);/);
});

test("/sayfa/N: taban kayıt, ayar ve liste okuması ulaşılamama durumunu 404'e çevirmez", () => {
  const src = oku("../app/[...slug]/page.tsx");
  assert.match(src, /if \(!base\) \{\n\s+await assertSeoPageMissing\(parsed\.basePath\);/);
  assert.match(src, /showcaseConfigFor\(base, parsed\.basePath, true\)/);
  assert.match(src, /showcaseFloorFor\(base, parsed\.basePath\), true\)/);
  // İkinci okumada kayıt gelirse ilk okuma geçici hataydı → yine 404 yazılmaz.
  assert.match(src, /if \(!checked\.ok \|\| checked\.page\) throw/);
});

test("liste okuması: strict yalnız istenince fırlatır; kesin 'yok' null kalır", () => {
  const src = oku("./api.ts");
  const fn = src.slice(src.indexOf("async function listingReadText("), src.indexOf("export async function fetchListingSettings("));
  assert.match(fn, /if \(opts\?\.strict\)/);
  assert.match(fn, /if \(isDefinitiveMiss\(res\.status\)\) return null;/);
});
