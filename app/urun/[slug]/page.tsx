import type { Metadata } from "next";
import { stripTrailingBrand, titleForTemplate } from "@/lib/titleBrand";
import { descriptionSection, withoutApproxPrefix } from "@/lib/productFaqSections";
import { resolveUnitPrice } from "@/lib/productPrice";
import { buildProductJsonLd, serializeJsonLd } from "@/lib/productSchema";
import { ProductDisplayName } from "@/lib/i18n/content";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { fetchProductBySlug, fetchProductBySlugStrict, fetchProductSeoById, fetchProducts, isCategoryVisible, toCardProduct } from "@/lib/api";
import { getCategoryTree } from "@/lib/categories";
import {
  breadcrumbCategoryOf,
  buildProductBreadcrumbJsonLd,
  findCategoryNodeById,
  productSlugRedirectPath,
  withRequestQuery,
} from "@/lib/productBreadcrumb";
import { Price } from "@/components/Price";
import { ProductDetail, type AutoSizeProduct } from "@/components/product/ProductDetail";
import { MetaViewContentTracker } from "@/components/analytics/MetaViewContentTracker";
import { ProductReviews } from "@/components/product/ProductReviews";
import { ProductImage } from "@/components/product/ProductImage";
import { avifMediaFromSizes } from "@/lib/avifPolicy";

// Adım 3b: ilgili ürün kartları — yaygın ekranlarda responsive WebP.
const RELATED_SIZES = "(max-width:640px) 50vw, 25vw";
const RELATED_AVIF_MEDIA = avifMediaFromSizes(RELATED_SIZES);
import { absoluteUrl, indexRobots } from "@/lib/site-config";
import { toPlainText } from "@/lib/richText";
import { productHreflangFamily } from "@/lib/global/hreflangFamily";
import { fetchProductLocaleVersions } from "@/lib/hreflangSources";
import { firstServedProductImageUrl, servedProductImageUrl } from "@/lib/productImageUrl";
import { CATEGORY_DEFAULT_SORT } from "@/lib/categorySort";
import { isStaticRender } from "@/lib/requestPath";

/* ============================================================================
   CICEKYOLLA PUBLIC — Ürün Detay Route  /urun/[slug]
   CTO Decision: Admin Ürün Merkezi → API → DB → BURASI → müşteri görür.
   Veri gerçek backend'den (GET /api/products/slug/:slug). Mock/hardcode YOK.
   SEO: admin Ürün Merkezi > SEO sekmesinde yönetilen alanlardan üretilir.
   Yalnız 'active' ürün gösterilir (fetchProductBySlug gate eder → null → 404).
   ============================================================================ */

type PageProps = { params: { slug: string }; searchParams?: { [key: string]: string | string[] | undefined } };

// ISR (CPU olayı, 23 Eki 2026): generateStaticParams export edilmeyen dinamik segment Next 14'te
// TAMAMEN dinamik sayılır — her ürün isteği `private, no-store` ile baştan çizilir, CDN önbelleğe
// alamaz. Lokasyon rotasındaki (app/[...slug]/page.tsx) kanıtlı çözümün aynısı: boş dizi build'de
// hiçbir sayfa üretmez; her ürün ilk istekte üretilir ve fetch'lerle aynı 120 sn ISR ile servis edilir.
// Yönlendirme dalında searchParams okunur → yalnız o istek dinamik çizilir (sorgu dizesi korunur).
export const revalidate = 120;
export const dynamicParams = true;
export function generateStaticParams(): { slug: string }[] {
  return [];
}

type ProductFaq = { question: string; answer: string };

const DEFAULT_PRODUCT_FAQS: ProductFaq[] = [
  { question: "Çiçekler ne zaman teslim edilir?", answer: "Teslimat tarihi ve uygun saat aralığı sipariş adımında, seçtiğiniz bölgeye göre gösterilir." },
  { question: "Çiçekler ne kadar taze kalır?", answer: "Doğru bakım ve ortam koşullarında çoğu aranjman yaklaşık 7–10 gün tazeliğini korur." },
  { question: "Fotoğraftaki çiçeklerle aynı mı geliyor?", answer: "Tasarımın genel görünümü korunur. Mevsimsel tedarik durumunda eşdeğer renk ve değerde çiçeklerle küçük değişiklikler yapılabilir." },
  { question: "Kişisel mesaj karta nasıl yazılır?", answer: "Sipariş adımlarındaki kart mesajı alanına notunuzu yazabilirsiniz; mesajınız ürünle birlikte hazırlanır." },
  { question: "Teslimat adresi yanlışsa ne yapabilirim?", answer: "Sipariş hazırlanmadan önce iletişim sayfamızdan bize ulaşın. Uygunluk durumuna göre adresi güncelleyebiliriz." },
  { question: "Büyük boy seçimi daha mı iyi görünür?", answer: "Büyük boy seçeneği, ürünün temel tasarımını koruyarak daha dolgun ve gösterişli bir sunum sağlar." },
];

function plainText(value: string): string {
  return value
    .replace(/<br\s*\/?\s*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;|&#34;/gi, '\"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

// DÜZELTME (5 Eki 2026): bölümler sabit bitiş kalıbıyla kesiliyordu; açıklama başka bir başlık
// kullandığında bölüm açıklamanın sonuna kadar uzuyor, sonraki bölümlerin başlıkları ve maddeleri
// SSS cevabına karışıyordu. Sınır artık lib/productFaqSections.ts (descriptionSection): bölüm,
// başlangıçtan sonra gelen İLK bölüm etiketinde biter.

function headingItems(value: string): string[] {
  return [...value.matchAll(/<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/gi)]
    .map((match) => plainText(match[1]))
    .filter(Boolean);
}

function productFaqsFromDescription(productName: string, description?: string | null): ProductFaq[] {
  if (!description) return DEFAULT_PRODUCT_FAQS;
  const headings = [...description.matchAll(/<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/gi)];
  const explicit: ProductFaq[] = [];
  headings.forEach((heading, index) => {
    const question = plainText(heading[1]);
    if (!question.endsWith("?")) return;
    const start = (heading.index ?? 0) + heading[0].length;
    const end = index + 1 < headings.length ? (headings[index + 1].index ?? description.length) : description.length;
    const answer = plainText(description.slice(start, end));
    if (answer) explicit.push({ question, answer });
  });
  if (explicit.length) return explicit.slice(0, 8);

  const generated: ProductFaq[] = [];
  const content = headingItems(descriptionSection(description, /Ürün İçeriği/i)).slice(0, 10);
  if (content.length) generated.push({
    question: `${productName} içeriğinde neler bulunur?`,
    answer: `${productName}; ${content.join(", ")} kullanılarak hazırlanır.`,
  });

  const text = plainText(description);
  const heightRaw = text.match(/Yükseklik\s*:\s*([^.,;]+?cm)/i)?.[1];
  const widthRaw = text.match(/Genişlik\s*:\s*([^.,;]+?cm)/i)?.[1];
  const height = heightRaw ? withoutApproxPrefix(heightRaw) : heightRaw;
  const width = widthRaw ? withoutApproxPrefix(widthRaw) : widthRaw;
  if (height || width) generated.push({
    question: `${productName} ölçüleri nedir?`,
    answer: [height ? `Yaklaşık yükseklik ${height}` : "", width ? `genişlik ${width}` : ""].filter(Boolean).join(", ") + ".",
  });

  const recipients = headingItems(descriptionSection(description, /Kimlere Gönderilebilir\?/i))
    .filter((item) => !/:|cm/i.test(item)).slice(0, 8);
  if (recipients.length) generated.push({
    question: `${productName} kimlere gönderilebilir?`,
    answer: `Bu aranjman ${recipients.join(", ")} için şık bir hediye seçeneğidir.`,
  });

  const occasions = headingItems(descriptionSection(description, /Hangi Günlerde Gönderilebilir\?/i)).slice(0, 8);
  if (occasions.length) generated.push({
    question: `${productName} hangi özel günler için uygundur?`,
    answer: `${occasions.join(", ")} gibi özel günlerde gönderilebilir.`,
  });

  const care = plainText(descriptionSection(description, /Bakım Talimatı/i));
  if (care) generated.push({
    question: `${productName} bakımı nasıl yapılır?`,
    answer: care.length > 420 ? `${care.slice(0, 417).replace(/\s+\S*$/, "")}…` : care,
  });

  return generated.length >= 2 ? generated.slice(0, 6) : DEFAULT_PRODUCT_FAQS;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const data = await fetchProductBySlug(params.slug);
  if (!data) return { title: "Ürün bulunamadı" };
  const { product, seo } = data;
  // MARKA EKLENMEZ: app/layout.tsx metadata şablonu ("%s | ÇiçekYolla")
  // zaten ekliyor — burada eklemek duplicate title'a yol açar.
  const title = stripTrailingBrand(seo?.meta_title || product.name);
  const description =
    seo?.meta_description ||
    product.short_description ||
    `${product.name} — aynı gün teslimat ve güvenli ödeme ile Cicekyolla'da.`;
  // EK (TEK GÖRSEL KAYNAĞI): paylaşım görseli KAYITLI ham adres değil, vitrinin GERÇEKTEN
  // sunduğu dosyadır (görünür <img> ile aynı karar: stüdyo kopyası → medya normalizasyonu),
  // mutlak adresle. Aday sırası aynen (SEO görseli → kapak → ilk görsel); sunulamayan aday
  // (ölü eski yol) atlanır, hiçbiri yoksa bugünkü yedek (og:image yok / varsayılan twitter görseli).
  const ogImage = firstServedProductImageUrl([seo?.og_image, data.images.find((i) => i.role === "cover")?.url, data.images[0]?.url]);
  // EK (SEO YAYIN ZİNCİRİ): canonical ve og:url istekteki yazımdan DEĞİL, KAYITLI
  // slug'tan üretilir. Kayıtlı slug boşsa istek slug'ı kalır.
  // DÜZELTME (5 Eki 2026): eski not "API araması büyük/küçük harf duyarsız → /urun/Kirmizi-Gul
  // 200 dönüyordu" diyordu; YANLIŞ. API, slug'ı aramadan ÖNCE küçük harf biçimine göre doğrular
  // (422) → büyük harfli yazım main'de de bu dalda da 404'tür; ikinci bir 200 adres hiç olmadı.
  const canonicalPath = `/urun/${product.slug || params.slug}`;
  // EK (SEO YAYIN ZİNCİRİ — hreflang ailesi): ürünün en az bir indexlenebilir locale sürümü
  // varsa Türkçe sayfa da kümeyi basar: tr (kendi canonical'ı) + o sürümler + locale
  // kardeşleriyle AYNI x-default. Locale PDP'ler aynı kümeyi basar → bağ karşılıklı
  // (tek yönlü bağ yok sayılır). Okuma önbellekli ve süre sınırlı; uç yok / yavaş / hata →
  // null → hreflang basılmaz (bugünkü davranış). Kural: lib/global/hreflangFamily.ts.
  const languages = productHreflangFamily(canonicalPath, (await fetchProductLocaleVersions(product.id))?.locales, absoluteUrl);
  const meta: Metadata = {
    title: titleForTemplate(title),
    description,
    alternates: { canonical: absoluteUrl(canonicalPath) },
    robots: indexRobots(),
    openGraph: {
      title: seo?.og_title || title,
      description: seo?.og_description || description,
      images: ogImage ? [{ url: ogImage }] : undefined,
      url: absoluteUrl(canonicalPath),
      type: "website",
      // EK: alt segment openGraph'ı kök layout'unkinin yerine geçer → dil kodu burada da yazılır.
      locale: "tr_TR",
    },
    twitter: {
      card: "summary_large_image",
      title: seo?.og_title || title,
      description: seo?.og_description || description,
      images: ogImage ? [ogImage] : [absoluteUrl("/twitter-image")],
    },
  };
  return languages ? { ...meta, alternates: { ...meta.alternates, languages } } : meta;
}

export default async function ProductPage({ params, searchParams }: PageProps) {
  // DÜZELTME (7 Ara 2026): API'ye ulaşılamayan an "ürün yok" sayılıp 404 dönüyordu (Search
  // Console, 3–6 Ara: yayındaki ürünler ara ara 404). Strict okuma o durumda hata fırlatır →
  // Next önbellekteki son iyi sayfayı sunar, önbellek yoksa 5xx (geçici). Yalnız API'nin
  // kesin "yok" dediği ya da yayında olmayan ürün 404'tür.
  const data = await fetchProductBySlugStrict(params.slug);
  if (!data) notFound();

  // EK (SEO YAYIN ZİNCİRİ): istek slug'ı kayıtlı slug'tan farklıysa aynı ürün ikinci bir
  // adreste 200 dönmez → kanonik adrese kalıcı yönlendirme (lib/productBreadcrumb.ts).
  // DÜZELTME (5 Eki 2026): bu dal BÜYÜK HARFLİ yazımı yönlendirmez — API öyle bir slug için ürün
  // döndürmez (422 → 404). Yalnız API'nin farklı yazımla ürün döndürdüğü bir durumda (ör. yüzde
  // kodlaması) çalışan bir emniyet kuralıdır; "büyük harf → 308" beklentisi yanlıştı.
  // EK: isteğin sorgu dizesi (gclid, utm_* …) hedefe taşınır → tıklama ilişkilendirmesi
  // yönlendirmede kaybolmaz.
  // ISR (23 Eki 2026): bu dal yalnız DİNAMİK çizimde yönlendirir. Statik/ISR çiziminde searchParams
  // okumak ilk üretimde 500 verir; önbelleğe alınan yönlendirme de Next 14.2.5'te Location başlığı
  // olmadan (yalnız istemci JS'iyle) servis edilir. Orada sayfa çizilir, canonical zaten kayıtlı
  // slug'ı gösterir. Ürün slug değişikliklerinin 301'i bu dala değil, redirect motoruna bağlıdır
  // (API products/slugRedirect.ts → middleware).
  const slugRedirect = productSlugRedirectPath(params.slug, data.product.slug);
  if (slugRedirect && !isStaticRender()) permanentRedirect(withRequestQuery(slugRedirect, searchParams));

  const { product, images } = data;
  const canonicalSlug = product.slug || params.slug;
  const cover = images.find((i) => i.role === "cover")?.url || images[0]?.url;
  // TEK FİYAT KURALI (lib/productPrice.ts): JSON-LD fiyatı sayfanın İLK gösterdiği fiyattır
  // (varsayılan seçili varyant = ilk aktif varyant; yoksa ürün) — sayfa ve sipariş ile aynı karar.
  const price = resolveUnitPrice(data.product, data.variants?.[0]).unitMinor;
  const savedSeo = await fetchProductSeoById(product.id);
  const savedFaqs: ProductFaq[] = (savedSeo?.faq_json ?? []).flatMap((item) => {
    const question = item.q?.trim();
    const answer = item.a?.trim();
    return question && answer ? [{ question, answer }] : [];
  });
  const productFaqs = savedFaqs.length > 0
    ? savedFaqs.slice(0, 8)
    : productFaqsFromDescription(product.name, product.long_description);
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: productFaqs.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };

  // ── İLGİLİ ÜRÜNLER (Cross-Sell) — aynı kategoriden, canlı katalog ──
  // Admin: ürünün kategorisi → /api/products?category_id= → BURASI. Mock YOK.
  // EK (TEK KATEGORİ SIRASI): ilgili ürünler birincil kategorinin KENDİ sırasından okunur (kategori
  // sayfasının varsayılan sırasıyla aynı: operatörün elle sırası). API bu sırayı henüz tanımıyorsa
  // okuma katmanı aynı isteği bugünkü sırayla tekrarlar (lib/api.ts) → bugünkü liste.
  const primaryCat = data.categories.find((c) => c.is_primary) ?? data.categories[0];
  const relatedRows = primaryCat
    ? await fetchProducts({ category_id: primaryCat.category_id, page_size: 20, sort: CATEGORY_DEFAULT_SORT })
    : [];
  const availableRelated = relatedRows.filter((p) => p.slug !== product.slug && p.cover_image_url);
  const related = availableRelated.slice(0, 4).map(toCardProduct);

  // ── OTOMATİK BOYUT ÖNERİLERİ ──
  // Aynı kategorideki gerçek ürünlerden mevcut fiyata en yakın üçünü seçer.
  // Bunlar varyant değildir; her kart kendi gerçek ürün sayfasına gider.
  const currentPriceMinor = Number(price);
  const sizeProducts: AutoSizeProduct[] = [...availableRelated]
    .sort((a, b) => {
      const aPrice = resolveUnitPrice(a).unitMinor;
      const bPrice = resolveUnitPrice(b).unitMinor;
      return Math.abs(aPrice - currentPriceMinor) - Math.abs(bPrice - currentPriceMinor);
    })
    .slice(0, 3)
    .map(toCardProduct)
    .sort((a, b) => a.price - b.price);

  // Product JSON-LD — TEK KAYNAK: lib/productSchema.ts (saf + test edilir).
  // Fiyat/stok/puan burada İKİNCİ KEZ yazılmaz; sayfadaki değerlerin aynısı geçer.
  // Puan yalnız ONAYLI müşteri yorumu varsa üretilir (yorumsuz üründe hiç çıkmaz).
  const rating = product as { rating_avg?: number | string | null; rating_count?: number | string | null };
  const jsonLd = buildProductJsonLd({
    name: product.name,
    slug: canonicalSlug,
    productId: product.id,
    priceMinor: Number(price),
    currency: product.currency,
    stockQuantity: product.stock_quantity,
    images,
    shortDescription: product.short_description,
    longDescription: product.long_description,
    sku: product.sku,
    ratingAvg: rating.rating_avg,
    ratingCount: rating.rating_count,
    // EK (TEK GÖRSEL KAYNAĞI): şema görselleri görünür görselle aynı karardan (lib/productImageUrl.ts).
  }, { absolute: absoluteUrl, plainText: toPlainText, image: servedProductImageUrl });

  // EK (SEO YAYIN ZİNCİRİ) — BreadcrumbList SUNUCUDA: Ana Sayfa → birincil kategori
  // (varsa) → ürün. Kategori adı/slug'ı layout'un zaten okuduğu ağaçtan gelir
  // (getCategoryTree React cache → ek istek yok); pasif/arşiv kategori ya da ağaçta
  // bulunamayan id için orta basamak yazılmaz. Görünür kırıntı aynı kaynağı kullanır.
  const categoryTree = primaryCat ? await getCategoryTree() : null;
  const primaryNode = primaryCat ? findCategoryNodeById(categoryTree, primaryCat.category_id) : null;
  const breadcrumbCategory = primaryNode && isCategoryVisible(primaryNode) ? breadcrumbCategoryOf(primaryNode) : null;
  const breadcrumbJsonLd = buildProductBreadcrumbJsonLd(
    { name: product.name, path: `/urun/${canonicalSlug}`, category: breadcrumbCategory },
    absoluteUrl,
  );

  return (
    <>
      {/* `<` kaçırılır: ürün açıklaması HTML içerir, içindeki bir `</script>`
          dizisi etiketi erken kapatıp sayfayı bozardı. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd) }} />
      <MetaViewContentTracker productId={product.id} priceTRY={Number(price) / 100} />
      <ProductDetail data={data} sizeProducts={sizeProducts} breadcrumbCategory={breadcrumbCategory} />
      {(() => {
        const fn = (product as { florist_note?: string | null; florist_note_status?: string | null });
        if (!fn.florist_note || fn.florist_note_status !== "approved") return null;
        return (
          <section aria-label="Çiçek Yolla Önerisi" className="max-w-[1440px] mx-auto px-5 md:px-8 pb-4">
            <div className="rounded-[22px] border border-[#EDE9FE] bg-gradient-to-br from-[#FBFAFF] to-[#F5F3FF] p-6 lg:p-7">
              <div className="flex items-center gap-2 mb-2.5">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#7C3AED] text-white text-[13px]">✿</span>
                <span className="text-[11px] tracking-[0.28em] text-[#6D28D9] uppercase font-bold">Çiçek Yolla Önerisi</span>
              </div>
              <p className="text-[15px] lg:text-[16px] leading-relaxed text-[#3F3A52]" style={{ fontFamily: "var(--font-display)" }}>
                {fn.florist_note}
              </p>
            </div>
          </section>
        );
      })()}
      <ProductReviews productId={product.id} productName={product.name} />
      {related.length > 0 ? (
        <section aria-label="Sıkça birlikte alınan ürünler" className="max-w-[1440px] mx-auto px-5 md:px-8 pb-20">
          <div
            className="overflow-hidden rounded-[32px] border border-white/10 px-5 py-7 sm:px-7 lg:px-10 lg:py-10"
            style={{
              background: "linear-gradient(135deg, #0B001F 0%, #19063A 52%, #35136D 100%)",
              boxShadow: "0 24px 70px rgba(39, 10, 86, 0.22)",
            }}
          >
            <div className="mb-7 flex items-center gap-4 border-b border-white/10 pb-6">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#8B5CF6]/25 text-xl text-[#C4B5FD]">
                ✦
              </span>
              <div>
                <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.28em] text-[#C4B5FD]">
                  Sıkça Birlikte Alınanlar
                </p>
                <h2 className="text-xl font-semibold text-white lg:text-2xl" style={{ fontFamily: "var(--font-display)" }}>
                  Müşteriler Bunları da İnceledi
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {related.map((p) => (
                <Link
                  key={p.id}
                  href={`/urun/${p.slug}`}
                  className="group flex min-w-0 flex-col overflow-hidden rounded-[22px] border border-white/10 bg-white/[0.06] transition duration-300 hover:-translate-y-1 hover:border-[#A78BFA]/60 hover:bg-white/[0.10]"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-white">
                    <ProductImage
                      src={p.image}
                      alt={p.name}
                      padding="0px"
                      derivatives={p.derivatives}
                      blurhash={p.blurhash}
                      sizes={RELATED_SIZES}
                      avifMedia={RELATED_AVIF_MEDIA}
                    />
                    {p.badge ? (
                      <span className="absolute left-3 top-3 rounded-full bg-[#8B5CF6] px-2.5 py-1 text-[9px] font-bold text-white">
                        {p.badge}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex min-h-[132px] flex-1 flex-col p-4">
                    <h3
                      className="text-[13px] font-semibold leading-snug text-white sm:text-[14px]"
                      style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
                    >
                      <ProductDisplayName id={p.id} fallback={p.name} />
                    </h3>
                    <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                      <span className="text-lg font-bold text-[#D8B4FE]" style={{ fontFamily: "var(--font-display)" }}>
                        <Price minor={p.priceMinor} />
                      </span>
                      <span
                        aria-hidden="true"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 text-xl text-white transition group-hover:border-[#A78BFA] group-hover:bg-[#8B5CF6]"
                      >
                        +
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>

            <div className="mt-7 grid overflow-hidden rounded-[22px] border border-white/10 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["🌸", "Atölyeden Taze", "Doğru bakımla çoğu aranjman yaklaşık 7–10 gün dayanır"],
                ["⚡", "Aynı Gün Teslimat", "İstanbul içi uygun adreslerde bugün teslim"],
                ["🔒", "Güvenli Ödeme", "256-bit SSL ile korunan ödeme"],
                ["📦", "Özel Paketleme", "Özenli ve premium sunum"],
              ].map(([icon, title, text]) => (
                <div key={title} className="border-b border-white/10 p-5 last:border-b-0 sm:[&:nth-child(odd)]:border-r lg:border-b-0 lg:border-r lg:last:border-r-0">
                  <span className="mb-3 block text-xl">{icon}</span>
                  <p className="mb-1 text-sm font-semibold text-white">{title}</p>
                  <p className="text-xs leading-relaxed text-[#B9A8D1]">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}
      <section aria-labelledby="product-faq-title" className="max-w-[1440px] mx-auto px-5 md:px-8 pb-24">
        <div className="grid gap-10 border-t border-black/[0.06] pt-14 lg:grid-cols-[340px_1fr] lg:gap-20">
          <div>
            <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.3em] text-[#8B5CF6]">
              Sık Sorulan Sorular
            </p>
            <h2
              id="product-faq-title"
              className="mb-5 text-3xl font-semibold text-[#111827] lg:text-4xl"
              style={{ fontFamily: "var(--font-display)", letterSpacing: "-0.01em" }}
            >
              Merak Ettikleriniz
            </h2>
            <p className="max-w-[300px] text-[15px] leading-relaxed text-[#6B7280]">
              Bu ürün ve teslimat süreciyle ilgili en çok sorulan soruları derledik. Başka bir sorunuz varsa bize ulaşabilirsiniz.
            </p>
            <a
              href="https://wa.me/905458813450?text=Merhaba%2C%20%C3%BCr%C3%BCn%20hakk%C4%B1nda%20bilgi%20almak%20istiyorum."
              target="_blank"
              rel="nofollow noopener noreferrer"
              aria-label="WhatsApp'tan ürün hakkında soru sor"
              className="mt-7 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#22C55E] to-[#0D9488] px-6 py-3.5 text-sm font-bold text-white shadow-[0_12px_28px_rgba(16,185,129,0.24)] transition hover:-translate-y-0.5"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-current">
                <path d="M12 2a9.7 9.7 0 0 0-8.3 14.7L2.4 22l5.5-1.4A9.8 9.8 0 1 0 12 2Zm0 17.7a8 8 0 0 1-4.1-1.1l-.3-.2-3.3.9.9-3.2-.2-.3A8 8 0 1 1 12 19.7Zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.5 6.5 0 0 1-1.9-1.2 7 7 0 0 1-1.3-1.6c-.1-.2 0-.4.1-.5l.4-.5.3-.5c.1-.2 0-.4 0-.5l-.7-1.7c-.2-.4-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.1s.9 2.4 1 2.6c.1.2 1.7 2.6 4.2 3.7.6.3 1 .4 1.4.5.6.2 1.1.2 1.5.1.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1 0-.2-.2-.2-.4-.3Z" />
              </svg>
              WhatsApp'tan Sor
            </a>
          </div>

          <div className="divide-y divide-[#EDE9FE]">
            {productFaqs.map(({ question, answer }, index) => (
              <details key={question} className="group" open={index === 0}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-5 py-6 text-[16px] font-semibold text-[#111827] outline-none transition hover:text-[#7C3AED] focus-visible:ring-2 focus-visible:ring-[#A78BFA] [&::-webkit-details-marker]:hidden">
                  <span>{question}</span>
                  <span aria-hidden="true" className="text-xl font-normal text-[#8B5CF6] transition-transform duration-200 group-open:rotate-45">+</span>
                </summary>
                <p className="max-w-3xl pb-6 pr-10 text-[14px] leading-7 text-[#6B7280]">{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      {/* Fiyat özeti (SSR erişilebilirlik / no-JS fallback) */}
      <span className="sr-only"><Price minor={price} isolate={false} /></span>
    </>
  );
}
