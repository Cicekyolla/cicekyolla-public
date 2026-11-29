// lib/blogAttribution.ts — BLOG → SATIŞ ölçümü, tarayıcı tarafı (ADDITIVE, 30 Kas 2026).
// Kurallar ve KVKK notu: lib/blogAttributionCore.ts. Olaylar MEVCUT iki kanala gider, yeni kanal yok:
//   • GTM dataLayer (pushEvent) — parametreler: blog_slug, lang, product_slug. Onayı Consent Mode uygular.
//   • Sitenin kendi ölçümü (trackVisit → /api/t) — olay adı izin listesinde; yazı adresi olayın yolundan okunur.
// Buradaki hiçbir işlev fırlatmaz: ölçüm hiçbir koşulda sepete ekleme / ödeme akışını bozamaz.
import { pushEvent } from "@/lib/analytics";
import { trackVisit } from "@/lib/visitTracker";
import { COOKIE_PREFS_KEY, parseConsentPrefs } from "@/lib/adsAttribution";
import {
  blogKeyFromPath, blogSourceForAdd, entryBlogForOrder, parseBlogKey, parseMap, recordBlogClick,
  type BlogCartMap, type BlogClickMap,
} from "@/lib/blogAttributionCore";

const CLICK_KEY = "cy_blog_click";
const CART_KEY = "cy_blog_cart";

function analyticsAllowed(): boolean {
  try { return parseConsentPrefs(window.localStorage.getItem(COOKIE_PREFS_KEY)).analytics; } catch { return false; }
}
function read<T>(key: string): Record<string, T> {
  try { return parseMap<T>(window.sessionStorage.getItem(key)); } catch { return {}; }
}
function write(key: string, value: unknown): void {
  try { window.sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* depolama kapalı → ölçüm yok */ }
}

/** Blog yazısındaki ürün kartına tıklandı. */
export function noteBlogProductCardClick(product: { id: number; name: string; slug: string }): void {
  if (typeof window === "undefined") return;
  try {
    const key = blogKeyFromPath(window.location.pathname);
    const src = parseBlogKey(key);
    if (!key || !src) return;
    pushEvent("blog_product_card_click", { blog_slug: src.slug, lang: src.lang, product_slug: product.slug });
    trackVisit("blog_product_card_click", { i: product.id, n: product.name });
    // Kaynak kaydı yalnız analiz onayıyla tutulur (onay yoksa zincirin devamı — sepete ekleme / sipariş — bağlanmaz).
    if (analyticsAllowed()) write(CLICK_KEY, recordBlogClick(read(CLICK_KEY) as BlogClickMap, product.id, product.slug, key, Date.now()));
  } catch { /* ölçüm akışı bozmaz */ }
}

/** Sepete ürün eklendi: ürün bir blog kartı tıklamasından geliyorsa olayı atar ve sipariş için not eder. */
export function noteBlogAddToCart(item: { productId: number; name: string }): void {
  if (typeof window === "undefined") return;
  try {
    const src = blogSourceForAdd(read(CLICK_KEY) as BlogClickMap, item.productId, Date.now());
    if (!src) return;
    pushEvent("blog_add_to_cart", { blog_slug: src.slug, lang: src.lang, product_slug: src.productSlug });
    trackVisit("blog_add_to_cart", { i: item.productId, n: item.name });
    if (analyticsAllowed()) write(CART_KEY, { ...(read(CART_KEY) as BlogCartMap), [String(item.productId)]: src.key });
  } catch { /* ölçüm akışı bozmaz */ }
}

/** Sipariş gövdesine eklenecek alan: sepette blogdan eklenmiş ürün varsa { entry_blog }, yoksa {} (alan hiç gitmez). */
export function readEntryBlogField(productIds: readonly (number | null | undefined)[]): { entry_blog?: string } {
  if (typeof window === "undefined") return {};
  try {
    if (!analyticsAllowed()) return {};
    const key = entryBlogForOrder(read(CART_KEY) as BlogCartMap, productIds);
    return key ? { entry_blog: key } : {};
  } catch {
    return {};
  }
}

/** Sipariş oluşunca kaynak kayıtları temizlenir (aynı kayıt ikinci bir siparişe yazılmasın). */
export function clearBlogAttribution(): void {
  if (typeof window === "undefined") return;
  try { window.sessionStorage.removeItem(CART_KEY); window.sessionStorage.removeItem(CLICK_KEY); } catch { /* yok say */ }
}

/** Blog sayfasında WhatsApp / telefon bağlantısına tıklandı (numara ya da mesaj metni GÖNDERİLMEZ). */
export function noteBlogContactClick(kind: "whatsapp" | "phone"): void {
  if (typeof window === "undefined") return;
  try {
    const src = parseBlogKey(blogKeyFromPath(window.location.pathname));
    if (!src) return;
    const event = kind === "whatsapp" ? "blog_whatsapp_click" : "blog_phone_click";
    pushEvent(event, { blog_slug: src.slug, lang: src.lang });
    trackVisit(event);
  } catch { /* ölçüm akışı bozmaz */ }
}
