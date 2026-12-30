// ---------------------------------------------------------------------------
// CICEKYOLLA PUBLIC — API katmanı
// Mevcut backend public endpoint'ini tüketir. Backend DEĞİŞMEZ.
// Şema, canlı endpoint çıktısına birebir uyumludur:
// GET /api/public/seo/page?path=/istanbul/besiktas/akat-mah
// { data: { url_path, page_type, lang, index_state, canonical_url,
//   title_tag, meta_description, h1, intro_html, body_blocks[], faq[], schema_jsonld } }
// ---------------------------------------------------------------------------

import { withoutTestProducts } from "./testProduct";
import { seoPageTag } from "./revalidatePaths";
import { mediaUrl, mediaUrlOrNull, mediaDerivatives } from "./media";
import { formatMoney } from "./currency/format";
import { categoryTreeAttempts, fetchTreeViaAttempts, fetchCategoryRowById } from "./categoryTreeFetch";
import { lastResortInit } from "./fetchFallback";
import { ContentApiUnavailableError, isDefinitiveMiss, ProductApiUnavailableError } from "./productFetchOutcome";
import { fetchWithDeadline } from "./fetchWithDeadline";
import { globalReads } from "./global/readCoalesce.ts";
import { isPillarPage, productDetailToListItem } from "./showcaseBlocks.ts";
import { normalizeInternalPath, type RedirectMap } from "./internalHref.ts";
import { categoryUrlsResultOf, productUrlsResultOf, type CategoryUrlsResult, type ProductUrlsResult } from "./sitemapSources.ts";
import { CATEGORY_DEFAULT_SORT, CATEGORY_ORDER_DEADLINE_MS, CATEGORY_SORT_FALLBACK, createSortFallback, isSortRejectedStatus, settledWithin } from "./categorySort.ts";
export { finalPathOf, normalizeInternalPath, withMovedDistrictHrefs, type RedirectMap } from "./internalHref.ts";

// Backend origin (Render). Env ile override edilebilir.
const API_ORIGIN =
  process.env.NEXT_PUBLIC_API_ORIGIN ?? "https://cicekyolla-api.skyversal.xyz";

// Sunucu-tarafı okuma auth'u. Backend production'da authenticate + requireRole('viewer')
// istiyor → token'sız 401 → kategori/ürün ağacı boş kalır. Token SUNUCU-ONLY env'de
// tutulur (NEXT_PUBLIC değil → tarayıcıya sızmaz; tüm fetch'ler Server Component'te).
// API_READ_TOKEN set edilmezse header gönderilmez (auth kapalıysa yine çalışır).
// ISR çizimi mi? lib/requestPath.ts Next'in iç deposunu okur; modül TEMBEL yüklenir → bu dosyayı
// içe aktaran düz Node testleri Next iç yolunu çözmek zorunda kalmaz. Yüklenemezse false (bugünkü davranış).
async function staticRender(): Promise<boolean> {
  try {
    return (await import("./requestPath")).isStaticRender();
  } catch {
    return false;
  }
}

function apiHeaders(): Record<string, string> {
  const h: Record<string, string> = {};
  const token = process.env.API_READ_TOKEN;
  if (token) {
    h["Authorization"] = `Bearer ${token}`;
    h["x-user-role"] = "viewer";
  }
  return h;
}

// DAYANIKLILIK (9 Eyl 2026): süre sınırı + tek tekrar sarmalayıcısı — bkz.
// lib/fetchWithDeadline.ts (bağımsız modül; Node birim testi orada).
// Body bloğu — şu an yalnız "paragraph" tipi geliyor; ileride additive genişler.
export interface BodyBlock {
  type: string;
  text?: string;
  [key: string]: unknown;
}

// FAQ öğesi — şu an boş dizi ([]); M9.6'da dolacak. Şimdiden hazır.
export interface FaqItem {
  q?: string;
  a?: string;
  [key: string]: unknown;
}

// Public SEO sayfası DTO — endpoint'in döndürdüğü "data" objesi.
export interface SeoPublicPage {
  url_path: string;
  page_type: string;
  lang: string;
  index_state: string; // "index" | "noindex"
  canonical_url: string; // path döner (ör. "/istanbul/kadikoy") — domain YOK
  title_tag: string;
  meta_description: string;
  h1: string;
  intro_html: string | null;
  body_blocks: BodyBlock[];
  faq: FaqItem[];
  schema_jsonld: Record<string, unknown>;
  // ADDITIVE (Lokasyon SEO Merkezi): güncel içerik versiyonunun köken kaynağı.
  // Operatör-onaylı içeriği (bkz. lib/managedSeoContent.ts) konum şablonunun
  // önüne almak için kullanılır. Eski API alanı göndermezse undefined kalır
  // ve davranış öncekiyle birebir aynıdır.
  content_source?: string | null;
  // ADDITIVE (KATEGORİ YAYIN KURALI): sayfa bir SEO kaydından DEĞİL, kategori ağacından üretildiyse true
  // (lib/categoryPage.ts syntheticCategoryPage). Kayıtlı sayfada alan yoktur. Yalnız kategori sayfasının
  // robots kararında kullanılır: kayıtsız + ürünsüz sayfanın index'e verecek kendi içeriği yoktur.
  synthetic?: boolean;
}

/** Operatör vitrini ürün kartı: mevcut GET /api/products/:id. Aktif değil / stok 0 / kapak yok / hata → null (ürün atlanır). */
export async function fetchProductCardById(id: number): Promise<PublicProductListItem | null> {
  try {
    const res = await fetchWithDeadline(`${API_ORIGIN}/api/products/${encodeURIComponent(String(id))}`, { headers: apiHeaders(), next: { revalidate: 120 } }, 6_000);
    if (!res.ok) return null;
    const item = productDetailToListItem((await res.json()) as PublicProductDetail);
    if (!item) return null;
    return { ...item, cover_image_url: mediaUrlOrNull(item.cover_image_url), cover_derivatives: mediaDerivatives(item.cover_derivatives) };
  } catch {
    return null;
  }
}

// Tek sayfa çeker. published değilse backend not_found döndürür → null.
export async function fetchSeoPage(
  path: string,
  /** EK (ADMİN TEK MERKEZ): Global yüzeyler kategori bloğunu Data Cache'siz okur (globalNoStore sözleşmesi). */
  opts?: { noStore?: boolean },
): Promise<SeoPublicPage | null> {
  const url = `${API_ORIGIN}/api/public/seo/page?path=${encodeURIComponent(
    path
  )}`;

  let res: Response;
  try {
    // DAYANIKLILIK: 6 sn süre sınırı + tek tekrar (bkz. fetchWithDeadline).
    res = await fetchWithDeadline(url, opts?.noStore ? { headers: apiHeaders(), cache: "no-store" } : {
      headers: apiHeaders(),
      // ISR: sayfayı belirli aralıkla yeniden üret (public site tazeliği).
      // EK (27 Eki 2026): panel kaydında API /api/revalidate ile bu etiketi anında geçersizler.
      next: { revalidate: 300, tags: [seoPageTag(path)] },
    }, 6_000);
  } catch {
    return null;
  }

  if (!res.ok) return null;

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return null;
  }

  // Zarf: { data: {...} } — not_found ise { error: "not_found" }.
  const data = (json as { data?: SeoPublicPage } | null)?.data;
  if (!data || typeof data.url_path !== "string") return null;

  return data;
}

/** fetchSeoPage()'in hatayı bildiren hâli: ok=false → kayıt OKUNAMADI ("kayıt yok" demek değildir). */
export interface SeoPageResult {
  ok: boolean;
  page: SeoPublicPage | null;
}

/**
 * EK (SEO YAYIN ZİNCİRİ — hreflang ailesi): fetchSeoPage() ile AYNI istek (aynı önbellek
 * kaydı); fark yalnız sonucun "yanıt geldi, kayıt yok" (ok=true, page=null) ile "okunamadı"
 * (ok=false: ağ / zaman aşımı / 404 dışı hata / bozuk gövde) ayrımını taşımasıdır.
 * fetchSeoPage() DEĞİŞMEDİ.
 */
export async function fetchSeoPageChecked(path: string): Promise<SeoPageResult> {
  const url = `${API_ORIGIN}/api/public/seo/page?path=${encodeURIComponent(path)}`;
  try {
    const res = await fetchWithDeadline(url, { headers: apiHeaders(), next: { revalidate: 300, tags: [seoPageTag(path)] } }, 6_000);
    if (res.status === 404) return { ok: true, page: null };
    if (!res.ok) return { ok: false, page: null };
    const data = ((await res.json()) as { data?: SeoPublicPage } | null)?.data;
    return { ok: true, page: data && typeof data.url_path === "string" ? data : null };
  } catch {
    return { ok: false, page: null };
  }
}

// ---------------------------------------------------------------------------
// PUBLIC HTML SITE MAP — yalnız yayındaki gerçek SEO envanteri.
// ---------------------------------------------------------------------------
export type SeoInventoryPageType =
  | "city" | "district" | "neighborhood" | "category" | "product"
  | "category_location" | "product_location" | "special_day" | "brand" | "delivery_info";

export interface SeoInventoryItem {
  page_type: SeoInventoryPageType;
  url_path: string;
  index_state: "index" | "noindex";
  updated_at: string;
  title: string | null;
}

// ADDITIVE — lokasyon şablonu çapraz bağlantı bloğu (HATA 3): sabit 5 linkli
// blok yerine, bir ilin GERÇEK ilçe envanterinden türetilen isim/slug listesi.
// Yeni bir uç İCAT EDİLMEDİ — mevcut fetchSeoInventory()'nin filtrelenmiş hali.
export interface CityDistrictSummary {
  slug: string;
  name: string;
  /** ADDITIVE (Maltepe ailesi): sayfanın GERÇEK (taşınmış) adresi; yoksa /{il}/{slug}. */
  href?: string;
}

// ── EK (MALTEPE AİLESİ) — iç bağları yönetilen 301'in SON hedefine çözme ────
// Bir ilçe/mahalle satırı "URL değiştir" ile taşındığında (ör. /istanbul/maltepe →
// /maltepe-cicek-siparisi) hiyerarşik adres üreten listeler eski adresi basmaya
// devam eder (301'e bağ). Burada MEVCUT public uçtan (GET /api/public/redirects,
// middleware'in kullandığı aynı harita) yalnız aktif kaynak→hedef çiftleri okunur;
// hata/boş → boş harita = bugünkü davranış birebir.
const EMPTY_REDIRECTS: RedirectMap = new Map();


export async function fetchRedirectMap(): Promise<RedirectMap> {
  try {
    const res = await fetchWithDeadline(`${API_ORIGIN}/api/public/redirects`, { next: { revalidate: 300 } }, 3_000);
    if (!res.ok) return EMPTY_REDIRECTS;
    const json = (await res.json()) as { redirects?: Array<{ from?: string; to?: string }> };
    const map = new Map<string, string>();
    for (const r of json.redirects ?? []) {
      if (!r?.from || !r?.to) continue;
      const from = normalizeInternalPath(r.from);
      const to = normalizeInternalPath(r.to);
      if (from !== to) map.set(from, to);
    }
    return map;
  } catch {
    return EMPTY_REDIRECTS;
  }
}


/** SEO envanterindeki başlık kalıplarından ("{Ad} Çiçek Gönder",
 * "{Ad} Çiçekçi ve Çiçek Siparişi", "{Ad} Çiçekçi — {Ad} Çiçek Siparişi | ÇiçekYolla")
 * gerçek (Türkçe karakterli) yer adını çıkarır. Slug'lar diyakritik taşımadığı
 * için ad KESİNLİKLE başlıktan türetilmeli — slug'tan tahmin edilmez. */
function placeNameFromTitle(title: string | null, fallbackSlug: string): string {
  if (!title) return fallbackSlug;
  const cleaned = title
    .split(" | ")[0]
    .split(" — ")[0]
    .replace(/\s+Mahallesi\s+Çiçek\s+Gönder\s*$/i, "")
    .replace(/\s+Çiçek\s+Gönder\s*$/i, "")
    .replace(/\s+Çiçekçi\s+ve\s+Çiçek\s+Siparişi\s*$/i, "")
    .replace(/\s+Çiçek\s+Siparişi\s*$/i, "")
    .replace(/\s+Çiçekçi\s*$/i, "")
    .trim();
  return cleaned || fallbackSlug;
}

// ── EK (PERF, 9 Eyl 2026) — süreç içi envanter anlık görüntüsü, ADDITIVE ────
// /api/public/seo/inventory ~11,3 MB (74.074 kayıt). Vercel Data Cache 2 MB
// üstünü SAKLAMAZ; Next'in istek içi fetch tekilleştirmesi de bu boyutu
// tutmuyor → her ilçe sayfası üretiminde envanter Render'dan İKİ kez (statik
// üretimin iki render geçişi) çekilip parse ediliyordu (ölçüm: 2 × ~1,35 sn).
// Burada tam liste 5 dk süreyle süreç içinde tutulur; eşzamanlı istekler tek
// çağrıyı paylaşır. Boş sonuç (API hatası) yalnız 30 sn saklanır ki geçici bir
// kesinti çapraz bağlantıları 5 dk boyunca silmesin. fetchSeoInventory() ve
// türetme mantığı DEĞİŞMEDİ; sitemap kendi yolunu kullanmaya devam eder.
const INVENTORY_SNAPSHOT_TTL_MS = 5 * 60_000;
const INVENTORY_EMPTY_TTL_MS = 30_000;
let inventorySnapshot: { items: SeoInventoryItem[]; expiresAt: number } | null = null;
let inventoryInflight: Promise<SeoInventoryItem[]> | null = null;

async function inventoryForCrossLinks(): Promise<SeoInventoryItem[]> {
  if (inventorySnapshot && inventorySnapshot.expiresAt > Date.now()) return inventorySnapshot.items;
  if (!inventoryInflight) {
    inventoryInflight = fetchSeoInventory()
      .then((items) => {
        inventorySnapshot = {
          items,
          expiresAt: Date.now() + (items.length > 0 ? INVENTORY_SNAPSHOT_TTL_MS : INVENTORY_EMPTY_TTL_MS),
        };
        return items;
      })
      .finally(() => { inventoryInflight = null; });
  }
  return inventoryInflight;
}

/** Mahalle → pillar üst sayfa: yayınlı /{ilçe}-cicek-siparisi (category_location) varsa yolu, yoksa null.
 *  Küçük mevcut uç (fetchSeoPage, revalidate 300); envanter ÇEKİLMEZ. Aynı ilçenin mahalleleri aynı URL'yi ister → fetch önbelleği paylaşılır. */
export async function findPillarPath(districtSlug: string): Promise<string | null> {
  if (!/^[a-z0-9-]+$/.test(districtSlug)) return null;
  const want = `/${districtSlug}-cicek-siparisi`;
  const page = await fetchSeoPage(want);
  return isPillarPage(page, want) ? want : null;
}

/** Bir ilin (citySlug) TÜM ilçelerini gerçek SEO envanterinden döner —
 * hardcoded liste YOK, veri büyüdükçe/değiştikçe otomatik güncel kalır. */
export async function fetchCityDistricts(citySlug: string): Promise<CityDistrictSummary[]> {
  // PERF: tam envanter yerine süreç içi anlık görüntü (yukarı bkz.). Türetme aynı.
  const [inventory, redirects] = await Promise.all([inventoryForCrossLinks(), fetchRedirectMap()]);
  const prefix = `/${citySlug}/`;
  const seen = new Set<string>();
  const out: CityDistrictSummary[] = [];
  for (const item of inventory) {
    if (item.page_type !== "district" || item.index_state !== "index") continue;
    if (!item.url_path.startsWith(prefix)) continue;
    const rest = item.url_path.slice(prefix.length);
    if (rest.includes("/") || rest.length === 0) continue; // yalnız il/ilçe derinliği
    if (seen.has(rest)) continue;
    seen.add(rest);
    const moved = redirects.get(item.url_path);
    out.push(moved ? { slug: rest, name: placeNameFromTitle(item.title, rest), href: moved } : { slug: rest, name: placeNameFromTitle(item.title, rest) });
  }
  // EK (MALTEPE AİLESİ): "URL değiştir" ile hiyerarşik olmayan adrese taşınmış ilçe (ör. /maltepe-cicek-siparisi) listeden DÜŞMEZ:
  // kaynak /{il}/{ilçe} olan yönetilen 301'in hedefi envanterde yayınlı ilçe ise, hedef adresiyle listelenir.
  if (redirects.size > 0) {
    const byPath = new Map(inventory.map((i) => [i.url_path, i]));
    for (const [from, to] of redirects) {
      if (!from.startsWith(prefix)) continue;
      const slug = from.slice(prefix.length);
      if (!slug || slug.includes("/") || seen.has(slug)) continue;
      const item = byPath.get(to);
      if (!item || item.page_type !== "district" || item.index_state !== "index") continue;
      seen.add(slug);
      out.push({ slug, name: placeNameFromTitle(item.title, slug), href: to });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

// ADDITIVE (SITEMAP): mahalle sitemap shard kaynağı.
// /api/public/seo/inventory, 70 bin mahalle yayına açıldıktan sonra ~10,8 MB'a
// çıktı. Sitemap'in ihtiyacı olan veri bunun küçük bir dilimi; bu uç yalnız
// published+index mahalle URL'lerini sayfalı ve kompakt ([url, lastmod]) döner.
// fetchSeoInventory() DEĞİŞMEDİ — diğer sitemap tipleri aynı yolu kullanır.
export interface NeighborhoodUrlPage {
  total: number;
  items: Array<[string, string]>;
}

export async function fetchNeighborhoodUrlPage(
  limit: number,
  offset: number,
): Promise<NeighborhoodUrlPage> {
  const url = `${API_ORIGIN}/api/public/seo/neighborhood-urls?limit=${limit}&offset=${offset}`;
  try {
    const res = await fetch(url, { next: { revalidate: 300 } });
    if (!res.ok) return { total: 0, items: [] };
    const json = (await res.json()) as { data?: NeighborhoodUrlPage };
    const data = json?.data;
    return {
      total: Number(data?.total) || 0,
      items: Array.isArray(data?.items) ? data.items : [],
    };
  } catch {
    return { total: 0, items: [] };
  }
}

export async function fetchSeoInventory(): Promise<SeoInventoryItem[]> {
  const url = `${API_ORIGIN}/api/public/seo/inventory`;
  try {
    // DAYANIKLILIK: ~11 MB yanıt normalde 1,3–1,7 sn; 12 sn sınır + tek tekrar.
    const res = await fetchWithDeadline(url, { next: { revalidate: 300 } }, 12_000);
    if (!res.ok) return [];
    const json = await res.json() as { data?: SeoInventoryItem[] };
    return Array.isArray(json?.data) ? json.data : [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// EK (SEO YAYIN ZİNCİRİ) — ADDITIVE: sitemap için "checked" okumalar.
// Yukarıdaki fetchSeoInventory() / fetchNeighborhoodUrlPage() DEĞİŞMEDİ (hata →
// boş değer; çapraz bağlantı ve shard sayımı aynı yolu kullanır). Buradaki
// varyantlar hatayı BİLDİRİR: sitemap rotası upstream hatasında boş 200 yerine
// 503 verebilsin (karar: lib/sitemapSources.ts). Hepsi süre sınırlıdır.
// ---------------------------------------------------------------------------
export type { ProductUrlRow, ProductUrlsResult } from "./sitemapSources.ts";

/**
 * Aktif ürünlerin sitemap satırları — GET /api/public/seo/product-urls
 * (ürün başına tek satır; products.xml ve images.xml'in tek kaynağı).
 * 404 = uç henüz yayında değil ("missing"); ağ/zaman aşımı/200 dışı/bozuk gövde
 * = "failed". İki durumda da çağıran bugünkü envanter yoluna düşer.
 * EK: 200 gelip kullanılamayan ya da EKSİK yanıt (geçersiz yollu satır, `total` > satır
 * sayısı, 50.000 sınırı) günlüğe yazılır — sessiz kayıp olmaz (karar: lib/sitemapSources.ts).
 */
export async function fetchProductUrls(): Promise<ProductUrlsResult> {
  const url = `${API_ORIGIN}/api/public/seo/product-urls`;
  try {
    // DAYANIKLILIK: 8 sn süre sınırı. Süre dolarsa TEKRAR DENENMEZ (çağıran envanter yoluna
    // düşer; o okumanın kendi sınırı var → en kötü toplam bekleme 16 sn değil 8 sn artar).
    // Kopan soket gibi hızlı hatalar bir kez tekrar denenir (bkz. fetchWithDeadline).
    const res = await fetchWithDeadline(url, { next: { revalidate: 300 } }, 8_000, fetch, false);
    const result = res.status !== 200 ? productUrlsResultOf(res.status, null) : productUrlsResultOf(200, await res.json());
    if (result.state !== "missing" && result.warning) console.warn(`[sitemap] product-urls: ${result.warning}`);
    return result;
  } catch {
    return { state: "failed" };
  }
}

export type { CategoryUrlRow, CategoryUrlsResult } from "./sitemapSources.ts";

/**
 * EK (KATEGORİ YASASI): yayınlı + index kategorilerin sitemap satırları ve aktif ürün sayıları —
 * GET /api/public/seo/category-urls (YENİ uç; bugünkü API'de 404 → "missing").
 * categories.xml yalnız en az bir aktif ürün listeleyen kategoriyi taşır (karar: lib/sitemapSources.ts).
 * FAIL-OPEN: 404 / ağ / zaman aşımı / 200 dışı / eksik ya da kullanılamayan yanıt → çağıran bugünkü
 * envanter mantığına düşer. 8 sn süre sınırı; süre dolunca TEKRAR DENENMEZ (fetchProductUrls ile aynı).
 */
export async function fetchCategoryUrls(): Promise<CategoryUrlsResult> {
  const url = `${API_ORIGIN}/api/public/seo/category-urls`;
  try {
    const res = await fetchWithDeadline(url, { next: { revalidate: 300 } }, 8_000, fetch, false);
    const result = res.status !== 200 ? categoryUrlsResultOf(res.status, null) : categoryUrlsResultOf(200, await res.json());
    if (result.state === "failed" && result.warning) console.warn(`[sitemap] category-urls: ${result.warning}`);
    return result;
  } catch {
    return { state: "failed" };
  }
}

/** fetchSeoInventory()'nin hatayı bildiren hâli: ok=false → envanter OKUNAMADI (boş liste "kayıt yok" demek değildir). */
export interface SeoInventoryResult {
  ok: boolean;
  items: SeoInventoryItem[];
}

export async function fetchSeoInventoryChecked(): Promise<SeoInventoryResult> {
  const url = `${API_ORIGIN}/api/public/seo/inventory`;
  try {
    // fetchSeoInventory() ile aynı istek (aynı önbellek anahtarı): 12 sn sınır + tek tekrar.
    const res = await fetchWithDeadline(url, { next: { revalidate: 300 } }, 12_000);
    if (!res.ok) return { ok: false, items: [] };
    const json = await res.json() as { data?: SeoInventoryItem[] };
    return Array.isArray(json?.data) ? { ok: true, items: json.data } : { ok: false, items: [] };
  } catch {
    return { ok: false, items: [] };
  }
}

/** fetchNeighborhoodUrlPage()'in hatayı bildiren hâli: null = sayfa OKUNAMADI. */
export async function fetchNeighborhoodUrlPageChecked(
  limit: number,
  offset: number,
): Promise<NeighborhoodUrlPage | null> {
  const url = `${API_ORIGIN}/api/public/seo/neighborhood-urls?limit=${limit}&offset=${offset}`;
  try {
    // 10.000 kayıtlık sayfa ≈ 0,62 MB; 10 sn sınır + tek tekrar.
    const res = await fetchWithDeadline(url, { next: { revalidate: 300 } }, 10_000);
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: NeighborhoodUrlPage };
    const data = json?.data;
    if (!data || !Array.isArray(data.items)) return null;
    return { total: Number(data.total) || 0, items: data.items };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// DELIVERY ZONES — canlı teslimat bölgeleri (ADDITIVE).
// Admin Delivery Motor'daki aktif bölgeler; anasayfa "Teslimat Bölgeleri"
// bölümü ve /{il}/{ilçe} SEO landing'leri tüketir. Auth GEREKMEZ (public uç).
// ---------------------------------------------------------------------------
export interface DeliveryZoneDistrict {
  name: string;
  slug: string;
  same_day: boolean;
  /** ADDITIVE (Maltepe ailesi): taşınmış ilçenin GERÇEK adresi (yönetilen 301 hedefi); yoksa /{il}/{slug}. */
  href?: string;
}
export interface DeliveryZoneCity {
  city: string;
  city_slug: string;
  same_day: boolean;
  districts: DeliveryZoneDistrict[];
}


export async function fetchDeliveryZones(): Promise<DeliveryZoneCity[]> {
  const url = `${API_ORIGIN}/api/public/delivery/zones`;
  let res: Response;
  try {
    // DAYANIKLILIK: 6 sn süre sınırı + tek tekrar (bkz. fetchWithDeadline).
    res = await fetchWithDeadline(url, { next: { revalidate: 300 } }, 6_000);
  } catch {
    return [];
  }
  if (!res.ok) return [];
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return [];
  }
  const data = (json as { data?: DeliveryZoneCity[] } | null)?.data;
  return Array.isArray(data) ? data : [];
}

// ---------------------------------------------------------------------------
// CATEGORY TREE — canlı Category Center okuması
// ---------------------------------------------------------------------------
// MEVCUT okuma mekanizmasının BİREBİR aynısını kullanır (aynı API_ORIGIN, aynı
// { data } zarfı, aynı revalidate). YENİ endpoint ÜRETİLMEZ; admin panelin
// okuduğu canlı yol tüketilir. Okuma yolu env ile verilir (tıpkı API_ORIGIN
// gibi) → kod değişmeden canlıya bağlanır, kategori verisi frontend'de TUTULMAZ.
//
// Kurulum: Vercel env → NEXT_PUBLIC_CATEGORIES_PATH = <admin'in kategori okuma path'i>
//   (ör. admin Network sekmesinde 266 kategoriyi döndüren istek yolu).
// Env set edilmezse fetchCategoryTree() null döner → çağıranlar mevcut
// davranışa güvenle geri düşer (production bozulmaz).

// Kategori ağacı TEK KAYNAK: backend public REST → GET /api/categories (nested tree).
// Env-gate KALDIRILDI — bu uç kesin mevcut (server.ts: app.use('/api/categories',
// publicCategoriesRouter)). Env yalnız override için; varsayılan gerçek uçtur.
// Böylece public ağaç HER ZAMAN admin Category Center ile aynı kaynaktan beslenir.
const CATEGORIES_PATH = process.env.NEXT_PUBLIC_CATEGORIES_PATH ?? "/api/categories";

// Category Center düğümü — ekranda DOĞRULANMIŞ alanlar (name, slug) zorunlu;
// hiyerarşi/SEO/görsel/durum alanları opsiyonel ve şemaya göre esnektir.
// Backend kategori ağacını DEĞİŞTİRMEZ; yalnızca olduğu gibi okur.
export interface CategoryNode {
  name: string;
  slug: string;
  parent_slug?: string | null;
  children?: CategoryNode[];
  status?: string;
  [key: string]: unknown;
}

// TEK KAYNAK kategori görünürlük kuralı. Status enum: draft|active|passive|archived.
// İş kararı: müşteriye 'passive' ve 'archived' GİZLENİR; 'draft' (Taslak) ve 'active'
// GÖRÜNÜR. Sebep: mevcut katalogun tamamı Taslak durumunda ve yayında olması isteniyor.
// (Kesin active-only istenirse tek satır: `s === "active"`.)
export function isCategoryVisible(node: { status?: unknown }): boolean {
  const s = typeof node?.status === "string" ? node.status.toLowerCase() : "";
  return s !== "passive" && s !== "archived";
}

// Canlı kategori ağacını çeker. Env path yoksa veya backend not_found/hata
// dönerse null → çağıran taraf mevcut kaynağa güvenle geri düşer.
// MALİYET KAÇAĞI #1 (2 Eyl 2026): tam ağaç ~3,46 MB (telde ~855 KB). Vercel Data
// Cache 2 MB üstünü SAKLAMAZ → `revalidate: 300` etkisizdi; her sayfa üretimi
// Render'dan tam ağacı çekiyordu (12 saatte 62 bin çağrı, önbellek 0). Çözüm
// ADDITIVE: önce HAFİF uç (/api/categories/public-tree — aynı ağaç, aynı sıra,
// yalnız vitrinin okuduğu alanlar; ~66 KB → Data Cache'e girer). API eski
// sürümdeyse (404) ya da kesintide mevcut tam ağaca düşülür → deploy sırasından
// bağımsız, bugünkü davranış korunur. Kategori sayfasının SEO fallback'i
// (description/faq_json/seo_*) tek kayıt için fetchCategoryById ile okunur.
export async function fetchCategoryTree(): Promise<CategoryNode[] | null> {
  // Deneme sırası ve dayanıklılık kuralı lib/categoryTreeFetch.ts'te (saf, testli):
  // hafif uç (revalidate 300) → tam ağaç (revalidate 300) → tam ağaç no-store.
  // Son çare (3. deneme) ISR çiziminde no-store değil, önbellekli tekrar (lib/fetchFallback.ts).
  const attempts = categoryTreeAttempts(API_ORIGIN, CATEGORIES_PATH, apiHeaders());
  const last = attempts[attempts.length - 1];
  last.init = lastResortInit(await staticRender(), apiHeaders(), 300);
  return fetchTreeViaAttempts<CategoryNode>(attempts);
}

/**
 * Tek kategori kaydı (GET /api/categories/:id — mevcut sözleşme, ENRICHED alanlar:
 * description, faq_json, seo_title, seo_description, h1_title, is_indexable …).
 * Yalnız kategori sayfasının SEO fallback'i için, gerektiğinde çağrılır.
 * Zarf esnek ({ data } ya da düz nesne); 404/hata → null, fırlatmaz.
 */
export async function fetchCategoryById(id: number): Promise<Record<string, unknown> | null> {
  return fetchCategoryRowById(API_ORIGIN, CATEGORIES_PATH, apiHeaders(), id);
}

// ---------------------------------------------------------------------------
// ÜRÜN (Product) — ADDITIVE. Admin Ürün Merkezi → API → DB → BURASI → müşteri.
// Backend: GET /api/products/slug/:slug → düz nesne {product, seo, categories,
// images, variants} (envelope YOK, 404 → not found). Sözleşme DEĞİŞMEZ.
// Yalnız 'active' ürün public'te gösterilir (çağıran tarafta gate edilir).
// ---------------------------------------------------------------------------

export interface PublicProductCore {
  id: number; name: string; slug: string;
  short_description: string | null; long_description: string | null;
  sku: string | null; barcode: string | null;
  price_minor: string | number; sale_price_minor: string | number | null; currency: string;
  stock_quantity: number; status: string; product_type: string;
  same_day_available: boolean; delivery_scope: string;
  /** Teslimat profili kodu (backend delivery_model_code); profil yoksa null = kargoya KAPALI. */
  delivery_model_code?: string | null;
  height_cm: number | null; width_cm: number | null;
  is_featured: boolean; is_bestseller: boolean; is_new: boolean;
}
export interface PublicProductSeo {
  meta_title: string | null; meta_description: string | null; canonical_url: string | null;
  og_title: string | null; og_description: string | null; og_image: string | null;
}
export interface MediaDerivatives { webp?: string; avif?: string; responsive?: Record<string, string> }
export interface PublicProductImage { id: number; url: string; alt: string | null; role: string; sort_order: number; blurhash?: string | null; derivatives?: MediaDerivatives | null; }
export interface PublicProductVariant {
  id: number; title: string; sku: string | null;
  price_minor: string | number | null; sale_price_minor: string | number | null;
  stock_quantity: number; status: string;
}
export interface PublicProductCategory { category_id: number; is_primary: boolean; }
export interface PublicProductDetail {
  product: PublicProductCore;
  seo: PublicProductSeo | null;
  categories: PublicProductCategory[];
  images: PublicProductImage[];
  variants: PublicProductVariant[];
}

export interface PublicProductSeoContent {
  faq_json?: Array<{ q?: string | null; a?: string | null }> | null;
}

/**
 * Tek ürünü slug ile çeker. 404/hata veya 'active' değilse null (public gizler).
 * `strict` verilirse API'ye ULAŞILAMAMA (5xx, ağ hatası, yetki/hız sınırı) null yerine
 * ProductApiUnavailableError fırlatır — "ürün yok" ile karışmasın (lib/productFetchOutcome.ts).
 * Varsayılan çağrı (strict yok) eskisi gibi her durumda null döner.
 */
export async function fetchProductBySlug(slug: string, opts?: { strict?: boolean }): Promise<PublicProductDetail | null> {
  const url = `${API_ORIGIN}/api/products/slug/${encodeURIComponent(slug)}`;
  const attempts: RequestInit[] = [
    { headers: apiHeaders(), next: { revalidate: 120 } } as RequestInit,
    lastResortInit(await staticRender(), apiHeaders(), 120),
  ];
  let unreachable = false;
  for (const init of attempts) {
    try {
      const res = await fetch(url, init);
      if (!res.ok) {
        // API kesin "yok" dediyse tekrar denemeye gerek yok; aksi hâlde ulaşılamadı say.
        if (isDefinitiveMiss(res.status)) return null;
        unreachable = true;
        continue;
      }
      const data = (await res.json()) as PublicProductDetail;
      if (!data?.product || data.product.status !== "active") return null;
      // TEK FİYAT KURALI: müşteriye yalnız SATIN ALINABİLİR (status="active") varyantlar
      // gösterilir — sipariş motoru (ordersRepository.create) da yalnız aktif varyantı
      // fiyatlar. Taslak varyantlar (AI "Taslak Hazırla" ×1/1,25/1,5) PDP'ye sızmaz;
      // aksi hâlde ₺1 placeholder varsayılan seçim oluyor ve checkout 409 alıyordu.
      if (Array.isArray(data.variants)) data.variants = data.variants.filter((v) => v.status === "active");
      if (Array.isArray(data.images)) {
        data.images = data.images.map((im) => ({ ...im, url: mediaUrl(im.url), derivatives: mediaDerivatives(im.derivatives) }));
      }
      return data;
    } catch {
      // Render'ın geçici 502/cold-start hatasında no-store tekrarını dene.
      unreachable = true;
    }
  }
  if (opts?.strict === true && unreachable) throw new ProductApiUnavailableError(slug);
  return null;
}

/** Ürün sayfası için: API'ye ulaşılamazsa null (→ 404) değil hata (→ eski sayfa / 5xx). */
export function fetchProductBySlugStrict(slug: string): Promise<PublicProductDetail | null> {
  return fetchProductBySlug(slug, { strict: true });
}

/** Ürün SEO sekmesinde kaydedilmiş müşteri-facing SSS içeriği. */
export async function fetchProductSeoById(id: string | number): Promise<PublicProductSeoContent | null> {
  try {
    const res = await fetch(`${API_ORIGIN}/api/products/${encodeURIComponent(String(id))}/seo`, {
      headers: apiHeaders(),
      next: { revalidate: 120 },
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicProductSeoContent;
  } catch {
    return null;
  }
}

/** minor (kuruş) → "₺1.240" biçimi (TR).
 *  Tek biçimlendiriciye devreder; ÇIKTI BİREBİR AYNIDIR (TRY regresyonu yok).
 *  Para birimine DUYARSIZDIR — sunucuda / TRY bağlamında kullanılır. Seçili para
 *  biriminde göstermek için `<Price minor={...} />` ya da `useCurrency().money`. */
export function formatMinorTRY(v: string | number | null | undefined): string {
  return formatMoney(v, "TRY", "tr-TR");
}

// ---------------------------------------------------------------------------
// ÜRÜN LİSTESİ — ADDITIVE. Homepage rail'leri + kategori grid'i gerçek katalogdan.
// Backend: GET /api/products?status=active&is_bestseller=true&page_size=8
//   → { data: ProductListItem[], pagination }. cover_image_url + flags döner.
// Admin Ürün Merkezi'ndeki is_bestseller/is_featured/is_new toggle'ları BURAYI besler.
// Mock/hardcode YOK — kayıt yoksa boş dizi (çağıran bölümü gizler).
// ---------------------------------------------------------------------------

export interface PublicProductListItem {
  id: number; name: string; slug: string;
  price_minor: string | number; sale_price_minor: string | number | null;
  currency: string; status: string; product_type: string;
  is_featured: boolean; is_bestseller: boolean; is_new: boolean;
  stock_quantity: number; cover_image_url: string | null; primary_category_id: number | null;
  same_day_available?: boolean; delivery_scope?: string;
  /** Teslimat profili kodu (backend delivery_model_code); yok/null = kargoya KAPALI. */
  delivery_model_code?: string | null;
  cover_blurhash?: string | null; cover_derivatives?: MediaDerivatives | null;
}
export interface PublicProductListParams {
  is_bestseller?: boolean; is_featured?: boolean; is_new?: boolean;
  category_id?: number; page_size?: number;
  q?: string; // metin arama (backend /api/products?q= destekler)
  product_type?: string; // flower|plant|wreath|artificial|gift|service
  same_day_available?: boolean;
  delivery_scope?: "istanbul" | "turkiye" | "regional";
  /** TEK OTORİTE: teslimat profili (product_delivery_profiles). cargo_capable = cargo ∪ same_day_and_cargo. */
  delivery_model?: "same_day_courier" | "cargo" | "same_day_and_cargo" | "cargo_capable";
  /** true → veri önbelleği atlanır (Kargo Merkezi kararı anında yansısın: kargo kategorisi / alternatif listesi). */
  fresh?: boolean;
  /** EK: "category_order" = operatörün elle kategori sırası (category_id ile; lib/categorySort.ts). */
  sort?: "created_at_desc" | "price_asc" | "price_desc" | "name_asc" | "category_order";
}

// EK (TEK KATEGORİ SIRASI): "API varsayılan kategori sırasını tanımıyor" notu — süreç içi, 5 dk
// (kural ve gerekçe: lib/categorySort.ts). Yalnız fetchProductsPaged kullanır.
const categorySortFallback = createSortFallback();

export async function fetchProducts(params: PublicProductListParams = {}): Promise<PublicProductListItem[]> {
  return (await fetchProductsPaged(params)).items;
}

export interface ProductPage {
  items: PublicProductListItem[];
  pagination: { page: number; page_size: number; total: number; total_pages: number };
  /**
   * EK (KATEGORİ YASASI): true = API bu istek için GERÇEKTEN yanıt verdi ve `pagination` yanıttan
   * geliyor. Okuma başarısız olduğunda dönen yedek sayfa (total 0) bu alanı TAŞIMAZ → "kategori
   * boş" ile "okunamadı" ayrışır (karar: lib/categoryPagination.ts isConfirmedEmptyListing).
   */
  answered?: boolean;
}

/** Sayfalı ürün listesi (kategori grid'i sıralama + sayfalama için). */
export async function fetchProductsPaged(params: PublicProductListParams & { page?: number } = {}): Promise<ProductPage> {
  const empty: ProductPage = { items: [], pagination: { page: 1, page_size: params.page_size ?? 8, total: 0, total_pages: 1 } };
  const q = new URLSearchParams();
  q.set("status", "active");
  q.set("page_size", String(params.page_size ?? 8));
  if (params.page && params.page > 1) q.set("page", String(params.page));
  if (params.is_bestseller) q.set("is_bestseller", "true");
  if (params.is_featured) q.set("is_featured", "true");
  if (params.is_new) q.set("is_new", "true");
  if (params.category_id) q.set("category_id", String(params.category_id));
  if (params.q && params.q.trim()) q.set("q", params.q.trim());
  if (params.product_type) q.set("product_type", params.product_type);
  if (params.same_day_available) q.set("same_day_available", "true");
  if (params.delivery_scope) q.set("delivery_scope", params.delivery_scope);
  if (params.delivery_model) q.set("delivery_model", params.delivery_model);
  // EK (TEK KATEGORİ SIRASI): API'nin varsayılan kategori sırasını tanımadığı biliniyorsa (taze not)
  // istek doğrudan bugünkü sırayla gider; aksi hâlde istenen sıra aynen gönderilir.
  let sort = categorySortFallback.effective(params.sort);
  if (sort) q.set("sort", sort);
  let url = `${API_ORIGIN}/api/products?${q.toString()}`;
  const attempts = params.fresh
    ? [{ headers: apiHeaders(), cache: "no-store" as const }]
    : [
      { headers: apiHeaders(), next: { revalidate: 120 } } as RequestInit,
      // Son çare ISR çiziminde no-store değil, önbellekli tekrar (lib/fetchFallback.ts).
      lastResortInit(await staticRender(), apiHeaders(), 120),
    ];
  for (const init of attempts) {
    try {
      // EK (TEK KATEGORİ SIRASI — deploy sırası güvenliği): API sort=category_order'ı henüz
      // tanımıyorsa (bugünkü API: 422) AYNI istek bugünkü sıralamayla (created_at_desc) BİR KEZ
      // tekrarlanır → URL bugünkü isteğin aynısıdır, sayfa bugünkü gibi çizilir. Her çağıran
      // (kategori SSR'ı, sonsuz kaydırma, PDP ilgili ürünler) bu tek noktadan yararlanır.
      // Not yalnız tekrar BAŞARILIYSA ve sıra sözleşmeye uygun istendiyse (category_id ile)
      // düşülür: başka bir parametrenin reddi "API bu sırayı tanımıyor" sayılmaz.
      // EK (FAIL-OPEN — her başarısızlık): API'nin bu sırayı tanıdığı BİLİNMİYORKEN varsayılan sıra
      // isteği yalnız ret (422) ile değil, HANGİ nedenle olursa olsun sonuç vermezse (ağ hatası, 5xx,
      // CATEGORY_ORDER_DEADLINE_MS içinde yanıt yok) bugünkü isteğe geçilir — AYNI `init` ile: bugünkü
      // isteğin Data Cache kaydı (bayat da olsa) kullanılır, API kesintisinde liste boşalmaz. Geçiş
      // kalıcıdır: bu çağrının ikinci (no-store) denemesi de bugünkü isteği gönderir → akış bugünkü
      // iki denemenin aynısıdır. Süre sınırı AbortSignal'sız (lib/categorySort.ts settledWithin):
      // istek içi tekilleştirme bozulmaz.
      // EK (KABUL NOTU): API bu sırayı kabul ettiyse (taze not) akış bugünkü isteğin akışıyla BİREBİR
      // aynıdır — süre sınırı yok, hata olursa aynı istek ikinci denemede (no-store) yinelenir; liste
      // bugünkü sıraya çevrilmez (sayfalar arasında sıra karışmaz). Yalnız ret (API geri alındı) geçirir.
      let res: Response;
      if (sort === CATEGORY_DEFAULT_SORT) {
        const known = categorySortFallback.accepted();
        const tried = await settledWithin(fetch(url, init), known ? null : CATEGORY_ORDER_DEADLINE_MS);
        const rejected = !!tried && isSortRejectedStatus(tried.status);
        if (tried && tried.ok) {
          categorySortFallback.noteAccepted();
          res = tried;
        } else if (known && !rejected) {
          continue;
        } else {
          sort = CATEGORY_SORT_FALLBACK;
          q.set("sort", sort);
          url = `${API_ORIGIN}/api/products?${q.toString()}`;
          res = await fetch(url, init);
          if (rejected && res.ok && params.category_id) categorySortFallback.noteRejected();
        }
      } else {
        res = await fetch(url, init);
      }
      if (!res.ok) continue;
      const json = (await res.json()) as ProductPage;
      const rawItems = Array.isArray(json?.items) ? json.items : Array.isArray((json as unknown as { data?: PublicProductListItem[] })?.data) ? (json as unknown as { data: PublicProductListItem[] }).data : [];
      // EK (TEST ÜRÜNÜ): test ürünü herkese açık liste / arama / ürün akışında gösterilmez (lib/testProduct.ts).
      const items = withoutTestProducts(rawItems).map((it) => ({ ...it, cover_image_url: mediaUrlOrNull(it.cover_image_url), cover_derivatives: mediaDerivatives(it.cover_derivatives) }));
      // EK (KATEGORİ YASASI): `answered` yalnız sayfalama bilgisi yanıttan geldiyse true (yedek sayfa taşımaz).
      return json?.pagination ? { items, pagination: json.pagination, answered: true } : { items, pagination: empty.pagination };
    } catch {
      // Başarısız cevap önbelleğe alınmadan ikinci canlı okumayı dene.
    }
  }
  return empty;
}

// ---------------------------------------------------------------------------
// PAYLAŞILAN MAPPER — TEK KAYNAK. Homepage rail'leri + kategori grid'i AYNI
// mapper'ı kullanır (duplicate logic YOK). API list item → ProductCard shape.
// Rating/reviews UYDURULMAZ (yorum sistemi yok → alan yok → kart yıldızı gizler).
// ---------------------------------------------------------------------------
export interface CardProduct {
  id: number; name: string; slug: string; price: number;
  originalPrice?: number; image: string; badge?: string;
  productType?: string; sameDay?: boolean; scope?: string;
  hasSale?: boolean; isBestseller?: boolean; isNew?: boolean; categoryId?: number | null;
  derivatives?: MediaDerivatives | null; blurhash?: string | null;
  /** TRY kuruş taban fiyat — para birimi çevriminin kaynağı. `price` yuvarlanmış
   *  LİRA olduğu için çevrimde KULLANILMAZ: kart ile PDP 1 cent ayrışırdı. */
  priceMinor: number;
  originalPriceMinor?: number;
}
export function toCardProduct(p: PublicProductListItem): CardProduct {
  const hasSale = p.sale_price_minor != null && Number(p.sale_price_minor) > 0 && Number(p.sale_price_minor) < Number(p.price_minor);
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    price: Math.round((hasSale ? Number(p.sale_price_minor) : Number(p.price_minor)) / 100),
    originalPrice: hasSale ? Math.round(Number(p.price_minor) / 100) : undefined,
    priceMinor: Math.round(hasSale ? Number(p.sale_price_minor) : Number(p.price_minor)),
    originalPriceMinor: hasSale ? Math.round(Number(p.price_minor)) : undefined,
    image: p.cover_image_url ?? "",
    badge: hasSale ? "İndirim" : p.is_new ? "Yeni" : p.is_bestseller ? "Çok Satan" : undefined,
    productType: p.product_type,
    sameDay: p.same_day_available,
    scope: p.delivery_scope,
    hasSale,
    isBestseller: p.is_bestseller,
    isNew: p.is_new,
    categoryId: p.primary_category_id,
    derivatives: p.cover_derivatives ?? null,
    blurhash: p.cover_blurhash ?? null,
  };
}

// ---------------------------------------------------------------------------
// LOKASYON SEO LANDING (ADDITIVE — Faz 1). Admin/DB tek kaynak:
// mahalleler + Coverage Engine ürünleri /api/public/delivery/zones/... uçlarından
// okunur (auth yok). Hata/erisim yoksa null döner; sayfa mevcut fallback ile
// render olmaya devam eder (canlı davranış bozulmaz).
// ---------------------------------------------------------------------------
export interface LocationNeighborhood { name: string; slug: string }
export interface DistrictNeighborhoods {
  city: { name: string; slug: string };
  district: { name: string; slug: string };
  neighborhoods: LocationNeighborhood[];
}

export async function fetchDistrictNeighborhoods(
  citySlug: string,
  districtSlug: string
): Promise<DistrictNeighborhoods | null> {
  const url = `${API_ORIGIN}/api/public/delivery/zones/${encodeURIComponent(citySlug)}/${encodeURIComponent(districtSlug)}/neighborhoods`;
  try {
    // DAYANIKLILIK: 6 sn süre sınırı + tek tekrar (bkz. fetchWithDeadline).
    const res = await fetchWithDeadline(url, { next: { revalidate: 300 } }, 6_000);
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: DistrictNeighborhoods };
    if (!json?.data || !Array.isArray(json.data.neighborhoods)) return null;
    return json.data;
  } catch {
    return null;
  }
}

export interface LocationProductsPage {
  items: PublicProductListItem[];
  pagination: { page: number; page_size: number; total: number; total_pages: number };
  meta: {
    source: string; coverage_products: number;
    /** ADDITIVE (API 108): motorun ilçe kararı — 'in' | 'out' | 'mixed' | 'unknown' | 'far' | 'city_rule'; eski API'de yok. */
    reach?: string; same_day?: boolean | null; band?: string | null;
    /** 'far' için bandın ürün fiyat eşiği (kuruş); public bunu yalnız metinde gösterir, karar vermez. */
    min_product_price_minor?: number | null;
    /** EK (27 Eki 2026): İstanbul uzak/sınır ilçe liste alt fiyatı (kuruş) — sayfa aynı gün konuşur; eski API'de yok. */
    listing_min_price_minor?: number | null;
  };
}
export interface LocationProductsQuery {
  neighborhood?: string;
  page?: number;
  page_size?: number;
  is_bestseller?: boolean;
  is_new?: boolean;
  is_featured?: boolean;
}

export async function fetchLocationProducts(
  citySlug: string,
  districtSlug: string,
  query: LocationProductsQuery = {}
): Promise<LocationProductsPage | null> {
  const p = new URLSearchParams();
  if (query.neighborhood) p.set("neighborhood", query.neighborhood);
  if (query.page) p.set("page", String(query.page));
  if (query.page_size) p.set("page_size", String(query.page_size));
  if (query.is_bestseller) p.set("is_bestseller", "true");
  if (query.is_new) p.set("is_new", "true");
  if (query.is_featured) p.set("is_featured", "true");
  const qs = p.toString();
  const url = `${API_ORIGIN}/api/public/delivery/zones/${encodeURIComponent(citySlug)}/${encodeURIComponent(districtSlug)}/products${qs ? `?${qs}` : ""}`;
  try {
    // DAYANIKLILIK: 8 sn süre sınırı + tek tekrar (bkz. fetchWithDeadline).
    const res = await fetchWithDeadline(url, { next: { revalidate: 120 } }, 8_000);
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: LocationProductsPage };
    if (!json?.data || !Array.isArray(json.data.items)) return null;
    return json.data;
  } catch {
    return null;
  }
}

// ============================================================================
// EK (GENEL LİSTELEME MOTORU — sözleşme scratchpad/listing/CONTRACT.md) — ADDITIVE.
// Üç yeni okuma; mevcut imzalara DOKUNULMADI. Hepsi FAIL-OPEN: uç henüz yayında değilse
// (404), 5xx verirse ya da süre dolarsa çağıran bugünkü yoluna düşer.
//   • fetchListingSettings(opts?)      GET /api/public/seo/listing-settings  (revalidate 300; opts.noStore → Data Cache yok) → ayar | DEFAULTS
//   • fetchListingPage(params, opts?)  GET /api/public/seo/listing           (revalidate 120 / no-store, 6 sn) → zarf | null
//   • fetchListingCardsByIds(ids, opts?) aynı uç, source=ids (sıra korunur; opts.locale ile dil satırları) → satırlar | null
// Satırlar GET /api/products satırıyla aynı alan adlarını taşır → toCardProduct ile eşlenir;
// görsel adresleri fetchProductsPaged ile aynı şekilde (mediaUrlOrNull / mediaDerivatives) normalize edilir.
// ============================================================================
import {
  DEFAULT_LISTING_SETTINGS,
  listingQueryParams,
  normalizeListingSettings,
  type ListingQuery,
  type ListingSettings,
} from "./listingEngine.ts";
export type { ListingQuery, ListingSettings, ListingSource, ListingSort } from "./listingEngine.ts";

export interface ListingPagination {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
  has_more?: boolean;
  /** v2 (sözleşme v2 §3): sonuçta önce gelen ÖNE ÇIKARILAN satır sayısı; eski uçta yok. */
  pinned_count?: number;
}

/** Listeleme ucu satırı: GET /api/products satırı + v2 locale alanları (yalnız `locale` sorgusunda; eski uçta yok). */
export interface ListingRow extends PublicProductListItem {
  locale_name?: string | null;
  locale_slug?: string | null;
  locale_description?: string | null;
}

export interface ListingPageResult {
  items: ListingRow[];
  pagination: ListingPagination;
  meta?: { source?: string; settings?: Partial<ListingSettings> } | null;
}

/** EK (ADMİN TEK MERKEZ): Global yüzeyler Data Cache'siz okur (globalNoStore sözleşmesi) — { noStore: true }. */
export interface ListingReadOptions {
  noStore?: boolean;
  /**
   * EK (30 Ara 2026): uca ULAŞILAMADIYSA (ağ / zaman aşımı / 5xx / 429 / bozuk gövde) null yerine
   * ContentApiUnavailableError fırlat. Kesin "yok" yanıtı (4xx) yine null. Yalnız TR /sayfa/N kullanır.
   */
  strict?: boolean;
}

function listingCacheInit(opts: ListingReadOptions | undefined, revalidate: number): RequestInit & { headers: Record<string, string> } {
  return opts?.noStore
    ? { headers: apiHeaders(), cache: "no-store" }
    : { headers: apiHeaders(), next: { revalidate } };
}

/**
 * EK (14 Ara 2026 — GLOBAL KAPASİTE P0): listeleme okuması gövde metni olarak.
 * noStore (Global yüzeyler): aynı URL eşzamanlı tek fetch + başarılı yanıt 10 sn süreç içi (lib/global/readCoalesce.ts);
 * fetch yine no-store, Data Cache yok. noStore değilse (TR) bugünkü yol aynen: Data Cache revalidate.
 * 2xx dışı / ağ hatası → null (bugünkü davranış); fırlatma yok.
 */
async function listingReadText(url: string, opts: ListingReadOptions | undefined, revalidate: number, deadlineMs: number): Promise<string | null> {
  if (opts?.strict) {
    let res: Response;
    let text: string;
    try {
      res = await fetchWithDeadline(url, listingCacheInit(opts, revalidate), deadlineMs, fetch, false);
      text = await res.text();
    } catch {
      throw new ContentApiUnavailableError("liste");
    }
    if (res.ok) return text;
    if (isDefinitiveMiss(res.status)) return null;
    throw new ContentApiUnavailableError(`liste ${res.status}`);
  }
  const load = async (): Promise<string | null> => {
    try {
      const res = await fetchWithDeadline(url, listingCacheInit(opts, revalidate), deadlineMs, fetch, false);
      return res.ok ? await res.text() : null;
    } catch {
      return null;
    }
  };
  return opts?.noStore ? globalReads.read(`listing:${url}`, load) : load();
}

/** Global listeleme ayarı; uç yoksa / okunamazsa sözleşme varsayılanları (her alan sınıra çekilmiş). */
export async function fetchListingSettings(opts?: ListingReadOptions): Promise<ListingSettings> {
  try {
    const text = await listingReadText(`${API_ORIGIN}/api/public/seo/listing-settings`, opts, 300, 4_000);
    if (text === null) return { ...DEFAULT_LISTING_SETTINGS };
    const json = JSON.parse(text) as { data?: { settings?: unknown } } | null;
    return normalizeListingSettings(json?.data?.settings);
  } catch (e) {
    if (opts?.strict) throw e instanceof ContentApiUnavailableError ? e : new ContentApiUnavailableError("liste ayarı");
    return { ...DEFAULT_LISTING_SETTINGS };
  }
}

function normalizeListingRows(rows: unknown): ListingRow[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((it): it is ListingRow => !!it && typeof it === "object" && Number.isInteger(Number((it as { id?: unknown }).id)))
    .map((it) => ({ ...it, cover_image_url: mediaUrlOrNull(it.cover_image_url), cover_derivatives: mediaDerivatives(it.cover_derivatives) }));
}

/** v2: uç `locale`yi tanıdı mı? (Her satırda locale_name + locale_slug; eski uç TR satır döner → false → bugünkü yol.) */
export function listingRowsLocalized(items: ListingRow[]): items is (ListingRow & { locale_name: string; locale_slug: string })[] {
  return items.length > 0 && items.every((r) => typeof r.locale_name === "string" && r.locale_name.trim() !== "" && typeof r.locale_slug === "string" && r.locale_slug.trim() !== "");
}

/**
 * Listeleme ucundan bir sayfa. Uç yok (404) / 5xx / zaman aşımı / bozuk zarf → null (çağıran bugünkü yola düşer).
 * Sayfa > total_pages ise uç items: [] döner; 404 kararı çağıranındır (lib/listingEngine.ts listingPageState).
 * v2 parametreleri (pinned_ids, paginate, max none, locale, city-only location) eski uçta yok sayılır ya da
 * 4xx verir → null → FAIL-OPEN. opts.noStore: Global yüzeyler için Data Cache yok.
 */
export async function fetchListingPage(params: ListingQuery, opts?: ListingReadOptions): Promise<ListingPageResult | null> {
  const q = new URLSearchParams();
  for (const [k, v] of listingQueryParams(params)) q.set(k, v);
  const url = `${API_ORIGIN}/api/public/seo/listing?${q.toString()}`;
  try {
    const text = await listingReadText(url, opts, 120, 6_000);
    if (text === null) return null;
    const json = JSON.parse(text) as { data?: { items?: unknown; pagination?: Partial<ListingPagination>; meta?: ListingPageResult["meta"] } } | null;
    const data = json?.data;
    if (!data || !Array.isArray(data.items)) return null;
    const items = normalizeListingRows(data.items);
    const p = data.pagination ?? {};
    const per_page = Number(p.per_page) > 0 ? Number(p.per_page) : params.per_page ?? DEFAULT_LISTING_SETTINGS.per_page;
    const total = Number.isFinite(Number(p.total)) ? Number(p.total) : items.length;
    const total_pages = Number.isFinite(Number(p.total_pages)) ? Number(p.total_pages) : Math.ceil(total / per_page);
    const page = Number(p.page) >= 1 ? Number(p.page) : params.page ?? 1;
    const pinned_count = Number.isInteger(Number(p.pinned_count)) && Number(p.pinned_count) >= 0 ? Number(p.pinned_count) : undefined;
    return {
      items,
      pagination: { page, per_page, total, total_pages, has_more: typeof p.has_more === "boolean" ? p.has_more : page < total_pages, ...(pinned_count !== undefined ? { pinned_count } : {}) },
      meta: data.meta ?? null,
    };
  } catch (e) {
    if (opts?.strict) throw e instanceof ContentApiUnavailableError ? e : new ContentApiUnavailableError("liste");
    return null;
  }
}

/**
 * Manuel vitrin kartları TOPLU (source=ids; istek sırası korunur; aktif/stok/kapak süzgeci SQL'de).
 * Uç yoksa / hata → null → çağıran ürün başına GET /api/products/:id yoluna (fetchProductCardById) düşer.
 */
export async function fetchListingCardsByIds(ids: number[], opts?: ListingReadOptions & { locale?: string }): Promise<ListingRow[] | null> {
  const clean = ids.filter((id) => Number.isInteger(id) && id > 0).slice(0, 500);
  if (clean.length === 0) return [];
  const result = await fetchListingPage({ source: { kind: "ids", ids: clean }, ...(opts?.locale ? { locale: opts.locale } : {}) }, opts);
  if (!result) return null;
  // Sıra: istek sırası (uç korur; korumazsa burada yeniden kurulur — eksik olanlar atlanır).
  const byId = new Map(result.items.map((it) => [Number(it.id), it] as const));
  return clean.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
}

// ============================================================================
// EK (GERİ SAYIM ŞERİDİ, 1 Kas 2026): GET /api/public/seo/countdowns (db/123).
// revalidate 300; uç yoksa / okunamazsa boş liste → şerit hiç çizilmez.
// ============================================================================
import { normalizeCountdownItems, type CountdownItem } from "./countdown.ts";

export async function fetchCountdowns(): Promise<CountdownItem[]> {
  try {
    const res = await fetchWithDeadline(`${API_ORIGIN}/api/public/seo/countdowns`, { headers: apiHeaders(), next: { revalidate: 300 } }, 3_000, fetch, false);
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: { items?: unknown } } | null;
    return normalizeCountdownItems(json?.data?.items);
  } catch {
    return [];
  }
}
