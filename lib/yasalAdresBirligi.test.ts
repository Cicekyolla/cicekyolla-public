// NAP birliği: sözleşme + KVKK adresi site/şema/Google İşletme Profili ile aynı.
// 19 Ara 2026: dükkân taşındı (sahip talebi) — Adalı Sk. No:37 A → Atatürk Cad. No:119.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const oku = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const ADRES = "Altayçeşme Mah. Atatürk Cad. No: 119, 34843 Maltepe / İstanbul";

test("yasal metinler: tek adres biçimi; eski Adalı Sk. No:37 A kalmadı", () => {
  for (const f of ["../app/kvkk/page.tsx", "../app/mesafeli-satis-sozlesmesi/page.tsx", "./siteIdentity.ts"]) {
    const s = oku(f);
    if (!f.includes("siteIdentity")) assert.ok(s.includes(ADRES), f);
    assert.doesNotMatch(s, /Adalı|No: ?37/, f);
  }
});
