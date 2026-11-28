// lib/blogProducts.ts — blog içeriğindeki `[[urun:slug]]` kısa kodlarının ürün kartı verisi
// (ADDITIVE, 29 Kas 2026). Veri kaynağı mağazayla AYNI uçlardır (ürün slug'ı → ürün kartı);
// burada hiçbir ürün bilgisi üretilmez / sabitlenmez.
//
// KURAL: ürün aktif değilse, silinmişse, stoğu / kapağı yoksa ya da uç yanıt vermezse o slug
// sonuçta YOKTUR → sayfa o kısa kod için hiçbir şey basmaz (kırık kart yok).
import { fetchProductBySlug, fetchProductCardById, toCardProduct, type CardProduct } from "@/lib/api";
import { extractProductSlugs } from "@/lib/blogContent";

/** Bir yazıda çözülecek en fazla ürün (sayfa başına istek tavanı). */
export const MAX_BLOG_PRODUCTS = 12;

export async function loadBlogProductCards(content: string): Promise<Record<string, CardProduct>> {
  const slugs = extractProductSlugs(content).slice(0, MAX_BLOG_PRODUCTS);
  if (slugs.length === 0) return {};
  const pairs = await Promise.all(
    slugs.map(async (slug) => {
      try {
        const detail = await fetchProductBySlug(slug);
        if (!detail) return null;
        const item = await fetchProductCardById(Number(detail.product.id));
        return item ? ([slug, toCardProduct(item)] as const) : null;
      } catch {
        return null;
      }
    }),
  );
  const out: Record<string, CardProduct> = {};
  for (const p of pairs) if (p) out[p[0]] = p[1];
  return out;
}
