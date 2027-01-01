// 1 Oca 2027 (sahip kararı): dayanağı olmayan sözler sitede bulunmaz.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { V80_COPY, flattenCopy } from "./global/v80/copy.ts";

const oku = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("13 dil: kuruluş yılı yok, el yazısı kart yok, çoğul atölye ağı yok", () => {
  assert.equal(Object.keys(V80_COPY).length, 13);
  for (const [dil, copy] of Object.entries(V80_COPY)) {
    const metin = Object.values(flattenCopy(copy)).join("\n");
    assert.doesNotMatch(metin, /1986/, dil);
    assert.doesNotMatch(
      metin,
      /hand-?writ|von Hand auf|handgeschrieben|manuscrit|handgeschreven|a mano (en|su) un|escrit[ao] (a mano|à mão)|scritto a mano|əl yazısı|от руки|بخط اليد|手写|手書き|손글씨/i,
      dil,
    );
    assert.doesNotMatch(
      metin,
      /local ateliers|lokalen? Ateliers|ateliers loca|lokale ateliers|atelier locali|talleres locales|emalatxanalar|местными мастерскими|местные мастерские|ورش محلية|ورشنا|遍布土耳其的本地|各地の地元|전역의 현지/i,
      dil,
    );
  }
});

test("Türkçe yüzeyler: 1986, el yazısı kart ve dayanaksız rakamlar yok", () => {
  const dosyalar = [
    "../app/page.tsx", "../app/layout.tsx", "../app/opengraph-image.tsx", "../app/hakkimizda/page.tsx", "../app/kurumsal/page.tsx",
    "../app/api/site-map/data.ts", "../components/home/BrandStory.tsx", "../components/home/FlowerJourney.tsx", "../components/home/FeatureSplit.tsx",
    "../components/corporate/CorporateExperience.tsx", "../components/decor/DecorationExperience.tsx",
    "../components/global/v80/V80Sections.tsx", "../public/llms.txt",
  ];
  for (const d of dosyalar) assert.doesNotMatch(oku(d), /1986|el yazısı|5\.000\+|150\+|%98|"500\+"|"12\+"|24\/7|7\/24|15–25 Yıl|tamamlanan proje/, d);
});

test("dekorasyon: müşteriye panel notu gösterilmez; bağlantısız video/tur bölümü basılmaz", () => {
  const src = oku("../components/decor/DecorationExperience.tsx");
  assert.doesNotMatch(src, /admin panelinden|bağlantısı bekleniyor/);
  assert.match(src, /\{videos\.length > 0 \? <section/);
  assert.match(src, /\{tours\.length > 0 \? <section/);
});

test("yabancı dil atölye adresi: Nişantaşı değil Maltepe", () => {
  assert.ok(readdirSync(new URL("./global", import.meta.url)).includes("story.ts"));
  assert.doesNotMatch(oku("./global/story.ts"), /Nişantaşı|Нишанташи|نيشانتاشي|尼相塔什|ニシャンタシュ|니샨타시/);
});
