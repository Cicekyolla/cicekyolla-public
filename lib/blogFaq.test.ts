// lib/blogFaq.test.ts — blog ek alanlarının SAF testleri (ADDITIVE, 29 Kas 2026).
// Çalıştırma: node --test lib/blogFaq.test.ts   (npm run test:unit)
// Kapsam: SSS çıkarımı + FAQPage, ürün kısa kodu, etiket doğrulama, önizleme adres kuralı.

import { test } from "node:test";
import assert from "node:assert/strict";
import { extractBlogFaq, blogFaqJsonLd, blogPostFaqJsonLd, isFaqHeading, BLOG_FAQ_HEADING } from "./blogFaq.ts";
import { parseBlogContent, extractProductSlugs, unsupportedShortcodes, productShortcodeSlug } from "./blogContent.ts";
import { fromBlock, parseTags } from "./blogMerge.ts";
import { trBlogPreviewRewrite, previewGrantParam, isLocaleBlogPreviewRequest } from "./blogPreviewPath.ts";

const YAZI = [
  "Giriş paragrafı.",
  "## Renkler",
  "Kırmızı gül tutku anlatır.",
  "## Sık sorulan sorular",
  "**Anneye kırmızı gül gönderilir mi?**\nGönderilebilir, ama [pembe güller](/kategori/guller) **daha** uygundur.",
  "**Kaç gül yeterli?**\n7-11 dal yeterlidir.\nİkinci satır da cevaba dahildir.",
  "[Tüm güller](/kategori/guller)",
  "## Son söz",
  "**Bu soru değil?**\nFAQ bölümü bitti.",
].join("\n\n");

test("SSS: yayındaki kalıp ayrıştırılır; metin sayfada görünen düz hâliyle", () => {
  const faq = extractBlogFaq(YAZI);
  assert.equal(faq.length, 2);
  assert.deepEqual(faq[0], { q: "Anneye kırmızı gül gönderilir mi?", a: "Gönderilebilir, ama pembe güller daha uygundur." });
  assert.equal(faq[1].a, "7-11 dal yeterlidir. İkinci satır da cevaba dahildir.");
});

test("SSS: bölüm sonraki başlıkta biter; bölüm dışındaki kalın satır soru sayılmaz", () => {
  const faq = extractBlogFaq(YAZI);
  assert.ok(!faq.some((f) => f.q.includes("Bu soru değil")));
  assert.ok(!faq.some((f) => f.a.includes("Tüm güller")));
});

test("SSS: başlık yoksa / cevapsız soru varsa uydurma üretilmez", () => {
  assert.deepEqual(extractBlogFaq("Düz metin.\n\n**Soru?**\nCevap."), []);
  assert.deepEqual(extractBlogFaq("## Sık sorulan sorular\n\n**Cevapsız soru?**"), []);
  assert.deepEqual(extractBlogFaq(""), []);
  // Eski kod yazılarındaki satır içi biçim ("Sık sorulan sorular: ...") başlık değildir → bölüm yok.
  assert.deepEqual(extractBlogFaq("Sık sorulan sorular: Soru? Cevap."), []);
});

test("SSS: cevap bir sonraki paragrafta olabilir; soru ile aynı satırdaki cevap da alınır", () => {
  const a = extractBlogFaq("## SSS\n\n**Soru bir?**\n\nCevap bir.\n\nFazladan paragraf.\n\n**Soru iki?** Cevap iki.");
  assert.deepEqual(a, [{ q: "Soru bir?", a: "Cevap bir." }, { q: "Soru iki?", a: "Cevap iki." }]);
});

test("SSS: başlık 13 dilde ve yaygın yazımlarda tanınır", () => {
  for (const h of Object.values(BLOG_FAQ_HEADING)) assert.ok(isFaqHeading(h), h);
  for (const h of ["Sık Sorulan Sorular", "Sık sorulanlar", "SIK SORULAN SORULAR", "FAQ", "Sık sorulan sorular:"]) assert.ok(isFaqHeading(h), h);
  assert.ok(!isFaqHeading("Seçime başlamadan önce üç soru"));
  const de = extractBlogFaq(`## ${BLOG_FAQ_HEADING.de}\n\n**Frage?**\nAntwort.`);
  assert.equal(de.length, 1);
});

test("FAQPage: Google biçimi; anahtar kapalıyken ya da soru yokken null", () => {
  const ld = blogFaqJsonLd(extractBlogFaq(YAZI)) as { "@type": string; mainEntity: { "@type": string; name: string; acceptedAnswer: { "@type": string; text: string } }[] };
  assert.equal(ld["@type"], "FAQPage");
  assert.equal(ld.mainEntity.length, 2);
  for (const q of ld.mainEntity) {
    assert.equal(q["@type"], "Question");
    assert.ok(q.name && q.acceptedAnswer.text);
    assert.equal(q.acceptedAnswer["@type"], "Answer");
  }
  assert.equal(blogFaqJsonLd([]), null);
  assert.equal(blogPostFaqJsonLd({ content: YAZI }), null); // mevcut yazılar: anahtar yok → KAPALI
  assert.equal(blogPostFaqJsonLd({ content: YAZI, faqSchema: false }), null);
  assert.equal(blogPostFaqJsonLd({ content: "Soru yok.", faqSchema: true }), null);
  assert.ok(blogPostFaqJsonLd({ content: YAZI, faqSchema: true }));
});

test("ürün kısa kodu: kendi satırında kart yuvası olur; metin akışı bozulmaz", () => {
  const blocks = parseBlogContent("Önce.\n\n[[urun:kirmizi-gul-buketi]]\n\nSonra.");
  assert.deepEqual(blocks.map((b) => b.type), ["p", "product", "p"]);
  assert.deepEqual(blocks[1], { type: "product", slug: "kirmizi-gul-buketi" });
  assert.equal(productShortcodeSlug("[[ URUN : Beyaz-Orkide ]]"), "beyaz-orkide");
  assert.deepEqual(extractProductSlugs("[[urun:a-b]]\n\nmetin\n\n[[urun:a-b]]\n[[urun:c]]"), ["a-b", "c"]);
});

test("desteklenmeyen kısa kod sitede METİN OLARAK görünmez; editör için listelenir", () => {
  const blocks = parseBlogContent("[[video:abc]]\n\nMetin [[urun:satir-ici]] devam.\n\n[[urun:Geçersiz Slug]]");
  assert.deepEqual(blocks.map((b) => b.type), ["p"]);
  const text = blocks.flatMap((b) => (b.type === "p" ? b.inline.map((n) => n.v) : [])).join("");
  assert.equal(text, "Metin devam.");
  assert.deepEqual(unsupportedShortcodes("[[video:abc]]\n\nMetin [[urun:satir-ici]] devam.\n\n[[urun:tamam]]"), ["[[video:abc]]", "[[urun:satir-ici]]"]);
});

test("REGRESYON: kısa kod içermeyen içerik bugünküyle birebir aynı ayrışır", () => {
  const blocks = parseBlogContent("## Başlık\n\nParagraf **kalın** ve [bağ](/kategori/cicekler).\n\n- bir\n- iki");
  assert.deepEqual(blocks, [
    { type: "h2", inline: [{ t: "text", v: "Başlık" }] },
    { type: "p", inline: [{ t: "text", v: "Paragraf " }, { t: "b", v: "kalın" }, { t: "text", v: " ve " }, { t: "a", v: "bağ", href: "/kategori/cicekler" }, { t: "text", v: "." }] },
    { type: "ul", items: [[{ t: "text", v: "bir" }], [{ t: "text", v: "iki" }]] },
  ]);
  assert.deepEqual(extractProductSlugs("Düz metin."), []);
  assert.deepEqual(unsupportedShortcodes("Düz metin."), []);
});

test("etiketler: yalnız site içi yol + ad; bozuk kayıt düşer, yineleme alınmaz", () => {
  assert.deepEqual(
    parseTags([
      { path: "/kategori/guller", label: " Güller " }, { path: "/kategori/guller", label: "Tekrar" },
      { path: "//evil.example/x", label: "Dış" }, { path: "https://evil.example", label: "Dış" },
      { path: "javascript:alert(1)", label: "x" }, { path: "/kadikoy/orkideler", label: "" }, "metin", null,
      { path: "/kadikoy/orkideler", label: "Kadıköy Orkide" },
    ]),
    [{ path: "/kategori/guller", label: "Güller" }, { path: "/kadikoy/orkideler", label: "Kadıköy Orkide" }],
  );
  assert.deepEqual(parseTags(undefined), []);
});

test("REGRESYON: ek alanı olmayan blok bugünkü kaydın AYNISINI üretir; alanlar doluyken okunur", () => {
  const temel = { type: "blog-post", title: "Başlık", value: "baslik", kind: "Rehber", note: "/blog/x.jpg", text: "Özet", label: "İçerik", state: "published", indexState: "index" };
  assert.deepEqual(fromBlock(temel), { title: "Başlık", slug: "baslik", category: "Rehber", image: "/blog/x.jpg", excerpt: "Özet", content: "İçerik", state: "published", indexState: "index" });
  const dolu = fromBlock({ ...temel, id: "blg_1", imageAlt: " Vazoda güller ", faqSchema: true, tags: [{ path: "/kategori/guller", label: "Güller" }] });
  assert.equal(dolu?.id, "blg_1");
  assert.equal(dolu?.imageAlt, "Vazoda güller");
  assert.equal(dolu?.faqSchema, true);
  assert.deepEqual(dolu?.tags, [{ path: "/kategori/guller", label: "Güller" }]);
  assert.equal(fromBlock({ ...temel, faqSchema: false, tags: [], imageAlt: "" })?.faqSchema, undefined);
});

test("önizleme adresi: yalnız /blog/<slug> + preview sorgusu yazılır", () => {
  const q = (s: string) => new URLSearchParams(s);
  assert.deepEqual(trBlogPreviewRewrite("/blog/gul-renkleri", q("preview=abc.def")), { slug: "gul-renkleri", grant: "abc.def" });
  assert.equal(trBlogPreviewRewrite("/blog/gul-renkleri", q("")), null);
  assert.equal(trBlogPreviewRewrite("/blog/gul-renkleri", q("utm_source=x")), null);
  assert.equal(trBlogPreviewRewrite("/blog", q("preview=abc")), null);
  assert.equal(trBlogPreviewRewrite("/blog/a/b", q("preview=abc")), null);
  assert.equal(trBlogPreviewRewrite("/kategori/guller", q("preview=abc")), null);
  assert.equal(trBlogPreviewRewrite("/blog/Büyük_Harf", q("preview=abc")), null);
  assert.equal(isLocaleBlogPreviewRequest("/en/blog/rose-colours", q("preview=abc")), true);
  assert.equal(isLocaleBlogPreviewRequest("/en/blog/rose-colours", q("page=2")), false);
  assert.equal(isLocaleBlogPreviewRequest("/en/blog", q("preview=abc")), false);
  assert.equal(isLocaleBlogPreviewRequest("/en/product/rose", q("preview=abc")), false);
  assert.equal(isLocaleBlogPreviewRequest("/blog/gul-renkleri", q("preview=abc")), false);
  assert.equal(previewGrantParam("kisa"), null);
  assert.equal(previewGrantParam(["a".repeat(40), "b"]), "a".repeat(40));
  assert.equal(previewGrantParam("a".repeat(601)), null);
  assert.equal(previewGrantParam(undefined), null);
});
