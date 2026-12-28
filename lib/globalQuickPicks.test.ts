// GLOBAL — telefon ilk ekran ürün şeridi (EN pilotu).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pickQuick, QUICK_PICKS_LIMIT, type QuickPick } from "./global/quickPicks.ts";
import { GLOBAL_LOCALES } from "./global/config.ts";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const P = (id: number, x: Partial<QuickPick> = {}): QuickPick => ({ id, href: `/en/product/p${id}`, name: `P${id}`, image: "a.webp", priceMinor: 175000, ...x });

test("yalnız İngilizce; diğer 12 dilde boş", () => {
  for (const l of GLOBAL_LOCALES) assert.equal(pickQuick(l, [P(1)]).length, l === "en" ? 1 : 0, l);
});

test("sıra korunur, sınır uygulanır, görselsiz ve fiyatsız ürün atlanır", () => {
  const out = pickQuick("en", [P(1, { image: null }), P(2, { priceMinor: 0 }), P(3, { priceMinor: NaN }), ...Array.from({ length: 12 }, (_, i) => P(10 + i))]);
  assert.equal(out.length, QUICK_PICKS_LIMIT);
  assert.deepEqual(out.map((p) => p.id), [10, 11, 12, 13, 14, 15, 16, 17]);
});

test("şerit H1'den sonra, masaüstünde gizli; H1 ve giriş yerinde", () => {
  const page = read("./global/page.tsx"), hero = read("../components/global/v80/V80Hero.tsx"), c = read("../components/global/QuickPicks.tsx");
  assert.ok(page.indexOf("<h1 style={S.h1}>{row.h1}</h1>") < page.indexOf("<QuickPicks"));
  assert.ok(page.indexOf("<QuickPicks") < page.indexOf("!continuation && row.intro_html"));
  assert.ok(hero.indexOf("</h1>") < hero.indexOf("<QuickPicks") && hero.includes('t["hero.body"]'));
  assert.match(c, /md:hidden/);
});
