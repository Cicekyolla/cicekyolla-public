// lib/blogAttributionCore.ts — BLOG → SATIŞ ölçümünün SAF çekirdeği (ADDITIVE, 30 Kas 2026; lib/blogTags.test.ts).
//
// ZİNCİR: blog görüntüleme (mevcut page_view) → blog içindeki ürün kartına tıklama (blog_product_card_click)
//         → o ürünü sepete ekleme (blog_add_to_cart) → checkout → sipariş (orders.entry_blog = "<dil>/<slug>").
//         Ayrıca blog sayfasından WhatsApp / telefon tıklaması (blog_whatsapp_click / blog_phone_click).
//
// KVKK: buradaki hiçbir değer kişisel veri değildir — yalnız sitenin kendi yazı adresi, dil kodu ve ürün
// kimliği. Kaynak kaydı YALNIZ analiz çerezi onayı varken tutulur (lib/blogAttribution.ts) ve sekme
// belleğindedir (sessionStorage): sekme kapanınca silinir, cihazlar / oturumlar arası taşınmaz.

const LOCALES = ["en", "de", "fr", "nl", "it", "es", "pt", "az", "ru", "ar", "zh", "ja", "ko"];
const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
const TR_RE = new RegExp(`^/blog/(${SLUG})/?$`);
const LOCALE_RE = new RegExp(`^/([a-z]{2})/blog/(${SLUG})/?$`);
const KEY_RE = new RegExp(`^([a-z]{2})/(${SLUG})$`);

/** Blog yazısı adresi → kaynak anahtarı "<dil>/<slug>"; blog yazısı değilse null. */
export function blogKeyFromPath(pathname: string): string | null {
  const tr = TR_RE.exec(pathname);
  if (tr) return `tr/${tr[1]}`;
  const lc = LOCALE_RE.exec(pathname);
  return lc && LOCALES.includes(lc[1]) ? `${lc[1]}/${lc[2]}` : null;
}

/** "<dil>/<slug>" → parçalar; biçim bozuksa null. */
export function parseBlogKey(key: unknown): { lang: string; slug: string } | null {
  const m = typeof key === "string" ? KEY_RE.exec(key) : null;
  return m && (m[1] === "tr" || LOCALES.includes(m[1])) ? { lang: m[1], slug: m[2] } : null;
}

/** Kart tıklaması kaydının geçerlilik süresi: tıklamadan en çok 24 saat sonra sepete eklenen ürün bloga bağlanır. */
export const BLOG_CLICK_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 30;

/** ürün id → { b: kaynak anahtarı, s: ürün adresi, at: zaman } */
export type BlogClickMap = Record<string, { b: string; s: string; at: number }>;
/** ürün id → kaynak anahtarı (sepete eklenmiş ürünler) */
export type BlogCartMap = Record<string, string>;

export function parseMap<T>(raw: string | null | undefined): Record<string, T> {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, T>) : {};
  } catch {
    return {};
  }
}

/** Kart tıklamasını kaydeder (aynı ürüne yeni tıklama eskisinin yerine geçer; en çok 30 kayıt). */
export function recordBlogClick(map: BlogClickMap, productId: number, productSlug: string, blogKey: string, now: number): BlogClickMap {
  if (!(productId > 0) || !parseBlogKey(blogKey)) return map;
  const next: BlogClickMap = { ...map, [String(productId)]: { b: blogKey, s: productSlug, at: now } };
  const keys = Object.keys(next).sort((a, b) => next[b].at - next[a].at).slice(0, MAX_ENTRIES);
  return Object.fromEntries(keys.map((k) => [k, next[k]]));
}

/** Sepete eklenen ürün, süresi dolmamış bir blog kartı tıklamasından mı geliyor? Öyleyse kaynak bilgisi. */
export function blogSourceForAdd(map: BlogClickMap, productId: number, now: number): { key: string; lang: string; slug: string; productSlug: string } | null {
  const hit = map[String(productId)];
  if (!hit || typeof hit.at !== "number" || now - hit.at > BLOG_CLICK_TTL_MS || now < hit.at - 60_000) return null;
  const parsed = parseBlogKey(hit.b);
  return parsed ? { key: hit.b, ...parsed, productSlug: typeof hit.s === "string" ? hit.s : "" } : null;
}

/**
 * Sipariş kaynağı: sepetteki ürünlerden blogdan eklenmiş olan varsa onun yazısı. Birden çok yazı varsa sepet
 * sırasındaki İLK eşleşen (tek alan, tek değer — uydurma birleştirme yok). Eşleşme yoksa null → alan hiç gitmez.
 */
export function entryBlogForOrder(cart: BlogCartMap, productIds: readonly (number | null | undefined)[]): string | null {
  for (const id of productIds) {
    const key = id != null ? cart[String(id)] : undefined;
    if (key && parseBlogKey(key)) return key;
  }
  return null;
}

/** Tıklanan bağlantı WhatsApp mı, telefon mu? (Blog sayfasındaki iletişim tıklaması ölçümü.) */
export function contactKindOfHref(href: string | null | undefined): "whatsapp" | "phone" | null {
  const h = (href ?? "").trim().toLowerCase();
  if (h.startsWith("tel:")) return "phone";
  if (/^https?:\/\/(?:wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\//.test(h) || h.startsWith("whatsapp:")) return "whatsapp";
  return null;
}
