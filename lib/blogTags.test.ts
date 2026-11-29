// lib/blogTags.test.ts — Blog Merkezi v2 saf testleri (ADDITIVE, 30 Kas 2026).
// Çalıştırma: node --test lib/blogTags.test.ts   (npm run test:unit)
// Kapsam: etiket adı çözümü, revizyon bindirmesi, ürün kartı gösterilme kuralı, blog → satış ölçümü çekirdeği.

import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryTagNames, hasCategoryTag, localeCategoryTagNames, withResolvedTagLabels } from "./blogTags.ts";
import { applyBlogRevision, hasBlogRevision } from "./blogRevision.ts";
import { blogCardFacts, blogCardHiddenReason, resolveLocaleProduct } from "./blogCardRules.ts";
import {
  blogKeyFromPath, blogSourceForAdd, contactKindOfHref, entryBlogForOrder, parseBlogKey, parseMap, recordBlogClick,
  BLOG_CLICK_TTL_MS,
} from "./blogAttributionCore.ts";
import { fromBlock } from "./blogMerge.ts";

// ---------------------------------------------------------------- 1) etiket adları
const AGAC = [
  { name: "Çiçekler", slug: "cicekler", children: [
    { name: "Kutuda Güller", slug: "kutuda-guller" },
    { name: "Az Işık İsteyen Saksı Bitkileri", slug: "az-isik-isteyen-saksi-bitkileri", children: [] },
  ] },
  { name: "Yeni Ev Çiçekleri", slug: "yeni-ev-cicekleri" },
];

test("etiket adı: kayıttaki Türkçe karaktersiz ad, kategorinin gerçek adıyla basılır; yol değişmez", () => {
  const kayitli = [
    { path: "/kategori/az-isik-isteyen-saksi-bitkileri", label: "Az İsik İsteyen Saksi Bitkileri" },
    { path: "/kategori/yeni-ev-cicekleri", label: "Yeni Ev Cicekleri" },
    { path: "/kategori/kutuda-guller", label: "Kutuda Guller" },
  ];
  const out = withResolvedTagLabels(kayitli, categoryTagNames(AGAC))!;
  assert.deepEqual(out.map((t) => t.label), ["Az Işık İsteyen Saksı Bitkileri", "Yeni Ev Çiçekleri", "Kutuda Güller"]);
  assert.deepEqual(out.map((t) => t.path), kayitli.map((t) => t.path));
});

test("etiket adı: kategori olmayan ya da adı çözülemeyen etiket kayıtlı adıyla kalır; ağaç yoksa hiçbir şey değişmez", () => {
  const kayitli = [{ path: "/kadikoy/orkideler", label: "Kadıköy Orkide Siparişi" }, { path: "/kategori/silinmis", label: "Eski Ad" }];
  assert.deepEqual(withResolvedTagLabels(kayitli, categoryTagNames(AGAC)), kayitli);
  assert.deepEqual(withResolvedTagLabels(kayitli, categoryTagNames(null)), kayitli);
  assert.equal(withResolvedTagLabels(undefined, categoryTagNames(AGAC)), undefined);
  assert.equal(hasCategoryTag(kayitli), true);
  assert.equal(hasCategoryTag([{ path: "/kadikoy/orkideler", label: "x" }]), false);
  assert.equal(hasCategoryTag(undefined), false);
});

test("etiket adı (Global): o dilin kategori adı", () => {
  const names = localeCategoryTagNames("de", "kategorie", [{ slug: "rosen", name: "Rosen" }]);
  assert.deepEqual(withResolvedTagLabels([{ path: "/de/kategorie/rosen", label: "Güller" }], names), [{ path: "/de/kategorie/rosen", label: "Rosen" }]);
});

// ---------------------------------------------------------------- 3) revizyon
const CANLI = {
  type: "blog-post", title: "Canlı başlık", value: "yazi", kind: "Rehber", note: "/blog/a.jpg", text: "Canlı özet", label: "Canlı içerik",
  state: "published", indexState: "index", imageAlt: "Canlı alt", tags: [{ path: "/kategori/cicekler", label: "Çiçekler" }],
};
const REVIZYONLU = {
  ...CANLI,
  revision: { title: "Yeni başlık", text: "Yeni özet", label: "Yeni içerik", note: "/blog/b.jpg", kind: "Bakım", seoTitle: "Yeni SEO", metaDescription: "", imageAlt: "", tags: [], faqSchema: true, savedAt: "2026-11-30T10:00:00.000Z", value: "baska-slug", state: "draft", canonical: "/x" },
  previous: { title: "Eski başlık", text: "", label: "Eski içerik", note: "", kind: "Rehber" },
};

test("REVİZYON: canlı sayfa revizyonu HİÇ okumaz — revizyon kaydı canlı çıktıyı değiştirmez", () => {
  assert.deepEqual(fromBlock(REVIZYONLU), fromBlock(CANLI));
});

test("REVİZYON: önizleme revizyonu gösterir; adres / durum / canonical revizyondan ALINMAZ", () => {
  assert.equal(hasBlogRevision(REVIZYONLU), true);
  assert.equal(hasBlogRevision(CANLI), false);
  const p = fromBlock(applyBlogRevision(REVIZYONLU))!;
  assert.equal(p.title, "Yeni başlık");
  assert.equal(p.content, "Yeni içerik");
  assert.equal(p.excerpt, "Yeni özet");
  assert.equal(p.image, "/blog/b.jpg");
  assert.equal(p.category, "Bakım");
  assert.equal(p.seoTitle, "Yeni SEO");
  assert.equal(p.faqSchema, true);
  assert.equal(p.imageAlt, undefined); // revizyonda boşaltıldı
  assert.equal(p.tags, undefined);
  assert.equal(p.slug, "yazi");
  assert.equal(p.state, "published");
  assert.equal(p.canonical, undefined);
  assert.equal(applyBlogRevision(CANLI), CANLI);
});

// ---------------------------------------------------------------- 4) ürün kartı
const URUN = { status: "active", stock_quantity: 4, price_minor: "149900", name: "Kırmızı Gül Buketi", hasCover: true };

test("ürün kartı: yalnız satılabilir üründe basılır; gizlenme nedeni adlandırılır", () => {
  assert.equal(blogCardHiddenReason(URUN), null);
  assert.equal(blogCardHiddenReason({ ...URUN, status: "passive" }), "inactive");
  assert.equal(blogCardHiddenReason({ ...URUN, status: "draft" }), "inactive");
  assert.equal(blogCardHiddenReason({ ...URUN, status: "archived" }), "inactive");
  assert.equal(blogCardHiddenReason({ ...URUN, stock_quantity: 0 }), "out_of_stock");
  assert.equal(blogCardHiddenReason({ ...URUN, stock_quantity: null }), "out_of_stock");
  assert.equal(blogCardHiddenReason({ ...URUN, hasCover: false }), "no_cover");
  assert.equal(blogCardHiddenReason({ ...URUN, price_minor: 100 }), "low_price");
  assert.equal(blogCardHiddenReason({ ...URUN, name: "TEST ürün" }), "test_product");
});

test("ürün kartı: ayrıntıdan kural girdisi (kapak = rolü cover + adresi dolu görsel)", () => {
  const d = { product: { ...URUN }, images: [{ role: "gallery", url: "/a.jpg" }, { role: "cover", url: "/k.jpg" }] };
  assert.equal(blogCardHiddenReason(blogCardFacts(d)!), null);
  assert.equal(blogCardHiddenReason(blogCardFacts({ ...d, images: [{ role: "gallery", url: "/a.jpg" }] })!), "no_cover");
  assert.equal(blogCardHiddenReason(blogCardFacts({ ...d, images: [{ role: "cover", url: "" }] })!), "no_cover");
  assert.equal(blogCardFacts(null), null);
});

test("ürün kartı (Global): o dilin adresi; yoksa TR adresi kabul edilir ama satır o dilin sayfasıdır; hiç yoksa kart yok", () => {
  const katalog = [{ slug: "red-rose-bouquet", name: "Red Rose Bouquet", tr_slug: "kirmizi-gul-buketi" }];
  assert.equal(resolveLocaleProduct("red-rose-bouquet", katalog)?.slug, "red-rose-bouquet");
  assert.equal(resolveLocaleProduct("kirmizi-gul-buketi", katalog)?.slug, "red-rose-bouquet");
  assert.equal(resolveLocaleProduct("cevirisi-olmayan-urun", katalog), null);
});

// ---------------------------------------------------------------- 5) blog → satış
test("ölçüm: blog yazısı adresi → kaynak anahtarı (TR ve 13 dil); liste / başka sayfa değil", () => {
  assert.equal(blogKeyFromPath("/blog/anneler-gunu-hangi-cicek-gonderilir"), "tr/anneler-gunu-hangi-cicek-gonderilir");
  assert.equal(blogKeyFromPath("/en/blog/rose-colours/"), "en/rose-colours");
  assert.equal(blogKeyFromPath("/blog"), null);
  assert.equal(blogKeyFromPath("/en/blog"), null);
  assert.equal(blogKeyFromPath("/xx/blog/rose"), null);
  assert.equal(blogKeyFromPath("/urun/kirmizi-gul"), null);
  assert.equal(blogKeyFromPath("/onizleme/blog/taslak"), null);
  assert.deepEqual(parseBlogKey("tr/yazi"), { lang: "tr", slug: "yazi" });
  assert.equal(parseBlogKey("tr/Yazı Başlığı"), null);
  assert.equal(parseBlogKey("ahmet@example.com"), null);
});

test("ölçüm: kart tıklaması → sepete ekleme bağı; 24 saat sonra bağ kurulmaz; başka ürün bağlanmaz", () => {
  const t0 = 1_800_000_000_000;
  let m = recordBlogClick({}, 434, "101-kirmizi-gul-buketi", "tr/gul-renkleri", t0);
  assert.deepEqual(blogSourceForAdd(m, 434, t0 + 60_000), { key: "tr/gul-renkleri", lang: "tr", slug: "gul-renkleri", productSlug: "101-kirmizi-gul-buketi" });
  assert.equal(blogSourceForAdd(m, 999, t0 + 60_000), null);
  assert.equal(blogSourceForAdd(m, 434, t0 + BLOG_CLICK_TTL_MS + 1), null);
  // aynı ürüne başka yazıdan tıklama: son tıklama geçerli
  m = recordBlogClick(m, 434, "101-kirmizi-gul-buketi", "en/rose-colours", t0 + 5_000);
  assert.equal(blogSourceForAdd(m, 434, t0 + 6_000)?.key, "en/rose-colours");
  // bozuk girdi kaydı değiştirmez
  assert.equal(recordBlogClick(m, 0, "x", "tr/yazi", t0), m);
  assert.equal(recordBlogClick(m, 5, "x", "kişisel veri", t0), m);
  // en çok 30 kayıt
  let buyuk = {};
  for (let i = 1; i <= 40; i += 1) buyuk = recordBlogClick(buyuk, i, `u-${i}`, "tr/yazi", t0 + i);
  assert.equal(Object.keys(buyuk).length, 30);
  assert.ok("40" in buyuk && !("1" in buyuk));
});

test("ölçüm: sipariş kaynağı = sepetteki blogdan eklenmiş ürünün yazısı; yoksa alan hiç gitmez", () => {
  const sepet = { "434": "tr/gul-renkleri", "77": "en/rose-colours" };
  assert.equal(entryBlogForOrder(sepet, [12, 434, 77]), "tr/gul-renkleri");
  assert.equal(entryBlogForOrder(sepet, [77]), "en/rose-colours");
  assert.equal(entryBlogForOrder(sepet, [12, null, undefined]), null);
  assert.equal(entryBlogForOrder({ "434": "bozuk değer" }, [434]), null);
  assert.equal(entryBlogForOrder({}, [434]), null);
  assert.deepEqual(parseMap("{bozuk"), {});
  assert.deepEqual(parseMap("[1,2]"), {});
  assert.deepEqual(parseMap(null), {});
});

test("KAYNAK: sepete ekleme ve sipariş gövdesi ölçüme bağlı; ölçüm sayfaya öğe eklemez", async () => {
  const { readFileSync } = await import("node:fs");
  const oku = (yol: string) => readFileSync(new URL(yol, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  // Masaüstü ve mobil "sepete ekle" düğmeleri AYNI addItem'ı çağırır → kanca tek yerde, addItem'ın içinde.
  const cart = oku("./cart.tsx");
  assert.ok(cart.includes("noteBlogAddToCart({ productId: item.productId, name: item.name });"));
  assert.ok(cart.indexOf("noteBlogAddToCart(") > cart.indexOf("addItem(item, quantity = 1) {"));
  // Sipariş gövdesi: alan yalnız eşleşme varsa gider; sipariş oluşunca kayıt temizlenir (iki ödeme yolunda da).
  const wizard = oku("../components/checkout/CheckoutWizard.tsx");
  assert.ok(wizard.includes("...readEntryBlogField(items.map((it) => it.product_id)),"));
  assert.equal(wizard.split("clearBlogAttribution();").length - 1, wizard.split('trackVisit("order_created"').length - 1);
  // Kaynak kaydı yalnız analiz onayıyla tutulur ve sekme belleğindedir (kalıcı depoya yazılmaz).
  const attr = oku("./blogAttribution.ts");
  assert.ok(attr.includes("if (analyticsAllowed()) write(CLICK_KEY") && attr.includes("if (analyticsAllowed()) write(CART_KEY") && attr.includes("if (!analyticsAllowed()) return {};"));
  assert.ok(attr.includes("window.sessionStorage.setItem(") && !attr.includes("localStorage.setItem("));
  // Ölçüm dinleyicisi ekrana hiçbir şey basmaz; kart mağazadaki ProductCard'ın kendisidir (sarmalayıcı yok).
  const tracker = oku("../components/blog/BlogTracking.tsx");
  assert.ok(tracker.includes("return null;") && !tracker.includes("<div"));
  assert.ok(oku("../components/blog/BlogExtras.tsx").includes("<ProductCard product={product} idx={0} href={href} />"));
});

test("ölçüm: WhatsApp / telefon bağlantısı ayrımı; diğer bağlantılar ölçülmez", () => {
  assert.equal(contactKindOfHref("https://wa.me/905074413474?text=Merhaba"), "whatsapp");
  assert.equal(contactKindOfHref("https://api.whatsapp.com/send?phone=90507"), "whatsapp");
  assert.equal(contactKindOfHref("tel:+905074413474"), "phone");
  assert.equal(contactKindOfHref("/kategori/guller"), null);
  assert.equal(contactKindOfHref("https://example.org/wa.me/x"), null);
  assert.equal(contactKindOfHref(null), null);
});
