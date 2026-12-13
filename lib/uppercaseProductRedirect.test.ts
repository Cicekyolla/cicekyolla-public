// SEO kazısı iş 7 (14 Ara 2026): /urun/<Büyük-Harfli> → küçük harfli aktif ürüne 301.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { uppercaseProductCandidate, resolveUppercaseProductRedirect, __resetRootProductCache } from "./rootProductRedirect.ts";

test("aday: yalnız /urun/<tek segment> ve büyük harf varsa", () => {
  assert.equal(uppercaseProductCandidate("/urun/Kirmizi-Gul-Buketi"), "kirmizi-gul-buketi");
  assert.equal(uppercaseProductCandidate("/urun/kirmizi-gul-buketi"), null);
  assert.equal(uppercaseProductCandidate("/urun/A/b"), null);
  assert.equal(uppercaseProductCandidate("/Kirmizi-Gul-Buketi"), null);
  assert.equal(uppercaseProductCandidate("/urun/Kırmızı-Gul"), null);
});

test("yalnız aktif küçük harf ürün varsa yönlendirir; yoksa/okunamazsa null", async () => {
  __resetRootProductCache();
  assert.equal(await resolveUppercaseProductRedirect("/urun/Kirmizi-Gul-Buketi", async (s) => s === "kirmizi-gul-buketi"), "/urun/kirmizi-gul-buketi");
  assert.equal(await resolveUppercaseProductRedirect("/urun/Renkli-Lavantali", async () => false), null);
  assert.equal(await resolveUppercaseProductRedirect("/urun/Gecici-Hata-Var", async () => null), null);
});

test("middleware kancası kök ürün kuralından önce", () => {
  const src = readFileSync(new URL("../middleware.ts", import.meta.url), "utf8");
  const a = src.indexOf("resolveUppercaseProductRedirect(req.nextUrl.pathname)");
  assert.ok(a > 0 && a < src.indexOf("resolveRootProductRedirect(req.nextUrl.pathname)"));
});
