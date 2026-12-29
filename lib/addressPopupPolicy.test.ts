import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addressPopupCoversProducts as covers } from "./addressPopupPolicy.ts";
import { GLOBAL_LOCALES, SEGMENTS } from "./global/config.ts";

test("13 dilin kategori sayfasında telefonda kendiliğinden açılmaz; geniş ekranda aynen açılır", () => {
  for (const l of GLOBAL_LOCALES) {
    const p = `/${l}/${SEGMENTS[l].category}/roses`;
    assert.equal(covers(p, 390), true, p);
    assert.equal(covers(`${p}/`, 639), true, p);
    assert.equal(covers(p, 640), false, p);
  }
});

test("diğer sayfalar değişmez: ana sayfa, ürün, lokasyon, blog, Türkçe kategori", () => {
  for (const p of ["/", "/en", "/en/product/roses", "/en/istanbul", "/en/blog", "/kategori/guller", "/urun/x", "/sepet"]) {
    assert.equal(covers(p, 390), false, p);
  }
});

test("istisna yalnız kendiliğinden açılışta; elle açılış bu kurala bakmaz", () => {
  const src = readFileSync(new URL("../components/delivery/DeliveryAddressPopup.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const eligible = src.slice(src.indexOf("const eligible = "), src.indexOf("const tryShow = "));
  const manual = src.slice(src.indexOf("const openOnDemand = "), src.indexOf("window.addEventListener(OPEN_ADDRESS_POPUP_EVENT"));
  assert.match(eligible, /addressPopupCoversProducts\(window\.location\.pathname, window\.innerWidth\)/);
  assert.ok(!manual.includes("addressPopupCoversProducts"));
});
