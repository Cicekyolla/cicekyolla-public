// lib/globalCdnCache.test.ts — 13 dil yüzeyinin CDN önbellek kuralı (next.config.js nöbeti).
// Çalıştırma: node --test lib/globalCdnCache.test.ts   (npm run test:unit)
//
// Kural: /<dil> ve /<dil>/... yanıtları PAYLAŞILAN önbellekte 1 saat tutulur (CDN-Cache-Control);
// tarayıcı başlığı (Cache-Control) bu kuralla DEĞİŞMEZ; ?preview= istekleri ve TR rotaları kapsam dışı.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { GLOBAL_LOCALES } from "./global/config.ts";

type HasCondition = { type: string; key: string; value?: string };
type HeaderRule = { source: string; missing?: HasCondition[]; has?: HasCondition[]; headers: { key: string; value: string }[] };

const req = createRequire(import.meta.url);
const nextConfig = req("../next.config.js") as { headers: () => Promise<HeaderRule[]> };
const rules = await nextConfig.headers();

function sourceMatches(source: string, pathname: string): boolean {
  const re = "^" + source
    .replace(/\/:locale\(([^)]+)\)/, "/($1)")
    .replace(/\/:path\*$/, "(?:/.*)?") + "$";
  return new RegExp(re).test(pathname);
}

function rulesFor(pathname: string, query: Record<string, string> = {}): HeaderRule[] {
  return rules.filter((r) => sourceMatches(r.source, pathname)
    && !(r.missing ?? []).some((m) => m.type === "query" && m.key in query));
}

const cdn = (pathname: string, query?: Record<string, string>) =>
  rulesFor(pathname, query).flatMap((r) => r.headers).filter((h) => h.key.toLowerCase() === "cdn-cache-control").map((h) => h.value).at(-1);

test("13 dilin kök ve alt sayfaları 1 saat CDN önbelleği alır", () => {
  for (const l of GLOBAL_LOCALES) {
    for (const p of [`/${l}`, `/${l}/flower-delivery-istanbul`, `/${l}/blog/x`]) {
      const v = cdn(p);
      assert.ok(v, `${p} kuralsız`);
      assert.match(v!, /public/);
      assert.match(v!, /s-maxage=3600/);
    }
  }
});

test("önizleme istekleri ve TR rotaları kapsam dışı", () => {
  assert.equal(cdn("/en/blog/x", { preview: "t" }), undefined);
  assert.equal(cdn("/en", { preview: "t" }), undefined);
  for (const p of ["/", "/sepet", "/checkout", "/kadikoy-cicek-siparisi", "/english", "/enx/a"]) {
    assert.equal(cdn(p), undefined, p);
  }
});

test("kural tarayıcı Cache-Control başlığını değiştirmez", () => {
  for (const r of rulesFor("/en/x")) {
    assert.ok(!r.headers.some((h) => h.key.toLowerCase() === "cache-control"), r.source);
  }
});
