import { test } from "node:test";
import assert from "node:assert/strict";
import { injectLinksIntoHtml, type LinkableWord } from "./linkInjector.ts";

const WORDS: LinkableWord[] = [
  { text: "Osmangazi", url: "/esenyurt/osmangazi-cicek-siparisi", type: "location" },
  { text: "Orkideler", url: "/kategori/orkideler", type: "category" },
  { text: "Yeni", url: "/gaziantep/araban/yeni-altintas-mah", type: "location" },
];

test("mahalle adları bağlanmaz; kategori bağı kalır ve metnin yazımı değişmez", () => {
  const out = injectLinksIntoHtml("<p>Bursa Osmangazi için yeni iş hediyesi orkideler hazır.</p>", WORDS, "/bursa");
  assert.ok(!out.includes("osmangazi-cicek-siparisi"));
  assert.ok(!out.includes("yeni-altintas-mah"));
  assert.ok(out.includes("Bursa Osmangazi için yeni iş hediyesi"));
  assert.ok(out.includes('<a class="text-primary" href="/kategori/orkideler">orkideler</a>'));
});

test("yalnız mahalle adı varsa metin aynen döner", () => {
  const html = "<p>Osmangazi için yeni seçenekler.</p>";
  assert.equal(injectLinksIntoHtml(html, WORDS.filter((w) => w.type === "location"), "/bursa"), html);
  assert.ok(!injectLinksIntoHtml(html, WORDS, "/bursa").includes("<a "));
});
