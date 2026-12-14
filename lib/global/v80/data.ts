// ============================================================================
// GLOBAL VERSION 80 — sunucu veri yükleyicisi.
//
// Tek gerçek: production motoru.
//   • Yapılandırma  → global_pages (locale, 'storefront') approved satırı
//   • SEO içeriği   → global_pages (locale, 'home') approved satırı
//   • Ürün/kategori → API /api/public/global/storefront?locale= (tek sorguda
//     çözülmüş kartlar: o dilde approved+slug ∧ active ∧ gerçek fiyat/görsel)
//     — uç henüz yayında değilse (deploy sırası) mevcut katalog uçlarıyla
//     aynı sonuca düşer (surface/catalog + core detay), sayfa asla kırılmaz.
// Cache YOK (no-store): yayından kaldırma anında yansımalı (23 Ağu #161).
// ============================================================================
import type { GlobalLocale } from "../config";
import { V80_DESTINATIONS, type V80Destination } from "./schema";
import { fetchGlobalPage, fetchLocaleCatalog, fetchGlobalPagesInventory, fetchLiveDestinations, type LocaleCatalog } from "../api";
import { globalReads } from "../readCoalesce";
import { fetchListingPage, fetchListingSettings, fetchProductBySlug, listingRowsLocalized, type ListingRow, type PublicProductDetail } from "@/lib/api";
import { getPublishedHomepage } from "@/lib/homepage";
import { buildV80Footer, type V80FooterModel, type V80Contact } from "./footer";
import { resolveSiteIdentity } from "@/lib/siteIdentity";
import { mediaUrlOrNull, mediaDerivatives } from "@/lib/media";
import { parseStorefrontConfig, activeProductRefs, mapStructureImages, type V80Config } from "./schema";
import { resolveV80, WHATSAPP_URL, type V80SourceCategory, type V80SourceProduct, type V80View } from "./view";
import { mergedTexts } from "./copy";
import { applyRealCategorySlugs, fallbackCategoryCards } from "../globalCatalog";
import { SEGMENTS } from "../config";
import { prioritizedNavCategories } from "./navPriority";
import type { V80HeaderProps } from "@/components/global/v80/V80Header";

const API_ORIGIN = process.env.NEXT_PUBLIC_API_ORIGIN ?? "https://cicekyolla-api.skyversal.xyz";

interface StorefrontBundle {
  config: unknown;
  products: V80SourceProduct[];
  auto_product_ids?: number[];
  categories: V80SourceCategory[];
  pages: string[];
  /** Şehir başına ilçe sayısı (location core) — kartta "N ilçe". */
  destinations?: { slug: string; districts: number }[];
}

async function fetchBundle(locale: GlobalLocale): Promise<StorefrontBundle | null> {
  try {
    // EK (14 Ara 2026 — KAPASİTE P0): vitrin paketi eşzamanlı tek fetch + başarılı yanıt 10 sn (lib/global/readCoalesce.ts).
    const text = await globalReads.read(`storefront:${locale}`, async () => {
      try {
        const resp = await fetch(`${API_ORIGIN}/api/public/global/storefront?locale=${locale}`, { cache: "no-store" });
        return resp.ok ? await resp.text() : null;
      } catch {
        return null;
      }
    });
    if (text === null) return null;
    const body = JSON.parse(text) as { data?: StorefrontBundle };
    const d = body.data;
    if (!d || !Array.isArray(d.products) || !Array.isArray(d.categories)) return null;
    return d;
  } catch {
    return null;
  }
}

function normalizeProduct(p: V80SourceProduct): V80SourceProduct {
  return { ...p, image: mediaUrlOrNull(p.image), derivatives: mediaDerivatives(p.derivatives ?? null) };
}
function normalizeCategory(c: V80SourceCategory): V80SourceCategory {
  return { ...c, image: mediaUrlOrNull(c.image), derivatives: mediaDerivatives(c.derivatives ?? null) };
}
/** Yapılandırma görselleri (hero/mobil hero/promo/koleksiyon/duygu/şehir/banner) ürünlerle AYNI normalizasyondan geçer (r2.dev → /r2). */
function normalizeConfig(config: V80Config | null): V80Config | null {
  return config ? { ...config, structure: mapStructureImages(config.structure, mediaUrlOrNull) } : null;
}

/** Core detay → kaynak ürün (uç yokken; mevcut CatalogSections ile aynı yol). */
function detailToSource(d: PublicProductDetail, localeSlug: string, localeName: string, categorySlugs: string[]): V80SourceProduct {
  const pr = d.product;
  const cover = d.images.find((i) => i.role === "cover") ?? d.images[0];
  return {
    id: Number(pr.id),
    tr_slug: pr.slug,
    slug: localeSlug,
    name: localeName,
    short_description: null,
    price_minor: Number(pr.price_minor),
    sale_price_minor: pr.sale_price_minor == null ? null : Number(pr.sale_price_minor),
    image: cover?.url ?? null,
    blurhash: cover?.blurhash ?? null,
    derivatives: cover?.derivatives ?? null,
    same_day_available: !!pr.same_day_available,
    delivery_model_code: (pr as { delivery_model_code?: string | null }).delivery_model_code ?? null,
    is_new: !!pr.is_new,
    is_bestseller: !!pr.is_bestseller,
    category_slugs: categorySlugs,
  };
}

/** Uç yokken: katalog (o dilde canlı slug+ad) + core detay ile aynı model. */
async function fallbackSources(locale: GlobalLocale, catalog: LocaleCatalog, config: V80Config | null, limit: number) {
  const nameBySlug = new Map(catalog.products.map((p) => [p.slug, p.name]));
  const catsOfLocaleSlug = new Map<string, string[]>();
  for (const c of catalog.categories) for (const s of c.product_slugs ?? []) catsOfLocaleSlug.set(s, [...(catsOfLocaleSlug.get(s) ?? []), c.slug]);
  const localeSlugByTr = new Map(catalog.products.map((p) => [p.tr_slug, p.slug]));

  // Manuel seçim varsa (yalnız aktif satırlar) onları; yoksa kataloğun ilk N ürününü çöz.
  const wantedTr: string[] = [];
  const structure = config?.structure;
  const active = structure ? activeProductRefs(structure) : [];
  if (structure && structure.shop.mode === "manual" && active.length) {
    for (const r of active) if (localeSlugByTr.has(r.tr_slug)) wantedTr.push(r.tr_slug);
  } else {
    for (const p of catalog.products.slice(0, limit)) wantedTr.push(p.tr_slug);
  }
  const details = await Promise.all([...new Set(wantedTr)].map(async (tr) => [tr, await fetchProductBySlug(tr)] as const));
  const byTr = new Map<string, PublicProductDetail>();
  for (const [tr, d] of details) if (d) byTr.set(tr, d);

  const products: V80SourceProduct[] = [];
  for (const tr of wantedTr) {
    const d = byTr.get(tr);
    const ls = localeSlugByTr.get(tr);
    if (!d || !ls) continue;
    products.push(detailToSource(d, ls, nameBySlug.get(ls) ?? d.product.name, catsOfLocaleSlug.get(ls) ?? []));
  }
  // Kategori kartı görseli yalnız kategorinin kendi kapağı (ürün fotoğrafı kapak yapılmaz).
  const categories: V80SourceCategory[] = fallbackCategoryCards(catalog.categories).map((c) => ({
    slug: c.slug, name: c.name, live_products: c.count, min_price_minor: null, image: mediaUrlOrNull(c.image), blurhash: null, derivatives: null,
  }));
  return { products: products.slice(0, structure?.shop.mode === "manual" ? undefined : limit), categories };
}

/** Listeleme ucu satırı (locale) → vitrin kaynak ürünü (paket satırı varsa o kazanır: kategori bağı korunur). */
function listingRowToV80Source(r: ListingRow & { locale_name: string; locale_slug: string }): V80SourceProduct {
  return {
    id: Number(r.id), tr_slug: r.slug, slug: r.locale_slug, name: r.locale_name, short_description: r.locale_description ?? null,
    price_minor: Number(r.price_minor), sale_price_minor: r.sale_price_minor == null ? null : Number(r.sale_price_minor),
    image: r.cover_image_url, blurhash: r.cover_blurhash ?? null, derivatives: r.cover_derivatives ?? null,
    same_day_available: !!r.same_day_available, delivery_model_code: r.delivery_model_code ?? null,
    is_new: !!r.is_new, is_bestseller: !!r.is_bestseller, category_slugs: [],
  };
}

/** Otomatik havuz (shop.mode auto): listeleme ucu → null ise bugünkü yol. */
async function autoPoolFromListing(locale: GlobalLocale, config: V80Config | null, bundleProducts: V80SourceProduct[]): Promise<V80SourceProduct[] | null> {
  const settings = await fetchListingSettings({ noStore: true });
  const limit = Math.max(1, Math.min(200, Math.trunc(config?.structure.shop.limit ?? 12) || 12));
  const pinned_ids = config ? activeProductRefs(config.structure).map((r) => r.id) : [];
  const listing = await fetchListingPage({ source: { kind: "catalog" }, locale, page: 1, per_page: limit, in_stock: settings.in_stock, sort: settings.sort, pinned_ids }, { noStore: true });
  const rows = listing?.items ?? [];
  if (!listing || !listingRowsLocalized(rows)) return null;
  const byId = new Map(bundleProducts.map((p) => [p.id, p] as const));
  return rows.map((r) => byId.get(Number(r.id)) ?? listingRowToV80Source(r));
}

export async function loadV80(locale: GlobalLocale): Promise<V80View> {
  const [home, catalog, bundle] = await Promise.all([
    fetchGlobalPage(locale, "home"),
    fetchLocaleCatalog(locale),
    fetchBundle(locale),
  ]);

  let config: V80Config | null = null;
  let products: V80SourceProduct[];
  let categories: V80SourceCategory[];
  let livePages: Set<string>;

  if (bundle) {
    config = normalizeConfig(parseStorefrontConfig(bundle.config));
    products = bundle.products.map(normalizeProduct);
    categories = bundle.categories.map(normalizeCategory);
    livePages = new Set(bundle.pages ?? []);
    // Manuel seçim: yalnız referans verilen AKTİF ürünler, sırayla (resolveV80 sırayı korur).
    // Aktif satır kalmadıysa boş seçimle aynı yol (otomatik havuz sırası).
    if (config && config.structure.shop.mode === "manual" && activeProductRefs(config.structure).length) {
      const wanted = new Set(activeProductRefs(config.structure).map((r) => r.id));
      const picked = products.filter((p) => wanted.has(p.id));
      products = picked;
      // Öne çıkanların çip/sekme filtresi GERÇEK Product Center kategori bağına geçer (kategori
      // kartı sayı/görselleri API'de zaten Global katalog ∩ gerçek bağdır). API alanı yoksa değişmez.
      products = applyRealCategorySlugs(picked) ?? picked;
    } else {
      // EK (ADMİN TEK MERKEZ — sözleşme v2 §7): otomatik havuz listeleme ucundan (source=catalog, locale, in_stock AYARDAN,
      // pinned_ids = aktif referanslar → önce, tekrar yok; per_page = vitrin limiti). Uç locale'i tanımıyorsa (satırda
      // locale_name yok) bugünkü auto_product_ids sırası AYNEN (fail-open). Okumalar no-store.
      const listed = await autoPoolFromListing(locale, config, products);
      if (listed) {
        products = listed;
      } else {
        const autoIds = bundle.auto_product_ids;
        if (autoIds?.length) {
          const order = new Map(autoIds.map((id, i) => [id, i]));
          products = products.filter((p) => order.has(p.id)).sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
        }
      }
    }
  } else {
    const [row, inventory] = await Promise.all([fetchGlobalPage(locale, "storefront"), fetchGlobalPagesInventory(locale)]);
    config = row?.content_html ? normalizeConfig(parseStorefrontConfig(row.content_html)) : null;
    const limit = config?.structure.shop.limit ?? 12;
    const fb = await fallbackSources(locale, catalog, config, limit);
    products = fb.products;
    categories = fb.categories;
    livePages = new Set((inventory ?? []).map((r) => r.page_key));
  }

  // İlçe sayıları yalnız API paketinden (location core); uç yoksa kartta sayı basılmaz
  // (10 MB'lık SEO envanteri ana sayfa için ÇEKİLMEZ).
  const districtCounts: Partial<Record<V80Destination, number>> = {};
  for (const d of bundle?.destinations ?? []) {
    if ((V80_DESTINATIONS as readonly string[]).includes(d.slug) && d.districts > 0) districtCounts[d.slug as V80Destination] = d.districts;
  }

  return resolveV80({ locale, config, home, products, categories, livePages, districtCounts });
}

// ── GLOBAL VERSION 80 alt bilgi (locale-aware footer) ───────────────────────
const DEFAULT_PHONE = "0507 441 34 74";
const DEFAULT_EMAIL = "info@cicekyolla.com.tr";
const strOr = (v: unknown, d: string) => (typeof v === "string" && v.trim() ? v.trim() : d);

/** TR footer ile AYNI iletişim kaynağı: yayımlı ana sayfa hero yapılandırması
    (contact_phone/contact_email; aynı varsayılanlar). getPublishedHomepage Next
    data cache'lidir (60 sn) → layout'un çağrısıyla aynı istek, ek yük yok. */
export async function v80Contact(): Promise<V80Contact> {
  try {
    const hp = await getPublishedHomepage();
    const c = hp?.sections.find((s) => s.type === "hero")?.config;
    // Release 1 (Global Foundation): adres ve saat de AYNI kimlik kaynağından (resolveSiteIdentity →
    // TR footer/iletişim/şema ile birebir). Yeni kaynak YOK; Admin boşsa GBP yedeği.
    const id = resolveSiteIdentity(c);
    return {
      phone: strOr(c?.contact_phone, DEFAULT_PHONE),
      email: strOr(c?.contact_email, DEFAULT_EMAIL),
      addressLine: id.addressLine,
      hours: { opens: id.hours.opens, closes: id.hours.closes },
    };
  } catch {
    const id = resolveSiteIdentity(null);
    return { phone: DEFAULT_PHONE, email: DEFAULT_EMAIL, addressLine: id.addressLine, hours: { opens: id.hours.opens, closes: id.hours.closes } };
  }
}

/** EK (11 Kas 2026 — 13 DİL İÇ BAĞLANTI): alt bilgide gösterilecek İstanbul hizmet hub'ları (otel/hastane).
    Yalnız o dilin yayın envanterinde (approved) bulunan anahtar basılır; adres url_slug || page_key (sayfanın
    kendi canonical'ı). Envanter 5 dk süreç belleğinde tutulur (sayfa başına ek istek yok); uç hatasında son
    bilinen değer, o da yoksa bağ basılmaz (fail-closed, ölü bağ yok). */
const FOOTER_INTENT_KEYS = ["hotel-delivery", "hospital-delivery"] as const;
const intentMemo = new Map<GlobalLocale, { at: number; v: { key: string; slug: string }[] }>();
export async function v80FooterIntentPages(locale: GlobalLocale): Promise<{ key: string; slug: string }[]> {
  const m = intentMemo.get(locale);
  if (m && Date.now() - m.at < 5 * 60_000) return m.v;
  const inv = await fetchGlobalPagesInventory(locale).catch(() => null);
  if (!inv) return m?.v ?? [];
  const v = FOOTER_INTENT_KEYS.flatMap((k) => {
    const row = inv.find((r) => r.page_key === k);
    return row ? [{ key: k, slug: (row.url_slug || row.page_key).trim() }] : [];
  });
  intentMemo.set(locale, { at: Date.now(), v });
  return v;
}

/** Ana sayfa: görünüm modelinden (o dilde canlı kategoriler, yayımlı şehirler, metin geçersiz kılmaları). */
export function v80FooterFromView(view: V80View, contact: V80Contact, intentPages: { key: string; slug: string }[] = []): V80FooterModel {
  return buildV80Footer({
    locale: view.locale,
    texts: view.texts,
    // EK (11 Kas 2026): mağaza sütunu menüyle AYNI öncelik (yönetici sırası varsa o).
    categories: view.navCategories,
    allHref: view.shop.allHref,
    liveDestinations: view.liveDestinations,
    contact,
    whatsapp: WHATSAPP_URL,
    isHome: true,
    hasFaq: view.content.faq.length > 0,
    intentPages,
  });
}

/** Diğer locale sayfaları: katalog (o dilde canlı kategoriler) + yayımlı şehirler (tek küçük
    istek; uç henüz yoksa yalnız bilinen şehir basılır — sahte bağlantı yok). */
export async function v80FooterFromCatalog(
  locale: GlobalLocale, catalog: LocaleCatalog, contact: V80Contact, knownLive: readonly string[] = []
): Promise<V80FooterModel> {
  const seg = SEGMENTS[locale];
  const [live, intentPages] = await Promise.all([fetchLiveDestinations(locale), v80FooterIntentPages(locale)]);
  const liveDestinations = new Set<string>(knownLive);
  for (const d of live ?? []) if (d.live) liveDestinations.add(d.slug);
  const cats = catalog.categories
    .filter((c) => (c.live_products ?? 0) > 0)
    .sort((a, b) => (b.live_products ?? 0) - (a.live_products ?? 0) || a.name.localeCompare(b.name))
    .map((c) => ({ name: c.name, href: `/${locale}/${seg.category}/${c.slug}` }));
  // EK (11 Kas 2026): mağaza sütunu öncelik listesiyle; "tümü" bağı bugünkü gibi en kalabalık kategori.
  const shopCats = navFromCatalog(locale, catalog).map((n) => ({ name: n.label, href: n.href }));
  return buildV80Footer({
    locale,
    texts: mergedTexts(locale, null),
    categories: shopCats,
    allHref: cats[0]?.href ?? null,
    liveDestinations: [...liveDestinations],
    contact,
    whatsapp: WHATSAPP_URL,
    isHome: false,
    intentPages,
  });
}

/** EK (11 Kas 2026): katalogdan menü — eskiden ALFABETİK ilk 6 (Artificial Decoration, Birthday Cakes…); artık
    navPriority.ts önceliği (kategori kimliği 13 dilde ortak). Yalnız o dilde canlı kategoriler. */
export function navFromCatalog(locale: GlobalLocale, catalog: LocaleCatalog): { key: string; label: string; href: string }[] {
  const seg = SEGMENTS[locale];
  return prioritizedNavCategories(catalog.categories.map((c) => ({ slug: c.slug, name: c.name, live: c.live_products ?? 0, id: c.id ?? null })))
    .map((c) => ({ key: c.slug, label: c.name, href: `/${locale}/${seg.category}/${c.slug}` }));
}

/** Ana sayfa dışındaki locale sayfaları için Version 80 başlığı (o dilde canlı kategoriler + varsayılan metinler). */
export function v80HeaderFromCatalog(locale: GlobalLocale, catalog: LocaleCatalog): V80HeaderProps {
  const seg = SEGMENTS[locale];
  const texts = mergedTexts(locale, null);
  const nav = navFromCatalog(locale, catalog);
  return {
    locale,
    nav,
    t: texts,
    whatsapp: WHATSAPP_URL,
    localeSlugByTr: Object.fromEntries(catalog.products.map((p) => [p.tr_slug, p.slug])),
  };
}
