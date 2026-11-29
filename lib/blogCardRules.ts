// lib/blogCardRules.ts — blog ürün kartının GÖSTERİLME kuralı (ADDITIVE, 30 Kas 2026). SAF modül (lib/blogTags.test.ts).
//
// `[[urun:slug]]` kartı yalnız SATILABİLİR üründe basılır. Kural, mağaza listelemesinin satılabilirlik
// yüklemiyle aynıdır (API backend/src/catalogListing.ts sellableProductSql): yayında + kapak görseli var +
// fiyat yayın tabanının üstünde + adı TEST ile başlamıyor; blog kartında ayrıca stok > 0 şartı aranır.
// Şartlardan biri tutmuyorsa kart HİÇ basılmaz (kırık / satın alınamayan kart yok). Aynı kural TR ve
// Global (13 dil) blogda geçerlidir; Blog Merkezi editörü gizlenme nedenini bu adlarla gösterir.

/** Yayın fiyat tabanı (kuruş): API src/products/publishPricePolicy.ts MIN_PUBLISH_PRICE_MINOR ile aynı (₺10). */
export const BLOG_CARD_MIN_PRICE_MINOR = 1000;

export type BlogCardHiddenReason = "inactive" | "out_of_stock" | "no_cover" | "low_price" | "test_product";

export interface BlogCardProductFacts {
  status?: unknown;
  stock_quantity?: unknown;
  price_minor?: unknown;
  sale_price_minor?: unknown;
  name?: unknown;
  /** Kapak görseli var mı (rolü "cover" olan ve adresi dolu görsel). */
  hasCover: boolean;
}

/** Kart neden gizlenir? Satılabilirse null. */
export function blogCardHiddenReason(p: BlogCardProductFacts): BlogCardHiddenReason | null {
  if (String(p.status ?? "").toLowerCase() !== "active") return "inactive";
  if (!(Number(p.stock_quantity) > 0)) return "out_of_stock";
  if (!p.hasCover) return "no_cover";
  if (!(Number(p.price_minor) >= BLOG_CARD_MIN_PRICE_MINOR)) return "low_price";
  if (/^\s*test/i.test(typeof p.name === "string" ? p.name : "")) return "test_product";
  return null;
}

/** Ürün ayrıntısı (API /api/products/slug/…) → kural girdisi. */
export function blogCardFacts(detail: { product?: Record<string, unknown> | null; images?: { role?: unknown; url?: unknown }[] | null } | null | undefined): BlogCardProductFacts | null {
  const p = detail?.product;
  if (!p) return null;
  return {
    status: p.status, stock_quantity: p.stock_quantity, price_minor: p.price_minor, sale_price_minor: p.sale_price_minor, name: p.name,
    hasCover: Array.isArray(detail?.images) && detail!.images!.some((im) => im && im.role === "cover" && !!im.url),
  };
}

/**
 * Global blogda kısa kodun slug'ı → o dilin katalog satırı. Önce o dilin ürün adresi aranır; bulunamazsa aynı
 * ürünün TÜRKÇE adresi kabul edilir (çeviriden kalan TR slug'ı kartı düşürmesin) ve kart yine O DİLİN ürün
 * sayfasına gider. O dilde yayında ürün sayfası yoksa null → kart basılmaz (TR ürün sayfasına bağlanmaz).
 */
export function resolveLocaleProduct<T extends { slug: string; tr_slug: string }>(slug: string, products: readonly T[]): T | null {
  return products.find((p) => p.slug === slug) ?? products.find((p) => p.tr_slug === slug) ?? null;
}
