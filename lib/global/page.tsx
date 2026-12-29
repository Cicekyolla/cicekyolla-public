// ============================================================================
// GLOBAL Faz 2 — locale sayfa motoru (server components).
// app/de/[[...path]] ve app/en/[[...path]] ince sarmalayıcıları buraya gelir.
//
// Sayfa türleri:
//   home                → global_pages 'home' (approved ise DB; yoksa foundation metni)
//   page (istanbul, istanbul/<ilçe>) → global_pages (yalnız approved render)
//   category            → category_translations yüzeyi + locale-içi ürün zinciri
//   product             → product_translations yüzeyi + TR core (fiyat/görsel)
//
// SEO kuralları (kanun):
//  - URL locale = SEO source of truth; self-canonical; TR canonical koduna dokunulmaz.
//  - robots: yalnız approved + indexable yüzeyler index; geri kalan noindex.
//  - hreflang: yalnız GERÇEK yayınlanmış (approved+indexable) karşılıklar arasında,
//    en az 2 üye varsa. EK (SEO yayın zinciri): ürün, ana sayfa ve kategoride Türkçe sürüm
//    ailenin üyesidir (Türkçe sayfa aynı kümeyi karşılıklı basar — lib/global/hreflangFamily.ts);
//    İstanbul lokasyonunda (13 Eki 2026) Türkçe sürüm doğrulanmış 301 haritasından kümeye girer
//    (istanbulLocationLanguages); niyet sayfaları ve diğer şehirlerde TR küme dışında kalır.
//  - İç bağlantı zinciri locale ailesi İÇİNDE kalır (DE sayfadan TR yüzeyine düşme yok).
// ============================================================================
import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { PRODUCT_SLUG_RE, trToLocaleSlugMap } from "@/lib/i18n/productPath";
import Link from "next/link";
import { absoluteUrl, computeClosedRobots, SITE_INDEXABLE, SITE_URL } from "@/lib/site-config";
import { buildProductJsonLd, serializeJsonLd } from "@/lib/productSchema";
import { resolveUnitPrice } from "@/lib/productPrice";
import { stripTrailingBrand, titleForTemplate } from "@/lib/titleBrand";
import { escapeJsonLdText } from "@/lib/jsonLdSafe";
// ADDITIVE (Release 1 — Global Foundation): işletme kimliği TEK DAMAR (Admin hero.config →
// resolveSiteIdentity) locale ana sayfa ve İstanbul ilçe sayfalarına da şema olarak basılır
// (TR ana sayfa/ilçe ile aynı @id, aynı NAP/saat; aggregateRating YOK).
import { floristLocalFields, istanbulDistrictJsonLd, resolveSiteIdentity, type SiteIdentity } from "@/lib/siteIdentity";
import { getPublishedHomepage } from "@/lib/homepage";
import { toPlainText } from "@/lib/richText";
import { withXDefault } from "./hreflang";
// EK (SEO YAYIN ZİNCİRİ): hreflang ailesi (TR + locale sürümleri) ve locale openGraph'ı — saf modüller.
import { categoryHreflangFamily, homeHreflangFamily, listsLocaleVersion, productHreflangFamily, trCategoryPath, trProductPath, locationHreflangFamily, trLocationCandidatePath, trLocationConfirmed } from "./hreflangFamily";
import { localeOpenGraph } from "./localeOpenGraph";
// EK (14 Eki 2026): İstanbul ticari lokasyon adresleri — tek kaynak (lib/global/commercialUrl.ts).
import { COMMERCIAL_LOCALES, commercialKeyFromSlug, isCommercialSlugCandidate, localeLocationPath, rewriteLocaleLocationHrefs } from "./commercialUrl";
import { isCategoryPageConfirmedIndexable } from "@/lib/categoryPage";
import { fetchCategoryLocaleVersions } from "@/lib/hreflangSources";
import { localeBreadcrumbJsonLd } from "./localeBreadcrumb";
import { LABELS } from "./locationLabels";
import { relatedCategories } from "./relatedCategories";
import { fetchListingPage, fetchListingSettings, fetchProductBySlug, fetchProducts, fetchProductsPaged, fetchRedirectMap, fetchSeoPage, formatMinorTRY, listingRowsLocalized, type ListingRow, type ListingSettings, type PublicProductDetail } from "@/lib/api";
// EK (ADMİN TEK MERKEZ): dil kategori / lokasyon serileri listeleme ucundan (locale, pinned_ids) — tek sayfa hesabı; uç locale'i
// tanımıyorsa (locale_name yok) bugünkü surface / catalog yolu (fail-open). Okumalar no-store (globalNoStore sözleşmesi).
import { capListing, defaultShowcaseConfig, listingQueryFor, mergePinnedFirst, resolveShowcaseConfig, resolvedPageSize, resolvedTotalPages, resolvedTotalPagesFrom, type ResolvedShowcase } from "@/lib/listingEngine";
import { getShowcaseBlock } from "@/lib/showcaseBlocks";
import type { CategorySurface, CategorySurfaceProduct } from "./api";
// EK (GENEL LİSTELEME MOTORU): sayfa boyutu / tavanlar global ayardan (fail-open DEFAULTS); matematik tek yerde.
import { GlobalPagination } from "@/components/global/GlobalPagination";
import { ProductCard, type Product as CardProductUi } from "@/components/home/ProductCard";
import { ProductImage } from "@/components/product/ProductImage";
import { ProductDetail, type AutoSizeProduct } from "@/components/product/ProductDetail";
import { sanitizeProductHtml, DESC_PROSE } from "@/lib/richText";
import {
  parseLocationKey, fetchLocaleDistricts, fetchLocaleNeighborhoods, fetchLocationNames,
} from "./locationTree";
import { LocationBreadcrumb, LocationGrid, ilceBasligi, mahalleBasligi, cityDisplayName } from "./locationNav";
import { districtKeyOf, isConsolidatedNeighborhood, limitNeighborhoodTiles } from "./neighborhoodConsolidation";
import { CARGO, CARGO_COLLECTION_PATH } from "./cargoCopy";
import {
  TrustStrip, EmotionSection, DistanceSection, AtelierSection,
  ConciergeSection, DeliveryProofSection, MessageSection, FinalCta, CargoTrustStrip, NeutralTrustStrip, FarTrustStrip,
  CutoffStrip, type CutoffRow,
} from "./sections";
import { GlobalGoogleTrust } from "@/components/global/GlobalGoogleTrust";
import { GlobalAssuranceSection } from "@/components/global/GlobalAssurance";
import { QuickPicks } from "@/components/global/QuickPicks";
import { pickQuick, QUICK_PICKS_LIMIT } from "@/lib/global/quickPicks";
import { GlobalCatalogBrowser, type CatalogBrowserItem } from "@/components/global/GlobalCatalogBrowser";
import {
  type GlobalLocale,
  parseLocalePath,
  localeProductPath,
  isGlobalLocale,
  isSameDayDestination,
  SEGMENTS,
  DIR,
  DESTINATION_ROOT,
  isIntentPageKey,
  type ParsedLocalePath,
  INTENT_PAGE_CATEGORY,
  INTENT_PAGE_KEYS,
  localeBlogPath,
} from "./config";
// GLOBAL BLOG MERKEZİ (11 Eki 2026, ADDITIVE): /<dil>/blog liste + detay + ana sayfa rehber bölümü.
import { fetchAllLocaleBlogDocs, fetchLocaleBlogPosts } from "./blog";
import { blogPostCanonical, blogPostingJsonLd, homepageBlogPosts, listedBlogPosts, localeBlogIndexFamily, localeBlogPostFamily, reachableBlogPost } from "./blogCore";
import { BLOG_COPY } from "./blogCopy";
import { isIndexable as isBlogIndexable } from "@/lib/blogMerge";
import { getManagedBlogPosts } from "@/lib/blog";
import { GlobalBlogArticle, GlobalBlogList, GlobalBlogRail } from "@/components/global/blog/GlobalBlog";
// BLOG EK ALANLAR (ADDITIVE, 29 Kas 2026): FAQPage + ürün kısa kodu. Alanlar boşsa çıktı bugünküyle aynı.
import { blogPostFaqJsonLd } from "@/lib/blogFaq";
import { extractProductSlugs } from "@/lib/blogContent";
import { fetchBlogPreview, previewGrantParam } from "@/lib/blogPreview";
import { localeCategoryTagNames, withResolvedTagLabels } from "@/lib/blogTags";
import { blogCardFacts, blogCardHiddenReason, resolveLocaleProduct } from "@/lib/blogCardRules";
import {
  fetchProductLocaleCluster,
  fetchLocaleCatalog,
  fetchGlobalCatalog,
  fetchDistrictReach,
  fetchGlobalPagesInventory,
  GlobalApiUnavailableError,
  fetchTrLocationPath,
  requireGlobalPage,
  requireGlobalSalesPage,
  fetchLiveSalesPages,
  requireCategorySurface,
  requireProductSurface,
  fetchLocaleInventory,
  type GlobalPage,
  type LocaleCatalog,
} from "./api";
import { findRenamedLocaleSlug } from "./renamedSlug";
import { curateCatalog, isSalesPageRow, isSalesSegment, orderSalesLinks, salesPagePath, salesProductIds, salesRedirectTarget } from "./salesPages";
import { catalogDecision, planLocationPage, hasCardFields, fallbackCategoryCards, deliveryPresentation, type CatalogDecision, type CatalogProduct, type LocationPlan } from "./globalCatalog";
import { REACH, FAR, formatThresholdTl } from "./reachCopy";
import {
  parseLocationSections, renderableLocationSections, DEFAULT_LOCATION_SECTIONS,
  type LocationSection, type LocationSectionId,
} from "./locationSections";
import {
  resolveLocationCatalog, isLocationContinuationPage, fillLocationListing,
  parseListingPageParam, listingCategoryParam, locationListingSeo, locationPageTitle, isLocationListingNotFound, isCategoryListingNotFound,
  sliceLocationPage, locationPagination, locationPageHref,
  type LocationCatalogView, type LocationSearchParams,
} from "./locationPaging";
import { mediaUrl, mediaDerivatives } from "@/lib/media";
import { firstServedProductImageUrl, servedProductImageUrl } from "@/lib/productImageUrl";
import { CATEGORY_DEFAULT_SORT } from "@/lib/categorySort";
// GLOBAL VERSION 80 — yeni kasa: ana sayfa V80Page, tüm locale sayfaları V80Shell (başlık) içinde.
import { loadV80, v80HeaderFromCatalog, v80Contact, v80FooterFromView, v80FooterFromCatalog, v80FooterIntentPages } from "./v80/data";
import { mergedTexts } from "./v80/copy";
import { V80Shell } from "@/components/global/v80/V80Shell";
import { V80Page } from "@/components/global/v80/V80Page";
import { DeliveryFactsNote } from "@/components/DeliveryFactsNote";

// ---- TR mağaza ailesine köprü ---------------------------------------------
// Kart rozetleri müşteri-dilinde (core badge TR üretir; burada locale karşılığı).
const BADGE_L10N: Record<GlobalLocale, Record<string, string>> = {
  de: { "İndirim": "Angebot", "Yeni": "Neu", "Çok Satan": "Bestseller" },
  en: { "İndirim": "Sale", "Yeni": "New", "Çok Satan": "Bestseller" },
  fr: { "İndirim": "Promo", "Yeni": "Nouveau", "Çok Satan": "Best-seller" },
  nl: { "İndirim": "Korting", "Yeni": "Nieuw", "Çok Satan": "Bestseller" },
  it: { "İndirim": "Offerta", "Yeni": "Novità", "Çok Satan": "Bestseller" },
  es: { "İndirim": "Oferta", "Yeni": "Nuevo", "Çok Satan": "Superventas" },
  pt: { "İndirim": "Promoção", "Yeni": "Novo", "Çok Satan": "Mais vendido" },
  az: { "İndirim": "Endirim", "Yeni": "Yeni", "Çok Satan": "Bestseller" },
  ru: { "İndirim": "Скидка", "Yeni": "Новинка", "Çok Satan": "Хит продаж" },
  ar: { "İndirim": "خصم", "Yeni": "جديد", "Çok Satan": "الأكثر مبيعًا" },
  zh: { "İndirim": "特惠", "Yeni": "新品", "Çok Satan": "畅销" },
  ja: { "İndirim": "セール", "Yeni": "新作", "Çok Satan": "ベストセラー" },
  ko: { "İndirim": "할인", "Yeni": "신상품", "Çok Satan": "베스트셀러" },
};

/** Core ürün detayını mevcut ProductCard tipine çevirir (mediaUrl'lü görsel,
    gerçek fiyat/indirim/rozet); ad localized yüzeyden gelir. */
/**
 * Blog içeriğindeki `[[urun:<dil-slug>]]` kısa kodlarının kartları (ADDITIVE, 29 Kas 2026).
 * Slug o dilin katalogundaki CANLI ürünle eşleşmeli; ürün aktif değilse / katalogda yoksa kart
 * sonuçta yoktur → sayfa hiçbir şey basmaz. Vitrinle AYNI kart üreticisi (detailToCard).
 */
export async function globalBlogProductCards(
  locale: GlobalLocale,
  content: string,
  catalog: { products: { slug: string; name: string; tr_slug: string }[] },
): Promise<Record<string, { card: CardProductUi; href: string }>> {
  const slugs = extractProductSlugs(content).slice(0, 12);
  const out: Record<string, { card: CardProductUi; href: string }> = {};
  if (slugs.length === 0) return out;
  await Promise.all(slugs.map(async (slug) => {
    // O dilin ürün adresi; yoksa aynı ürünün TR adresi kabul edilir ama kart yine O DİLİN sayfasına gider.
    // O dilde yayında ürün sayfası yoksa kart basılmaz (TR ürün sayfasına bağlanmaz).
    const row = resolveLocaleProduct(slug, catalog.products);
    if (!row) return;
    try {
      const d = await fetchProductBySlug(row.tr_slug);
      // TR blogla AYNI satılabilirlik kuralı (30 Kas 2026): stoksuz / kapaksız / taban altı fiyatlı / TEST ürünü → kart yok.
      const facts = d ? blogCardFacts(d as unknown as Parameters<typeof blogCardFacts>[0]) : null;
      if (d && facts && !blogCardHiddenReason(facts)) out[slug] = { card: detailToCard(locale, d, row.name || d.product.name), href: localeProductPath(locale, row.slug) };
    } catch { /* ürün okunamadı → kart basılmaz */ }
  }));
  return out;
}

function detailToCard(locale: GlobalLocale, d: PublicProductDetail, localizedName: string): CardProductUi {
  const pr = d.product;
  const cover = d.images.find((i) => i.role === "cover") ?? d.images[0];
  const hasSale = pr.sale_price_minor != null && Number(pr.sale_price_minor) > 0 && Number(pr.sale_price_minor) < Number(pr.price_minor);
  const rawBadge = hasSale ? "İndirim" : pr.is_new ? "Yeni" : pr.is_bestseller ? "Çok Satan" : undefined;
  return {
    id: pr.id,
    name: localizedName,
    slug: pr.slug,
    price: Math.round((hasSale ? Number(pr.sale_price_minor) : Number(pr.price_minor)) / 100),
    originalPrice: hasSale ? Math.round(Number(pr.price_minor) / 100) : undefined,
    // Madde 3: kuruş kaynağı — ProductCard `priceMinor ?? price*100` okur; TR'de "₺1.999,02", dövizde tam cent.
    priceMinor: Math.round(hasSale ? Number(pr.sale_price_minor) : Number(pr.price_minor)),
    originalPriceMinor: hasSale ? Math.round(Number(pr.price_minor)) : undefined,
    image: cover?.url ?? "",
    badge: rawBadge ? (BADGE_L10N[locale][rawBadge] ?? rawBadge) : undefined,
    productType: pr.product_type,
    sameDay: pr.same_day_available,
    scope: pr.delivery_scope,
    hasSale,
    categoryId: null,
    derivatives: cover?.derivatives ?? null,
    blurhash: cover?.blurhash ?? null,
  };
}

/** Katalog / kategori yüzeyi satırı → aynı ProductCard modeli (detailToCard ile birebir alanlar; ürün
    başına detay isteği YOK — satır API'de kapak/fiyat/rozet alanlarıyla tek sorguda gelir). */
type CardRow = {
  id?: number; tr_slug: string; name: string; price_minor?: number | string | null; sale_price_minor?: number | string | null;
  image?: string | null; blurhash?: string | null; derivatives?: { webp?: string; avif?: string; responsive?: Record<string, string> } | null;
  is_new?: boolean; is_bestseller?: boolean; same_day_available?: boolean; product_type?: string | null; delivery_scope?: string | null;
};
function rowToCard(locale: GlobalLocale, p: CardRow): CardProductUi {
  const price = Number(p.price_minor);
  const sale = p.sale_price_minor == null ? null : Number(p.sale_price_minor);
  const hasSale = sale != null && sale > 0 && sale < price;
  const rawBadge = hasSale ? "İndirim" : p.is_new ? "Yeni" : p.is_bestseller ? "Çok Satan" : undefined;
  return {
    id: Number(p.id),
    name: p.name,
    slug: p.tr_slug,
    price: Math.round((hasSale ? (sale as number) : price) / 100),
    originalPrice: hasSale ? Math.round(price / 100) : undefined,
    priceMinor: Math.round(hasSale ? (sale as number) : price),
    originalPriceMinor: hasSale ? Math.round(price) : undefined,
    image: mediaUrl(p.image),
    badge: rawBadge ? (BADGE_L10N[locale][rawBadge] ?? rawBadge) : undefined,
    productType: p.product_type ?? undefined,
    sameDay: !!p.same_day_available,
    scope: p.delivery_scope ?? undefined,
    hasSale,
    categoryId: null,
    derivatives: mediaDerivatives(p.derivatives ?? null),
    blurhash: p.blurhash ?? null,
  };
}

/** Listeleme ucu satırı (locale) → kart satırı (rowToCard) — ad o dilde, href o dilin ürün yolu. */
function localeRowToCard(locale: GlobalLocale, r: ListingRow & { locale_name: string; locale_slug: string }): { card: CardProductUi; href: string } {
  const seg = SEGMENTS[locale];
  const card = rowToCard(locale, {
    id: r.id, tr_slug: r.slug, name: r.locale_name, price_minor: r.price_minor, sale_price_minor: r.sale_price_minor,
    image: r.cover_image_url, blurhash: r.cover_blurhash ?? null, derivatives: r.cover_derivatives ?? null,
    is_new: r.is_new, is_bestseller: r.is_bestseller, same_day_available: r.same_day_available, product_type: r.product_type, delivery_scope: r.delivery_scope,
  });
  return { card, href: `/${locale}/${seg.product}/${r.locale_slug}` };
}

/** Listeleme ucu satırı (locale) → lokasyon planı ürünü (catalogItems ile aynı kart modeli). */
function localeRowToCatalogProduct(r: ListingRow & { locale_name: string; locale_slug: string }): CatalogProduct {
  return {
    id: r.id, tr_slug: r.slug, slug: r.locale_slug, name: r.locale_name,
    price_minor: Number(r.price_minor), sale_price_minor: r.sale_price_minor == null ? null : Number(r.sale_price_minor),
    image: r.cover_image_url, blurhash: r.cover_blurhash ?? null, derivatives: r.cover_derivatives ?? null,
    same_day_available: !!r.same_day_available, delivery_model_code: r.delivery_model_code ?? null,
    is_new: !!r.is_new, is_bestseller: !!r.is_bestseller, product_category_slugs: [],
    product_type: r.product_type ?? null, delivery_scope: r.delivery_scope ?? null,
  };
}

/** Dil kategori serisi — TEK hesap (metadata ve gövde aynı yardımcı):
 *  kaynak = listeleme ucu (source=category, locale, pinned_ids = TR kategori bloğu) → uç locale'i tanımıyorsa (satırda
 *  locale_name yok) surface.products (max_items tavanı dilimde de). totalPages en az 1 (404 kapısı isCategoryListingNotFound). */
interface LocaleCategorySeries {
  totalPages: number;
  /** Listeleme ucundan kartlar (bu sayfanın dilimi); null → surface yolu (members). */
  listingCards: { card: CardProductUi; href: string }[] | null;
  /** surface yolu: bu sayfanın üyeleri (yeni API: kart alanlı; eski API: detay isteği). */
  members: CategorySurfaceProduct[];
}
async function localeCategorySeries(locale: GlobalLocale, surface: CategorySurface, settings: ListingSettings, page: number): Promise<LocaleCategorySeries> {
  const categoryId = Number(surface.category_id);
  const source = { kind: "category" as const, category_id: categoryId };
  // Kategori Merkezi bloğu (TR kategori seo_page): manual → ids; auto+pinned → pinned_ids. Okunamazsa yalnız global ayar.
  const block = categoryId > 0 && surface.tr_slug ? getShowcaseBlock(await fetchSeoPage(`/kategori/${surface.tr_slug}`, { noStore: true }).catch(() => null)) : null;
  const cfg: ResolvedShowcase = { ...((block && resolveShowcaseConfig(block, settings, { pageType: "category", categoryId })) || defaultShowcaseConfig(settings, source)), sort: "default" };
  if (categoryId > 0) {
    const listing = await fetchListingPage(listingQueryFor(cfg, page, { locale }), { noStore: true });
    if (listing && listingRowsLocalized(listing.items)) {
      const rows = page === 1 && cfg.pinnedIds.length ? mergePinnedFirst(cfg.pinnedIds, listing.items) : [...listing.items];
      return {
        totalPages: Math.max(1, resolvedTotalPagesFrom(cfg, listing.pagination)),
        listingCards: rows.filter(listingRowsLocalizedOne).map((r) => localeRowToCard(locale, r)),
        members: [],
      };
    }
  }
  // FAIL-OPEN: bugünkü yüzey listesi (Global Merkezi sırası); tavanlar motordan (max_items dilimde de, tek sayfa modu).
  const pool = capListing(surface.products, cfg.maxItems);
  const totalPages = Math.max(1, resolvedTotalPages(cfg, pool.length));
  const members = cfg.paginationEnabled ? sliceLocationPage(pool, page, resolvedPageSize(cfg)) : pool;
  return { totalPages, listingCards: null, members };
}
function listingRowsLocalizedOne(r: ListingRow): r is ListingRow & { locale_name: string; locale_slug: string } {
  return listingRowsLocalized([r]);
}

/** Lokasyon sayfası planı (katalog modu) — GlobalPageBody'de BİR KEZ kurulur, bölümler paylaşır. */
type LocationCatalogPlan = LocationPlan<CatalogProduct>;
/** Kategori keşif kartı (görsel YALNIZ kategorinin kendi kapağı). */
type CategoryTile = { slug: string; name: string; count: number; img?: string };

/** Lokasyon planı → katalog kartları YALNIZ verilen id'ler için (sayfa dilimi; sıra korunur). Tam liste
    kart modeline çevrilmez, DOM'a / RSC yüküne girmez. Kart modeli sunucuda; ürün başına istek yok. */
function catalogItems(locale: GlobalLocale, plan: LocationCatalogPlan, ids: readonly number[], sameDayBadge = true): CatalogBrowserItem[] {
  const seg = SEGMENTS[locale];
  // sameDayBadge=false (kargo / nötr sunum): kart "Aynı Gün Teslim" rozeti basmaz — ürün aynı güne uygun olsa da
  // bu lokasyon/adres için karar ödemede verilir (ürün özelliği ≠ bu adrese vaat).
  return ids
    .map((id) => plan.byId.get(id))
    .filter((p): p is CatalogProduct => p !== undefined)
    .map((p) => ({ id: p.id, href: `/${locale}/${seg.product}/${p.slug}`, card: { ...rowToCard(locale, p), sameDay: sameDayBadge && !!p.same_day_available } }));
}

// Foundation yedek metinleri — global_pages 'home' onaylanana kadar (noindex).
// Foundation yedek metinleri — locale'in approved 'home' sayfası olana kadar
// (bu yüzeyler NOINDEX'tir; vitrin açılışı Admin onayıyla olur).
const HOME_FALLBACK: Record<GlobalLocale, { title: string; h1: string; p: string }> = {
  de: { title: "ÇiçekYolla — Blumen nach Istanbul verschicken", h1: "Blumen nach Istanbul verschicken", p: "ÇiçekYolla ist ein Blumenladen in Istanbul. Taggleiche Lieferung in Istanbul, türkeiweiter Versand in 1–3 Werktagen." },
  en: { title: "ÇiçekYolla — Send Flowers to Istanbul", h1: "Send Flowers to Istanbul", p: "ÇiçekYolla is a florist based in Istanbul. Same-day delivery in Istanbul, nationwide shipping across Turkey in 1–3 business days." },
  fr: { title: "ÇiçekYolla — Livraison de fleurs à Istanbul", h1: "Faire livrer des fleurs à Istanbul", p: "ÇiçekYolla est un fleuriste basé à Istanbul. Livraison le jour même à Istanbul, expédition dans toute la Turquie en 1 à 3 jours ouvrés." },
  nl: { title: "ÇiçekYolla — Bloemen bezorgen in Istanbul", h1: "Bloemen bezorgen in Istanbul", p: "ÇiçekYolla is een bloemist in Istanbul. Bezorging dezelfde dag in Istanbul, verzending door heel Turkije in 1–3 werkdagen." },
  it: { title: "ÇiçekYolla — Consegna fiori a Istanbul", h1: "Consegna di fiori a Istanbul", p: "ÇiçekYolla è un fiorista di Istanbul. Consegna in giornata a Istanbul, spedizione in tutta la Turchia in 1–3 giorni lavorativi." },
  es: { title: "ÇiçekYolla — Enviar flores a Estambul", h1: "Enviar flores a Estambul", p: "ÇiçekYolla es una floristería de Estambul. Entrega el mismo día en Estambul y envíos a toda Turquía en 1–3 días laborables." },
  pt: { title: "ÇiçekYolla — Entrega de flores em Istambul", h1: "Enviar flores para Istambul", p: "A ÇiçekYolla é uma florista de Istambul. Entrega no mesmo dia em Istambul e envio para toda a Turquia em 1–3 dias úteis." },
  az: { title: "ÇiçekYolla — İstanbula gül çatdırılması", h1: "İstanbula gül göndərin", p: "ÇiçekYolla İstanbulda yerləşən gül mağazasıdır. İstanbulda elə həmin gün çatdırılma, Türkiyə üzrə 1–3 iş gününə göndərmə." },
  ru: { title: "ÇiçekYolla — Доставка цветов в Стамбуле", h1: "Доставка цветов в Стамбул", p: "ÇiçekYolla — цветочный магазин в Стамбуле. Доставка в день заказа по Стамбулу, отправка по всей Турции за 1–3 рабочих дня." },
  ar: { title: "ÇiçekYolla — توصيل الزهور في اسطنبول", h1: "إرسال الزهور إلى اسطنبول", p: "ÇiçekYolla متجر زهور في اسطنبول. توصيل في نفس اليوم داخل اسطنبول، وشحن إلى جميع أنحاء تركيا خلال 1–3 أيام عمل." },
  zh: { title: "ÇiçekYolla — 伊斯坦布尔鲜花速递", h1: "送花到伊斯坦布尔", p: "ÇiçekYolla 是位于伊斯坦布尔的花店。伊斯坦布尔市内当日送达，土耳其全国 1–3 个工作日发货。" },
  ja: { title: "ÇiçekYolla — イスタンブールへの花のお届け", h1: "イスタンブールに花を贈る", p: "ÇiçekYolla はイスタンブールのフラワーショップです。イスタンブール市内は当日配達、トルコ全土へは1〜3営業日でお届けします。" },
  ko: { title: "ÇiçekYolla — 이스탄불 꽃 배달", h1: "이스탄불로 꽃 보내기", p: "ÇiçekYolla는 이스탄불의 꽃집입니다. 이스탄불 내 당일 배송, 튀르키예 전역 1–3 영업일 배송." },
};

const SHOP: Record<GlobalLocale, { unit: string; shopAll: string; from: string; all: string }> = {
  de: { unit: "Produkte", shopAll: "Alle ansehen →", from: "Ausgewählt für Istanbul", all: "Alle" },
  en: { unit: "products", shopAll: "View all →", from: "Selected for Istanbul", all: "All" },
  fr: { unit: "produits", shopAll: "Tout voir →", from: "Sélection pour Istanbul", all: "Tout" },
  nl: { unit: "producten", shopAll: "Alles bekijken →", from: "Geselecteerd voor Istanbul", all: "Alles" },
  it: { unit: "prodotti", shopAll: "Vedi tutto →", from: "Selezionati per Istanbul", all: "Tutti" },
  es: { unit: "productos", shopAll: "Ver todo →", from: "Selección para Estambul", all: "Todos" },
  pt: { unit: "produtos", shopAll: "Ver tudo →", from: "Seleção para Istambul", all: "Todos" },
  az: { unit: "məhsul", shopAll: "Hamısına bax →", from: "İstanbul üçün seçilmiş", all: "Hamısı" },
  ru: { unit: "товаров", shopAll: "Смотреть все →", from: "Выбрано для Стамбула", all: "Все" },
  ar: { unit: "منتجات", shopAll: "عرض الكل ←", from: "مختارة لإسطنبول", all: "الكل" },
  zh: { unit: "件商品", shopAll: "查看全部 →", from: "为伊斯坦布尔精选", all: "全部" },
  ja: { unit: "点", shopAll: "すべて見る →", from: "イスタンブールへの厳選", all: "すべて" },
  ko: { unit: "개 상품", shopAll: "전체 보기 →", from: "이스탄불을 위한 셀렉션", all: "전체" },
};

const UI: Record<GlobalLocale, { categories: string; popular: string; faq: string; orderCta: string; orderNote: string }> = {
  de: { categories: "Kategorien", popular: "Beliebte Blumen für Istanbul", faq: "Häufige Fragen", orderCta: "Jetzt bestellen →", orderNote: "Die Bestellung wird in unserem Shop abgeschlossen (internationale Visa/Mastercard werden akzeptiert)." },
  en: { categories: "Categories", popular: "Popular flowers for Istanbul delivery", faq: "Frequently asked questions", orderCta: "Order now →", orderNote: "Checkout completes in our store (international Visa/Mastercard accepted)." },
  fr: { categories: "Catégories", popular: "Fleurs populaires pour Istanbul", faq: "Questions fréquentes", orderCta: "Commander →", orderNote: "La commande se termine dans notre boutique (cartes Visa/Mastercard internationales acceptées)." },
  nl: { categories: "Categorieën", popular: "Populaire bloemen voor Istanbul", faq: "Veelgestelde vragen", orderCta: "Nu bestellen →", orderNote: "De bestelling wordt afgerond in onze winkel (internationale Visa/Mastercard geaccepteerd)." },
  it: { categories: "Categorie", popular: "Fiori più richiesti per Istanbul", faq: "Domande frequenti", orderCta: "Ordina ora →", orderNote: "L'ordine si completa nel nostro negozio (carte Visa/Mastercard internazionali accettate)." },
  es: { categories: "Categorías", popular: "Flores populares para Estambul", faq: "Preguntas frecuentes", orderCta: "Pedir ahora →", orderNote: "El pedido se completa en nuestra tienda (se aceptan Visa/Mastercard internacionales)." },
  pt: { categories: "Categorias", popular: "Flores populares para Istambul", faq: "Perguntas frequentes", orderCta: "Encomendar →", orderNote: "A encomenda é concluída na nossa loja (aceitamos Visa/Mastercard internacionais)." },
  az: { categories: "Kateqoriyalar", popular: "İstanbul üçün populyar güllər", faq: "Tez-tez verilən suallar", orderCta: "Sifariş et →", orderNote: "Sifariş mağazamızda tamamlanır (beynəlxalq Visa/Mastercard qəbul olunur)." },
  ru: { categories: "Категории", popular: "Популярные цветы для Стамбула", faq: "Частые вопросы", orderCta: "Заказать →", orderNote: "Оформление завершается в нашем магазине (принимаются международные Visa/Mastercard)." },
  ar: { categories: "الفئات", popular: "أشهر الزهور للتوصيل في اسطنبول", faq: "الأسئلة الشائعة", orderCta: "← اطلب الآن", orderNote: "تكتمل عملية الشراء في متجرنا (نقبل بطاقات Visa/Mastercard الدولية)." },
  zh: { categories: "分类", popular: "伊斯坦布尔热门鲜花", faq: "常见问题", orderCta: "立即订购 →", orderNote: "订单在本店完成结算（支持国际 Visa/Mastercard）。" },
  ja: { categories: "カテゴリー", popular: "イスタンブールで人気の花", faq: "よくある質問", orderCta: "今すぐ注文 →", orderNote: "ご注文は当店で完了します（海外発行の Visa/Mastercard がご利用いただけます）。" },
  ko: { categories: "카테고리", popular: "이스탄불 인기 꽃", faq: "자주 묻는 질문", orderCta: "지금 주문 →", orderNote: "주문은 본 매장에서 완료됩니다 (해외 발급 Visa/Mastercard 사용 가능)." },
};

// EK (27 Eki 2026 — kapatma kuralı): kapalı locale yüzeyi canlıda "noindex, follow" (iç bağlar il/ilçe sayfalarına
// değer taşır); staging / kanonik olmayan host'ta bugünkü gibi nofollow.
const NOINDEX = SITE_INDEXABLE ? computeClosedRobots() : ({ index: false, follow: false } as const);

/** Locale ilçe Service düğümü için hizmet türü (o dilde; şema metni, görünmez). */
const SERVICE_TYPE: Record<GlobalLocale, string> = {
  de: "Blumenlieferung", en: "Flower delivery", fr: "Livraison de fleurs", nl: "Bloemenbezorging", it: "Consegna fiori",
  es: "Entrega de flores", pt: "Entrega de flores", az: "Gül çatdırılması", ru: "Доставка цветов", ar: "توصيل الزهور",
  zh: "鲜花配送", ja: "花の配達", ko: "꽃 배달",
};

/** Yayımlı ana sayfa hero.config'inden işletme kimliği (TR yüzeylerle aynı kaynak; Next data cache'li). */
async function siteIdentity(): Promise<SiteIdentity> {
  const hp = await getPublishedHomepage().catch(() => null);
  return resolveSiteIdentity(hp?.sections.find((s) => s.type === "hero")?.config);
}

/** Locale ana sayfa: Organization + Florist (TR ana sayfadaki düğümle aynı @id ve alanlar). */
function localeHomeJsonLd(identity: SiteIdentity, locale: GlobalLocale): string {
  return serializeJsonLd({
    "@context": "https://schema.org",
    ...floristLocalFields(identity),
    url: SITE_URL,
    inLanguage: locale,
  });
}

// ---- Metadata -------------------------------------------------------------

/** EK (14 Eki 2026 — İSTANBUL TİCARİ URL): sayfanın kanonik yolu. İndexlenebilir satır localeLocationPath'ten
 *  (dil açıksa /<dil>/<ticari-slug>); noindex satır envanterde olmadığı için ticari adrese taşınmaz → bugünkü yol. */
function canonicalLocationPath(locale: GlobalLocale, row: GlobalPage): string {
  // EK (15 Eki 2026 — SATIŞ SAYFALARI): satış sayfasının tek kanonik adresi dilin url_slug'ı (yoksa anahtar).
  if (isSalesPageRow(row)) return salesPagePath(locale, row.page_key, row.url_slug);
  return row.indexable ? localeLocationPath(locale, row.page_key) : `/${locale}/${row.page_key}`;
}

/**
 * EK (14 Eki 2026): tek segmentli ticari adres (/en/flower-delivery-kadikoy-istanbul) → lokasyon segmentleri.
 * Yalnız dil AÇIKKEN; anahtar o dilin yayındaki envanterinden ileri yönde eşleştirilir (tahmin yok). Envanter
 * okunamazsa geçici hata (5xx) — gerçek bir ticari adres 404'e düşmez. Eşleşme yoksa segmentler aynen (→ 404).
 */
async function resolveCommercialSegments(locale: GlobalLocale, path: string[]): Promise<string[]> {
  if (path.length !== 1 || !COMMERCIAL_LOCALES.has(locale) || !isCommercialSlugCandidate(locale, path[0])) return path;
  const inv = await fetchGlobalPagesInventory(locale);
  if (!inv) throw new GlobalApiUnavailableError(`/api/public/global/pages-inventory?locale=${locale}`);
  const key = commercialKeyFromSlug(locale, path[0], inv.map((r) => r.page_key));
  return key ? key.split("/") : path;
}

/**
 * EK (15 Eki 2026 — SATIŞ SAYFALARI): tek segmentli satış sayfası isteği.
 *  • yerleşik niyet anahtarı (/xx/hotel-delivery) → bugünkü gibi anahtarla okunur
 *  • başka tek segment (bugün 404) → dilin url_slug'ı / Admin'den açılmış satış anahtarı olarak (?slug=) okunur
 * Satırın kanonik adresi istenen segment değilse (anahtarla gelinip url_slug tanımlı) 301 hedefi döner.
 * Satış isteği değilse null (bugünkü akış aynen).
 */
async function resolveSalesRequest(
  locale: GlobalLocale, segs: string[], parsed: ParsedLocalePath,
): Promise<{ row: GlobalPage | null; redirect: string | null } | null> {
  if (segs.length !== 1) return null;
  const seg = segs[0];
  let row: GlobalPage | null;
  if (parsed.kind === "page" && isIntentPageKey(parsed.key)) row = await requireGlobalPage(locale, seg);
  else if (parsed.kind === "unknown" && isSalesSegment(seg)) row = await requireGlobalSalesPage(locale, seg);
  else return null;
  if (row && !isSalesPageRow(row)) row = null;
  return { row, redirect: row ? salesRedirectTarget(locale, seg, row) : null };
}

/** 301 hedefine istek sorgusu (gclid/utm…) aynen taşınır. */
function withQuery(path: string, searchParams?: Record<string, string | string[] | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams ?? {})) {
    if (typeof v === "string") q.append(k, v);
    else if (Array.isArray(v)) v.forEach((x) => q.append(k, x));
  }
  const qs = q.toString();
  return qs ? `${path}?${qs}` : path;
}

function pageLanguages(locale: GlobalLocale, row: GlobalPage): Record<string, string> | null {
  if (!row.indexable) return null;
  const languages: Record<string, string> = {};
  for (const alt of row.locales ?? []) {
    // EK (19 Ara 2026 — MAHALLE TOPLAMA): ilçeye toplanan dilin mahalle sürümü kümeye girmez (301 adresine hreflang yok).
    if (alt.indexable && isGlobalLocale(alt.locale) && !isConsolidatedNeighborhood(alt.locale, row.page_key)) {
      const path = row.page_key === "home" ? `/${alt.locale}`
        // EK (SATIŞ SAYFALARI): her dil karşılığı KENDİ url_slug adresiyle (yoksa anahtar).
        : isSalesPageRow(row) ? salesPagePath(alt.locale, row.page_key, alt.url_slug)
        : localeLocationPath(alt.locale, row.page_key);
      languages[alt.locale] = absoluteUrl(path);
    }
  }
  // ADDITIVE (24 Eyl 2026): x-default = kümedeki EN (yoksa alfabetik ilk) — lib/global/hreflang.ts
  return Object.keys(languages).length > 1 ? withXDefault(languages) : null;
}

/**
 * EK (İSTANBUL TR ↔ 13 DİL, 13 Eki 2026): İstanbul lokasyon sayfasının hreflang ailesi Türkçe sürümle.
 * Türkçe aday yönetilen 301 haritasından (slug tahmini yok); Türkçe kayıt yayında + index + kendine canonical +
 * location bloğu aynı anahtar olmalı (lib/global/hreflangFamily.ts trLocationConfirmed). Türkçe sayfa AYNI koşulla
 * ve AYNI `locales` kaynağıyla kümeyi basar → iki taraf birebir eşit. Kesin değilse null → çağıran pageLanguages.
 */
async function istanbulLocationLanguages(row: GlobalPage): Promise<Record<string, string> | null> {
  if (!row.indexable) return null;
  try {
    const [redirects, fromRecord] = await Promise.all([fetchRedirectMap(), fetchTrLocationPath(row.page_key)]);
    const trPath = trLocationCandidatePath(row.page_key, redirects, fromRecord);
    if (!trPath) return null;
    // Global yüzey tazelik sözleşmesi: no-store (globalNoStore.test.ts) — yayından kaldırma anında yansır.
    const trPage = await fetchSeoPage(trPath, { noStore: true });
    if (!trLocationConfirmed(trPage, trPath, row.page_key)) return null;
    return locationHreflangFamily(row.page_key, trPath, row.locales, absoluteUrl);
  } catch {
    return null;
  }
}

/**
 * EK (SEO YAYIN ZİNCİRİ): sayfa ≥ 2 isteğinin canonical yolu + başlık sayfası (yalnız sayfa ≥ 2 isteğinde
 * çalışır). Okumalar LocalePage'in yaptıklarının AYNISIDIR (aynı URL'ler → istek içi tekilleştirme); plan /
 * görünüm burada YENİDEN kurulmaz — karar için iki bilgi yeter: katalog okunabildi mi ve etkin kategori ne
 * (niyet sayfasında GlobalPageBody ile aynı varsayılan kategori eklemesi). Katalog okunamadıysa liste
 * bilinmiyor → locationListingSeo filtresiz yola canonical verir (kopya içerik kendi adresiyle önerilmez).
 */
async function listingSeoFor(
  locale: GlobalLocale, pageKey: string, basePath: string, listing: LocationSearchParams | undefined, productIds: readonly number[] = [],
): Promise<{ canonicalPath: string; titlePage: number }> {
  const locKey = parseLocationKey(pageKey);
  // EK (SATIŞ SAYFALARI): her satış sayfası (yerleşik niyet + Admin'den açılan) aynı İstanbul katalog akışı.
  const intent = isSalesPageRow({ page_key: pageKey }) ? pageKey : null;
  const rawCatalogResp = locKey
    ? await fetchGlobalCatalog(locale, {
        city: locKey.city,
        district: locKey.kind === "city" ? undefined : locKey.district,
        neighborhood: locKey.kind === "neighborhood" ? locKey.neighborhood : undefined,
      })
    : intent
      ? await fetchGlobalCatalog(locale, { city: DESTINATION_ROOT })
      : null;
  // EK (SATIŞ SAYFALARI): Admin ürün seçimi varsa seri = seçim (LocalePage ile aynı indirgeme).
  const catalogResp = productIds.length ? curateCatalog(rawCatalogResp, productIds) : rawCatalogResp;
  const readable = (locKey || intent) ? catalogDecision(catalogResp, true).mode === "catalog" : false;
  // Niyet sayfasının ana serisi = varsayılan kategori (o dilde canlı ürünü varsa; yoksa "Tümü").
  // Admin ürün seçimi varsa seri = seçim (kategori varsayılanı uygulanmaz).
  const mainCategory = intent && isIntentPageKey(intent) && !productIds.length ? INTENT_PAGE_CATEGORY[intent] : null;
  const effective = readable && intent ? withIntentCategory(listing, await fetchLocaleCatalog(locale), mainCategory) : listing;
  return locationListingSeo(basePath, listing, readable ? { category: listingCategoryParam(effective?.category) } : null, mainCategory);
}

/**
 * EK (SEO YAYIN ZİNCİRİ):
 *  • hreflang AİLESİ — ürün, ana sayfa ve kategoride Türkçe sürüm kümeye girer (karşılığını Türkçe
 *    sayfa da basar): lib/global/hreflangFamily.ts. Lokasyon / niyet sayfaları pageLanguages ile
 *    bugünkü gibi yalnız locale kümesini basar (TR eklenmez).
 *  • openGraph — locale sayfası kök layout'un Türkçe openGraph'ını miras almaz: lib/global/localeOpenGraph.ts.
 *  • listing: lokasyon / niyet sayfasının isteğe bağlı sorgusu (?category, ?page). Sayfa 1 bugünkü
 *    hâliyle AYNEN; ANA SERİNİN sayfa ≥ 2'si kendi canonical'ını ve başlık ekini alır, hreflang kümesi
 *    basmaz; filtreli seri ve okunamayan katalog filtresiz yola canonical verir
 *    (lib/global/locationPaging.ts locationListingSeo — sorgu yalnız oradaki saf yardımcılarla okunur).
 */
export async function localeMetadata(locale: GlobalLocale, path: string[], listing?: LocationSearchParams): Promise<Metadata> {
  const segs = await resolveCommercialSegments(locale, path);
  const parsedPath = parseLocalePath(locale, segs);
  // EK (15 Eki 2026 — SATIŞ SAYFALARI): url_slug adresi / Admin'den açılan satış anahtarı → aynı "page" akışı.
  // 301 hedefi ya da yayında olmayan satış adresi → index dışı (LocalePage 301 / 404 verir).
  const sales = await resolveSalesRequest(locale, segs, parsedPath);
  if (sales && (!sales.row || sales.redirect)) return { robots: NOINDEX };
  const parsed: ParsedLocalePath = sales?.row ? { kind: "page", key: sales.row.page_key } : parsedPath;

  if (parsed.kind === "home") {
    // EK (13 Eki 2026): API okunamazsa noindex BASILMAZ (geçici 5xx); onaylı satır yoksa (null) bugünkü gibi noindex.
    const row = await requireGlobalPage(locale, "home");
    const self = absoluteUrl(`/${locale}`);
    if (!row) {
      const title = HOME_FALLBACK[locale].title;
      return { title: titleForTemplate(title), robots: NOINDEX, alternates: { canonical: self }, openGraph: localeOpenGraph(locale, { url: self, title }) };
    }
    // Ana sayfa ailesi: tr (site kökü) + indexlenebilir locale ana sayfaları; noindex satır küme basmaz.
    const languages = row.indexable ? homeHreflangFamily(row.locales, absoluteUrl) : null;
    const title = row.seo_title ?? row.h1 ?? HOME_FALLBACK[locale].title;
    return {
      title: titleForTemplate(title),
      description: row.meta_description ?? undefined,
      robots: row.indexable ? undefined : NOINDEX,
      alternates: languages ? { canonical: self, languages } : { canonical: self },
      openGraph: localeOpenGraph(locale, { url: self, title, description: row.meta_description }),
    };
  }

  if (parsed.kind === "blog") {
    // Yayında yazı yoksa sayfa 404 (LocalePage) → metadata da index dışı. Aile: indexlenebilir yazısı olan diller.
    const posts = listedBlogPosts(await fetchLocaleBlogPosts(locale));
    if (posts.length === 0) return { robots: NOINDEX };
    const self = absoluteUrl(localeBlogPath(locale));
    const t = BLOG_COPY[locale];
    const indexable = posts.some(isBlogIndexable);
    const languages = indexable ? localeBlogIndexFamily(await fetchAllLocaleBlogDocs(), absoluteUrl) : null;
    return {
      title: titleForTemplate(t.title),
      description: t.description,
      robots: indexable ? undefined : NOINDEX,
      alternates: languages ? { canonical: self, languages } : { canonical: self },
      openGraph: localeOpenGraph(locale, { url: self, title: t.title, description: t.description }),
    };
  }

  if (parsed.kind === "blog-post") {
    // TASLAK ÖNİZLEME notu: `preview` sorgusu burada OKUNMAZ (sorgu yalnız lokasyon / kategori dallarında okunur).
    // Taslağın yayında karşılığı olmadığından aşağıdaki satır zaten noindex döner ve canonical basılmaz; ayrıca
    // önizleme isteklerinin tamamı middleware'de X-Robots-Tag: noindex + no-store alır (lib/blogPreviewPath.ts).
    const post = reachableBlogPost(await fetchLocaleBlogPosts(locale), parsed.slug);
    if (!post) return { robots: NOINDEX };
    const canonical = blogPostCanonical(locale, post);
    const self = /^https?:\/\//i.test(canonical) ? canonical : absoluteUrl(canonical);
    const indexable = isBlogIndexable(post);
    // Aile yalnız anahtarlı + indexlenebilir + kendine canonical yazıda kurulur (TR karşılığı dahil).
    const languages = indexable && post.translationKey
      ? localeBlogPostFamily(locale, post, await fetchAllLocaleBlogDocs(), await getManagedBlogPosts().catch(() => null), absoluteUrl)
      : null;
    const title = post.seoTitle || post.title;
    const description = post.metaDescription || post.excerpt;
    const image = post.image ? (/^https?:\/\//i.test(post.image) ? post.image : absoluteUrl(post.image)) : null;
    const blogMeta = {
      title: titleForTemplate(title),
      description,
      robots: indexable ? undefined : NOINDEX,
      alternates: languages ? { canonical: self, languages } : { canonical: self },
      openGraph: { ...localeOpenGraph(locale, { url: self, title, description, image }), type: "article" as const },
    };
    // Kapak ALT (ADDITIVE, 29 Kas 2026): yalnız alan doluyken og:image:alt basılır; boşsa çıktı bugünküyle aynı.
    return image && post.imageAlt
      ? { ...blogMeta, openGraph: { ...blogMeta.openGraph, images: [{ url: image, alt: post.imageAlt }] } }
      : blogMeta;
  }

  if (parsed.kind === "page") {
    // EK (19 Ara 2026 — MAHALLE TOPLAMA): toplanan dilde mahalle isteği LocalePage'de ilçeye 301 olur; metadata okunmaz.
    if (isConsolidatedNeighborhood(locale, parsed.key)) return { robots: NOINDEX };
    // Pozitif tam sayı olmayan sayfa numarası: sayfa 404 verir (LocalePage) → metadata da index dışı.
    const listingPage = parseListingPageParam(listing?.page);
    if (listingPage === null) return { robots: NOINDEX };
    const row = sales?.row ?? await requireGlobalPage(locale, parsed.key);
    if (!row) return { robots: NOINDEX };
    // EK: sayfa ≥ 2'de canonical + başlık eki HAM sorgudan değil ÇÖZÜLMÜŞ katalog görünümünden gelir
    // (ana seri kendine; filtreli seri / okunamayan katalog filtresiz yola — locationListingSeo). Sayfa 1 aynen.
    // EK (14 Eki 2026): kanonik taban yol — İstanbul ticari adres açık dilde yeni adres (noindex satır eski adreste kalır).
    const basePath = canonicalLocationPath(locale, row);
    const seo = listingPage > 1 ? await listingSeoFor(locale, parsed.key, basePath, listing, salesProductIds(row)) : { canonicalPath: basePath, titlePage: 1 };
    const self = absoluteUrl(seo.canonicalPath);
    // EK (İSTANBUL TR ↔ 13 DİL): İstanbul il / ilçe / mahalle sayfası doğrulanmış Türkçe karşılığını kümeye alır;
    // diğer şehirler / niyet sayfaları ve doğrulanamayan her durum pageLanguages ile bugünkü gibi (yalnız locale).
    const languages = listingPage > 1 ? null : ((await istanbulLocationLanguages(row)) ?? pageLanguages(locale, row));
    const title = locationPageTitle(locale, stripTrailingBrand(row.seo_title ?? row.h1 ?? undefined), seo.titlePage);
    return {
      title: titleForTemplate(title),
      description: row.meta_description ?? undefined,
      robots: row.indexable ? undefined : NOINDEX,
      alternates: languages ? { canonical: self, languages } : { canonical: self },
      openGraph: localeOpenGraph(locale, { url: self, title, description: row.meta_description }),
    };
  }

  if (parsed.kind === "category") {
    // EK (MADDE 6 → LİSTELEME MOTORU): dil kategori sayfası artık GERÇEK seridir (settings.per_page'lik dilimler).
    // Geçersiz ?page (0, abc, 1.5 …) yüzey OKUNMADAN index dışı; son sayfanın ötesi yüzey + ayar okunduktan sonra
    // (toplam sayfa = min(ceil(min(ürün, max_items)/per_page), max_pages)) → LocalePage 404 verir, metadata index dışı.
    const listingPage = parseListingPageParam(listing?.page);
    if (listingPage === null) return { robots: NOINDEX };
    const surface = await requireCategorySurface(locale, parsed.slug);
    if (!surface) return { robots: NOINDEX };
    const listingSettings = await fetchListingSettings({ noStore: true });
    // Gövdeyle AYNI yardımcı + AYNI istek (istek içi tekilleştirme) → aynı sayfa sayısı.
    const categoryTotalPages = (await localeCategorySeries(locale, surface, listingSettings, listingPage)).totalPages;
    if (isCategoryListingNotFound(listing, categoryTotalPages)) return { robots: NOINDEX };
    const self = absoluteUrl(`/${locale}/${SEGMENTS[locale].category}/${surface.slug}`);
    // Sayfa ≥ 2: canonical KENDİ yolu (yol + page parametresi — GlobalPagination linkleriyle aynı biçim, locationPageHref),
    // başlık "– Sayfa N" ekiyle (o dilde); hreflang kümesi yalnız 1. sayfada (lokasyon serisiyle aynı desen). Sayfa 1 AYNEN.
    const seriesSelf = listingPage > 1 ? absoluteUrl(locationPageHref(`/${locale}/${SEGMENTS[locale].category}/${surface.slug}`, { page: listingPage })) : self;
    const title = locationPageTitle(locale, stripTrailingBrand(surface.seo_title ?? surface.name ?? undefined), listingPage);
    // EK (KATEGORİ YAYIN KURALI — 5 Eki 2026): dil kategori sayfasının index durumunu çeviri KAYDI belirler
    // (surface.indexable); listelediği ürün sayısı tek başına index dışına itmez (önceki sayım kuralı kaldırıldı —
    // canlıda yayında olan ürünsüz dil kategori sayfalarını deploy anında index dışına atıyordu).
    const meta: Metadata = {
      title: titleForTemplate(title),
      description: surface.meta_description ?? undefined,
      robots: surface.indexable ? undefined : NOINDEX,
      alternates: { canonical: seriesSelf },
      openGraph: localeOpenGraph(locale, { url: seriesSelf, title, description: surface.meta_description }),
    };
    if (surface.indexable) {
      // EK (LİSTELEME MOTORU): hreflang kümesi YALNIZ 1. sayfada (sayfa ≥ 2 kendi canonical'ını taşır; kardeş dilin
      // N. sayfası aynı ürün dilimini taşımaz) — lokasyon serisiyle aynı kural. Sayfa ≥ 2'de küme okuması da yapılmaz.
      if (listingPage === 1) {
      // tr yalnız KARŞILIĞI KESİNKEN eklenir: (1) Türkçe sayfanın kümesini kurduğu kaynak (category-locales)
      // bu sayfayı listeliyor ve (2) Türkçe kategori sayfası kesin indexlenebilir. Uç henüz yayında değilse /
      // okunamadıysa / durum bilinmiyorsa tr eklenmez → küme bugünkü gibi (tek yönlü bağ üretilmez).
      // SIRA: önce (1). Kaynak bu sayfayı listelemiyorsa (uç yayınlanana kadar HER istekte durum bu) Türkçe
      // sayfa okumaları (2) hiç yapılmaz → sonucu atılacak ek upstream okuması / bekleme yok.
      const trSide = await fetchCategoryLocaleVersions(surface.category_id);
      const trListsThis = listsLocaleVersion(trSide?.locales, locale)
        && (await isCategoryPageConfirmedIndexable(surface.tr_slug, surface.category_id));
      // tr kümedeyken küme, Türkçe sayfanın kullandığı AYNI kaynaktan (category-locales) kurulur → iki tarafın
      // kümesi birebir eşit (yüzey yanıtıyla kaynak ayrışsa da). tr kümede değilken bugünkü gibi yüzeyden.
      const languages = categoryHreflangFamily(
        trListsThis ? trCategoryPath(surface.tr_slug) : null,
        trListsThis ? trSide?.locales : surface.locales,
        absoluteUrl,
      );
      if (languages) meta.alternates = { canonical: self, languages };
      }
    }
    return meta;
  }

  if (parsed.kind === "product") {
    const surface = await requireProductSurface(locale, parsed.slug);
    if (!surface) return { robots: NOINDEX };
    const self = absoluteUrl(localeProductPath(locale, surface.slug));
    // Paylaşım görseli = ürün kapağı (sayfanın da okuduğu aynı ürün isteği); küme okumasıyla paralel.
    const [detail, cluster] = await Promise.all([
      fetchProductBySlug(surface.tr_slug),
      surface.indexable ? fetchProductLocaleCluster(surface.product_id) : Promise.resolve(null),
    ]);
    // EK (TEK GÖRSEL KAYNAĞI): kayıtlı ham adres değil, vitrinin GERÇEKTEN sunduğu dosya (görünür
    // <img> ile aynı karar), mutlak adresle; sunulamayan aday atlanır, hiçbiri yoksa varsayılan görsel.
    const cover = firstServedProductImageUrl([detail?.images.find((i) => i.role === "cover")?.url, detail?.images[0]?.url]);
    const title = stripTrailingBrand(surface.seo_title ?? surface.name ?? undefined);
    const meta: Metadata = {
      title: titleForTemplate(title),
      description: surface.meta_description ?? undefined,
      robots: surface.indexable ? undefined : NOINDEX,
      alternates: { canonical: self },
      openGraph: localeOpenGraph(locale, { url: self, title, description: surface.meta_description, image: cover }),
      // EK (TEK GÖRSEL KAYNAĞI): alt segment twitter alanını tanımlamazsa kök layout'un GENEL görseli
      // miras kalır → og:image ürün kapağıyken twitter:image site görseli oluyordu. Türkçe ürün
      // sayfasıyla aynı kural: kapak varsa o, yoksa varsayılan paylaşım görseli.
      twitter: {
        card: "summary_large_image",
        ...(title ? { title } : {}),
        ...(surface.meta_description ? { description: surface.meta_description } : {}),
        images: [cover ?? absoluteUrl("/twitter-image")],
      },
    };
    if (surface.indexable && cluster) {
      // Ürün ailesi: tr (/urun/<kayıtlı slug>) + indexlenebilir locale PDP'leri. Küme okunamadıysa basılmaz.
      const trSlug = cluster.tr_slug ?? surface.tr_slug;
      const languages = productHreflangFamily(trSlug ? trProductPath(trSlug) : null, cluster.locales, absoluteUrl);
      if (languages) meta.alternates = { canonical: self, languages };
    }
    return meta;
  }

  return { robots: NOINDEX };
}

// ---- Ortak parçalar -------------------------------------------------------

const S = {
  main: { maxWidth: 860, margin: "0 auto", padding: "40px 20px" } as const,
  h1: { fontSize: 28, lineHeight: 1.25, marginBottom: 14 } as const,
  h2: { fontSize: 19, marginTop: 32, marginBottom: 12 } as const,
  p: { fontSize: 15, lineHeight: 1.65 } as const,
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 14 } as const,
  card: { border: "1px solid #E9E5F5", borderRadius: 12, padding: "12px 14px", fontSize: 14, textDecoration: "none", color: "#1F2937", display: "block" } as const,
  chip: { display: "inline-block", border: "1px solid #E9E5F5", borderRadius: 999, padding: "6px 14px", margin: "0 8px 8px 0", fontSize: 13.5, textDecoration: "none", color: "#6D28D9" } as const,
};

/**
 * Global lokasyon vitrini — TR mağaza ailesiyle AYNI ProductCard'ı kullanır.
 *
 * İKİ KAYNAK, TEK DÜZEN:
 *  • catalog (API /api/public/global/catalog): bu lokasyona teslim edilebilir GLOBAL KATALOGUN
 *    TAMAMI — önce vitrin öne çıkanları (vitrin sırası), sonra her ürün tam bir kez gerçek kategori
 *    rafında (Global Merkezi sırası). Kategori kartları bu lokasyondaki gerçek bağ sayıları ve
 *    Category Center görseliyle. Ürün başına istek yok.
 *  • aksi hâlde (uç yok / hata): bugünkü davranış AYNEN — localeCatalog + core detay.
 * 0 ürünlü kategori vitrine çıkmaz (müşteriye boş raf gösterilmez).
 *
 * BÖLÜMLER (sıra lib/global/locationSections.ts): "commerce" = başlık + çipler + ürün ızgarası
 * (CatalogCommerceSection), "categories" = kategori keşif kartları (CategoryCardsSection).
 * İkisi de GlobalPageBody'de BİR KEZ kurulan planLocationPage sonucunu paylaşır.
 *
 * SAYFALAMA (lib/global/locationPaging.ts, TR ?page standardı): ?category=<slug> + ?page=<N>, sayfa başına 24.
 * Önce son sıralı liste, sonra dilim; SSR yalnız dilimi basar. ?page ≥ 2 → hero (kırıntı + H1) + ürün alanı.
 * 1. sayfada canonical/hreflang/robots sorgusuz yoldan (localeMetadata) — DEĞİŞMEZ. EK (SEO yayın zinciri):
 * ana serinin ?page ≥ 2'si kendi canonical'ını (yol + etkin kategori + ?page) ve başlık ekini taşır, hreflang kümesi
 * basmaz; filtreli seri (başka ?category) her sayfada filtresiz yola canonical verir (locationListingSeo).
 */

/**
 * Kategori kartları verisi — katalog modunda plan.tiles (bu lokasyonda teslim edilebilir ürünü olan
 * kategoriler, API sırası; çiplerle aynı sıra). Yedek yolda (uç yok/hata) aynı gün şehrinde locale
 * kataloğu; KARGO yedeğinde teslimat süzmesi olmadığından kart basılmaz (gidemeyen kategoriye yönlendirme yok).
 */
function locationTiles(catalog: LocaleCatalog, plan: LocationCatalogPlan | null, cargo: boolean): CategoryTile[] {
  let tiles: CategoryTile[];
  if (plan) {
    tiles = plan.tiles.map((t) => ({ slug: t.slug, name: t.name, count: t.count, img: mediaUrl(t.image) || undefined }));
  } else if (cargo) {
    tiles = [];
  } else {
    // Kategori kartı görseli yalnız kategorinin kendi kapağı (ürün fotoğrafı kapak yapılmaz).
    tiles = fallbackCategoryCards(catalog.categories).map((c) => ({ slug: c.slug, name: c.name, count: c.count, img: mediaUrl(c.image) || undefined }));
  }
  return tiles;
}

/**
 * Kategori keşif kartları — kompakt, eşit yükseklik (sabit 4:3 çerçeve + tek satır ad + tek satır sayı).
 * Görsel YALNIZ Category Center kapağı; kapak yoksa nötr boş çerçeve (ürün fotoğrafı kapak yapılmaz).
 */
function CategoryCardsSection({ locale, tiles }: { locale: GlobalLocale; tiles: CategoryTile[] }) {
  if (tiles.length === 0) return null;
  const seg = SEGMENTS[locale];
  const shop = SHOP[locale];
  return (
    <section className="mt-12" data-location-category-cards>
      <h2 className="mb-4 text-[19px] font-semibold text-[#1C0838]">{UI[locale].categories}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {tiles.map((c) => (
          <Link
            key={c.slug}
            href={`/${locale}/${seg.category}/${c.slug}`}
            className="group flex h-full flex-col overflow-hidden rounded-[16px] border border-[#EDE9FE] bg-white transition duration-200 hover:-translate-y-0.5 hover:border-[#8B5CF6] hover:shadow-[0_10px_26px_rgba(124,58,237,0.10)]"
          >
            <div className="relative aspect-[4/3] overflow-hidden bg-[#FAF9FE]">
              {c.img ? <ProductImage src={c.img} alt={c.name} padding="8px" sizes="(max-width:640px) 50vw, (max-width:1024px) 25vw, 180px" /> : null}
            </div>
            <div className="px-3 py-2.5">
              <p className="truncate text-[13.5px] font-bold text-[#111827]">{c.name}</p>
              <p className="mt-0.5 truncate text-[11.5px] text-[#8B5CF6]">{c.count} {shop.unit}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Ürün alanı (aynı gün şehri): başlık + not + kategori çipleri + ürün ızgarası (+ sayfalama); yedek yolda bugünkü popüler + raflar. */
async function CatalogCommerceSection({ locale, catalog, plan, view, note }: {
  locale: GlobalLocale; catalog: LocaleCatalog; plan: LocationCatalogPlan | null;
  /** ADDITIVE: nötr modda (sınır/belirsiz erişim) ürün alanı üst notu — vaat yerine "ödemede doğrulanır". */
  note?: string;
  /** Bu isteğin katalog görünümü (?category + ?page); plan varsa dolu. */
  view: LocationCatalogView | null;
}) {
  const seg = SEGMENTS[locale];
  const ui = UI[locale];
  const shop = SHOP[locale];

  if (plan && view) {
    // Katalog modunda: çip linkleri + YALNIZ bu sayfanın 24'lük dilimi + sayfalama (GlobalCatalogBrowser).
    return (
      <section className="mt-12" data-global-location-catalog>
        <h2 className="mb-1 text-[19px] font-semibold text-[#1C0838]">{ui.popular}</h2>
        <p className="mb-4 text-[12.5px] text-[#6B7280]" data-commerce-note={note ? "neutral" : undefined}>{note ?? shop.from}</p>
        <GlobalCatalogBrowser locale={locale} items={catalogItems(locale, plan, view.ids, !note)} view={view} />
      </section>
    );
  }

  // Locale adı: locale slug → çevrilmiş ad (kart adı TR'ye düşmesin)
  const adBySlug = new Map(catalog.products.map((p) => [p.slug, p.name]));
  const trBySlug = new Map(catalog.products.map((p) => [p.slug, p.tr_slug]));

  // Vitrinde gösterilecek tüm ürünler TEK seferde toplanır (aynı ürün iki kez çekilmez).
  const dolu = catalog.categories.filter((c) => (c.live_products ?? 0) > 0);
  const one = catalog.products.slice(0, 8).map((p) => p.slug);
  const raflar = dolu
    .filter((c) => (c.live_products ?? 0) >= 3)
    .slice(0, 3)
    .map((c) => ({ cat: c, slugs: (c.product_slugs ?? []).slice(0, 4) }));
  const gerekli = [...new Set([...one, ...raflar.flatMap((r) => r.slugs)])];
  const detaylar = await Promise.all(
    gerekli.map(async (localeSlug) => {
      const tr = trBySlug.get(localeSlug);
      if (!tr) return null;
      const d = await fetchProductBySlug(tr);
      return d ? ([localeSlug, d] as const) : null;
    })
  );
  const byLocaleSlug = new Map(detaylar.filter(Boolean) as (readonly [string, PublicProductDetail])[]);

  const kart = (localeSlug: string) => {
    const d = byLocaleSlug.get(localeSlug);
    if (!d) return null;
    return { card: detailToCard(locale, d, adBySlug.get(localeSlug) ?? d.product.name), href: `/${locale}/${seg.product}/${localeSlug}` };
  };
  const oneKartlar = one.map(kart).filter(Boolean) as { card: CardProductUi; href: string }[];
  const rafKartlar = raflar.map((r) => ({
    slug: r.cat.slug,
    name: r.cat.name,
    kartlar: r.slugs.map(kart).filter(Boolean) as { card: CardProductUi; href: string }[],
  }));

  return (
    <>
      {/* Öne çıkan ürünler — TR mağazasıyla aynı ProductCard */}
      {oneKartlar.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-1 text-[19px] font-semibold text-[#1C0838]">{ui.popular}</h2>
          <p className="mb-4 text-[12.5px] text-[#6B7280]" data-commerce-note={note ? "neutral" : undefined}>{note ?? shop.from}</p>
          <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-4">
            {oneKartlar.map(({ card: c, href }, idx) => (
              <ProductCard key={c.id} product={c} idx={Math.min(idx, 7)} href={href} />
            ))}
          </div>
        </section>
      )}

      {/* Kategori rafları — yalnız o dilde yeterli canlı ürünü olan kategoriler */}
      {rafKartlar.map((r) => {
        if (r.kartlar.length < 2) return null;
        return (
          <section key={r.slug} className="mt-12">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h2 className="text-[19px] font-semibold text-[#1C0838]">{r.name}</h2>
              <Link href={`/${locale}/${seg.category}/${r.slug}`} className="shrink-0 text-[12.5px] font-semibold text-[#7C3AED] hover:underline">
                {shop.shopAll}
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-4">
              {r.kartlar.map(({ card: c, href }, idx) => (
                <ProductCard key={c.id} product={c} idx={Math.min(idx, 7)} href={href} />
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

/**
 * KARGO ŞEHRİ VİTRİNİ — yalnız Delivery Motor'un bu destinasyona GÖNDEREBİLDİĞİ
 * ürünler (teslimat profili cargo_capable; TR il sayfasıyla aynı tek otorite),
 * o dilde canlı çeviri ile kesişimi. Fresh-only ürün burada ASLA görünmez →
 * müşteri checkout'ta "adrese gidemez" duvarına çarpmaz. Kapanışta TR mağaza
 * ailesindeki kargolanabilir koleksiyona bilinçli köprü (mevcut PDP CTA'sıyla
 * aynı commerce handoff kararı).
 */
async function CargoCatalogSection({ locale, city, label, catalog, plan, view }: {
  locale: GlobalLocale; city: string;
  /** ADDITIVE: başlıkta şehir eksonimi yerine basılacak ad (band dışı İstanbul ilçesi). */
  label?: string;
  catalog: LocaleCatalog; plan: LocationCatalogPlan | null;
  /** Bu isteğin katalog görünümü (?category + ?page); plan varsa dolu. */
  view: LocationCatalogView | null;
}) {
  const copy = CARGO[locale];
  const seg = SEGMENTS[locale];
  const cityName = label ?? cityDisplayName(locale, city);

  let kartlar: { card: CardProductUi; href: string }[];
  let browser: React.ReactNode = null;
  if (plan && view) {
    // Global katalog: API bu şehre teslim edilebilirliği (kargolanabilir profil + Coverage) zaten uyguladı.
    // İstanbul ile aynı kural: çip linkleri (çok kategorili ürün her gerçek kategorisinde) + YALNIZ bu
    // sayfanın 24'lük dilimi + sayfalama; tam liste kart modeline çevrilmez.
    // Plan GlobalPageBody'de bir kez kurulur (kategori kartlarıyla paylaşılır).
    kartlar = [];
    if (plan.allOrder.length) browser = <GlobalCatalogBrowser locale={locale} items={catalogItems(locale, plan, view.ids, false)} view={view} />;
  } else {
    // Kargolanabilir ürün kümesi (tüm sayfalar; ≤ 300 kayıt — profil listesi küçüktür).
    const deliverable = new Set<string>();
    for (let page = 1; page <= 3; page++) {
      const p = await fetchProductsPaged({ delivery_model: "cargo_capable", page_size: 100, page });
      for (const it of p.items) deliverable.add(it.slug);
      if (page >= p.pagination.total_pages) break;
    }
    const uygun = catalog.products.filter((p) => deliverable.has(p.tr_slug)).slice(0, 8);
    const detaylar = await Promise.all(
      uygun.map(async (p) => {
        const d = await fetchProductBySlug(p.tr_slug);
        return d ? { card: { ...detailToCard(locale, d, p.name), sameDay: false }, href: `/${locale}/${seg.product}/${p.slug}` } : null;
      })
    );
    kartlar = detaylar.filter(Boolean) as { card: CardProductUi; href: string }[];
  }

  return (
    <section className="mt-12" data-cargo-catalog>
      <h2 className="mb-1 text-[19px] font-semibold text-[#1C0838]">{copy.catalogTitle(cityName)}</h2>
      <p className="mb-4 text-[12.5px] text-[#6B7280]">{copy.catalogNote}</p>
      {browser ?? (kartlar.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-4">
          {kartlar.map(({ card: c, href }, idx) => (
            <ProductCard key={c.id} product={c} idx={Math.min(idx, 7)} href={href} />
          ))}
        </div>
      ) : (
        <p className="text-[14px] text-[#4B5563]">{copy.empty(cityName)}</p>
      ))}
      <div className="mt-6">
        <Link
          href={CARGO_COLLECTION_PATH}
          className="inline-flex items-center rounded-full bg-[#8B5CF6] px-6 py-3 text-[14px] font-bold text-white shadow-[0_14px_36px_rgba(139,92,246,.28)] transition hover:-translate-y-0.5"
        >
          {copy.cta}
        </Link>
      </div>
    </section>
  );
}

function FaqSection({ locale, faq }: { locale: GlobalLocale; faq: { q: string; a: string }[] | null }) {
  if (!faq?.length) return null;
  return (
    <section>
      <h2 style={S.h2}>{UI[locale].faq}</h2>
      {faq.map((f, i) => (
        <details key={i} style={{ marginBottom: 8, border: "1px solid #E9E5F5", borderRadius: 10, padding: "10px 14px" }}>
          <summary style={{ cursor: "pointer", fontSize: 14.5, fontWeight: 600 }}>{f.q}</summary>
          <p style={{ ...S.p, marginTop: 8 }}>{f.a}</p>
        </details>
      ))}
    </section>
  );
}

/** EK (SATIŞ SAYFALARI): iç bağlantı listesi başlığı (13 dil). */
const SALES_LINKS_TITLE: Record<GlobalLocale, string> = {
  de: "Beliebte Anlässe", en: "Popular occasions", fr: "Occasions populaires", nl: "Populaire gelegenheden",
  it: "Occasioni più richieste", es: "Ocasiones populares", pt: "Ocasiões populares", az: "Populyar sifarişlər",
  ru: "Популярные поводы", ar: "مناسبات شائعة", zh: "热门场合", ja: "人気のシーン", ko: "인기 선물 상황",
};

/** RELEASE 3: niyet sayfasında ?category yoksa varsayılan kategori (yalnız o dilde canlı ürünü varsa; yoksa süzgeçsiz). */
function withIntentCategory(searchParams: LocationSearchParams | undefined, catalog: LocaleCatalog, categorySlug: string | null): LocationSearchParams | undefined {
  if (!categorySlug || searchParams?.category) return searchParams;
  const exists = catalog.categories.some((c) => c.slug === categorySlug && (c.live_products ?? 0) > 0);
  return exists ? { ...(searchParams ?? {}), category: categorySlug } : searchParams;
}

/** RELEASE 3: kesme saati şeridinde gösterilen merkez ilçeler (yabancı müşterinin otel/hastane yoğunluğu). Yalnız o dilde yayında olan ilçeler basılır. */
const INTENT_CUTOFF_DISTRICTS = ["besiktas", "sisli", "beyoglu", "kadikoy", "fatih", "uskudar", "bakirkoy", "atasehir"] as const;
/** Delivery Motor'dan merkez ilçelerin erişim + kesme saati satırları (paralel; uç yoksa boş → şerit basılmaz). */
async function intentCutoffRows(locale: GlobalLocale): Promise<CutoffRow[]> {
  const districts = await fetchLocaleDistricts(locale, DESTINATION_ROOT).catch(() => [] as { slug: string; name: string }[]);
  const chosen = INTENT_CUTOFF_DISTRICTS.map((slug) => districts.find((d) => d.slug === slug)).filter((d): d is { slug: string; name: string } => !!d);
  const rows = await Promise.all(chosen.map(async (d) => {
    const r = await fetchDistrictReach(locale, DESTINATION_ROOT, d.slug);
    return r ? { district: d.slug, name: d.name, reach: r.reach, cutoff_time: r.cutoff_time } : null;
  }));
  return rows.filter((r): r is CutoffRow => !!r);
}

/** RELEASE 3: FAQPage JSON-LD — yalnız sayfanın GERÇEK SSS verisinden (global_pages.faq); uydurma soru yok. */
function faqJsonLd(faq: { q: string; a: string }[] | null | undefined): string | null {
  const items = (faq ?? []).filter((f) => f.q?.trim() && f.a?.trim());
  if (!items.length) return null;
  return serializeJsonLd({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({ "@type": "Question", name: f.q.trim(), acceptedAnswer: { "@type": "Answer", text: f.a.trim() } })),
  });
}

async function GlobalPageBody({ locale, row, catalog, source, sections, searchParams: rawSearchParams, intent, intentCategory, cutoffs }: {
  locale: GlobalLocale; row: GlobalPage; catalog: LocaleCatalog; source?: CatalogDecision;
  /** Bölüm sırası/görünürlüğü (catalog yanıtı location_sections → parseLocationSections); yoksa varsayılan. */
  sections?: readonly Readonly<LocationSection>[];
  /** İstek sorgusu: ?category=<slug> + ?page=<N> (lokasyon kataloğu sayfalaması). 1. sayfanın canonical'ı sorgusuz yol; sayfa ≥ 2 → localeMetadata. */
  searchParams?: LocationSearchParams;
  /** RELEASE 3: niyet sayfası anahtarı (kırıntı ana sayfa → sayfa; FAQPage; WhatsApp ön-metni = H1). */
  intent?: string | null;
  /** RELEASE 3 + SATIŞ SAYFALARI: ürün bloğunun varsayılan kategorisi (yerleşik niyette, ürün seçimi yokken). */
  intentCategory?: string | null;
  /** RELEASE 3: merkez ilçelerin gerçek kesme saati satırları (Delivery Motor); yoksa şerit basılmaz. */
  cutoffs?: CutoffRow[] | null;
}) {
  // EK (SATIŞ SAYFALARI): iç bağlantı listesi — bu sayfa hariç, en fazla 12 (yalnız 1. sayfada basılır).
  // C1 (5 Kas 2026): yayındaki niyet hub'ları (otel/hastane/adressiz) başta — alfabetik kesimde düşüyorlardı.
  const salesLinks = orderSalesLinks(await fetchLiveSalesPages(locale), row.page_key, INTENT_PAGE_KEYS, 12);
  // RELEASE 3: niyet sayfasında ?category yoksa varsayılan kategori (lokasyon sayfalarında sorgu aynen geçer).
  const searchParams = intent ? withIntentCategory(rawSearchParams, catalog, intentCategory ?? null) : rawSearchParams;
  // Lokasyon yüzeyi ise: üst hiyerarşi (crawlable kırıntı) + bir alt seviyenin
  // GERÇEK listesi. Veri TR location core ∩ o dilde yayında olan yüzeyler.
  const loc = parseLocationKey(row.page_key);
  // EK (15 Ara 2026 — İSTANBUL MERKEZ BAĞI): İstanbul ilçe / mahalle sayfasından merkez sayfaya AÇIKLAYICI metinli bağ.
  // Kırıntı ve menüdeki bağın metni yalnız "Istanbul"; Google merkezin konusunu bağ metninden okur. Metin elle yazılmaz:
  // merkezin Admin'deki H1'i (global_pages, approved). Satır yoksa / indexlenmiyorsa bağ basılmaz.
  const hubRow = !intent && loc && loc.kind !== "city" && loc.city === DESTINATION_ROOT
    ? await requireGlobalPage(locale, DESTINATION_ROOT).catch(() => null)
    : null;
  const hubLink = hubRow?.indexable && hubRow.h1?.trim() ? { href: canonicalLocationPath(locale, hubRow), text: hubRow.h1.trim() } : null;
  let kirinti: React.ReactNode = null;
  let izgara: React.ReactNode = null;
  // ADDITIVE (24 Eyl 2026): görsel kırıntının BreadcrumbList JSON-LD karşılığı (aynı adlar, aynı yollar)
  // + kargo sunumunda kullanılacak yer adı (ilçe/mahalle sayfasında ilçe adı).
  let kirintiLd: string | null = null;
  let localLd: string | null = null;
  let yerAdi: string | null = null;
  // RELEASE 3: niyet sayfası — görünür kırıntı (ana sayfa → bu sayfa) + aynı adlarla BreadcrumbList + gerçek SSS'den FAQPage.
  const faqLd = intent ? faqJsonLd(row.faq) : null;
  const waText = intent && row.h1 ? row.h1 : undefined;
  if (intent) {
    kirinti = (
      <nav aria-label="Breadcrumb" className="mb-3 text-[12.5px] text-[#6B7280]">
        <Link href={`/${locale}`} className="text-[#6D28D9] hover:underline">{LABELS[locale].ana}</Link>
        <span aria-hidden="true" className="mx-1.5">›</span>
        <span aria-current="page" className="font-semibold text-[#1F2937]">{row.h1}</span>
      </nav>
    );
    // EK (SATIŞ SAYFALARI): kırıntı yolu sayfanın kanonik adresi (url_slug; yoksa anahtar).
    kirintiLd = localeBreadcrumbJsonLd(locale, [row.url_slug || row.page_key], [row.h1], absoluteUrl, LABELS[locale].ana);
  }
  if (loc) {
    if (loc.kind === "city") {
      const ilceler = await fetchLocaleDistricts(locale, loc.city);
      // Kök sayfada da kırıntı: şehir (o dilin eksonimi) GEÇERLİ sayfa olarak — kendine link yok.
      kirinti = <LocationBreadcrumb locale={locale} city={loc.city} cityName={cityDisplayName(locale, loc.city)} />;
      kirintiLd = localeBreadcrumbJsonLd(locale, [loc.city], [cityDisplayName(locale, loc.city)], absoluteUrl, LABELS[locale].ana);
      izgara = (
        <LocationGrid locale={locale} baseHref={`/${locale}/${loc.city}`} items={ilceler} title={ilceBasligi(locale, loc.city)} />
      );
    } else if (loc.kind === "district") {
      const { cityName, districtName, items } = await fetchLocaleNeighborhoods(locale, loc.city, loc.district);
      kirinti = (
        <LocationBreadcrumb locale={locale} city={loc.city} cityName={cityName} district={loc.district} districtName={districtName} />
      );
      kirintiLd = localeBreadcrumbJsonLd(locale, [loc.city, loc.district], [cityName, districtName], absoluteUrl, LABELS[locale].ana);
      yerAdi = districtName;
      // Release 1: İstanbul ilçe sayfasında TR ilçe sayfasındaki Florist + Service düğümü (aynı kimlik kaynağı).
      if (loc.city === "istanbul") {
        const identity = await siteIdentity();
        localLd = istanbulDistrictJsonLd(identity, {
          path: canonicalLocationPath(locale, row), areaName: districtName, pageName: row.h1 ?? "",
          serviceType: SERVICE_TYPE[locale], cityLabel: cityName,
        });
      }
      izgara = (
        <LocationGrid locale={locale} baseHref={`/${locale}/${loc.city}/${loc.district}`} items={items}
          title={mahalleBasligi(locale, districtName)} />
      );
    } else {
      const { cityName, districtName, neighborhoodName } = await fetchLocationNames(loc.city, loc.district, loc.neighborhood);
      kirinti = (
        <LocationBreadcrumb locale={locale} city={loc.city} cityName={cityName} district={loc.district}
          districtName={districtName} neighborhoodName={neighborhoodName} />
      );
      kirintiLd = localeBreadcrumbJsonLd(locale, [loc.city, loc.district, loc.neighborhood], [cityName, districtName, neighborhoodName], absoluteUrl, LABELS[locale].ana);
      yerAdi = districtName;
      // Mahalle sayfası: kardeş mahalleler ilçe sayfasında; burada kırıntı yeterli.
    }
  }
  // KARGO DESTİNASYONU (Antalya/Muğla/İzmir): İstanbul'a özgü hikâye bölümleri
  // (atölye, aynı gün teslimat kanıtı, "Istanbul florists") BASILMAZ — yanlış
  // şehir ve yanlış teslimat vaadi olur. Yerine kargo güven şeridi + yalnız bu
  // şehre GERÇEKTEN gidebilen ürünler (Delivery Motor teslimat profili).
  // ADDITIVE (24 Eyl 2026 — TESLİMAT GERÇEĞİ): kargo sunumu iki kaynaktan gelir:
  //  (1) şehir kuralı (Antalya/Muğla/İzmir) — bugünkü davranış aynen;
  //  (2) DELİVERY MOTOR: katalog yanıtında location.found && same_day=false ise (İstanbul'un
  //      kurye bandı dışındaki ilçeleri — Silivri, Şile, Çatalca …) sayfa aynı gün vaadi
  //      TAŞIMAZ; güven şeridi + ürün alanı kargo sözleriyle basılır. Motor sessizse (fallback)
  //      bugünkü davranış korunur.
  //  (3) 'mixed' (ilçe merkezi band kenarına yakın) ya da 'unknown' (çözülemedi) → NÖTR: vaat yok, katalog
  //      kapanmaz, "adres için ödemede doğrulanır" (reachCopy). Belirsizlik ne vaade ne kapatmaya dönüşür.
  const presentation = loc ? deliveryPresentation(source, isSameDayDestination(loc.city)) : "same_day";
  const cargoCity = loc && presentation === "cargo" ? loc.city : null;
  const cargo = cargoCity !== null;
  const neutral = presentation === "neutral";
  //  (4) 'far' (API 108: İstanbul 45 km+ fiyat eşikli uzak band) → UZAK sunum: vaat yok, katalog API'de ürün bazında
  //      süzülmüş gelir (eşik ve üzeri kuryeli + kargolanabilir); şerit + not eşiği API'den okur (reachCopy FAR); rozet yok.
  const far = presentation === "far";
  const farThreshold = far ? formatThresholdTl(locale, (source?.mode === "catalog" ? source.catalog.location?.min_product_price_minor : null) ?? null) : "";
  // Kargo/nötr/uzak başlığında şehir yerine ilçe adı (İstanbul'un band dışı ilçesinde "Istanbul" yanıltıcı olurdu).
  const cargoLabel = (cargoCity || neutral || far) && loc && loc.kind !== "city" && yerAdi ? yerAdi : undefined;
  const neutralPlace = cargoLabel ?? (loc ? cityDisplayName(locale, loc.city) : "");
  // TEK plan: ürün alanı (çip + ızgara), kategori kartları ve duygu hedefleri AYNI sonucu paylaşır.
  const plan: LocationCatalogPlan | null = source?.mode === "catalog" ? planLocationPage(source.catalog) : null;
  // Bu isteğin katalog görünümü: filtre (?category) + 24'lük sayfa (?page). SON sıralı listeden (Tümü = allOrder,
  // kategori = Admin sırası) dilim; linkler canonical sorgusuz yoldan. 1. sayfada geçersiz ?category → Tümü (yönlendirme yok);
  // geçersiz ?page ve sayfa ≥ 2'de çözülmeyen liste aşağıda 404 verir.
  // EK (LİSTELEME MOTORU): sayfa boyutu global ayardan (varsayılan 50; önceki sabit 24 = LOCATION_PAGE_SIZE yalnız yedek).
  // EK (ADMİN TEK MERKEZ): max_items / max_pages / tek sayfa tavanları da aynı ayardan (no-store); "Tümü" listesi
  // listeleme ucundan (locale + location [+ pinned_ids]) — uç locale'i tanımıyorsa plan (katalog) aynen.
  const listingSettings = plan ? await fetchListingSettings({ noStore: true }) : null;
  const listingSize = listingSettings?.per_page;
  const listingCaps = listingSettings ? { maxItems: listingSettings.max_items, maxPages: listingSettings.max_pages, paginate: listingSettings.pagination_enabled } : undefined;
  let view: LocationCatalogView | null = plan
    ? resolveLocationCatalog(plan, searchParams, canonicalLocationPath(locale, row), SHOP[locale].all, listingSize, listingCaps)
    : null;
  if (plan && view && listingSettings && view.category === null && loc) {
    // İl / ilçe / mahalle AYNI blok + AYNI uç (sözleşme v2 §5): TR seo_page showcase bloğu (manual → ids; auto+pinned → pinned_ids)
    // no-store okunur; yoksa yalnız global ayar. Uç locale'i tanımıyorsa (locale_name yok) plan (katalog) aynen.
    const location = { city: loc.city, ...(loc.kind !== "city" ? { district: loc.district } : {}), ...(loc.kind === "neighborhood" ? { neighborhood: loc.neighborhood } : {}) };
    // EK (İSTANBUL TR ↔ 13 DİL): İstanbul ilçe / mahalle TR kayıtları hiyerarşik yoldan (/istanbul/{ilçe}[/{mahalle}])
    // yönetilen 301 ile taşındı; o yol artık seo_page DEĞİL (API 404) → blok hiç okunamıyor, Admin vitrini Global'e
    // ulaşmıyordu. Blok, 301 haritasının gösterdiği Türkçe adresten okunur; haritada yoksa / İstanbul değilse bugünkü yol.
    // Uç yine locale ile çağrılır → yalnız o dilde yayında (çevrilmiş) Global ürünler listelenir; katalog genişlemez.
    const [showRedirects, showFromRecord] = await Promise.all([fetchRedirectMap().catch(() => new Map<string, string>()), fetchTrLocationPath(row.page_key)]);
    const showcasePath = trLocationCandidatePath(row.page_key, showRedirects, showFromRecord) ?? `/${row.page_key}`;
    const block = getShowcaseBlock(await fetchSeoPage(showcasePath, { noStore: true }).catch(() => null));
    const cfg = (block && resolveShowcaseConfig(block, listingSettings, { pageType: loc.kind, location })) ?? defaultShowcaseConfig(listingSettings, { kind: "location", ...location });
    const wantedPage = parseListingPageParam(rawSearchParams?.page) ?? 1;
    // C8: vitrin TEK istekte tam liste (sayfasız; ≤ max_items) okunur → katalog dolgusu ve sayfalama burada.
    const listing = await fetchListingPage(listingQueryFor({ ...cfg, paginationEnabled: false }, 1, { locale }), { noStore: true });
    if (listing && listingRowsLocalized(listing.items)) {
      // auto: öne çıkarılanlar önce (eski uç tanımasa da); manual: Admin sırası aynen.
      const showcase = cfg.mode === "manual" ? listing.items : cfg.pinnedIds.length ? mergePinnedFirst(cfg.pinnedIds, listing.items) : listing.items;
      // TR vitrini (o dilde yayında olanlar) ÖNCE, ardından bu lokasyonun teslim edilebilir kataloğu (tekrar yok).
      // Uç kimliği metin döndürür ("1431"); katalog planı sayı anahtarlıdır → tek tip (sayı).
      const filled = fillLocationListing(showcase.map((r) => Number(r.id)), plan.allOrder, {
        perPage: cfg.perPage, maxItems: cfg.maxItems, maxPages: cfg.maxPages, paginationEnabled: cfg.paginationEnabled, page: wantedPage,
      });
      // Katalogda olan ürün katalog kaydıyla (kategori bağı vb.) gösterilir; yalnız vitrinde olan uç satırından.
      for (const r of listing.items) { const id = Number(r.id); if (!plan.byId.has(id)) plan.byId.set(id, { ...localeRowToCatalogProduct(r), id }); }
      const totalPages = Math.max(1, filled.totalPages);
      const basePath = canonicalLocationPath(locale, row);
      view = {
        ...view, page: filled.page, totalPages, total: filled.total, ids: filled.ids,
        chips: view.chips.map((c) => (c.key === null ? { ...c, count: filled.total } : c)),
        pagination: locationPagination(basePath, null, filled.page, totalPages),
      };
    }
  }
  // EK (19 Ara 2026 — MAHALLE TOPLAMA): mahalle sayfasında en çok ürünlü 12 kategori kartı (diğer sayfalar aynen).
  const tiles = limitNeighborhoodTiles(loc?.kind, locationTiles(catalog, plan, cargo));
  // Bölüm sırası: Admin (storefront structure.locationSections, catalog yanıtında) — yoksa varsayılan.
  // Kargo destinasyonunda emotion + cta listeden düşer (aynı gün / İstanbul vaadi yok).
  // Nötr modda da kapanış CTA'sı ("bugün gönder") basılmaz — vaat çağrışımı; duygu/hikâye bölümleri (vaat taşımaz) kalır.
  const order = renderableLocationSections(sections ?? DEFAULT_LOCATION_SECTIONS, { cargo, neutral: neutral || far });
  // EK (SEO YAYIN ZİNCİRİ): sayfa ≥ 2 iken son sayfanın ötesi / çözülmeyen ?category / kapalı ürün alanı → 404
  // (1. sayfanın kopyası 200 ile sunulmaz). Katalog okunamadıysa (view yok) karar verilmez → API kesintisi
  // geçerli bir ?page=N adresini 404'e çevirmez. Kural: lib/global/locationPaging.ts isLocationListingNotFound.
  if (isLocationListingNotFound(rawSearchParams, view, order.includes("commerce"))) notFound();
  // Sayfa ≥ 2: hafif devam sayfası — hero (kırıntı + H1, giriş YOK) + YALNIZ ürün alanı; SEO içeriği 1. sayfada.
  const continuation = isLocationContinuationPage(view, order);
  // C9 (6 Kas 2026): İstanbul hub'ı sayfada GÖRÜNEN SSS'yi (global_pages.faq, "content" bölümü) taşıyor ama şeması
  // yoktu (yalnız niyet sayfalarında basılıyordu). Yalnız hub + 1. sayfa + bölüm görünürken; metin birebir görünen.
  // İlçe/mahalle kapsam dışı (1.000+ sayfada tekrar eden SSS şeması riski).
  const hubFaqLd = !intent && row.page_key === DESTINATION_ROOT && !continuation && order.includes("content") ? faqJsonLd(row.faq) : null;
  const t = mergedTexts(locale, null);
  // TELEFON İLK EKRAN (EN pilotu): bu sayfanın kendi ürün listesinin ilk kayıtları; kargo / uzak / nötr sayfada yok.
  const quickPicks = plan && view && !continuation && !cargoCity && !far && !neutral && (intent || row.page_key === DESTINATION_ROOT)
    ? pickQuick(locale, catalogItems(locale, plan, view.ids.slice(0, QUICK_PICKS_LIMIT * 2)).map((it) => ({
        id: it.id, href: it.href, name: it.card.name, image: it.card.image || null, priceMinor: it.card.priceMinor ?? it.card.price * 100,
        derivatives: it.card.derivatives, blurhash: it.card.blurhash,
      })))
    : [];

  const render = (id: LocationSectionId): React.ReactNode => {
    switch (id) {
      // Güven şeridi — kargo şehrinde kargo sözleri (1–3 iş günü; aynı gün/saat vaadi YOK).
      case "trust":
        return cargoCity ? <CargoTrustStrip locale={locale} city={cargoCity} label={cargoLabel} />
          : far ? <FarTrustStrip locale={locale} place={neutralPlace} threshold={farThreshold} />
          : neutral ? <NeutralTrustStrip locale={locale} place={neutralPlace} />
          : <TrustStrip locale={locale} />;
      // Ürün alanı: başlık → kategori çipleri → ürün ızgarası (bu lokasyona teslim edilebilir katalog).
      case "commerce":
        return cargoCity
          ? <CargoCatalogSection locale={locale} city={cargoCity} label={cargoLabel} catalog={catalog} plan={plan} view={view} />
          : <CatalogCommerceSection locale={locale} catalog={catalog} plan={plan} view={view} note={far ? FAR[locale].catalogNote(neutralPlace, farThreshold) : neutral ? REACH[locale].catalogNote(neutralPlace) : undefined} />;
      // Kategori keşif kartları — aynı plan (kargoda kargo-süzülmüş sayılar).
      case "categories":
        return tiles.length > 0 ? <CategoryCardsSection locale={locale} tiles={tiles} /> : null;
      // Duygu kartları yalnız aynı gün şehrinde; katalog modunda hedef = bu lokasyonda teslim edilebilen kategoriler.
      case "emotion":
        return cargoCity ? null : <EmotionSection locale={locale} catalog={catalog} categorySlugs={plan ? plan.tiles.map((x) => x.slug) : undefined} />;
      // GLOBAL TRUST: gerçek Google 5★ yorumları — canlı ana sayfayla AYNI kaynak ve AYNI seçim
      // modülü (lib/googleReviews); başlıklar o dilin V80 metinleri. Yorum yoksa bölüm yok.
      case "reviews":
        return <GlobalGoogleTrust labels={{ eyebrow: t["reviews.eyebrow"], title: t["reviews.title"], source: t["reviews.source"] }} />;
      // Hikâye: Uzaklık → insan kanıtı → kişisel yardım → teslimat kanıtı → mesaj. Kargo şehrinde
      // İstanbul'a özgü bölümler (atölye, aynı gün kanıtı) BASILMAZ; yalnız kart mesajı.
      case "story":
        return cargoCity ? (
          <MessageSection locale={locale} />
        ) : (
          <>
            <DistanceSection locale={locale} />
            <AtelierSection locale={locale} />
            <ConciergeSection locale={locale} waText={waText} />
            <DeliveryProofSection locale={locale} />
            <MessageSection locale={locale} />
          </>
        );
      // Lokasyon keşfi: şehir→ilçe, ilçe→mahalle (gerçek <a href>; yoksa blok yok).
      case "locations":
        return izgara;
      // SEO/editoryal içerik + SSS (DB'den, korunur).
      case "content":
        return row.content_html || row.faq?.length ? (
          <>
            {row.content_html ? (
              <section style={{ marginTop: 40, maxWidth: 720 }}>
                <div style={{ fontSize: 14, lineHeight: 1.7 }} dangerouslySetInnerHTML={{ __html: rewriteLocaleLocationHrefs(row.content_html) }} />
              </section>
            ) : null}
            <div style={{ maxWidth: 720 }}><FaqSection locale={locale} faq={row.faq} /></div>
          </>
        ) : null;
      // Kapanış CTA'sı İstanbul hikâyesi taşır ("deliver in Istanbul") — kargo şehrinde basılmaz.
      case "cta":
        return cargoCity ? null : <FinalCta locale={locale} catalog={catalog} waText={waText} />;
      default:
        return null;
    }
  };
  // Her blok sırayı SSR HTML'de doğrulanabilir kılan görünmez kapta (display: contents → yerleşim değişmez).
  const block = (id: LocationSectionId) => {
    // Devam sayfasında (?page ≥ 2) yalnız ürün alanı; diğer bölümler hiç kurulmaz (yorum isteği vb. yok).
    if (continuation && id !== "commerce") return null;
    const node = render(id);
    // C2: ürün alanı güvence bloğunun "Çiçeği seç" düğmesinin hedefi (#products).
    return node ? <div key={id} data-location-section={id} className="contents">{id === "commerce" ? <span id="products" aria-hidden="true" className="block scroll-mt-24" /> : null}{node}</div> : null;
  };

  return (
    // Vitrin ürün fotoğraflarına yer açsın diye geniş kap; metin blokları okunur
    // genişlikte kalır (premium/butik his, marketplace kalabalığı değil).
    <main lang={locale} dir={DIR[locale]} className="mx-auto w-full max-w-6xl px-4 py-10">
      {/* HERO — her zaman en üstte (sıra listesinde yok): kırıntı + H1 + kısa giriş. */}
      <div data-location-section="hero" className="contents">
        {/* Lokasyon kırıntısı — üst seviyeler gerçek <a href> (şehir sayfasında da) */}
        {kirinti}
        {kirintiLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: escapeJsonLdText(kirintiLd) }} /> : null}
        {localLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: escapeJsonLdText(localLd) }} /> : null}
        {faqLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: escapeJsonLdText(faqLd) }} /> : null}
        {hubFaqLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: escapeJsonLdText(hubFaqLd) }} /> : null}
        {/* Hero: SEO metni (H1 + giriş) DB'den gelir — korunur. Devam sayfasında (?page ≥ 2) giriş basılmaz. */}
        <h1 style={S.h1}>{row.h1}</h1>
        {/* EK (28 Ara 2026 — TELEFON İLK EKRAN, EN pilotu): İstanbul merkezi + otel/hastane gibi niyet sayfaları, 1. sayfa. */}
        {quickPicks.length > 0 ? <QuickPicks title={UI[locale].popular} bleed="-mx-4 px-4" items={quickPicks} /> : null}
        {!continuation && row.intro_html ? <div style={{ ...S.p, maxWidth: 720 }} dangerouslySetInnerHTML={{ __html: rewriteLocaleLocationHrefs(row.intro_html) }} /> : null}
        {!continuation && hubLink ? <p style={{ ...S.p, maxWidth: 720 }} data-hub-link><a href={hubLink.href} className="font-semibold text-[#6D28D9] underline underline-offset-4">{hubLink.text}</a> →</p> : null}
        {/* RELEASE 3: niyet sayfasında girişten hemen sonra gerçek kesme saati şeridi (yalnız motor verisi varsa). */}
        {intent && cutoffs && cutoffs.length > 0 ? <CutoffStrip locale={locale} rows={cutoffs} /> : null}
        {/* EK (14 Kas 2026 — teslimat bilgi notu): yalnız EN Kadıköy ilçe sayfası ve DE İstanbul sayfası; saat/ücret motordan (lib/deliveryFacts). */}
        {!continuation && !cargoCity && !far && !neutral && locale === "en" && loc?.kind === "district" && loc.city === "istanbul" && loc.district === "kadikoy" && yerAdi
          ? <DeliveryFactsNote locale="en" variant="global" district="kadikoy" place={yerAdi} />
          : null}
        {!continuation && locale === "de" && row.page_key === DESTINATION_ROOT
          ? <DeliveryFactsNote locale="de" variant="global" abroad />
          : null}
      </div>
      {/* C2 (5 Kas 2026): yalnız İstanbul ticari ana sayfasında, 1. sayfada — satış odaklı güvence bloğu (13 dil). */}
      {!continuation && row.page_key === DESTINATION_ROOT ? <GlobalAssuranceSection locale={locale} /> : null}
      {/* Bölümler Admin sırasında (varsayılan: güven → ürünler → kategoriler → duygu → yorumlar → hikâye → lokasyonlar → içerik → CTA). */}
      {order.map(block)}
      {/* EK (15 Eki 2026 — SATIŞ SAYFALARI): o dilde yayındaki satış sayfalarına gerçek <a href> (lokasyon + satış sayfalarından iç bağ). */}
      {!continuation && salesLinks.length > 0 ? (
        <nav aria-label={SALES_LINKS_TITLE[locale]} data-sales-links className="mt-10 border-t border-[#E9E5F5] pt-6">
          <h2 style={S.h2}>{SALES_LINKS_TITLE[locale]}</h2>
          {salesLinks.map((l) => <Link key={l.page_key} href={salesPagePath(locale, l.page_key, l.url_slug)} style={S.chip}>{l.h1}</Link>)}
        </nav>
      ) : null}
    </main>
  );
}

// ---- Sayfa ---------------------------------------------------------------

export async function LocalePage({ locale, path, searchParams }: {
  locale: GlobalLocale; path: string[];
  /** Rota sorgusu (yalnız lokasyon sayfası kataloğu kullanır: ?category, ?page). Sayfa ≥ 2 canonical'ı aynı sorgudan: localeMetadata. */
  searchParams?: LocationSearchParams;
}) {
  const segs = await resolveCommercialSegments(locale, path);
  const parsedPath = parseLocalePath(locale, segs);
  // EK (15 Eki 2026 — SATIŞ SAYFALARI): url_slug adresi / Admin'den açılan satış anahtarı → "page" akışı;
  // anahtarla gelinip url_slug tanımlıysa tek kanonik adrese 301 (sorgu korunur); yayında değilse 404.
  const sales = await resolveSalesRequest(locale, segs, parsedPath);
  if (sales?.redirect) permanentRedirect(withQuery(sales.redirect, searchParams as Record<string, string | string[] | undefined>));
  if (sales && !sales.row) notFound();
  const parsed: ParsedLocalePath = sales?.row ? { kind: "page", key: sales.row.page_key } : parsedPath;

  // EK (19 Ara 2026 — MAHALLE TOPLAMA): toplanan dilde yayındaki mahalle sayfası → ilçenin kanonik adresine 301 (sorgu korunur).
  // Middleware ticari dillerde bunu zaten tek adımda yapar; burası kalıbı olmayan diller (zh ja ko) ve envanter
  // okunamadığında (fail-open) güvencedir. Yayında olmayan mahalle bugünkü gibi 404.
  if (parsed.kind === "page" && isConsolidatedNeighborhood(locale, parsed.key)) {
    const district = districtKeyOf(parsed.key);
    const [neighborhoodRow, districtRow] = district
      ? await Promise.all([requireGlobalPage(locale, parsed.key), requireGlobalPage(locale, district)])
      : [null, null];
    if (!neighborhoodRow || !districtRow || !district) notFound();
    permanentRedirect(withQuery(canonicalLocationPath(locale, districtRow), searchParams as Record<string, string | string[] | undefined>));
  }

  if (parsed.kind === "home") {
    // VERSION 80 — Global ana sayfa. SEO satırı (h1/intro/faq) view.content'e taşınır;
    // approved 'home' yoksa da vitrin varsayılan kopyayla çizilir (metadata NOINDEX kalır).
    // GLOBAL BLOG MERKEZİ: rehber bölümü o dilin YAYINDAKİ yazılarından (yoksa bölüm basılmaz).
    const [view, contact, identity, blogPosts, intentPages] = await Promise.all([
      loadV80(locale), v80Contact(), siteIdentity(), fetchLocaleBlogPosts(locale).catch(() => []), v80FooterIntentPages(locale),
    ]);
    const header = {
      locale,
      nav: view.nav,
      t: view.texts,
      whatsapp: view.whatsapp,
      localeSlugByTr: Object.fromEntries(view.shop.products.map((p) => [p.trSlug, p.slug])),
    };
    return (
      <V80Shell locale={locale} header={header} footer={v80FooterFromView(view, contact, intentPages)}>
        {/* Release 1: locale ana sayfada da işletme şeması (TR ana sayfa ile aynı kaynak/düğüm). */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: escapeJsonLdText(localeHomeJsonLd(identity, locale)) }} />
        <V80Page view={view} guide={<GlobalBlogRail locale={locale} posts={homepageBlogPosts(blogPosts)} />}
          afterHero={locale === "de" ? <DeliveryFactsNote locale="de" variant="home" abroad /> : undefined} />
      </V80Shell>
    );
  }

  if (parsed.kind === "blog" || parsed.kind === "blog-post") {
    const [posts, catalog, contact] = await Promise.all([fetchLocaleBlogPosts(locale), fetchLocaleCatalog(locale), v80Contact()]);
    const footer = await v80FooterFromCatalog(locale, catalog, contact);
    if (parsed.kind === "blog") {
      const listed = listedBlogPosts(posts);
      if (listed.length === 0) notFound();
      return (
        <V80Shell locale={locale} header={v80HeaderFromCatalog(locale, catalog)} footer={footer}>
          <GlobalBlogList locale={locale} posts={listed} />
        </V80Shell>
      );
    }
    // TASLAK ÖNİZLEME (ADDITIVE, 29 Kas 2026): /<dil>/blog/<slug>?preview=<izin> — yalnız imzalı, bu yazıya bağlı izinle.
    // Yapılandırılmış veri basılmaz; sayfa noindex (localeMetadata). Sorgusuz istek bu dala girmez.
    const previewGrant = previewGrantParam((searchParams as Record<string, string | string[] | undefined> | undefined)?.preview);
    if (previewGrant) {
      const draftRaw = await fetchBlogPreview(previewGrant, locale, parsed.slug);
      if (!draftRaw) notFound();
      const draft = { ...draftRaw, tags: withResolvedTagLabels(draftRaw.tags, localeCategoryTagNames(locale, SEGMENTS[locale].category, catalog.categories)) };
      const draftCards = await globalBlogProductCards(locale, draft.content, catalog);
      return (
        <V80Shell locale={locale} header={v80HeaderFromCatalog(locale, catalog)} footer={footer}>
          <div role="status" style={{ background: "var(--v80-primary)", color: "var(--v80-bg)", padding: "8px 16px", textAlign: "center", fontSize: 12, fontWeight: 600 }}>
            ÖNİZLEME · {draft.previewOfRevision ? "yayınlanmamış revizyon" : "taslak"} · yalnız bu bağlantıyla görünür · arama motorlarına kapalı
          </div>
          <GlobalBlogArticle locale={locale} post={draft} productCards={draftCards} />
        </V80Shell>
      );
    }
    const livePost = reachableBlogPost(posts, parsed.slug);
    if (!livePost) notFound();
    // Etiket adı kayıttan değil, o dilin kategori adından (30 Kas 2026); yol ve diğer alanlar aynen.
    const post = livePost.tags ? { ...livePost, tags: withResolvedTagLabels(livePost.tags, localeCategoryTagNames(locale, SEGMENTS[locale].category, catalog.categories)) } : livePost;
    const faqSchema = blogPostFaqJsonLd(post);
    const productCards = await globalBlogProductCards(locale, post.content, catalog);
    return (
      <V80Shell locale={locale} header={v80HeaderFromCatalog(locale, catalog)} footer={footer}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: escapeJsonLdText(JSON.stringify(blogPostingJsonLd(locale, post, absoluteUrl))) }} />
        {faqSchema ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: escapeJsonLdText(JSON.stringify(faqSchema)) }} /> : null}
        <GlobalBlogArticle locale={locale} post={post} productCards={productCards} />
      </V80Shell>
    );
  }

  if (parsed.kind === "page") {
    // Lokasyon yüzeyi ise Global katalog bu lokasyonun teslimat uygunluğuyla TEK istekte (paralel).
    const locKey = parseLocationKey(parsed.key);
    // RELEASE 3: niyet sayfası (hotel-delivery / hospital-delivery / delivery-without-address) — İstanbul
    // şehir kataloğuyla (aynı gün destinasyonu) ürün alanı; varsayılan kategori süzgeci INTENT_PAGE_CATEGORY.
    const intent = isIntentPageKey(parsed.key) ? parsed.key : null;
    // EK (15 Eki 2026 — SATIŞ SAYFALARI): Admin'den açılan satış sayfası niyet sayfasıyla AYNI akış (İstanbul kataloğu,
    // kırıntı, SSS, kesme saati); ürün seçimi varsa katalog seçime indirgenir, varsayılan kategori uygulanmaz.
    const salesKey = isSalesPageRow({ page_key: parsed.key }) ? parsed.key : null;
    // EK (SEO YAYIN ZİNCİRİ): ?page pozitif tam sayı değilse (0, -1, abc, 1.5 …) 1. sayfanın kopyası
    // 200 ile sunulmaz → 404. Son sayfanın ötesi kontrolü katalog görünümünün kurulduğu yerde: GlobalPageBody.
    if (parseListingPageParam(searchParams?.page) === null) notFound();
    const [row, catalog, contact, rawCatalogResp] = await Promise.all([
      sales?.row ? Promise.resolve(sales.row) : requireGlobalPage(locale, parsed.key),
      fetchLocaleCatalog(locale),
      v80Contact(),
      locKey
        ? fetchGlobalCatalog(locale, {
            city: locKey.city,
            district: locKey.kind === "city" ? undefined : locKey.district,
            neighborhood: locKey.kind === "neighborhood" ? locKey.neighborhood : undefined,
          })
        : salesKey
          ? fetchGlobalCatalog(locale, { city: DESTINATION_ROOT })
          : Promise.resolve(null),
    ]);
    if (!row) notFound();
    const pickedIds = salesKey ? salesProductIds(row) : [];
    const catalogResp = pickedIds.length ? curateCatalog(rawCatalogResp, pickedIds) : rawCatalogResp;
    const source = locKey || salesKey ? catalogDecision(catalogResp, true) : undefined;
    // Bölüm sırası AYNI katalog yanıtından (ek istek YOK); eski API / alan yok → varsayılan sıra.
    const sections = parseLocationSections(catalogResp?.location_sections);
    // Bu sayfanın şehir kökü kesinlikle yayımlı (satır var) → uç yoksa bile footer'da basılır.
    const footer = await v80FooterFromCatalog(locale, catalog, contact, [salesKey ? DESTINATION_ROOT : parsed.key.split("/")[0]]);
    // Kesme saati şeridi: satış sayfalarında (adressiz teslimat sayfası WhatsApp öncelikli; kurye vaadi taşımaz).
    const cutoffs = salesKey && salesKey !== "delivery-without-address" ? await intentCutoffRows(locale) : null;
    // Varsayılan kategori yalnız yerleşik niyette ve ürün seçimi yokken (seçim = sayfanın serisi).
    const intentCategory = intent && !pickedIds.length ? INTENT_PAGE_CATEGORY[intent] : null;
    return (
      <V80Shell locale={locale} header={v80HeaderFromCatalog(locale, catalog)} footer={footer}>
        <GlobalPageBody locale={locale} row={row} catalog={catalog} source={source} sections={sections} searchParams={searchParams} intent={salesKey} intentCategory={intentCategory} cutoffs={cutoffs} />
      </V80Shell>
    );
  }

  if (parsed.kind === "category") {
    // EK (MADDE 6 → LİSTELEME MOTORU): dil kategori sayfası GERÇEK seri — settings.per_page'lik dilimler, gerçek
    // <a href="?page=N"> bağlantıları (GlobalPagination). Geçersiz ?page (0/abc/1.5) yüzey OKUNMADAN 404; son sayfanın
    // ötesi yüzey + ayar okunduktan sonra 404 (1. sayfanın kopyası 200 ile sunulmaz). Sorgusuz istek ve ?page=1 aynen.
    if (parseListingPageParam(searchParams?.page) === null) notFound();
    // Katalog, sayfa altındaki "ilgili kategoriler" iç bağlantıları için; yüzeyle
    // PARALEL çekilir (ek gecikme yok). Ayar fail-open (uç yoksa DEFAULTS).
    const [surface, catalog, contact, listingSettings] = await Promise.all([
      requireCategorySurface(locale, parsed.slug),
      fetchLocaleCatalog(locale),
      v80Contact(),
      fetchListingSettings({ noStore: true }),
    ]);
    if (!surface) notFound();
    const categoryPage = parseListingPageParam(searchParams?.page) ?? 1;
    // EK (ADMİN TEK MERKEZ): seri TEK yardımcıdan (localeCategorySeries — metadata ile aynı): listeleme ucu (locale,
    // pinned_ids) → uç locale'i tanımıyorsa surface.products (max_items dilimde de). Sayfa sayısı tek hesap.
    const series = await localeCategorySeries(locale, surface, listingSettings, categoryPage);
    const categoryTotalPages = series.totalPages;
    if (isCategoryListingNotFound(searchParams, categoryTotalPages)) notFound();
    const seg = SEGMENTS[locale];
    const categoryBase = `/${locale}/${seg.category}/${surface.slug}`;
    // KATEGORİ ÜRÜNLERİ (API): GLOBAL KATALOG (o dilde canlı tüm aktif ürünler) ∩ Product Center'daki
    // GERÇEK bağ, Global Merkezi sırası (13 dilde ortak). Vitrin seçimi şart DEĞİL.
    //  • listeleme ucu (locale): kartlar satırdan (bu sayfanın dilimi; pinned önce)
    //  • yeni API yüzeyi: kartlar satırdan, TAMAMI (ürün başına detay isteği yok)
    //  • eski API (kart alanı yok): bugünkü davranış AYNEN — bu sayfanın üyeleri + core detay
    let cards: { card: CardProductUi; href: string }[];
    let footer: Awaited<ReturnType<typeof v80FooterFromCatalog>>;
    if (series.listingCards) {
      cards = series.listingCards;
      footer = await v80FooterFromCatalog(locale, catalog, contact);
    } else if (series.members.length && hasCardFields(series.members)) {
      // Dilim SON sıralı listeden (Global Merkezi sırası); yalnız bu sayfanın kartları DOM'a gider.
      cards = series.members.map((p) => ({ card: rowToCard(locale, p), href: `/${locale}/${seg.product}/${p.slug}` }));
      footer = await v80FooterFromCatalog(locale, catalog, contact);
    } else {
      // Kartlar TR mağaza ailesiyle birebir: core detay (mediaUrl'lü görsel,
      // gerçek fiyat/rozet/derivatives) + localized ad + locale PDP linki.
      // EK (LİSTELEME MOTORU): eski "ilk 24" yerine bu sayfanın dilimi (detay isteği yalnız dilim için).
      const members = series.members;
      const [details, footerModel] = await Promise.all([
        Promise.all(members.map((m) => fetchProductBySlug(m.tr_slug))),
        v80FooterFromCatalog(locale, catalog, contact),
      ]);
      footer = footerModel;
      cards = members
        .map((m, i) => ({ m, d: details[i] }))
        .filter((x): x is { m: (typeof members)[number]; d: PublicProductDetail } => !!x.d)
        .map(({ m, d }) => ({ card: detailToCard(locale, d, m.name), href: `/${locale}/${seg.product}/${m.slug}` }));
    }
    // İlgili kategoriler: AYNI dilde canlı ürünü olan diğer kategoriler (iç bağlantı; sayı API'de aynı üye sorgusundan).
    // EK (11 Kas 2026): alfabetik ilk 8 yerine o dildeki ortak ürün kümesine göre (relatedCategories.ts); veri yoksa eski sıra.
    const ilgili = relatedCategories(surface.slug, catalog.categories ?? [], 8);
    const ui = UI[locale];
    const shop = SHOP[locale];
    return (
      <V80Shell locale={locale} header={v80HeaderFromCatalog(locale, catalog)} footer={footer}>
      <main lang={locale} dir={DIR[locale]} className="mx-auto w-full max-w-6xl px-4 pb-10 pt-5 sm:pt-10">
        <h1 style={{ fontSize: 30, fontWeight: 700, marginBottom: 10 }}>{surface.name}</h1>

        {/* 1) Kısa giriş — kategorinin kendi locale metni (meta_description; 2–3 satır,
            özgün ve dile uygun). İlk <p> kör kesilmez; uzun makale burada BASILMAZ. */}
        {surface.meta_description ? (
          <p className="mt-2 max-w-[720px] text-[15px] leading-[1.75] text-[#4B5563]">
            {surface.meta_description}
          </p>
        ) : null}

        {/* 2) Kategori keşfi — müşteri bulunduğu koleksiyonu ve komşularını
            ürünlerden ÖNCE görür (alışveriş akışı: anla → keşfet → satın al).
            EK (29 Ara 2026): telefonda (<640px) aynı bağlantılar tek satır, yana kayan düğmelerdir; kutular ilk
            ekranı doldurup ürünleri aşağı itiyordu. ≥640px görünüm AYNEN; bağlantı ve sıra değişmez. */}
        {ilgili.length > 0 && (
          <section className="mt-5 sm:mt-9" data-category-discovery>
            <h2 className="mb-4 text-[19px] font-semibold text-[#1C0838] max-sm:sr-only">{ui.categories}</h2>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:p-0 md:grid-cols-4">
              {ilgili.map((c) => (
                <Link
                  key={c.slug}
                  href={`/${locale}/${seg.category}/${c.slug}`}
                  className="shrink-0 rounded-[16px] border border-[#EDE9FE] bg-white px-4 py-3 transition duration-200 hover:-translate-y-0.5 hover:border-[#8B5CF6] hover:shadow-[0_10px_26px_rgba(124,58,237,0.10)] sm:shrink sm:py-3.5"
                >
                  <p className="truncate text-[14px] font-bold text-[#111827]">{c.name}</p>
                  <p className="mt-0.5 hidden text-[11.5px] text-[#8B5CF6] sm:block">{c.live_products} {shop.unit}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* 3) Ürün vitrini — keşiften hemen sonra satın alınabilir ürünler (bu sayfanın dilimi). */}
        <div className="mt-5 grid grid-cols-2 gap-4 sm:mt-8 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {cards.map(({ card: c, href }, idx) => (
            <ProductCard key={c.id} product={c} idx={Math.min(idx, 7)} href={href} />
          ))}
        </div>
        {/* EK (LİSTELEME MOTORU): gerçek sayfa bağlantıları (?page=N; page=1 yazılmaz); tek sayfada basılmaz. */}
        <GlobalPagination locale={locale} pagination={locationPagination(categoryBase, null, categoryPage, categoryTotalPages)} />

        {/* 4) Uzun SEO/hikâye içeriği — TAMAMI korunur; kategori keşfinin de ürün
            vitrininin de ALTINDA durur, alışveriş akışını kesmez.
            DB'deki açıklama HTML'dir (<p>, <h2>…); ürün açıklamasıyla aynı güvenli yol. */}
        {surface.description ? (
          <section className="mt-14 border-t border-[#EDE9FE] pt-10">
            <div
              className={`max-w-[720px] ${DESC_PROSE}`}
              dangerouslySetInnerHTML={{ __html: sanitizeProductHtml(surface.description) }}
            />
          </section>
        ) : null}

        {/* 5) Güven + 6) WhatsApp concierge — ana sayfayla AYNI bileşenler (13 dil). */}
        <TrustStrip locale={locale} />
        <ConciergeSection locale={locale} />
      </main>
      </V80Shell>
    );
  }

  if (parsed.kind === "product") {
    const surface = await requireProductSurface(locale, parsed.slug);
    if (!surface) {
      // EK (GSC 404 KURTARMA, 23 Eki 2026): çeviri slug'ı değişmiş ürünün eski adresi → yeni adres.
      // Yalnız eski slug'ın kelimeleri TEK bir yayındaki ürünle birebir örtüşürse (lib/global/renamedSlug.ts).
      // Rota force-dynamic → yönlendirme Location başlığıyla döner.
      const moved = await findRenamedLocaleSlug(locale, parsed.slug, async () =>
        (await fetchLocaleInventory(locale)).products.map((p) => p.slug));
      if (moved) permanentRedirect(withQuery(localeProductPath(locale, moved), searchParams as Record<string, string | string[] | undefined>));
      // EK (15 Kas 2026 canlı olayı): adres TÜRKÇE slug'la kurulmuş (/en/product/pembe-beyaz-guller) → 404 veriyordu.
      //  • Ürünün bu dilde yayında çevirisi varsa → o dilin KENDİ adresine kalıcı yönlendirme.
      //  • Çevirisi yoksa ama ürün satışta → çalışan Türkçe ürün sayfasına GEÇİCİ yönlendirme (çeviri sonradan
      //    yayınlanabilir; kalıcı yönlendirme önbelleğe yapışırdı).
      // Yalnız 404 yolunda çalışır: sağlıklı sayfalara maliyeti yoktur, gerçek bir dil slug'ını gölgeleyemez.
      if (PRODUCT_SLUG_RE.test(parsed.slug)) {
        const q = searchParams as Record<string, string | string[] | undefined>;
        const viaTr = trToLocaleSlugMap((await fetchLocaleInventory(locale).catch(() => null))?.products).get(parsed.slug);
        if (viaTr) permanentRedirect(withQuery(localeProductPath(locale, viaTr), q));
        const trProduct = await fetchProductBySlug(parsed.slug).catch(() => null);
        if (trProduct?.product?.slug) redirect(withQuery(`/urun/${trProduct.product.slug}`, q));
      }
      notFound();
    }
    const data = await fetchProductBySlug(surface.tr_slug);
    if (!data) notFound();
    const { product } = data;
    const seg = SEGMENTS[locale];

    // TR PDP ile AYNI kompozisyon: ProductDetail (galeri/fiyat/varyant/CTA/sepet
    // — UI metinleri dict'ten, ad/açıklama Faz 2 overlay'inden locale'e göre) +
    // aynı kategoriden boyut önerileri + yalnız LOCALIZED yüzeyi olan related'lar.
    const primaryCat = data.categories.find((c) => c.is_primary) ?? data.categories[0];
    // EK (TEK KATEGORİ SIRASI): TR PDP ile aynı — birincil kategorinin kendi (elle) sırası; API
    // tanımıyorsa okuma katmanı bugünkü sırayla tekrarlar (lib/api.ts).
    const relatedRows = primaryCat
      ? await fetchProducts({ category_id: primaryCat.category_id, page_size: 20, sort: CATEGORY_DEFAULT_SORT })
      : [];
    const availableRelated = relatedRows.filter((r) => r.slug !== product.slug && r.cover_image_url);
    // TEK FİYAT KURALI (lib/productPrice.ts): Türkçe ürün sayfasıyla aynı — sayfanın ilk gösterdiği (ve tahsil edilen) fiyat.
    const price = resolveUnitPrice(product, data.variants?.[0]).unitMinor;
    const currentPriceMinor = Number(price);
    // ADDITIVE (24 Eyl 2026): Product JSON-LD — TR PDP ile TEK KAYNAK (lib/productSchema.ts).
    // Ad/açıklama o dilin yüzeyinden, URL locale PDP yolu; fiyat/stok/puan sayfadakiyle AYNI (TRY).
    const rating = product as { rating_avg?: number | string | null; rating_count?: number | string | null };
    const jsonLd = buildProductJsonLd({
      name: surface.name ?? product.name,
      slug: surface.slug,
      path: localeProductPath(locale, surface.slug),
      productId: product.id,
      priceMinor: Number(price),
      currency: product.currency,
      stockQuantity: product.stock_quantity,
      images: data.images,
      shortDescription: surface.short_description ?? product.short_description,
      longDescription: surface.long_description ?? product.long_description,
      sku: product.sku,
      ratingAvg: rating.rating_avg,
      ratingCount: rating.rating_count,
      // EK (TEK GÖRSEL KAYNAĞI): şema görselleri görünür görselle aynı karardan (lib/productImageUrl.ts).
    }, { absolute: absoluteUrl, plainText: toPlainText, image: servedProductImageUrl });
    const [catalog, contact] = await Promise.all([fetchLocaleCatalog(locale), v80Contact()]);
    const localizedBySlug = new Map(catalog.products.map((cp) => [cp.tr_slug, cp]));
    // Zincir kuralı (§10): beden önerileri de locale ailesi İÇİNDE kalır —
    // yalnız o dilde yayımlanmış ürünler, locale PDP yolu ve locale adıyla.
    const sizeProducts: AutoSizeProduct[] = availableRelated
      .filter((r) => localizedBySlug.has(r.slug))
      .sort((a, b) => {
        const aP = resolveUnitPrice(a).unitMinor;
        const bP = resolveUnitPrice(b).unitMinor;
        return Math.abs(aP - currentPriceMinor) - Math.abs(bP - currentPriceMinor);
      })
      .slice(0, 3)
      .map((r) => {
        const hasSale = r.sale_price_minor != null && Number(r.sale_price_minor) > 0 && Number(r.sale_price_minor) < Number(r.price_minor);
        const lp = localizedBySlug.get(r.slug)!;
        return {
          id: r.id, slug: r.slug, name: lp.name,
          href: `/${locale}/${seg.product}/${lp.slug}`,
          price: Math.round((hasSale ? Number(r.sale_price_minor) : Number(r.price_minor)) / 100),
          priceMinor: Math.round(hasSale ? Number(r.sale_price_minor) : Number(r.price_minor)),
          image: r.cover_image_url ?? "",
        } as AutoSizeProduct;
      })
      .sort((a, b) => a.price - b.price);

    // Zincir kuralı (§10): related kartlar yalnız locale yüzeyi olan ürünlerden.
    const relatedCards = availableRelated
      .filter((r) => localizedBySlug.has(r.slug))
      .slice(0, 4)
      .map(async (r) => {
        const d = await fetchProductBySlug(r.slug);
        if (!d) return null;
        const lp = localizedBySlug.get(r.slug)!;
        return { card: detailToCard(locale, d, lp.name), href: `/${locale}/${seg.product}/${lp.slug}` };
      });
    const [relatedAll, footer] = await Promise.all([Promise.all(relatedCards), v80FooterFromCatalog(locale, catalog, contact)]);
    const related = relatedAll.filter((x): x is { card: CardProductUi; href: string } => !!x);

    return (
      <V80Shell locale={locale} header={v80HeaderFromCatalog(locale, catalog)} footer={footer}>
      <main lang={locale} dir={DIR[locale]} className="mx-auto w-full max-w-6xl px-4 py-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
        {/* BreadcrumbList SUNUCUDA üretilir (I18nProvider SSR'da daima TR; ProductDetail içinden
            locale'e bağlı üretim sunucu HTML'ine girmez). TR PDP (app/urun) bu yoldan geçmez → çift liste yok.
            "Ürünler" basamağı yok: Global'de tıklanabilir katalog hub'ı yok. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd({
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: LABELS[locale].ana, item: absoluteUrl(`/${locale}`) },
                { "@type": "ListItem", position: 2, name: surface.name ?? product.name, item: absoluteUrl(localeProductPath(locale, surface.slug)) },
              ],
            }),
          }}
        />
        <ProductDetail
          data={data}
          sizeProducts={sizeProducts}
          /* WhatsApp hazır mesajı locale PDP adresini taşısın (TR'ye düşmesin). */
          canonicalPath={`/${locale}/${seg.product}/${parsed.slug}`}
          /* EK (11 Kas 2026): görünür kırıntının ilk basamağı dilin ana sayfası (BreadcrumbList ile aynı ad/adres). */
          breadcrumbHome={{ href: `/${locale}`, label: LABELS[locale].ana }}
          presentation={{
            name: surface.name,
            short_description: surface.short_description,
            long_description: surface.long_description,
          }}
        />
        {related.length > 0 && (
          <section className="mt-12">
            <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-4">
              {related.map(({ card: c, href }, idx) => (
                <ProductCard key={c.id} product={c} idx={Math.min(idx, 7)} href={href} />
              ))}
            </div>
          </section>
        )}
      </main>
      </V80Shell>
    );
  }

  notFound();
}
