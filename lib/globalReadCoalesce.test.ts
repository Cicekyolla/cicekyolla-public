// GLOBAL KAPASİTE P0 (14 Ara 2026) — istek birleştirme sözleşmesi.
// Çalıştır: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createReadCoalescer, GLOBAL_READ_FRESH_MS } from "./global/readCoalesce.ts";

test("eşzamanlı aynı okuma tek yükleme yapar, herkes aynı metni alır", async () => {
  const c = createReadCoalescer();
  let calls = 0;
  let release!: (v: string) => void;
  const load = () => { calls++; return new Promise<string | null>((r) => { release = r; }); };
  const all = Promise.all(Array.from({ length: 8 }, () => c.read("k", load)));
  release('{"data":1}');
  const out = await all;
  assert.equal(calls, 1);
  assert.ok(out.every((t) => t === '{"data":1}'));
});

test("başarılı yanıt süre içinde tekrar yüklenmez; süre dolunca yeniden yüklenir", async () => {
  let t = 0;
  const c = createReadCoalescer(GLOBAL_READ_FRESH_MS, () => t);
  let calls = 0;
  const load = async () => { calls++; return `v${calls}`; };
  assert.equal(await c.read("k", load), "v1");
  t = GLOBAL_READ_FRESH_MS - 1;
  assert.equal(await c.read("k", load), "v1");
  t = GLOBAL_READ_FRESH_MS;
  assert.equal(await c.read("k", load), "v2");
  assert.equal(calls, 2);
});

test("null (hata) saklanmaz: sonraki çağrı yeniden dener", async () => {
  const c = createReadCoalescer();
  let calls = 0;
  const load = async () => { calls++; return calls === 1 ? null : "ok"; };
  assert.equal(await c.read("k", load), null);
  assert.equal(await c.read("k", load), "ok");
  assert.equal(calls, 2);
});

test("fırlatan yükleme saklanmaz ve tüm bekleyenlere iletilir; sonraki çağrı yeniden dener", async () => {
  const c = createReadCoalescer();
  let calls = 0;
  const load = async () => { calls++; if (calls === 1) throw new Error("down"); return "ok"; };
  const r = await Promise.allSettled([c.read("k", load), c.read("k", load)]);
  assert.ok(r.every((x) => x.status === "rejected"));
  assert.equal(calls, 1);
  assert.equal(await c.read("k", load), "ok");
});

test("farklı anahtarlar birbirini etkilemez; tazelik süresi 10 sn ile sınırlı", async () => {
  const c = createReadCoalescer();
  assert.equal(await c.read("a", async () => "A"), "A");
  assert.equal(await c.read("b", async () => "B"), "B");
  assert.equal(c.size(), 2);
  assert.ok(GLOBAL_READ_FRESH_MS <= 10_000, "admin kaydı en geç 10 sn'de yansımalı");
});

test("kaynak: birleştirme Global okumalarında, fetch'ler no-store kalır", () => {
  const api = readFileSync(new URL("./global/api.ts", import.meta.url), "utf8");
  assert.match(api, /globalReads\.read\(`get:\$\{path\}`/);
  assert.match(api, /globalReads\.read\(`primary:\$\{path\}`/);
  const v80 = readFileSync(new URL("./global/v80/data.ts", import.meta.url), "utf8");
  assert.match(v80, /globalReads\.read\(`storefront:\$\{locale\}`/);
  const lib = readFileSync(new URL("./api.ts", import.meta.url), "utf8");
  assert.match(lib, /opts\?\.noStore \? globalReads\.read\(`listing:\$\{url\}`, load\) : load\(\)/);
});
