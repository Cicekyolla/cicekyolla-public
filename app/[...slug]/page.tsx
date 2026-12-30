import type { Metadata } from "next";
import { Price } from "@/components/Price";
import { escapeJsonLdText } from "@/lib/jsonLdSafe";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import Link from "next/link";
import { Check, Clock3, MapPin, MessageCircle, ShieldCheck, Sparkles, Truck } from "lucide-react";
import { fetchCityDistricts, fetchDeliveryZones, fetchDistrictNeighborhoods, fetchListingCardsByIds, fetchListingPage, fetchListingSettings, fetchLocationProducts, fetchProducts, fetchRedirectMap, fetchSeoPage, fetchSeoPageChecked, fetchProductCardById, formatMinorTRY, toCardProduct, type BodyBlock, type CardProduct, type CityDistrictSummary, type DistrictNeighborhoods, type LocationProductsPage, type SeoPublicPage } from "@/lib/api";
import { ShowcaseGrid } from "@/components/location/ShowcaseGrid";
import { descriptionWithPage, isSafeInternalPath, parseShowcasePath, titleWithPage } from "@/lib/showcasePagination";
import { getLocationBlock, getShowcaseBlock, hierarchicalPathOf } from "@/lib/showcaseBlocks";
// EK (GENEL LİSTELEME MOTORU — sözleşme scratchpad/listing/CONTRACT.md): saf kararlar lib/listingEngine.ts.
import { isLocationPageType, listingPageState, listingQueryFor, mergePinnedFirst, pageSlice, resolveShowcaseConfig, resolvedPageSize, resolvedTotalPages, resolvedTotalPagesFrom, type ResolvedShowcase } from "@/lib/listingEngine";
import { introWrapperClass, skipAutoLinkInjection } from "@/lib/operatorLinks";
import { NeighborhoodCards } from "@/components/location/NeighborhoodCards";
import { NightOrderStrip } from "@/components/home/NightOrderStrip";
import { CrossLinkBlock } from "@/components/location/CrossLinkBlock";
import { LocationProducts } from "@/components/location/LocationProducts";
import { KOMSU_ILCELER } from "@/lib/istanbulKomsuIlceler";
import { yonelme } from "@/lib/turkish";
import { cargoDistrictFaq, cargoFaqJsonLd, isCargoFaqPilot } from "@/lib/cargoDistrictFaq";
import { cleanLocationName, neighborhoodTitle } from "@/lib/locationName";
import { isClosedLocationPath } from "@/lib/neighborhoodNoindex";
import type { LocationDeliveryContext } from "@/lib/locationDeliveryTag";
import { managedTitle, managedDescription, managedH1 } from "@/lib/managedSeoContent";
import { resolveCategoryPage } from "@/lib/categoryPage";
import { coreNeighborhoodDecision, istanbulLocationDecision, type StaticLocationDecision } from "@/lib/staticLocationGuard";
import { getTagPage } from "@/lib/tagPage";
import { TagLanding } from "@/components/location/TagLanding";
import { absoluteUrl, indexRobots } from "@/lib/site-config";
import { locationBreadcrumbJsonLd } from "@/lib/locationBreadcrumb";
import { istanbulDistrictJsonLd, resolveSiteIdentity } from "@/lib/siteIdentity";
import { getPublishedHomepage } from "@/lib/homepage";
import { getLinkData } from "@/lib/linkData";
import { locationHreflangFamily, trLocationKeyCandidate, trLocationKeyOf } from "@/lib/global/hreflangFamily";
import { withMovedHtmlHrefs } from "@/lib/internalHref";
import { fetchLocationLocaleVersions, fetchTrLocationPathCached } from "@/lib/hreflangSources";
import { injectLinksIntoHtml } from "@/lib/linkInjector";
import { cargoBlockText, cargoNeighborhoodCopy } from "@/lib/cargoBlockText";
import { DeliveryFactsNote } from "@/components/DeliveryFactsNote";
import { ILCE_ADI } from "@/lib/istanbulYakaKurali";

const DELIVERY_CITIES = new Set(["istanbul", "ankara", "izmir", "bursa"]);
const DELIVERY_DATA: Record<string, { label: string; districts: Record<string, { label: string; time: string; cutoff: string; neighborhoods: string[]; description: string }> }> = {
  istanbul: {
    label: "İstanbul",
    districts: {
      kadikoy: { label: "Kadıköy", time: "2–3 saat", cutoff: "14:00", neighborhoods: ["Moda", "Fenerbahçe", "Göztepe", "Bostancı", "Suadiye", "Erenköy", "Caferağa", "Koşuyolu", "Caddebostan", "Feneryolu", "Acıbadem", "Sahrayıcedit"], description: "Kadıköy'ün her köşesine taptaze, premium çiçeklerle sevdiklerinizi mutlu edin." },
      besiktas: { label: "Beşiktaş", time: "2–3 saat", cutoff: "14:00", neighborhoods: ["Levent", "Etiler", "Bebek", "Ortaköy", "Arnavutköy", "Akat", "Ulus", "Gayrettepe"], description: "Beşiktaş ve çevresine zarif buketler, orkide ve özel tasarım çiçekleri aynı gün ulaştırın." },
      sisli: { label: "Şişli", time: "2–3 saat", cutoff: "14:00", neighborhoods: ["Teşvikiye", "Nişantaşı", "Mecidiyeköy", "Bomonti", "Fulya", "Esentepe", "Harbiye"], description: "Şişli bölgesinde iş, ev ve özel gün adreslerine premium çiçek teslimatı planlayın." },
      uskudar: { label: "Üsküdar", time: "3–4 saat", cutoff: "14:00", neighborhoods: ["Kuzguncuk", "Altunizade", "Acıbadem", "Çengelköy", "Beylerbeyi", "Kısıklı"], description: "Üsküdar'ın seçili mahallelerine taze çiçek ve saksı aranjmanlarını güvenle gönderin." },
    },
  },
  ankara: {
    label: "Ankara",
    districts: {
      cankaya: { label: "Çankaya", time: "2–3 saat", cutoff: "12:00", neighborhoods: ["Kızılay", "Bahçelievler", "Çukurambar", "Ayrancı", "Gaziosmanpaşa", "Oran"], description: "Çankaya'da ofis, ev ve özel kutlama adreslerine premium çiçek seçeneklerini ulaştırın." },
      kecioren: { label: "Keçiören", time: "3–4 saat", cutoff: "12:00", neighborhoods: ["Etlik", "Kalaba", "Ovacık", "Şenlik", "Aktepe", "Ufuktepe"], description: "Keçiören bölgesine orkide ve saksı çiçeklerini kargoyla gönderin." },
    },
  },
  izmir: {
    label: "İzmir",
    districts: {
      konak: { label: "Konak", time: "2–3 saat", cutoff: "12:00", neighborhoods: ["Alsancak", "Göztepe", "Güzelyalı", "Kültür"], description: "Konak ve çevresine orkide ve saksı çiçeklerini kargoyla gönderin." },
      karsiyaka: { label: "Karşıyaka", time: "3–4 saat", cutoff: "12:00", neighborhoods: ["Bostanlı", "Mavişehir", "Alaybey", "Nergiz", "Atakent", "Bahriye Üçok"], description: "Karşıyaka'nın sevilen mahallelerine premium çiçek seçeneklerini güvenle gönderin." },
    },
  },
  bursa: {
    label: "Bursa",
    districts: {
      nilufer: { label: "Nilüfer", time: "3–4 saat", cutoff: "12:00", neighborhoods: ["Özlüce", "Görükle", "Ertuğrul", "Balat", "Beşevler", "İhsaniye"], description: "Nilüfer bölgesine özel günler için orkide ve saksı çiçeklerini kargoyla gönderin." },
    },
  },
};

function prettySlug(value: string): string {
  const clean = value.replace(/-mah$/, "");
  const names: Record<string, string> = { istanbul: "İstanbul", ankara: "Ankara", izmir: "İzmir", bursa: "Bursa" };
  return names[clean] || clean.split("-").map((w) => w.charAt(0).toLocaleUpperCase("tr-TR") + w.slice(1)).join(" ");
}
function slugifyTR(value: string): string {
  return value.toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
function deliveryParts(path: string): string[] | null {
  const parts = path.split("/").filter(Boolean);
  return parts.length >= 1 && parts.length <= 3 && DELIVERY_CITIES.has(parts[0]) ? parts : null;
}
function getDeliveryInfo(parts: string[]) {
  const city = DELIVERY_DATA[parts[0]];
  const district = parts[1] ? city?.districts[parts[1]] : undefined;
  return { city, district };
}
function locationLabel(page: SeoPublicPage, fallback: string): string {
  const fromHeading = page.h1
    ?.replace(/\s+Mahallesi.*$/i, "")
    .replace(/\s+Çiçekçi.*$/i, "")
    .replace(/\s+Çiçek Siparişi.*$/i, "")
    .replace(/\s+Çiçek Gönder.*$/i, "")
    .trim();
  return fromHeading || fallback;
}
/** EK (Türkçe yer adı): H1'i olmayan mahalle/köy sayfasında ad slug'dan ("Bardakli Koyu") değil location core'dan
 *  ("Bardaklı Köyü") gelir; ilçe adı da oradan. Yalnız 3 parçalı yolda ve operatör H1'i yokken okunur (önbellekli,
 *  aynı uç kartlar için zaten çağrılıyor); il/ilçe adı da buradan (slug yedeğinin önünde). Bulunamaz / API düşerse null → bugünkü slug davranışı birebir. */
async function coreNeighborhoodNames(page: SeoPublicPage, parts: string[]): Promise<{ neighborhood: string; district: string; city: string } | null> {
  if (parts.length !== 3 || page.h1) return null;
  const core = await fetchDistrictNeighborhoods(parts[0], parts[1]).catch(() => null);
  const hood = core?.neighborhoods.find((n) => n.slug === parts[2]);  return hood && core ? { neighborhood: cleanLocationName(hood.name), district: core.district.name, city: core.city.name } : null;
}

/** İstanbul lokasyonunda teslimat sözü motor kararına göre: "same_day" (bugünkü) | "cargo" (out) | "neutral" (far/mixed/unknown). */
type TrDeliveryMode = "same_day" | "cargo" | "neutral";
function trDeliveryMode(reach: string | null | undefined): TrDeliveryMode {
  if (reach === "out") return "cargo";
  if (reach === "far" || reach === "mixed" || reach === "unknown") return "neutral";
  return "same_day";
}
function locationSeoDescription(parts: string[], cityName: string, districtName: string, neighborhood: string, mode: TrDeliveryMode = "same_day"): string {
  const isIstanbul = parts[0] === "istanbul";
  const location = neighborhood
    ? `${cityName} ${districtName} ${neighborhood} Mahallesi`
    : districtName
      ? `${cityName} ${districtName}`
      : cityName;
  if (!isIstanbul || mode === "cargo") return `${location} çiçek siparişi: çiçekçi atölyemizden orkide, saksı bitkisi, sukulent ve yapay çiçekler ücretsiz kargoyla 1–3 iş gününde teslim edilir.`;
  // 108 / TESLİMAT GERÇEĞİ: motor "adrese göre" diyorsa (far/mixed/unknown) statik aynı gün sözü yazılmaz.
  if (mode === "neutral") return `${location} bölgesine taze çiçekler, premium buketler ve özel tasarım aranjmanlar; teslimat seçenekleri adresinize göre ödeme adımında gösterilir.`;
  return `${location} bölgesine taze çiçekler, premium buketler ve özel tasarım aranjmanlarla aynı gün hızlı teslimat.`;
}

/** Kargoya uygun katalogda buket/kesme çiçek yok (orkide, saksı bitkisi, sukulent, yapay çiçek) → İstanbul dışında taze çiçek sözü yazılmaz. */
function deliveryIntro(place: string, isIstanbul: boolean): string {
  return isIstanbul
    ? `${place} için özenle hazırlanan taze çiçekler ve premium aranjmanlar.`
    : `${place} için kargoyla gönderilebilen orkideler, saksı bitkileri ve yapay çiçekler.`;
}

function syntheticDeliveryPage(path: string, parts: string[]): SeoPublicPage {
  const { city, district } = getDeliveryInfo(parts);
  const cityName = city?.label || prettySlug(parts[0]);
  const districtName = parts[1] ? district?.label || prettySlug(parts[1]) : "";
  const neighborhood = parts[2] ? prettySlug(parts[2]) : "";
  const place = [neighborhood, districtName, cityName].filter(Boolean).join(", ");
  const titlePlace = neighborhood || districtName || cityName;
  return {
    url_path: path,
    page_type: "delivery_info",
    lang: "tr",
    // SEO: bu üretici DOĞRULAMA YAPMAZ — deliveryParts() yalnız parts[0]'ın 4 sabit
    // ilden biri olmasına bakar, ilçe/mahalle adını hiç kontrol etmez. Yani
    // /istanbul/<uydurma>/<uydurma> gibi SONSUZ bir URL uzayının tamamı 200 dönüyordu.
    // noindex, o uzayın indexlenmesini durdurur. Gerçek yayınlanmış sayfalar
    // etkilenmez: resolvePage() önce fetchSeoPage()'i dener, buraya yalnız admin'de
    // karşılığı OLMAYAN yollar düşer. Dinamik üretici (admin Delivery Motor'dan
    // çözülen syntheticDynamicDeliveryPage) BİLEREK "index" kalıyor — orada il/ilçe
    // varlığı zones verisiyle doğrulanıyor.
    index_state: "noindex",
    canonical_url: path,
    // SEO: "çiçekçi" + "çiçek siparişi" arama kalıpları — il/ilçe/mahalle aynı mantık.
    // MARKA EKLENMEZ: app/layout.tsx metadata şablonu zaten "%s | ÇiçekYolla"
    // uyguluyor (bkz. syntheticCategoryPage yorum satırı, aynı kök neden).
    title_tag: `${titlePlace} Çiçekçi — ${titlePlace} Çiçek Siparişi`,
    meta_description: locationSeoDescription(parts, cityName, districtName, neighborhood),
    h1: `${titlePlace} Çiçekçi — Çiçek Siparişi`,
    intro_html: `<p>${district?.description || deliveryIntro(place, parts[0] === "istanbul")}</p>`,
    body_blocks: [],
    faq: [],
    schema_jsonld: {},
    // EK (LİSTELEME MOTORU): kayıtsız (sentetik) sayfa — otomatik /sayfa/N serisi açılmaz (taban yayında değil).
    synthetic: true,
  };
}

// ── Dinamik teslimat landing'i (ADDITIVE) ────────────────────────────────────
// Hardcoded DELIVERY_CITIES dışındaki il/ilçe linkleri admin Delivery Motor
// bölgelerinden (GET /api/public/delivery/zones) çözülür. Böylece adminden
// eklenen her bölgenin /{il}/{ilçe} linki 404 olmadan çalışır. İstanbul dışı
// iller varsayılan 1–3 iş günü kargo olarak sunulur (same_day admin verisi).
type DynDelivery = { parts: string[]; cityName: string; districtName: string; sameDay: boolean };

function fallbackLocationParts(page: SeoPublicPage, path: string): DynDelivery | null {
  const type = page.page_type.toLowerCase();
  const locationType = ["city", "district", "neighborhood", "delivery_info"]
    .some((prefix) => type === prefix || type.startsWith(`${prefix}_`));
  const parts = path.split("/").filter(Boolean);
  if (!locationType || parts.length < 1 || parts.length > 3 || path.startsWith("/kategori/")) return null;
  const pageLabel = locationLabel(page, prettySlug(parts.at(-1) || parts[0]));
  return {
    parts,
    cityName: parts.length === 1 ? pageLabel : prettySlug(parts[0]),
    districtName: parts[1] ? (parts.length === 2 ? pageLabel : prettySlug(parts[1])) : "",
    sameDay: parts[0] === "istanbul",
  };
}

/** Maltepe ailesi: HİYERARŞİK OLMAYAN adreste yaşayan ilçe/mahalle sayfasının (ör. /maltepe-cicek-siparisi, /maltepe/aydinevler-cicek-siparisi)
 *  lokasyonu body_blocks'taki "location" bloğundan gelir (il/ilçe[/mahalle] slug'ları). Blok yoksa/geçersizse ya da adres zaten hiyerarşikse null
 *  → bugünkü akış birebir. Adlar Delivery Motor bölgelerinden (önbellekli); bulunamazsa H1/slug'dan. */
async function locationBlockParts(page: SeoPublicPage, path: string): Promise<DynDelivery | null> {
  const t = page.page_type;
  if (t !== "category_location" && t !== "district" && t !== "neighborhood") return null;
  const loc = getLocationBlock(page);
  if (!loc) return null;
  if (path === hierarchicalPathOf(loc)) return null; // hiyerarşik adres: mevcut akış
  const zones = await fetchDeliveryZones().catch(() => [] as Awaited<ReturnType<typeof fetchDeliveryZones>>);
  const zc = zones.find((c) => c.city_slug === loc.city);
  const zd = zc?.districts.find((d) => d.slug === loc.district);
  // Slug diyakritik taşımaz: ilçe adı bölgelerden, yoksa (ilçe/pillar sayfası) H1'den ("Kadıköy Çiçek Siparişi" → "Kadıköy"), yoksa slug'dan.
  const districtName = zd?.name || (loc.neighborhood ? prettySlug(loc.district) : locationLabel(page, prettySlug(loc.district)));
  return {
    parts: loc.neighborhood ? [loc.city, loc.district, loc.neighborhood] : [loc.city, loc.district],
    cityName: zc?.city || prettySlug(loc.city),
    districtName,
    sameDay: loc.city === "istanbul",
  };
}

type ShowcaseView = { items: CardProduct[]; total: number; totalPages: number };
type Resolved =
  | { kind: "ok"; path: string; pageNumber: number; page: SeoPublicPage; showcase: ShowcaseView | null }
  | { kind: "redirect"; to: string }
  | { kind: "notfound" };

/** Vitrin ürün kartları (ürün başına GET /api/products/:id — bugünkü yol): yalnız GÖSTERİLEN sayfanın ürünleri; çözülemeyen ürün atlanır, sıra korunur. */
async function loadShowcaseCards(ids: number[]): Promise<CardProduct[]> {
  const rows = await Promise.all(ids.map((id) => fetchProductCardById(id).catch(() => null)));
  return rows.filter((r): r is NonNullable<typeof r> => r != null).map(toCardProduct);
}

// ── EK (GENEL LİSTELEME MOTORU — sözleşme scratchpad/listing/CONTRACT.md + CONTRACT_V2.md) ───────
// Sayfanın vitrin yapılandırması = showcase bloğu (manual / auto+pinned / override) + global ayar (fail-open
// DEFAULTS) + sayfa bağlamı. Blok yoksa ve ayar `auto` ise: yayınlı il / ilçe / mahalle (lokasyon) sayfaları
// OTOMATİK seri alır (il: city-only kaynak — v2); özel gün sayfası YALNIZ sayfaya bağlı kategori (category_id)
// varsa occasion serisi alır, kategorisizse ÜRÜNSÜZ kalır (katalog gösterilmez; lib/listingEngine.ts deriveSource).
// Sentetik (kayıtsız) sayfada otomatik seri AÇILMAZ: taban yol yayında değil → /sayfa/N 404 olur, sayfa 1'de
// kırık link doğardı. Vitrin / seri yoksa ya da uç yanıt vermezse null → bugünkü akış (LocationProducts →
// fetchProducts → boş) BİREBİR (il sayfasında da: uç city-only'yi tanımıyorsa bugünkü 30/100'lük vitrin).
/** Hiyerarşik yol (/il[/ilçe[/mahalle]]) → lokasyon tipli sayfada kaynak bağlamı; il sayfası (tek parça) city-only. */
function locationFromPath(page: SeoPublicPage, path: string): { city: string; district?: string; neighborhood?: string } | null {
  if (!isLocationPageType(page.page_type)) return null;
  const parts = path.split("/").filter(Boolean);
  if (parts.length < 1 || parts.length > 3) return null;
  if (parts.length === 1) return { city: parts[0] };
  return parts[2] ? { city: parts[0], district: parts[1], neighborhood: parts[2] } : { city: parts[0], district: parts[1] };
}

/** Blok yokken otomatik seri açılabilen sayfa tipleri: yayınlı lokasyon (il/ilçe/mahalle) ve özel gün (bağlı kategori varsa). */
function autoSeriesPageType(pageType: string | null | undefined): boolean {
  return isLocationPageType(pageType) || (pageType ?? "").toLowerCase() === "special_day";
}

async function showcaseConfigFor(page: SeoPublicPage, path: string, strict = false): Promise<ResolvedShowcase | null> {
  const block = getShowcaseBlock(page);
  // Blok yoksa otomatik seri YALNIZ yayınlı lokasyon / özel gün sayfasında; diğer sayfalar blok olmadan
  // bugünkü gibi ürün göstermez (ayar okuması da yapılmaz — gereksiz istek yok).
  if (!block && (page.synthetic === true || !autoSeriesPageType(page.page_type))) return null;
  const settings = await fetchListingSettings(strict ? { strict } : undefined);
  const categoryId = Number((page as { category_id?: unknown }).category_id);
  return resolveShowcaseConfig(block, settings, {
    pageType: page.page_type,
    path,
    location: getLocationBlock(page) ?? locationFromPath(page, path),
    categoryId: Number.isInteger(categoryId) && categoryId > 0 ? categoryId : null,
  });
}

/**
 * Vitrin görünümü (N. sayfa):
 *   • manual → kartlar TOPLU (source=ids); uç yoksa bugünkü per-id yol. Toplam sayfa, uç varken
 *     ÇÖZÜLEN kart sayısından (sözleşme §4 fail-safe: pasif/stoksuz kimlikler boş son sayfa üretmez).
 *   • auto → listeleme ucu (v2: pinned_ids / paginate / max none / city-only); uç yok / hata → null → çağıran
 *     bugünkü fallback zincirine düşer. Sayfalama kapalıysa (pagination_enabled=false) tek sayfa.
 *   • Sorgu ve sayfa hesabı TEK yerde (lib/listingEngine.ts listingQueryFor / resolvedTotalPages*).
 */
/** EK (27 Eki 2026): İstanbul uzak/sınır ilçe vitrininin liste alt fiyatı (kuruş) — motor kararı (konum listesi meta, önbellekli).
 *  İstanbul ilçe/mahalle sayfası değilse ya da okunamazsa null → vitrin bugünkü gibi. */
async function showcaseFloorFor(page: SeoPublicPage, path: string): Promise<number | null> {
  // İstanbul'un yeni adresleri (/sile-cicek-siparisi, /sile/{mahalle}-cicek-siparisi) ili yolda taşımaz →
  // konum önce "location" bloğundan (vitrin yapılandırmasıyla aynı kaynak), yoksa yoldan.
  const loc = getLocationBlock(page) ?? locationFromPath(page, path);
  if (!loc || loc.city !== "istanbul" || !loc.district) return null;
  const data = await fetchLocationProducts(loc.city, loc.district, { neighborhood: loc.neighborhood, page_size: 30 }).catch(() => null);
  return data?.meta?.listing_min_price_minor ?? null;
}

async function loadListingView(cfg: ResolvedShowcase, pageNumber: number, floorMinor: number | null = null, strict = false): Promise<ShowcaseView | null> {
  const readOpts = strict ? { strict } : undefined;
  const pageSize = resolvedPageSize(cfg);
  const { offset, limit } = cfg.paginationEnabled ? pageSlice(pageNumber, pageSize) : { offset: 0, limit: pageSize };
  if (cfg.mode === "manual") {
    const cards = await fetchListingCardsByIds(cfg.items, readOpts);
    if (cards === null) {
      // FAIL-OPEN (ids ucu yok): ürün başına yol; toplam sayfa aktif kimlik sayısından (bugünkü kural).
      const items = await loadShowcaseCards(cfg.items.slice(offset, offset + limit));
      return { items, total: cfg.items.length, totalPages: resolvedTotalPages(cfg, cfg.items.length) };
    }
    // EK: alt fiyatlı ilçede elle seçilmiş vitrinden de eşik altı ürün düşer.
    const kept = floorMinor != null ? cards.filter((c) => Number(c.sale_price_minor ?? c.price_minor) >= floorMinor) : cards;
    return { items: kept.slice(offset, offset + limit).map(toCardProduct), total: kept.length, totalPages: resolvedTotalPages(cfg, kept.length) };
  }
  const listing = await fetchListingPage(listingQueryFor(cfg, pageNumber, floorMinor != null ? { minPriceMinor: floorMinor } : {}), readOpts);
  if (!listing) return null; // FAIL-OPEN: uç yok / 404 / 5xx / zaman aşımı → bugünkü yol (LocationProducts / fetchProducts / per-id)
  // Uç pinned_ids'i tanımıyorsa (eski uç) öne çıkarılanlar 1. sayfada burada öne alınır (tekrar yok); tanıyorsa aynı sonuç.
  const rows = pageNumber === 1 && cfg.pinnedIds.length ? mergePinnedFirst(cfg.pinnedIds, listing.items) : listing.items;
  return {
    items: rows.map(toCardProduct),
    total: listing.pagination.total,
    totalPages: resolvedTotalPagesFrom(cfg, listing.pagination),
  };
}

/** Sabit il kayıtsız yolu: İstanbul → yönetilen 301 haritası; diğer 3 il (3 parça) → lokasyon çekirdeği.
 *  Kaynak okunamazsa "synthetic" (bugünkü davranış). İl kökü ve diğer illerin 2 parçalı yolu dokunulmaz. */
async function staticLocationDecision(parts: string[]): Promise<StaticLocationDecision> {
  if (parts[0] === "istanbul") return istanbulLocationDecision(parts, await fetchRedirectMap());
  if (parts.length !== 3) return { kind: "synthetic" };
  const core = await fetchDistrictNeighborhoods(parts[0], parts[1]).catch(() => null);
  return coreNeighborhoodDecision(parts[2], core ? core.neighborhoods.map((n) => n.slug) : null);
}

/**
 * EK (30 Ara 2026): kayıt bulunamadı → bu KESİN mi? Okunamadıysa ya da ikinci okumada kayıt geldiyse
 * (ilk okuma geçici hataydı) 404 yazılmaz, hata fırlatılır → Next son iyi sayfayı sunar / 5xx.
 */
async function assertSeoPageMissing(path: string): Promise<void> {
  const checked = await fetchSeoPageChecked(path);
  if (!checked.ok || checked.page) throw new Error(`seo_api_ulasilamadi: ${path}`);
}

/** Vitrin sayfalaması dahil çözümleme. Sayfalama/vitrin yoksa resolvePage ile BİREBİR aynı akış. */
async function resolveRequest(requestedPath: string): Promise<Resolved> {
  const parsed = parseShowcasePath(requestedPath);
  if (parsed.page !== null) {
    // Sonsuz URL uzayı açma: taban yol published SEO sayfası + vitrin / otomatik seri + N<=toplam sayfa.
    if (!isSafeInternalPath(parsed.basePath)) return { kind: "notfound" }; // "//evil.com/sayfa/1" açık yönlendirme olmasın
    const base = await fetchSeoPage(parsed.basePath);
    if (!base) {
      await assertSeoPageMissing(parsed.basePath);
      return { kind: "notfound" };
    }
    // strict: ayar / liste ucu okunamadıysa /sayfa/N 404 olmaz (ulaşılamama = hata; kesin "yok" = 404).
    const cfg = await showcaseConfigFor(base, parsed.basePath, true);
    if (!cfg) return { kind: "notfound" }; // ne vitrin ne otomatik seri → bugünkü gibi 404
    if (parsed.page === 1) return { kind: "redirect", to: parsed.basePath }; // yalnız vitrinli / serili, yayındaki taban sayfaya
    const view = await loadListingView(cfg, parsed.page, await showcaseFloorFor(base, parsed.basePath), true);
    if (!view || listingPageState(parsed.page, view.totalPages, true) !== "ok" || view.items.length === 0) return { kind: "notfound" };
    return { kind: "ok", path: parsed.basePath, pageNumber: parsed.page, page: base, showcase: view };
  }
  const page = await resolvePage(requestedPath);
  if (!page) {
    // EK (13 Ara 2026, İLÇE 404 OLAYI): resolvePage, SEO kaydı okunamadığında (API zaman aşımı / 5xx)
    // da null döner. Kadıköy/Beşiktaş/Şişli bu yüzden 404 olarak ISR'a yazıldı ve sonraki üretimler
    // içeriği düzeltse de durum 404'te kaldı (Google dizinden düşürdü). Kural #345 (ürün) ile aynı:
    // yalnız API'nin KESİN "yok" dediği yol 404'tür; API'ye ulaşılamadıysa hata → Next son iyi
    // sayfayı sunmaya devam eder (önbellek yoksa 5xx, arama motoru geçici sayar).
    await assertSeoPageMissing(requestedPath);
    return { kind: "notfound" };
  }
  // EK (2 Kas 2026): sabit 4 ilin KAYITSIZ yolu (syntheticDeliveryPage) artık doğrulanır — uydurma segment
  // "X Mahallesi" metniyle 200 dönmez. Kural ve fail-safe: lib/staticLocationGuard.ts.
  const fixedParts = page.synthetic === true ? deliveryParts(requestedPath) : null;
  if (fixedParts) {
    const decision = await staticLocationDecision(fixedParts);
    if (decision.kind === "redirect") return { kind: "redirect", to: decision.to };
    if (decision.kind === "notfound") return { kind: "notfound" };
  }
  let showcase: ShowcaseView | null = null;
  const cfg = await showcaseConfigFor(page, requestedPath);
  if (cfg) {
    const view = await loadListingView(cfg, 1, await showcaseFloorFor(page, requestedPath));
    // Hiç ürün çözülemezse / uç yoksa vitrin yok sayılır: bugünkü akış (fallback).
    if (view && view.items.length > 0) showcase = view;
  }
  return { kind: "ok", path: requestedPath, pageNumber: 1, page, showcase };
}

async function dynamicDeliveryParts(path: string): Promise<DynDelivery | null> {
  const parts = path.split("/").filter(Boolean);
  if (parts.length < 1 || parts.length > 3) return null;
  if (DELIVERY_CITIES.has(parts[0])) return null; // hardcoded yol zaten karşılıyor
  const zones = await fetchDeliveryZones();
  const city = zones.find((c) => c.city_slug === parts[0]);
  if (!city) return null;
  const district = parts[1] ? city.districts.find((d) => d.slug === parts[1]) : undefined;
  if (parts[1] && !district) return null;
  // ── EK (MAHALLE DOĞRULAMASI) — ADDITIVE, DAR KAPSAM ──────────────────────
  // Bu üretici il ve ilçeyi doğruluyordu ama mahalle segmentini HİÇ kontrol
  // etmiyordu; syntheticDynamicDeliveryPage ise index_state:"index" veriyor.
  // Sonuç canlıda kanıtlandı: /adana/ceyhan/asdfghjkl → 200 + index + self
  // canonical. Yani il/ilçe geçerli olduğu sürece SONSUZ bir URL uzayının
  // tamamı indexlenebilirdi (sabit-il yolunda aynı risk noindex ile
  // kapatılmıştı, dinamik yolda açık kalmış).
  // Mahalle artık location core'a (Delivery Motor) karşı doğrulanır:
  //   gerçek mahalle -> 200 (davranış değişmez)
  //   uydurma mahalle -> null -> 404
  // Yayınlanmış sayfalar etkilenmez: resolvePage() önce fetchSeoPage()'i dener,
  // buraya yalnız seo_page kaydı OLMAYAN yollar düşer.
  // FAIL-SAFE: core erişilemezse (null) doğrulama yapılmaz ve bugünkü davranış
  // birebir sürer — geçici API kesintisi gerçek sayfaları 404 yapmaz.
  if (parts[2]) {
    const core = await fetchDistrictNeighborhoods(parts[0], parts[1]);
    if (core && !core.neighborhoods.some((n) => n.slug === parts[2])) return null;
  }
  return {
    parts,
    cityName: city.city,
    districtName: district?.name || "",
    // İş kuralı: aynı gün hızlı teslimat yalnız İstanbul için geçerlidir.
    sameDay: parts[0] === "istanbul",
  };
}

function syntheticDynamicDeliveryPage(path: string, dyn: DynDelivery): SeoPublicPage {
  const neighborhood = dyn.parts[2] ? prettySlug(dyn.parts[2]) : "";
  const place = [neighborhood, dyn.districtName, dyn.cityName].filter(Boolean).join(", ");
  const titlePlace = neighborhood || dyn.districtName || dyn.cityName;
  return {
    url_path: path,
    page_type: "delivery_info",
    lang: "tr",
    index_state: "index",
    canonical_url: path,
    // SEO: "çiçekçi" + "çiçek siparişi" arama kalıpları — il/ilçe/mahalle aynı mantık.
    // MARKA EKLENMEZ (bkz. syntheticDeliveryPage yorumu — aynı kök neden).
    title_tag: `${titlePlace} Çiçekçi — ${titlePlace} Çiçek Siparişi`,
    meta_description: locationSeoDescription(dyn.parts, dyn.cityName, dyn.districtName, neighborhood),
    h1: `${titlePlace} Çiçekçi — Çiçek Siparişi`,
    intro_html: `<p>${deliveryIntro(place, dyn.parts[0] === "istanbul")}</p>`,
    body_blocks: [],
    faq: [],
    schema_jsonld: {},
    // EK (LİSTELEME MOTORU): kayıtsız (sentetik) sayfa — otomatik /sayfa/N serisi açılmaz (taban yayında değil).
    synthetic: true,
  };
}

async function resolvePage(path: string): Promise<SeoPublicPage | null> {
  // /kategori/* ARTIK app/kategori/[...slug]/page.tsx rotasindan servis ediliyor.
  // Bu dal yalniz LEGACY_CATEGORY_REDIRECTS (/cicekler, /orkideler) yollarinin
  // generateMetadata'si icin duruyor: Page() o yollari yonlendirir ama metadata
  // hedef kategoriden uretilir. Cozum mantigi lib/categoryPage.ts icinde BIREBIR
  // korundu; null donerse eskisi gibi asagidaki dallara dusulur.
  if (path.startsWith("/kategori/")) {
    const category = await resolveCategoryPage(path);
    if (category) return category;
  }
  const seo = await fetchSeoPage(path);
  if (seo) return cargoNeighborhoodCopy(seo, path);
  const location = deliveryParts(path);
  if (location) return syntheticDeliveryPage(path, location);
  const dyn = await dynamicDeliveryParts(path);
  if (dyn) return syntheticDynamicDeliveryPage(path, dyn);
  return null;
}

async function DeliveryLanding({ page, path, dyn, showcase, pageNumber = 1, selfPath }: {
  page: SeoPublicPage; path: string; dyn?: DynDelivery;
  /** Maltepe pilotu: operatör vitrini (yoksa bugünkü ürün akışı). */
  showcase?: ShowcaseView | null;
  pageNumber?: number;
  /** Sayfanın KENDİ taban yolu (pillar'da /maltepe-cicek-siparisi); parts şehir/ilçe kalır. */
  selfPath?: string;
}) {
  const ownPath = selfPath ?? page.url_path;
  // selfPath yalnız hiyerarşik olmayan adreste yaşayan (location bloklu) sayfalara verilir; ilçe düzeyinde bu "ana ticari sayfa"dır.
  const isDistrictSelf = !!selfPath && (dyn?.parts.length ?? 0) === 2;
  // Yönetilen 301 haritası (tek, önbellekli okuma): taşınmış ilçe/mahalle sayfalarına iç bağlar son adrese çözülür.
  const redirects = await fetchRedirectMap();
  // Mahalle → pillar üst sayfa (envanterde yayınlı pillar varsa); yoksa bugünkü ilçe linki.
  let parentRef: { path: string; name: string } | null = null;
  const parts = dyn?.parts ?? deliveryParts(path)!;
  const { city, district } = dyn ? { city: undefined, district: undefined } : getDeliveryInfo(parts);
  const coreNames = await coreNeighborhoodNames(page, parts);
  const pageLabel = locationLabel(page, coreNames?.neighborhood || prettySlug(parts.at(-1) || parts[0]));
  const cityName = coreNames?.city || dyn?.cityName || city?.label || (parts.length === 1 ? pageLabel : prettySlug(parts[0]));
  const districtName = coreNames?.district || dyn?.districtName || district?.label || (parts[1] ? (parts.length === 2 ? pageLabel : prettySlug(parts[1])) : "");
  const neighborhood = parts[2] ? pageLabel : "";
  const place = neighborhood || districtName || cityName;
  if (parts.length === 3) {
    // Üst sayfa: ilçe satırı taşındıysa (yönetilen 301 kaynağı /{il}/{ilçe}) hedefi; değilse eski pillar (category_location) kuralı.
    const pillarPath = redirects.get(`/${parts[0]}/${parts[1]}`);
    if (pillarPath) parentRef = { path: pillarPath, name: `${districtName} Çiçek Siparişi` };
  }
  // Lokasyon SEO Merkezi: operatör-onaylı H1 varsa sabit şablonun önüne geçer
  // (kapı mantığı lib/managedSeoContent.ts — onaysız sayfalarda null).
  const adminH1 = managedH1(page);

  // Link enjeksiyonu: intro_html varsa intro'ya, yoksa body_blocks'a.
  let injectedIntroHtml = page.intro_html;
  let injectedBodyBlocks: typeof page.body_blocks | null = null;

  // ── EK (PERF, 9 Eyl 2026) — bağımsız okumalar AYNI ANDA başlatılır ───────
  // Önceki akış seriydi: sözlük → (ürünler ‖ mahalleler) → ilçe envanteri →
  // vitrin ürünleri; ISR MISS üretiminde bekleme süreleri toplanıyordu (yerel
  // ölçüm: ilçe 3,9 sn, mahalle 2,5 sn). Sözler burada başlar; aşağıdaki
  // mevcut bloklar yalnız kendi sözünü bekler. Dallanma/fallback kuralları,
  // parametreler ve çıktı BİREBİR aynı; yalnız bekleme sırası değişti.
  // Bağlayıcı iş kuralı: yalnız İstanbul aynı gün; diğer tüm il/ilçe/mahalleler kargo.
  const cargoMode = parts[0] !== "istanbul";
  const isDistrictScope = !cargoMode && parts.length >= 2;
  // HATA 4: ilçe sayfasında gösterilen ürün sayısı 12 → 30 (rakip 27 ürün
  // gösteriyordu). "Daha Fazla Göster" istemci mekanizması değişmedi.
  const LOCATION_PAGE_SIZE = 30;
  const linkDataPromise = getLinkData();
  const locationDataPromise = isDistrictScope
    ? fetchLocationProducts(parts[0], parts[1], { neighborhood: parts[2], page_size: LOCATION_PAGE_SIZE })
    : Promise.resolve<LocationProductsPage | null>(null);
  const dbHoodPromise = isDistrictScope
    ? fetchDistrictNeighborhoods(parts[0], parts[1])
    : Promise.resolve<DistrictNeighborhoods | null>(null);
  const cityDistrictsPromise = parts.length === 1 || parts.length === 2
    ? fetchCityDistricts(parts[0])
    : Promise.resolve<CityDistrictSummary[]>([]);
  const productsQuery = {
    // Şehir dışı vitrin: TEK yetki kaynağı Admin Kargo Merkezi (teslimat profili).
    // Legacy delivery_scope kargo yetkisi VEREMEZ (önceden bu sayfa onu kullanıyordu).
    ...(cargoMode
      ? { delivery_model: "cargo_capable" as const }
      : { product_type: "flower", same_day_available: true }),
    // 23 Eyl 2026 — İL VİTRİNİ 4 ÜRÜNDE KALIYORDU.
    // Ölçüm (canlı HTML): /istanbul 4 ürün · /ankara, /izmir, /antalya 100 ürün.
    // Sebep bu satırdaki 8 + aşağıdaki slice(…, 4): yalnız "aynı gün" dalı,
    // yani İstanbul, küçük kalıyordu. İstanbul en büyük ticari il sayfamız ve
    // müşteri oraya "ne gönderebilirim" diye geliyor; 4 ürünle seçim yapamıyor.
    // İlçe sayfaları zaten LOCATION_PAGE_SIZE (30) gösteriyor — aynı sayıya çekildi.
    page_size: cargoMode ? 100 : LOCATION_PAGE_SIZE,
  } satisfies Parameters<typeof fetchProducts>[0];
  // Vitrin ürünleri yalnız ilçe kapsamı DIŞINDA kesin gerekli → hemen başlar;
  // ilçe kapsamındaki nadir fallback (coverage boş) aşağıda seri kalır.
  const productsPromise = isDistrictScope || showcase ? null : fetchProducts(productsQuery);
  // Erken başlayan bir söz, beklenmeden önce reddedilirse "unhandledRejection"
  // olmasın: işaretle (await noktasında hata yine aynı şekilde fırlar).
  for (const p of [linkDataPromise, locationDataPromise, dbHoodPromise, cityDistrictsPromise, productsPromise]) p?.catch(() => {});

  try {
    const linkData = await linkDataPromise;
    // Pilot sayfada (pillar ya da vitrin) operatör intro'ya elle <a> yazdıysa otomatik sözlük enjeksiyonu çalışmaz; diğer sayfalar bugünkü gibi.
    if (linkData.length > 0 && !skipAutoLinkInjection(page)) {
      if (page.intro_html) {
        injectedIntroHtml = injectLinksIntoHtml(
          page.intro_html,
          linkData.map(w => ({ text: w.text, url: w.url, type: w.type })),
          ownPath
        );
      } else if (page.body_blocks && page.body_blocks.length > 0) {
        injectedBodyBlocks = page.body_blocks
          .filter((block) => block.text && block.text.length > 0)
          .map((block) => ({
            ...block,
            text: injectLinksIntoHtml(
              cargoBlockText(block.text || '', cargoMode),
              linkData.map(w => ({ text: w.text, url: w.url, type: w.type })),
              ownPath
            ),
          }));
      }
    }
  } catch (err) {
    console.error('[linkInjection] Error:', err instanceof Error ? err.message : err);
    // Hata durumunda orijinal HTML/blocks kullan
  }
  // EK (İSTANBUL TR ↔ 13 DİL): metin içi iç bağlar taşınmış adrese (yönetilen 301 kaynağı) gidiyorsa SON adrese
  // çözülür — kayıt değişmez, yalnız çıktı (lib/internalHref.ts withMovedHtmlHrefs). Harita boşsa çıktı aynen.
  if (injectedIntroHtml) injectedIntroHtml = withMovedHtmlHrefs(injectedIntroHtml, redirects);
  if (injectedBodyBlocks) injectedBodyBlocks = injectedBodyBlocks.map((b) => (b.text ? { ...b, text: withMovedHtmlHrefs(b.text, redirects) } : b));
  // (cargoMode yukarıda, PERF bloğunda tanımlanır — iş kuralı aynı.)
  // Saat vaadi statik veriden yazılmaz: kesin saat yalnız Delivery Engine'den
  // (HeroDeliveryBar / DeliveryPlanner) gelir. DELIVERY_DATA.cutoff render edilmez.
  const neighborhoods = district?.neighborhoods || [];

  // ── ADDITIVE (Faz 1): İlçe/mahalle sayfaları Admin/DB tek kaynağından beslenir.
  // Coverage ürünleri + gerçek mahalleler paralel çekilir; API erişilemezse
  // mevcut canlı davranış (aşağıdaki fetchProducts fallback'i) aynen sürer.
  // (isDistrictScope ve LOCATION_PAGE_SIZE yukarıda, PERF bloğunda tanımlanır.)
  let locationData: LocationProductsPage | null = null;
  let dbHood: DistrictNeighborhoods | null = null;
  let effectiveNeighborhood: string | undefined = parts[2];
  if (isDistrictScope) {
    [locationData, dbHood] = await Promise.all([locationDataPromise, dbHoodPromise]);
    // Mahalle slug'ı DB ile eşleşmezse ilçe kapsamına düş (miras — sayfa boş kalmaz).
    if (!locationData && parts[2]) {
      locationData = await fetchLocationProducts(parts[0], parts[1], { page_size: LOCATION_PAGE_SIZE });
      effectiveNeighborhood = undefined;
    }
  }
  const useLocationGrid = locationData != null && locationData.items.length > 0;
  // 108 / TESLİMAT GERÇEĞİ — TR ile 13 Global dil AYNI motor kararı: liste ucu meta.reach taşır.
  //   'out'   → kargo sözleri (1–3 iş günü); liste API'de kargolanabilir ürünlere daraltılmış gelir.
  //   'far'   → adrese göre: eşik ve üzeri ürünlerde özel araç (günün planı uygunsa), diğerleri kargo — vaat yok.
  //   'mixed' / 'unknown' → vaat yok ("adrese göre"); 'in' ya da motor sessiz (eski API) → bugünkü sözler.
  const reach = locationData?.meta?.reach ?? null;
  // EK (27 Eki 2026 — iş kuralı): İstanbul uzak + sınır ilçeleri (11) liste alt fiyatı taşır → sayfa AYNI GÜN konuşur
  // (ek yol ücretiyle), "kargo" / "adrese göre" sözü yok; liste API'de alt fiyat ve üzeri aynı gün ürünlere daraltılmış gelir.
  const sameDayFloorMinor = !cargoMode ? (locationData?.meta?.listing_min_price_minor ?? null) : null;
  // (27 Eki 2026, kullanıcı kararı: fiyat cümlesi yazılmaz — müşteri listede yalnız alt fiyat ve üzerini görür.)
  const reachOut = reach === "out" && sameDayFloorMinor == null;
  const reachNeutral = (reach === "mixed" || reach === "unknown" || reach === "far") && sameDayFloorMinor == null;
  const farThreshold = sameDayFloorMinor == null && reach === "far" && locationData?.meta?.min_product_price_minor != null
    ? formatMinorTRY(locationData.meta.min_product_price_minor)
    : null;
  // EK: ürün kartı etiketi sayfanın teslimat kararıyla aynı dili konuşur (kargo sayfasında "Aynı Gün" yazılmaz).
  const cardDeliveryContext: LocationDeliveryContext | null = sameDayFloorMinor != null ? null : cargoMode || reachOut
    ? { mode: "cargo" }
    : reach === "far"
      ? { mode: "far", minPriceMinor: locationData?.meta?.min_product_price_minor ?? null }
      : reachNeutral ? { mode: "neutral" } : null;
  const deliveryTime = cargoMode || reachOut ? "1–3 iş günü" : reachNeutral ? "Adrese göre belirlenir" : district?.time || "Aynı gün";
  const seoDescription = locationSeoDescription(parts, cityName, districtName, neighborhood, trDeliveryMode(sameDayFloorMinor != null ? "in" : reach));
  // Mahalle kartı alt etiketi: motor kararıyla aynı söz (out → kargo, adrese göre → nötr, aksi bugünkü).
  const hoodDeliveryLabel = cargoMode || reachOut ? "Kargoyla 1–3 iş günü" : reachNeutral ? "Teslimat adrese göre" : undefined;

  // ── ADDITIVE (HATA 3): sayfa bağlamına göre GERÇEK çapraz bağlantı verisi.
  // Sabit 5 linkli blok yerine — il sayfasında o ilin tüm ilçeleri (gerçek
  // envanterden), ilçe sayfasında İstanbul'da coğrafi komşu ilçeler
  // (KOMSU_ILCELER) veya diğer illerde aynı ildeki birkaç gerçek ilçe.
  // Not: cargoMode/isDistrictScope yalnız "aynı gün mü kargo mu" iş kuralına
  // bakar — çapraz bağlantı görünürlüğü bundan bağımsız, TÜM iller (İstanbul
  // dahil/hariç) için parts.length'e göre çalışmalı.
  let cityDistricts: CityDistrictSummary[] | null = null;
  let relatedDistricts: CityDistrictSummary[] = [];
  if (parts.length === 1) {
    cityDistricts = await cityDistrictsPromise;
  } else if (parts.length === 2) {
    const allCityDistricts = await cityDistrictsPromise;
    if (parts[0] === "istanbul") {
      const neighborSlugs = new Set(KOMSU_ILCELER[parts[1]] ?? []);
      relatedDistricts = allCityDistricts.filter((d) => neighborSlugs.has(d.slug));
    } else {
      relatedDistricts = allCityDistricts.filter((d) => d.slug !== parts[1]).slice(0, 6);
    }
  }

  // Daralan erişimde (out/far) motorun süzdüğü liste boşsa genel ürün listesine DÜŞÜLMEZ (kuryeli ucuz ürünler
  // uzak ilçede yeniden açılmasın); diğer durumlarda bugünkü fallback aynen.
  const productItems = showcase || useLocationGrid || (locationData != null && (reachOut || reach === "far" || sameDayFloorMinor != null))
    ? []
    : await (productsPromise ?? fetchProducts(productsQuery));
  const products = productItems
    .filter((product) => !cargoMode || product.delivery_model_code === "cargo" || product.delivery_model_code === "same_day_and_cargo")
    .map(toCardProduct)
    .slice(0, cargoMode ? 100 : LOCATION_PAGE_SIZE);

  // EK (14 Ara 2026, SEO kazısı iş 8 — PİLOT): İstanbul dışı ilçe sayfasında operatör SSS yazmadıysa
  // gerçek veriden SSS (mahalle listesi Delivery Motor, ürün adları bu sayfanın vitrini). Yalnız 10 pilot ilçe.
  const cargoFaq = pageNumber === 1 && cargoMode && parts.length === 2 && !(page.faq && page.faq.length > 0) && isCargoFaqPilot(`/${parts[0]}/${parts[1]}`)
    ? cargoDistrictFaq({
        district: districtName,
        city: cityName,
        neighborhoods: (await fetchDistrictNeighborhoods(parts[0], parts[1]))?.neighborhoods.map((n) => n.name) ?? [],
        // Vitrin bu sayfada listeleme motorundan (showcase) ya da lokasyon listesinden de gelebilir → adlar sırayla.
        products: [...(showcase?.items ?? []).map((p) => p.name), ...products.map((p) => p.name), ...(locationData?.items ?? []).map((p) => p.name)],
      })
    : [];
  const cargoFaqLd = cargoFaqJsonLd(cargoFaq);

  /* 23 Eyl 2026 — KIRINTI YOLU YALNIZ LOKASYON DALINDA.
     Page()'deki paylaşılan jsonLd fragment'ine EKLENMEZ: oradan CMS'teki
     lokasyon olmayan sayfalar da geçiyor ve onlara uydurma İl→İlçe zinciri
     sızardı. Adlar bu bileşenin kendi çözdüğü değerlerdir. */
  const breadcrumbLd = locationBreadcrumbJsonLd(
    parts,
    [cityName, districtName, neighborhood],
    absoluteUrl,
    // Pillar: son öğe pillar'ın kendi yolu; mahalle: ara öğe üst (pillar) sayfa. Yoksa bugünkü zincir.
    isDistrictSelf
      ? { ad: `${districtName} Çiçek Siparişi`, yol: ownPath }
      : parts.length === 3 && parentRef ? { ad: parentRef.name || districtName, yol: parentRef.path } : null,
    // Taşınmış mahalle sayfası: son basamak sayfanın KENDİ adresi.
    selfPath && parts.length === 3 ? ownPath : null,
  );

  return <main className="bg-[#fcfbfd] text-[#111827]">
    {breadcrumbLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: escapeJsonLdText(breadcrumbLd) }} /> : null}
    <section className="bg-white px-6 pb-16 pt-20 lg:px-14 lg:pb-24 lg:pt-28">
      <div className="mx-auto max-w-[1320px]">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#c4b5fd]/30 bg-[#f4efff] px-5 py-2 text-xs font-bold uppercase tracking-[.18em] text-[#6d28d9]"><Sparkles className="h-4 w-4" /> {cargoMode || reachOut ? "Ücretsiz kargo · 1–3 iş günü" : reachNeutral ? "Teslimat adrese göre" : "Aynı gün hızlı teslimat"} — {place}</div>
        {adminH1
          ? <h1 className="mt-10 max-w-4xl font-serif text-6xl font-semibold leading-[.98] text-[#121827] md:text-7xl lg:text-8xl">{adminH1}</h1>
          : <h1 className="mt-10 max-w-4xl font-serif text-6xl font-semibold leading-[.98] text-[#121827] md:text-7xl lg:text-8xl">{place} Çiçekçi<br /><span className="text-[#8b5cf6]">Çiçek Siparişi</span></h1>}
        <p className="mt-8 max-w-2xl text-xl leading-9 text-[#667085]">{seoDescription}</p>
        <div className="mt-12 grid max-w-3xl gap-5 md:grid-cols-2">
          <div className="flex items-center gap-5 rounded-[22px] border border-[#ebe7f2] bg-white p-6 shadow-[0_14px_45px_rgba(45,22,72,.05)]"><span className="grid h-12 w-12 place-items-center rounded-full bg-[#f5f0ff]"><Clock3 className="h-5 w-5 text-[#8b5cf6]" /></span><div><div className="font-bold text-[#111827]">{deliveryTime}</div><div className="mt-1 text-sm text-[#9b94a8]">Ortalama teslimat süresi</div></div></div>
          <div className="flex items-center gap-5 rounded-[22px] border border-[#ebe7f2] bg-white p-6 shadow-[0_14px_45px_rgba(45,22,72,.05)]"><span className="grid h-12 w-12 place-items-center rounded-full bg-[#f5f0ff]"><Truck className="h-5 w-5 text-[#8b5cf6]" /></span><div><div className="font-bold text-[#111827]">{cargoMode || reachOut ? "Güvenli Kargo" : reachNeutral ? "Teslimat Seçenekleri" : "Hızlı Teslimat"}</div><div className="mt-1 text-sm text-[#9b94a8]">{cargoMode || reachOut ? "Özenli ve korumalı paketleme" : reachNeutral ? "Ödeme adımında adrese göre" : "Yalnız İstanbul içi"}</div></div></div>
        </div>
        {/* EK (14 Kas 2026 — teslimat bilgi notu): İstanbul ilçe ve mahalle sayfaları; işletme sahibinin yaka kuralı
            (lib/istanbulYakaKurali). Kargo / uzak / özel araç / belirsiz bölgede basılmaz → ödeme motoru geçerli. */}
        {isDistrictScope && parts[0] === "istanbul" && parts[1] && !cargoMode && !reachOut && !reachNeutral && sameDayFloorMinor == null
          ? <DeliveryFactsNote locale="tr" variant="pillar" district={parts[1]} place={neighborhood ? `${neighborhood}, ${ILCE_ADI[parts[1]] ?? districtName}` : districtName} />
          : null}
        <div className="mt-12 flex flex-wrap gap-4"><Link href="/kategori/cicekler" className="rounded-full bg-[#8b5cf6] px-9 py-4 font-bold text-white shadow-[0_18px_45px_rgba(139,92,246,.28)]">Koleksiyonu Keşfet</Link><Link href="https://wa.me/905458813450" className="inline-flex items-center gap-3 rounded-full border border-[#e8e1f0] bg-white px-9 py-4 font-bold text-[#141020]"><MessageCircle className="h-5 w-5" /> WhatsApp'tan Sipariş</Link></div>
      </div>
    </section>

    {dbHood && dbHood.neighborhoods.length > 0 ? (
      // Admin/DB tek kaynak: gerçek mahalle kartları (mevcut canlı URL'lere iç link).
      <NeighborhoodCards
        citySlug={parts[0]}
        districtSlug={parts[1]}
        districtName={dbHood.district.name || districtName}
        neighborhoods={dbHood.neighborhoods}
        currentSlug={parts[2]}
        variant={parts[2] ? "neighborhood" : "district"}
        deliveryLabel={hoodDeliveryLabel}
        districtHref={parts[2] && parentRef ? parentRef.path : undefined}
        hrefs={Object.fromEntries(dbHood.neighborhoods.flatMap((n) => { const to = redirects.get(`/${parts[0]}/${parts[1]}/${n.slug}`); return to ? [[n.slug, to] as const] : []; }))}
      />
    ) : neighborhoods.length > 0 ? <section className="border-y border-[#eee9f6] bg-[#f7f5fc] px-6 py-16 lg:px-14"><div className="mx-auto max-w-[1320px]"><div className="mb-10 flex items-center gap-4"><span className="grid h-10 w-10 place-items-center rounded-full bg-white text-[#8b5cf6]"><MapPin className="h-5 w-5" /></span><p className="text-xs font-bold uppercase tracking-[.32em] text-[#8b5cf6]">Teslimat yapılan mahalleler</p></div><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{neighborhoods.map((item) => <Link key={item} href={`/${parts[0]}/${parts[1]}/${slugifyTR(item)}-mah`} className="flex items-center gap-4 rounded-[20px] border border-[#ece7f4] bg-white px-5 py-5 text-lg font-medium text-[#1f2937] shadow-[0_12px_34px_rgba(45,22,72,.04)]"><span className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-full bg-[#f5f0ff]"><Check className="h-4 w-4 text-[#8b5cf6]" /></span>{item}</Link>)}</div></div></section> : null}

    {/* HATA 3: gerçek çapraz bağlantı bloğu — il sayfasında tüm ilçeler,
        ilçe sayfasında komşu ilçeler + il hub linki. Mahalle sayfasında
        NeighborhoodCards zaten kardeş mahalleler + ilçeye dönüşü veriyor;
        burada yalnız il hub linki eklenir (aşağıda). */}
    {cityDistricts && cityDistricts.length > 0 ? (
      <CrossLinkBlock variant="city" citySlug={parts[0]} cityName={cityName} districts={cityDistricts} />
    ) : null}
    {parts.length === 2 && relatedDistricts.length > 0 ? (
      <CrossLinkBlock
        variant="district"
        citySlug={parts[0]}
        cityName={cityName}
        districtSlug={parts[1]}
        related={relatedDistricts}
      />
    ) : null}
    {parts.length === 3 ? (
      <section className="bg-white px-6 py-8 lg:px-14">
        <div className="mx-auto max-w-[1320px]">
          <Link href={`/${parts[0]}`} className="inline-flex items-center gap-2 text-sm font-bold text-[#6d28d9] hover:underline">
            <MapPin className="h-4 w-4" /> Tüm {cityName} Çiçekçileri
          </Link>
        </div>
      </section>
    ) : null}

    {neighborhood ? <section className="bg-white px-6 py-12 lg:px-14"><div className="mx-auto max-w-[1320px]"><div className="inline-flex items-center gap-3 rounded-full border border-[#e9e3f6] bg-[#fbfafd] px-6 py-4 font-semibold"><MapPin className="h-5 w-5 text-[#8b5cf6]" />{neighborhood}, {districtName}, {cityName}</div></div></section> : null}

    <section className="mx-auto max-w-[1320px] px-6 py-20 lg:px-14"><p className="text-xs font-bold uppercase tracking-[.24em] text-[#8b5cf6]">{place} için</p><h2 className="mt-3 font-serif text-5xl font-semibold text-[#140b20]">{cargoMode || reachOut ? "Türkiye Geneli Kargolu Ürünler" : "Popüler Aranjmanlar"}</h2>{farThreshold ? <p className="mt-4 max-w-3xl text-base leading-7 text-[#667085]" data-far-note>Bu bölgede {farThreshold} ve üzeri ürünler, günün planı uygunsa özel aracımızla geniş gündüz aralığında teslim edilebilir; diğer ürünler kargoyla 1–3 iş gününde ulaşır. Adresinize uygun seçenekler ödeme adımında gösterilir.</p> : null}{showcase ? (
      <ShowcaseGrid items={showcase.items} basePath={ownPath} page={pageNumber} totalPages={showcase.totalPages} deliveryContext={cardDeliveryContext} />
    ) : useLocationGrid && locationData ? (
      // Coverage Engine ürünleri: 12 SSR + "Daha Fazla Göster" (24/36/48) + gerçek filtreler.
      <LocationProducts
        citySlug={parts[0]}
        districtSlug={parts[1]}
        neighborhoodSlug={effectiveNeighborhood}
        placeName={place}
        initialItems={locationData.items.map(toCardProduct)}
        initialTotal={locationData.pagination.total}
        pageSize={LOCATION_PAGE_SIZE}
        maxItems={LOCATION_PAGE_SIZE * 2}
        deliveryContext={cardDeliveryContext}
      />
    ) : products.length ? <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">{products.map((p) => <Link key={p.id} href={`/urun/${p.slug}`} className="group overflow-hidden rounded-[18px] bg-white"><div className="aspect-square overflow-hidden rounded-[18px] bg-[#f7f5fa]">{p.image ? <img src={p.image} alt={p.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <div className="grid h-full place-items-center text-[#8b5cf6]">ÇiçekYolla</div>}</div><div className="pt-5"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#8b5cf6]">{cargoMode ? "Türkiye Geneli Kargo" : "Premium Aranjman"}</p><h3 className="mt-3 text-lg font-semibold text-[#171020]">{p.name}</h3><p className="mt-3 text-xl font-bold"><Price minor={p.priceMinor} /></p></div></Link>)}</div> : <div className="mt-10 rounded-[24px] border border-[#ede9fe] bg-white p-8"><p className="text-[#746c80]">{cargoMode ? "Şu anda Türkiye geneli kargoya açık ürün bulunmuyor." : "Bu bölgeye gönderilebilen güncel ürünler çiçek koleksiyonunda listeleniyor."}</p><Link href={cargoMode ? "/kategori/turkiye-geneli-kargo" : "/kategori/cicekler"} className="mt-5 inline-flex rounded-full bg-[#8b5cf6] px-6 py-3 font-bold text-white">{cargoMode ? "Tüm Kargolu Ürünleri Gör" : "Çiçekleri İncele"}</Link></div>}</section>

    {pageNumber === 1 && injectedIntroHtml ? <section className="bg-white px-6 py-20 lg:px-14"><div className="mx-auto max-w-[1320px] prose prose-sm max-w-none text-[#4b5563]"><div className={introWrapperClass(page)} dangerouslySetInnerHTML={{ __html: injectedIntroHtml }} /></div></section> : null}

    {pageNumber === 1 && injectedBodyBlocks && injectedBodyBlocks.length > 0 ?<section className="bg-white px-6 py-20 lg:px-14"><div className="mx-auto max-w-[1320px] prose prose-sm max-w-none text-[#4b5563]"><div className="space-y-6 text-lg leading-8">{injectedBodyBlocks.map((block, i) => block.type === 'paragraph' ? <p key={i} dangerouslySetInnerHTML={{ __html: block.text || '' }} /> : block.type === 'heading' ? <h2 key={i} dangerouslySetInnerHTML={{ __html: block.text || '' }} /> : <p key={i} dangerouslySetInnerHTML={{ __html: block.text || '' }} />)}</div></div></section> : null}

    {pageNumber === 1 && page.faq && page.faq.length > 0 ? <section className="bg-gradient-to-b from-[#f7f5fc] to-white px-6 py-20 lg:px-14"><div className="mx-auto max-w-[1320px]"><div className="mb-14 text-center"><h2 className="font-serif text-5xl font-semibold text-[#140b20]">Sıkça Sorulan Sorular</h2><p className="mt-4 text-lg text-[#667085]">{place} bölgesinde çiçek gönderimiyle ilgili merak edilen konular</p></div><div className="grid gap-6 md:grid-cols-2">{page.faq.map((item, i) => item.q && item.a ? <div key={i} className="rounded-[20px] border border-[#ebe7f2] bg-white p-8 shadow-sm"><h3 className="font-semibold text-[#140b20]">{item.q}</h3><p className="mt-4 text-[#667085]">{item.a}</p></div> : null)}</div></div></section> : null}
    {cargoFaq.length > 0 ? <section className="bg-gradient-to-b from-[#f7f5fc] to-white px-6 py-20 lg:px-14"><div className="mx-auto max-w-[1320px]"><div className="mb-14 text-center"><h2 className="font-serif text-5xl font-semibold text-[#140b20]">Sıkça Sorulan Sorular</h2><p className="mt-4 text-lg text-[#667085]">{place} bölgesinde çiçek gönderimiyle ilgili merak edilen konular</p></div><div className="grid gap-6 md:grid-cols-2">{cargoFaq.map((item, i) => <div key={i} className="rounded-[20px] border border-[#ebe7f2] bg-white p-8 shadow-sm"><h3 className="font-semibold text-[#140b20]">{item.q}</h3><p className="mt-4 text-[#667085]">{item.a}</p></div>)}</div></div>{cargoFaqLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: escapeJsonLdText(cargoFaqLd) }} /> : null}</section> : null}

    {/* Gece Çiçek Siparişi — yalnız İstanbul içi (aynı gün) sayfalarında; kargo sayfalarında yok. */}
    {cargoMode || reachOut ? null : <NightOrderStrip />}

    <section className="bg-gradient-to-r from-[#14051f] via-[#2e1065] to-[#6d28d9] px-6 py-20 text-white lg:px-14"><div className="mx-auto grid max-w-[1320px] gap-10 lg:grid-cols-[1fr_1.15fr]"><div><p className="text-xs font-bold uppercase tracking-[.3em] text-[#c4b5fd]">{yonelme(place)} özel</p><h2 className="mt-6 font-serif text-5xl font-semibold leading-tight">{cargoMode || reachOut ? <>Özenle Hazırlayalım,<br />Güvenle Ulaştıralım</> : reachNeutral ? <>Sipariş Ver,<br />Adrese Göre Teslim Edelim</> : <>Bugün Sipariş Ver,<br />Bugün Teslim Edelim</>}</h2><p className="mt-8 text-xl leading-9 text-[#ede9fe]">{cargoMode || reachOut ? `${place} bölgesine gönderilecek siparişiniz özenle hazırlanır, korumalı şekilde paketlenir ve 1–3 iş günü içinde kargoyla teslim edilir.` : reachNeutral ? `${place} bölgesine göndereceğiniz siparişin teslimat seçenekleri ödeme adımında adresinize göre gösterilir; acil ve gece siparişleri için WhatsApp'tan bilgi alabilirsiniz.` : `${place} bölgesine çiçek göndermek hiç bu kadar kolay olmamıştı. Uygun teslimat akışında siparişiniz aynı gün planlanır; acil ve gece siparişleri için WhatsApp'tan bilgi alabilirsiniz.`}</p><div className="mt-10 flex flex-wrap gap-4"><Link href="/kategori/cicekler" className="rounded-full bg-white px-8 py-4 font-bold text-[#6d28d9]">Çiçekleri İncele</Link><Link href="https://wa.me/905458813450" className="inline-flex items-center gap-3 rounded-full border border-white/25 px-8 py-4 font-bold text-white"><MessageCircle className="h-5 w-5" /> WhatsApp ile Sipariş</Link></div></div><div className="border-l border-white/15 pl-0 text-lg leading-9 text-[#ede9fe] lg:pl-10"><p>{cityName} ve çevresine çiçek göndermek için güvenilir adresiniz ÇiçekYolla. {cargoMode || reachOut ? "Canlı orkidelerimiz, saksı bitkilerimiz ve profesyonel ekibimizle" : "Taptaze çiçeklerimiz, özenle hazırlanmış buketlerimiz ve profesyonel ekibimizle"} sevdiklerinize özel anlar yaratıyoruz.</p><p className="mt-7">Doğum günü, sevgililer günü, anneler günü veya herhangi bir özel gün için zarif seçeneklerimiz mevcut. WhatsApp üzerinden de destek sağlıyoruz.</p></div></div></section>
  </main>;
}

export const revalidate = 300;
export const dynamicParams = true;

// generateStaticParams BOŞ DİZİ DÖNER — ve bu bilinçli.
//
// Next.js 14'te dinamik bir segment `generateStaticParams` EXPORT ETMİYORSA rota
// tamamen dinamik sayılır: build çıktısında "ƒ (Dynamic) server-rendered on demand"
// olarak listelenir, yukarıdaki `revalidate` yok sayılır ve her yanıt
// `cache-control: private, no-cache, no-store` ile döner. Canlı ölçüm (public#196
// sonrası): /istanbul/maltepe -> x-vercel-cache MISS, ikinci istekte de MISS.
//
// Boş dizi dönen bir generateStaticParams rotayı prerender manifest'e sokar;
// build'de HİÇBİR sayfa üretilmez (build süresi değişmez), ama `dynamicParams = true`
// sayesinde her yol ilk istekte üretilip ISR ile önbelleğe alınır ve 300 sn boyunca
// oradan servis edilir. 71.406 lokasyon URL'i için tek çalışan yol budur.
//
// Burayı gerçek yollarla doldurmayın: 71.406 sayfayı build'de üretmek deploy'u
// saatlerce sürdürür ve API'yi döver. Boş kalmalı.
export function generateStaticParams(): { slug: string[] }[] {
  return [];
}

function slugToPath(slug: string[] | undefined): string {
  if (!slug || slug.length === 0) return "/";
  return "/" + slug.map((s) => decodeURIComponent(s)).join("/");
}
const LEGACY_CATEGORY_REDIRECTS: Record<string, string> = {
  "/cicekler": "/kategori/cicekler",
  "/orkideler": "/kategori/orkideler",
};

// searchParams BİLEREK YOK: Next.js 14'te sayfa searchParams alırsa rotanın
// TAMAMI dinamik render edilir ve aşağıdaki `revalidate` yok sayılır. ?sort/?page
// yalnız kategori sayfalarında kullanılıyordu; o dal artık app/kategori/[...slug]
// rotasında. Buraya searchParams EKLEMEYİN — 71.406 lokasyon URL'i önbellekten düşer.
type PageProps = { params: { slug?: string[] } };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const requestedPath = slugToPath(params.slug);
  const legacyPath = LEGACY_CATEGORY_REDIRECTS[requestedPath] || requestedPath;
  // Maltepe pilotu: /…/sayfa/N yolları taban sayfaya çözülür (sayfalama yoksa birebir resolvePage).
  const resolved = await resolveRequest(legacyPath);
  if (resolved.kind !== "ok") return { title: "Sayfa bulunamadı", robots: { index: false, follow: false } };
  const { page, path, pageNumber } = resolved;
  // Etiket sayfası (lib/tagPage.ts): konum şablon başlığı / hreflang yok — operatör başlığı.
  const isTag = getTagPage(page, path) !== null;
  const locationMetadata = isTag ? null : await getLocationMetadata(page, path);
  // Lokasyon SEO Merkezi entegrasyonu: OPERATÖR-ONAYLI içerik (content_source
  // kapısı, bkz. lib/managedSeoContent.ts) konum şablonunun ÖNÜNE geçer.
  // Kaynak NULL/otomatik ise (bugün yayındaki tüm sayfalar) davranış birebir eski.
  const baseTitle = managedTitle(page) || locationMetadata?.title || page.title_tag;
  const baseDescription = managedDescription(page) || locationMetadata?.description || page.meta_description;
  const title = typeof baseTitle === "string" ? titleWithPage(baseTitle, pageNumber) : baseTitle;
  const description = typeof baseDescription === "string" ? descriptionWithPage(baseDescription, pageNumber) : baseDescription;
  // Category pages are served from /kategori/{slug}; stale catalog canonicals
  // may still point at retired /cicekler/* paths that now return 404.
  // Sayfa ≥2: canonical o sayfanın KENDİ yolu.
  const canonicalPath = pageNumber >= 2 ? requestedPath : path.startsWith("/kategori/") ? path : (page.canonical_url || path);
  // EK (İSTANBUL TR ↔ 13 DİL): yalnız 1. sayfada, kendine canonical veren, index ve kimliği doğrulanmış İstanbul
  // il / ilçe / mahalle sayfası locale kardeşleriyle karşılıklı hreflang basar (lib/global/hreflangFamily.ts —
  // Global sayfa AYNI koşul ve AYNI kaynakla tr'yi listeler). Okunamazsa / eşleşme yoksa yalnız canonical (bugünkü).
  const languages = pageNumber === 1 && canonicalPath === path ? await trLocationLanguages(page, path) : null;
  // EK (lokasyon kapatma, lib/neighborhoodNoindex.ts): İstanbul dışı köy/mahalle "noindex, follow" (il/ilçe açık) —
  // sayfa 200, adres ve canonical aynen; izin listesine eklenen il/ilçe açılır.
  const robots = isClosedLocationPath(path, page.page_type, { synthetic: page.synthetic === true }) ? { index: false, follow: true } : indexRobots(page.index_state);
  return { title, description, alternates: languages ? { canonical: absoluteUrl(canonicalPath), languages } : { canonical: absoluteUrl(canonicalPath) }, robots, openGraph: { title, description, url: absoluteUrl(canonicalPath), locale: page.lang === "tr" ? "tr_TR" : page.lang, type: "website" } };
}

/** Türkçe İstanbul lokasyon sayfasının hreflang ailesi (tr + indexlenebilir locale sürümleri + x-default); yoksa null. Fırlatmaz. */
async function trLocationLanguages(page: SeoPublicPage, path: string): Promise<Record<string, string> | null> {
  if (page.synthetic === true || page.index_state !== "index") return null;
  try {
    const candidate = trLocationKeyCandidate(page, path);
    if (!candidate) return null;
    const [redirects, fromRecord] = await Promise.all([fetchRedirectMap(), fetchTrLocationPathCached(candidate)]);
    const key = trLocationKeyOf(page, path, redirects, fromRecord);
    if (!key) return null;
    return locationHreflangFamily(key, path, await fetchLocationLocaleVersions(key), absoluteUrl);
  } catch {
    return null;
  }
}

function renderBlock(block: BodyBlock, i: number) {
  switch (block.type) {
    case "paragraph": return <p key={i}>{block.text}</p>;
    case "heading": return <h2 key={i}>{block.text}</h2>;
    default: return block.text ? <p key={i}>{block.text}</p> : null;
  }
}
function faqJsonLd(page: SeoPublicPage): string | null {
  if (!page.faq || page.faq.length === 0) return null;
  const entities = page.faq.filter((f) => f.q && f.a).map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } }));
  if (entities.length === 0) return null;
  return JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: entities });
}

async function getLocationMetadata(page: SeoPublicPage, path: string): Promise<Pick<Metadata, "title" | "description"> | null> {
  const fixedParts = deliveryParts(path);
  const dyn = !fixedParts ? (await locationBlockParts(page, path)) || (await dynamicDeliveryParts(path)) || fallbackLocationParts(page, path) : null;
  const parts = fixedParts || dyn?.parts;
  if (!parts) return null;
  const { city, district } = fixedParts ? getDeliveryInfo(fixedParts) : { city: undefined, district: undefined };
  const coreNames = await coreNeighborhoodNames(page, parts);
  const pageLabel = locationLabel(page, coreNames?.neighborhood || prettySlug(parts.at(-1) || parts[0]));
  const cityName = coreNames?.city || dyn?.cityName || city?.label || (parts.length === 1 ? pageLabel : prettySlug(parts[0]));
  const districtName = coreNames?.district || dyn?.districtName || district?.label || (parts[1] ? (parts.length === 2 ? pageLabel : prettySlug(parts[1])) : "");
  const neighborhood = parts[2] ? pageLabel : "";
  const place = neighborhood || districtName || cityName;
  return {
    // MARKA EKLENMEZ: app/layout.tsx metadata şablonu ("%s | ÇiçekYolla")
    // burada da uygulanır — brand'i tekrar eklemek "... | ÇiçekYolla | ÇiçekYolla"
    // duplicate title'ına yol açıyordu (kanıtlandı: canlı /istanbul/kadikoy).
    // EK: mahalle/köy (3 parçalı) şablon başlığı "Yer, İlçe (İl) Çiçekçi" — aynı adlı köyler ayrışır. H1 DEĞİŞMEZ;
    // operatör başlığı (managedTitle) bunun önüne geçer. İl/ilçe çözülemezse bugünkü kalıp.
    title: (neighborhood ? neighborhoodTitle(neighborhood, districtName, cityName) : null) || `${place} Çiçekçi — ${place} Çiçek Siparişi`,
    description: locationSeoDescription(parts, cityName, districtName, neighborhood, await trMetaDeliveryMode(parts)),
  };
}
/** Meta açıklaması için motor kararı: yalnız İstanbul ilçe/mahalle; liste isteği sayfayla aynı (önbellekli). Hata → bugünkü söz. */
async function trMetaDeliveryMode(parts: string[]): Promise<TrDeliveryMode> {
  if (parts[0] !== "istanbul" || parts.length < 2) return "same_day";
  try {
    const data = await fetchLocationProducts(parts[0], parts[1], { neighborhood: parts[2], page_size: 30 });
    // EK (27 Eki 2026): alt fiyatlı uzak/sınır ilçe aynı gün konuşur.
    if (data?.meta?.listing_min_price_minor != null) return "same_day";
    return trDeliveryMode(data?.meta?.reach ?? null);
  } catch {
    return "same_day";
  }
}

export default async function Page({ params }: PageProps) {
  const requestedPath = slugToPath(params.slug);
  const redirectTarget = LEGACY_CATEGORY_REDIRECTS[requestedPath];
  if (redirectTarget) redirect(redirectTarget);
  const resolved = await resolveRequest(requestedPath);
  if (resolved.kind === "redirect") permanentRedirect(resolved.to);
  if (resolved.kind !== "ok") notFound();
  const { page, path, pageNumber, showcase } = resolved;
  // Sayfa ≥2: tekrar metin/şema yok (FAQ/ham şema yalnız sayfa 1'de).
  const faqLd = pageNumber === 1 ? faqJsonLd(page) : null;
  const rawSchema = pageNumber === 1 && page.schema_jsonld && Object.keys(page.schema_jsonld).length > 0 ? JSON.stringify(page.schema_jsonld) : null;
  const jsonLd = <>{rawSchema ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: escapeJsonLdText(rawSchema) }} /> : null}{faqLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: escapeJsonLdText(faqLd) }} /> : null}</>;
  // EK (2 Kas 2026): ilçe + etiket sayfası (/kadikoy/orkideler) — yalnız tag bloklu category_location (lib/tagPage.ts).
  const tag = getTagPage(page, path);
  if (tag) return <><TagLanding page={page} path={path} tag={tag} showcase={showcase} pageNumber={pageNumber} />{jsonLd}</>;
  const staticParts = deliveryParts(path);
  if (staticParts) {
    // TEK DAMAR (25 Eyl 2026): yalnız İstanbul İLÇE sayfaları aynı işletme (@id) + ilçe hizmet düğümünü taşır;
    // kimlik (NAP, saat, harita) Admin hero.config'ten (ana sayfa şeması, footer ve /iletisim ile aynı kaynak).
    let localLd: string | null = null;
    if (staticParts[0] === "istanbul" && staticParts.length === 2) {
      const homepage = await getPublishedHomepage().catch(() => null);
      const identity = resolveSiteIdentity(homepage?.sections.find((s) => s.type === "hero")?.config);
      localLd = istanbulDistrictJsonLd(identity, { path, areaName: locationLabel(page, prettySlug(staticParts[1])), pageName: page.h1 ?? "" });
    }
    return <><DeliveryLanding page={page} path={path} showcase={showcase} pageNumber={pageNumber} />{jsonLd}{localLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: escapeJsonLdText(localLd) }} /> : null}</>;
  }
  // Page type adı değişse bile yalnız gerçek şehir/ilçe eşleşmesi premium konum şablonuna alınır.
  const pillarDyn = await locationBlockParts(page, path);
  const dyn = pillarDyn || (await dynamicDeliveryParts(path)) || fallbackLocationParts(page, path);
  if (dyn) {
    // TEK DAMAR: pillar (İstanbul ilçesi) aynı işletme + ilçe hizmet düğümünü kendi yoluyla taşır (yalnız sayfa 1).
    let pillarLd: string | null = null;
    if (pillarDyn && pageNumber === 1 && pillarDyn.parts[0] === "istanbul" && pillarDyn.parts.length === 2) {
      const homepage = await getPublishedHomepage().catch(() => null);
      const identity = resolveSiteIdentity(homepage?.sections.find((s) => s.type === "hero")?.config);
      pillarLd = istanbulDistrictJsonLd(identity, { path, areaName: pillarDyn.districtName, pageName: page.h1 ?? "" });
    }
    return <><DeliveryLanding page={page} path={path} dyn={dyn} showcase={showcase} pageNumber={pageNumber} selfPath={pillarDyn ? path : undefined} />{jsonLd}{pillarLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: escapeJsonLdText(pillarLd) }} /> : null}</>;
  }
  // EK (LİSTELEME MOTORU): özel gün sayfası vitrin / otomatik seri taşıyorsa ürünleri ve /sayfa/N serisini basar
  // (sayfa ≥ 2: yalnız ürünler; metin / SSS / şema 1. sayfada). Diğer genel sayfalarda /sayfa/N bugünkü gibi 404.
  const specialShowcase = page.page_type === "special_day" && showcase ? showcase : null;
  if (pageNumber > 1 && !specialShowcase) notFound();
  return <main><h1>{page.h1}</h1>{pageNumber === 1 && page.intro_html ? <div dangerouslySetInnerHTML={{ __html: page.intro_html }} /> : null}{pageNumber === 1 ? page.body_blocks?.map((b, i) => renderBlock(b, i)) : null}{specialShowcase ? <section className="mx-auto max-w-[1320px] px-6 py-12 lg:px-14"><ShowcaseGrid items={specialShowcase.items} basePath={path} page={pageNumber} totalPages={specialShowcase.totalPages} /></section> : null}{pageNumber === 1 && page.faq && page.faq.length > 0 ? <section><h2>Sıkça Sorulan Sorular</h2>{page.faq.map((f, i) => f.q && f.a ? <div key={i}><h3>{f.q}</h3><p>{f.a}</p></div> : null)}</section> : null}{jsonLd}</main>;
}
