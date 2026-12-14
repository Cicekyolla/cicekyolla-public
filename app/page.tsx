import type { Metadata } from "next";
import { FLORIST_ID, floristLocalFields, resolveSiteIdentity, type SiteIdentity } from "@/lib/siteIdentity";
import { safeJsonLd } from "@/lib/jsonLdSafe";
import { FloatingCategoryRail } from "../components/home/FloatingCategoryRail";
import { fetchCityDistricts, fetchDeliveryZones, fetchProducts, fetchRedirectMap, fetchSeoPage, finalPathOf, toCardProduct, withMovedDistrictHrefs } from "@/lib/api";
import { districtLinks } from "@/lib/istanbulLinkAgi";
import { getCategoryTree } from "@/lib/categories";
import { findCategoryIdBySlug, mapTreeToItems } from "@/lib/catalog";
import { buildCollectionSlider } from "@/lib/collectionSlider";
import { HomeHero } from "../components/home/HomeHero";
import { CountdownStrip } from "../components/countdown/CountdownStrip";
import { DeliveryFactsNote } from "../components/DeliveryFactsNote";
import HeroDeliveryBar from "../components/home/HeroDeliveryBar";
import { TrustBar } from "../components/home/TrustBar";
import { Manifesto } from "../components/home/Manifesto";
import { FeaturedCollections } from "../components/home/FeaturedCollections";
import { UrgencyStrip } from "../components/home/UrgencyStrip";
import { FeatureSplit } from "../components/home/FeatureSplit";
import { SameDayDelivery } from "../components/home/SameDayDelivery";
import { OccasionShopping } from "../components/home/OccasionShopping";
import { BestSellers } from "../components/home/BestSellers";
import { EditorsPicks, type EditorPick } from "../components/home/EditorsPicks";
import { BrandStory } from "../components/home/BrandStory";
import { Testimonials } from "../components/home/Testimonials";
import { InstagramGallery } from "../components/home/InstagramGallery";
import { CorporateReferences, type CorporateClients } from "../components/home/CorporateReferences";
import { DistrictDelivery } from "../components/home/DistrictDelivery";
import { WhatsAppCTA } from "../components/home/WhatsAppCTA";
import { Newsletter } from "../components/home/Newsletter";
import { getActiveHomepageBanner, getPublishedHomepage } from "@/lib/homepage";
import { getHomepageBlogPosts } from "@/lib/blog";
import { HomepageRenderer } from "../components/home/HomepageRenderer";
import { buildShowcaseFills, getShowcaseSlots } from "@/lib/homepageShowcase";
import { derivativeIndexFromLists, enrichHomepageProducts } from "@/lib/homepageDerivatives";
import { fetchProductBySlug } from "@/lib/api";
import { WorkshopToday } from "../components/home/WorkshopToday";
import { MoodPicker } from "../components/home/MoodPicker";
import { FlowerJourney } from "../components/home/FlowerJourney";
import { BlogRail } from "../components/home/BlogRail";
import { absoluteUrl, indexRobots, SITE_URL } from "@/lib/site-config";
import { isLegacyPleskMedia } from "@/lib/media";
// EK (TEK GÖRSEL KAYNAĞI): koleksiyon karosuna yedek konan ürün kapağı ölü eski yolsa stüdyo kopyası kullanılır.
import { productCoverTileUrl } from "@/lib/productImageUrl";
import { homeHreflangFamily } from "@/lib/global/hreflangFamily";
import { fetchHomeLocaleVersions } from "@/lib/hreflangSources";

/** product_showcase limiti (4/8/12) DTO config.rule.limit'ten; HomepageRenderer ile AYNI kural (normalizeLimit). */
function showcaseLimitOf(config: Record<string, unknown> | null | undefined): number {
  const n = Number((config?.rule as { limit?: unknown } | undefined)?.limit ?? 12);
  return [4, 8, 12].includes(n) ? n : 12;
}

/**
 * Ana sayfa (/) — 8B-2.2 Homepage.
 *
 * SAYFA SIRASI (spec section-order fix):
 *   Announcement Bar + Header (layout, LOCKED)
 *   → §Koleksiyon Slider (bağımsız section, Header'dan sonra / Hero'dan önce — TazeÇiçek düzeni)
 *   → §Hero Banner
 *   → §USP / Güven (TrustBar)
 *   → … (§Kampanyalar, vitrinler, sıradaki adımlar)
 *
 * Mimari:
 * - Bu dosya SERVER component → SEO metadata + JSON-LD SSR (SEO First, dokunulmadı).
 * - Header/Footer BURADA render EDİLMEZ; app/layout.tsx sarıyor (8B-2.1, LOCKED).
 * - Koleksiyon slider artık Hero'ya bağlı DEĞİL; kendi section'ında bağımsız akışta.
 */

const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // SEO kurtarma (15 Ağu 2026, operatör onaylı): eski güçlü dönemin Wayback-kanıtlı
  // title'ı geri getirildi — "çiçek yolla" poz ~2 dönemi bu head ile kazanılmıştı.
  title: { absolute: "Çiçek Yolla - Online Çiçek Siparişi - Çiçek Gönder - Çiçekçi" },
  // 23 Eyl 2026 — SNIPPET METNİ DEĞİŞTİ, TITLE'A DOKUNULMADI.
  // Ölçüm (GSC 28g, /): "çiçekçi" 606 gösterim → 6 tıklama (%1,0), "çiçek gönder"
  // 207 → 3, "çiçek siparişi" 114 → 4. Eski açıklamada "çiçekçi" kelimesi HİÇ
  // geçmiyordu ve hiçbir ayırt edici söz yoktu; müşteriye neden bizi seçeceğini
  // söylemiyordu. Yeni metin mobil önceliklidir: "çiçekçi" ve "İstanbul'da aynı
  // gün" ilk 45 karakterde. Vaat kuralı korunur — aynı gün İstanbul'a bağlı,
  // Türkiye geneli KARGO (bkz. lib/anasayfaAnahtarKelime.test.ts nöbetçisi).
  // 13 Ara 2026 — SEO metin kuralı tamamlandı: "online", "taze", "çiçek siparişi" eklendi;
  // "İstanbul'da aynı gün" + "çiçekçi" yine ilk 45 karakterde (150 karakter, fiyat/ücretsiz yok; organikSeoPaketi testindeki ortak ifade korunur).
  description:
    "İstanbul'da aynı gün teslim eden çiçekçi. Online taze çiçek siparişi verin; adresinize gidebilen çiçekleri görün, Türkiye genelinde kargoyla gönderin.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "tr_TR",
    url: "/",
    siteName: "Çiçekyolla",
    title: "Çiçek Yolla - Online Çiçek Siparişi - Çiçek Gönder - Çiçekçi",
    description:
      "İstanbul'da aynı gün teslim eden çiçekçi. Online taze çiçek siparişi verin; adresinize gidebilen çiçekleri görün, Türkiye genelinde kargoyla gönderin.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "ÇiçekYolla — Premium Çiçekçi",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Çiçek Yolla - Online Çiçek Siparişi - Çiçek Gönder - Çiçekçi",
    description: "İstanbul'da aynı gün teslim eden çiçekçi. Adresi girin, o bölgeye gidebilen çiçekleri görün.",
    images: ["/twitter-image"],
  },
  robots: indexRobots(),
};

// EK (SEO YAYIN ZİNCİRİ — hreflang ailesi): ana sayfa metadata'sı yukarıdaki nesnenin AYNISI;
// tek ek, onaylı + indexlenebilir locale ana sayfası varsa `alternates.languages`:
// tr (site kökü) + o locale ana sayfaları + locale kardeşleriyle AYNI x-default. Locale ana
// sayfaları da `tr → site kökü` basar → bağ karşılıklı. Okuma önbellekli (revalidate 300;
// no-store değil → rotanın render türü değişmez) ve süre sınırlı; satır yok / yavaş / hata →
// null → nesne aynen döner.
// (Next aynı segmentte `metadata` ile `generateMetadata`yı birlikte kabul etmez; nesne bu
// yüzden artık dışa aktarılmıyor.) Kural: lib/global/hreflangFamily.ts.
export async function generateMetadata(): Promise<Metadata> {
  const languages = homeHreflangFamily(await fetchHomeLocaleVersions(), absoluteUrl);
  return languages ? { ...metadata, alternates: { ...metadata.alternates, languages } } : metadata;
}

/** Organization + WebSite JSON-LD — ZIP Homepage şemasıyla aynı, SSR edilir.
 *  V65 fix: logo artık kırık /logo.png yerine GERÇEK logo URL'sine bağlanır
 *  (CMS hero config.logo_url — admin'in yüklediği logo; yoksa repo'daki marka SVG'si). */
function HomeJsonLd({ logoUrl, identity }: { logoUrl: string; identity: SiteIdentity }) {
  const schema = [
    {
      "@context": "https://schema.org",
      // TEK DAMAR (25 Eyl 2026): Organization + Florist, tam NAP, saat, harita, GBP bağı — Admin hero.config → resolveSiteIdentity.
      ...floristLocalFields(identity),
     foundingDate: "1986",
      slogan: "1986'dan beri, her çiçekte bir usta dokunuşu.",
      knowsAbout: ["Çiçek tasarımı", "Özel tasarım buket ve aranjman", "Saksı bitkileri toptan ve perakende", "Canlı ve yapay çiçek dekorasyonu", "Peyzaj tasarım ve bakım", "Düğün, davet ve kurumsal organizasyon çiçekçiliği", "Online çiçek gönderimi"],
      areaServed: [{ "@type": "City", name: "İstanbul" }, { "@type": "Country", name: "Türkiye" }],
      url: SITE_URL,
      logo: logoUrl,
      description:
        "Çiçekyolla, 1986 yılında kurulan, çiçekçilik sektöründe kırk yıla yaklaşan tecrübeye sahip köklü bir markadır. Özel tasarım buket ve aranjmanlar, saksı bitkileri, düğün ve kurumsal organizasyon çiçekçiliği ile peyzaj tasarımı sunar. İstanbul'da aynı gün, Türkiye genelinde güvenli kargo ile teslimat.",
      contactPoint: {
        "@type": "ContactPoint",
        telephone: "+90-507-441-3474",
        contactType: "customer service",
        availableLanguage: "Turkish",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      // EK (13 Ara 2026, SEO kazısı iş 4 — marka sorgusu): Google site adı
      // WebSite.name + alternateName'den seçer; arama sonucunda zaten "Çiçek Yolla"
      // görünüyor. Ad iki kelime yazımıyla sabitlenir, diğer yazımlar alternatif,
      // site Organization/Florist varlığına (#florist) bağlanır.
      "@id": `${SITE_URL}/#website`,
      name: "Çiçek Yolla",
      alternateName: ["ÇiçekYolla", "Çiçekyolla", "Cicekyolla", "cicekyolla.com.tr"],
      url: SITE_URL,
      inLanguage: "tr-TR",
      publisher: { "@id": FLORIST_ID },
      potentialAction: {
        "@type": "SearchAction",
        target: `${SITE_URL}/arama?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
  ];

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }}
    />
  );
}

export default async function HomePage() {
  // §ÇiçekYolla Rehber (ana sayfa blog bölümü): yalnız gereken 3 yazı çekilir —
  // tüm blog listesi ana sayfaya yüklenmez. Seçim ve sıra Admin'den yönetilir
  // ("Ana sayfada göster" + sıra); sabit slug listesi yoktur.
  const homeBlogPosts = await getHomepageBlogPosts(3);
  // Homepage Collections TEK KAYNAK: canlı Category Center ağacı (getCategoryTree).
  const tree = await getCategoryTree();
  const liveItems = tree ? mapTreeToItems(tree) : [];
  // Rail: Hero'dan bağımsız SATIŞ-ODAKLI slider (root+child+grandchild, ≤50).
  const collectionItems = buildCollectionSlider(tree, 50);
  // Kategori kayıtlarında Vercel cutover öncesinden kalan Plesk görseli varsa,
  // aynı kategorideki ilk aktif ve görselli ürünün gerçek CDN/R2 kapağını otomatik
  // kullan. Hardcoded eşleme yoktur; kategori adı/sırası/linki aynen korunur.
  // fetchProducts ISR cache kullanır; ürün bulunamazsa premium placeholder kalır.
  const collections = await Promise.all(
    collectionItems.map(async (item) => {
      if (item.image && !isLegacyPleskMedia(item.image)) return item;
      const categoryId = findCategoryIdBySlug(tree ?? [], item.id);
      if (!categoryId) return { ...item, image: "", thumb: undefined };
      const candidates = await fetchProducts({ category_id: categoryId, page_size: 1 });
      // EK (TEK GÖRSEL KAYNAĞI): kapak ölü eski yoldaysa ürün kartının gösterdiği stüdyo kopyası; o da yoksa yer tutucu.
      const image = candidates.map((product) => productCoverTileUrl(product.cover_image_url)).find(Boolean);
      return { ...item, image: image ?? "", thumb: undefined }; // türev eski banner'ındı → düşer
    })
  );
  const imagedCollections = liveItems.filter((c) => c.image); // Featured/Occasion görsel ister

  // Çok Satan rail'i: canlı katalogdan (admin Ürün Merkezi > Çok Satan toggle'ı).
  // Kayıt yoksa boş → BestSellers bölümü kendini gizler (mock YOK).
  const bestSellerRows = await fetchProducts({ is_bestseller: true, page_size: 8 });
  const bestSellers = bestSellerRows
    .filter((p) => p.cover_image_url) // görselsiz ürün ana sayfada öne çıkmaz
    .map(toCardProduct);

  // Editör Seçimi rail'i: canlı katalogdan (admin > Öne Çıkan). Yetersizse mevcut
  // editorial korunur (regresyon YOK). Layout 3 kart → görselli öne çıkanları al.
  const featuredRows = await fetchProducts({ is_featured: true, page_size: 6 });
  const editorPicks: EditorPick[] = featuredRows
    .filter((p) => p.cover_image_url)
    .slice(0, 3)
    .map((p, i) => {
      const hasSale = p.sale_price_minor != null && Number(p.sale_price_minor) > 0 && Number(p.sale_price_minor) < Number(p.price_minor);
      return {
        id: p.id,
        name: p.name,
        slug: p.slug,
        subtitle: `Editör No. 0${i + 1}`,
        price: Math.round((hasSale ? Number(p.sale_price_minor) : Number(p.price_minor)) / 100),
        priceMinor: Math.round(hasSale ? Number(p.sale_price_minor) : Number(p.price_minor)),
        badge: p.is_new ? "Yeni" : "Editör Seçimi",
        image: p.cover_image_url as string,
      };
    });

  // Teslimat Bölgeleri: admin Delivery Motor'daki aktif bölgeler (additive).
  // API erişilemezse [] döner → DistrictDelivery kendi fallback'iyle çalışır.
  const homeRedirects = await fetchRedirectMap();
  const deliveryZones = withMovedDistrictHrefs(await fetchDeliveryZones(), homeRedirects);
  // EK (İSTANBUL LİNK AĞI): açılır listedeki İstanbul gövdesi → SEO envanterindeki tüm ilçeler
  // (/istanbul hub'ıyla aynı kaynak). Okunamazsa [] → bileşen Motor listesinde kalır.
  const istanbulLinks = districtLinks("istanbul", await fetchCityDistricts("istanbul"), (p) => finalPathOf(homeRedirects, p));

  // Kurumsal referanslar ana sayfada Instagram'ın hemen altında gösterilir ve
  // admin > Mağaza Ön Yüzü > Kurumsal kaydından okunur.
  const corporatePage = await fetchSeoPage("/kurumsal");
  const corporateBlocks = corporatePage?.body_blocks ?? [];
  const corporateSettings = corporateBlocks.find((b) => b.type === "corporate-clients-settings");
  const corporateClients: CorporateClients = {
    enabled: corporateSettings?.value === "true",
    eyebrow: String(corporateSettings?.label || "Kurumsal Müşterilerimiz"),
    title: String(corporateSettings?.title || "İş Ortaklarımız ve Kurumsal Çözümlerimiz"),
    description: String(corporateSettings?.text || ""),
    stats: corporateBlocks
      .filter((b) => b.type === "corporate-stat")
      .map((b) => ({ value: String(b.value || ""), label: String(b.title || "") }))
      .filter((item) => item.value && item.label),
    references: corporateBlocks
      .filter((b) => b.type === "corporate-reference" && b.value !== "false")
      .map((b) => ({ title: String(b.title || ""), description: String(b.text || ""), category: String(b.kind || ""), imageUrl: String(b.note || "") }))
      .filter((item) => item.title),
  };

  // CMS: yayınlanan snapshot varsa onu render et (sıra/enabled/zaman penceresi
  // API tarafında uygulanır; ürün bölümleri DTO ürünleriyle ProductCard olarak
  // gelir). Yayın yoksa VEYA API hatasında aşağıdaki mevcut (temizlenmiş)
  // tasarım güvenli biçimde çalışmaya devam eder. Draft ASLA public'e çıkmaz.
  // Kampanya banner'ı (090): Admin → Homepage Admin → Banner Yönetimi. Yayın
  // sürümünden bağımsız; aktifse hero görselinin üzerine biner, yoksa/hatada
  // null → hero CMS görselini aynen gösterir. Yayınla paralel okunur (seri gecikme yok).
  const [publishedHomepage, heroBanner] = await Promise.all([getPublishedHomepage(), getActiveHomepageBanner()]);

  // V65: Organization schema logosu — CMS hero'daki gerçek logo (admin yüklemesi);
  // yayın/DTO yoksa repo'daki marka SVG'sine düşer. Kırık /logo.png bağı kalktı.
  const heroSection = publishedHomepage?.sections.find((s) => s.type === "hero");
  const cmsLogoUrl = typeof heroSection?.config?.logo_url === "string" ? (heroSection.config.logo_url as string) : null;
  const schemaLogoUrl = cmsLogoUrl ?? `${SITE_URL}/brand/cicekyolla-brand.svg`;
  // TEK DAMAR (25 Eyl 2026): işletme kimliği (NAP, saat, harita) aynı hero.config'ten; footer ve /iletisim ile aynı kaynak.
  const identity = resolveSiteIdentity(heroSection?.config);

  // V65: her product_showcase başlık/CTA/tema slotunu alır. Yalnız boş vitrin
  // varsa canlı katalog dolgusu için ürün istekleri atılır; tamamı manuelse
  // salt slot metadata'sı kullanılır ve ürün/sıra Admin DTO'sundan aynen kalır.
  const hasShowcases = publishedHomepage?.sections.some(
    (s) => s.enabled && s.type === "product_showcase"
  ) ?? false;
  // EK (ADMİN TEK MERKEZ — sözleşme v2 §6): dolgu yalnız boş vitrinde değil, rule / hybrid (ya da modsuz) vitrinde de
  // istenir (hybrid dolu vitrin limit'e kadar TAMAMLANIR). Tamamı manuel ve doluysa ürün isteği atılmaz (bugünkü).
  // Her product_showcase bölümünün Admin seçimi (ürün id'leri) ve limiti dolguya sırayla geçer → tekrar yok.
  // Modsuz (eski kayıt) dolu vitrinde DTO kazanır (admin üstünlüğü — bugünkü); rule her zaman, hybrid eksikse dolgu ister.
  const needsShowcaseProducts = publishedHomepage?.sections.some(
    (s) => s.enabled && s.type === "product_showcase" && (!s.products || s.products.length === 0 || s.selection_mode === "rule" || (s.selection_mode === "hybrid" && s.products.length < showcaseLimitOf(s.config)))
  ) ?? false;
  const showcaseSlots = (publishedHomepage?.sections ?? [])
    .filter((s) => s.enabled && s.type === "product_showcase")
    .map((s) => ({ pinnedIds: (s.products ?? []).map((p) => p.id), limit: showcaseLimitOf(s.config) }));
  const showcaseFills = needsShowcaseProducts
    ? await buildShowcaseFills(tree, showcaseSlots)
    : hasShowcases
      ? getShowcaseSlots()
      : [];

  // PERF (9 Eyl 2026, Adım 3): CMS'ten gelen ürün bölümlerine kapak türevleri
  // (400/800/1500 WebP + AVIF + blurhash) eklenir → ProductCard <picture> srcset
  // üretir, orijinal 150–280 KB dosya yerine ~20–40 KB iner. Önce dolgu
  // listelerindeki dizin, sonra ürün detayı (Data Cache 120 sn, süreç içi memo,
  // tavanlı, hata yutar). Ürün/sıra/başlık aynen; bkz. lib/homepageDerivatives.ts.
  const enrichedHomepage =
    publishedHomepage && publishedHomepage.sections.length > 0
      ? await enrichHomepageProducts(publishedHomepage, derivativeIndexFromLists(showcaseFills), fetchProductBySlug)
      : publishedHomepage;

  if (enrichedHomepage && enrichedHomepage.sections.length > 0) {
    // Google yorumları + Instagram, kullanıcı kararına göre ana akışın sonunda
    // daima bu sırada yaşar. CMS kaydı varsa config/enabled korunur; iki bölüm
    // renderer'dan çıkarıldığı için duplicate oluşmaz.
    const testimonialsSection = enrichedHomepage.sections.find(
      (section) => section.type === "testimonials"
    );
    const instagramSection = enrichedHomepage.sections.find(
      (section) => section.type === "instagram_gallery"
    );
    const contentHomepage = {
      ...enrichedHomepage,
      sections: enrichedHomepage.sections.filter(
        (section) =>
          section.type !== "testimonials" &&
          section.type !== "instagram_gallery"
      ),
    };
    const showTestimonials = testimonialsSection?.enabled !== false;
    const showInstagram = instagramSection?.enabled !== false;

    // SCROLL FIX (31 Eki 2026): hp-sec sarmalayıcıları display:contents → kutu yok. Next App Router
    // gezinmede segmentin ilk "görünür" öğesine scrollIntoView yapar; kutusuz öğeleri atlayıp
    // E-Bülten bandına kayıyordu. Gerçek blok kap → hedef sayfanın tepesi. Bölüm sırası/DOM'u aynı.
    return (
      <main id="main-content" className="block">
        <HomeJsonLd logoUrl={schemaLogoUrl} identity={identity} />
        {/* Kuyruk bölümleri renderer'a verilir: sıra/çıktı aynı, yalnız TEMA & SEZON zemin/boşluk
            planına aynı geçişte katılırlar (tema yokken sarmalayıcı display:contents, etkisiz). */}
        <HomepageRenderer
          dto={contentHomepage}
          ctx={{ collections, imagedCollections, zones: deliveryZones, istanbulLinks, showcaseFills, afterHero: <><CountdownStrip path="/" /><DeliveryFactsNote locale="tr" variant="home" abroad /></>, heroBanner }}
          tail={[
            ...(showTestimonials ? [{ type: "testimonials", node: <Testimonials /> }] : []),
            ...(showInstagram ? [{ type: "instagram_gallery", node: <InstagramGallery config={instagramSection?.config} /> }] : []),
            { type: "corporate_references", node: <CorporateReferences clients={corporateClients} /> },
            // Çiçeğin Yolculuğu — vitrinlerden sonra, footer'dan hemen önce (Figma Servis Deneyimi)
            { type: "flower_journey", node: <FlowerJourney /> },
            { type: "blog_rail", node: <BlogRail posts={homeBlogPosts} /> },
          ]}
        />
      </main>
    );
  }

  return (
    <main id="main-content" className="block">
      <HomeJsonLd logoUrl={schemaLogoUrl} identity={identity} />

      {/* §Koleksiyonlar — bağımsız section: Header'dan sonra, Hero'dan önce (TazeÇiçek düzeni).
          Hero'ya absolute/floating bağlı DEĞİL; normal akışta yatay slider.
          SPACING FIX: alt boşluk (pb) sıfırlandı → dark Hero slider'ın HEMEN altında başlar,
          aradaki beyaz gap kalkar, geçiş tek akış görünür. Üstte pt-5 (header'dan hafif nefes). */}
      <section aria-label="Koleksiyonlar" className="bg-white pt-5 pb-0">
        <FloatingCategoryRail items={collections} variant="light" allHref="/kategori/koleksiyonlar" />
      </section>

      <HeroDeliveryBar />
      <HomeHero banner={heroBanner} />
      <CountdownStrip path="/" />
      <DeliveryFactsNote locale="tr" variant="home" abroad />
      {/* V65: Atölyeden Bugün — hero'nun hemen ardından (CMS'siz fallback'te de) */}
      <WorkshopToday />
      <TrustBar />
      <Manifesto />
      <FeaturedCollections items={imagedCollections} />
      <UrgencyStrip />
      <FeatureSplit />
      <SameDayDelivery />
      <OccasionShopping items={imagedCollections} />
      {/* V65: Duyguna Göre Seç — occasion_shopping'in ardından (CMS'siz fallback'te de) */}
      <MoodPicker />
      <BestSellers products={bestSellers} />
      <EditorsPicks products={editorPicks} />
      <BrandStory />
      <Testimonials />
      <InstagramGallery />
      <CorporateReferences clients={corporateClients} />
      <DistrictDelivery zones={deliveryZones} istanbulLinks={istanbulLinks} />
      <WhatsAppCTA />
      <Newsletter />
      {/* Çiçeğin Yolculuğu — footer'dan hemen önce (CMS'siz fallback'te de aynı konum) */}
      <FlowerJourney />
        <BlogRail posts={homeBlogPosts} />
    </main>
  );
}
