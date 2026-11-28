// lib/blogPreview.ts — blog TASLAK ÖNİZLEME (ADDITIVE, 29 Kas 2026).
//
// Bağlantı biçimi: /blog/<slug>?preview=<izin>   ·   /<dil>/blog/<slug>?preview=<izin>
// İzin (grant) Admin'in yetkili oturumuyla API'den alınır: kısa ömürlü, imzalı, TEK yazıya bağlı
// (API backend/src/blogTools.ts). Public yalnız izni API'ye iletir; imza anahtarı public'te YOKTUR.
//
// GÜVENLİK / SEO:
//   • Önizleme sayfası noindex + nofollow + noarchive, `private, no-store`; canonical basmaz.
//   • Taslak, önizleme dışında hiçbir yüzeye girmez: /blog listesi, /api/blog, sitemap ve yayındaki
//     /blog/<slug> adresi (ISR) bu dosyadan ETKİLENMEZ — önizleme ayrı, dinamik bir rotada çizilir.
//   • İzin geçersiz / süresi dolmuş / başka yazıya ait → tek tip "bulunamadı" (ayrıntı verilmez).
import type { BlogPost } from "../components/blog/BlogExperience";
import { fromBlock, type ManagedBlock } from "./blogMerge";
import { mediaUrl } from "./media";

const API_ORIGIN = process.env.NEXT_PUBLIC_API_ORIGIN ?? "https://cicekyolla-api.skyversal.xyz";

export { trBlogPreviewRewrite, previewGrantParam } from "./blogPreviewPath";

/**
 * İzinle taslağı okur. İzin BU adresin dili ve slug'ı için verilmemişse null
 * (bir yazının izni başka adreste başka içerik açamaz).
 */
export async function fetchBlogPreview(grant: string, locale: string, slug: string): Promise<BlogPost | null> {
  try {
    const res = await fetch(`${API_ORIGIN}/api/public/translations/blog/preview?grant=${encodeURIComponent(grant)}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { locale?: string; block?: ManagedBlock } };
    const data = json?.data;
    if (!data?.block || data.locale !== locale) return null;
    const post = fromBlock(data.block);
    if (!post || post.slug !== slug || post.state === "deleted") return null;
    return { ...post, image: mediaUrl(post.image) };
  } catch {
    return null;
  }
}
