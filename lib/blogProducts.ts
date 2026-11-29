// lib/blogProducts.ts — blog içeriğindeki `[[urun:slug]]` kısa kodlarının ürün kartı verisi
// (ADDITIVE, 29 Kas 2026). Veri kaynağı mağazayla AYNI uçlardır (ürün slug'ı → ürün kartı);
// burada hiçbir ürün bilgisi üretilmez / sabitlenmez.
//
// KURAL: ürün aktif değilse, silinmişse, stoğu / kapağı yoksa ya da uç yanıt vermezse o slug
// sonuçta YOKTUR → sayfa o kısa kod için hiçbir şey basmaz (kırık kart yok).
import { fetchProductBySlug, fetchProductCardById, toCardProduct, type CardProduct } from "@/lib/api";
import { extractProductSlugs } from "@/lib/blogContent";
import { blogCardFacts, blogCardHiddenReason } from "@/lib/blogCardRules";
import { fetchCategoryTree } from "@/lib/api";
import { categoryTagNames, hasCategoryTag, withResolvedTagLabels, type BlogTag } from "@/lib/blogTags";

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
        // Satılabilirlik kuralı (30 Kas 2026): pasif / stoksuz / kapaksız / taban altı fiyatlı / TEST ürünü → kart yok.
        const facts = blogCardFacts(detail as unknown as Parameters<typeof blogCardFacts>[0]);
        if (!facts || blogCardHiddenReason(facts)) return null;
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

/**
 * Etiket adları (30 Kas 2026): kategori etiketinin adı kayıttan değil, kategorinin sitedeki gerçek adından.
 * Kategori etiketi yoksa ağaç HİÇ çekilmez; ağaç okunamazsa kayıtlı adlar aynen basılır.
 */
export async function resolveBlogTagLabels<T extends { tags?: BlogTag[] }>(post: T): Promise<T> {
  if (!hasCategoryTag(post.tags)) return post;
  try {
    const tree = await fetchCategoryTree();
    return tree ? { ...post, tags: withResolvedTagLabels(post.tags, categoryTagNames(tree)) } : post;
  } catch {
    return post;
  }
}
