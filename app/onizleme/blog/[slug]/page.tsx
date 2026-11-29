// ============================================================================
// /onizleme/blog/<slug> — TR blog TASLAK ÖNİZLEME (ADDITIVE, 29 Kas 2026).
// Ziyaretçinin gördüğü adres /blog/<slug>?preview=<izin>'dir; middleware yalnız `preview`
// sorgusu varken isteği buraya yazar. Yayındaki /blog/<slug> rotası (ISR) hiç değişmez.
// GÜVENLİK: yalnız kısa ömürlü, imzalı, bu yazıya bağlı izinle okunur (lib/blogPreview.ts).
// noindex / nofollow / noarchive, önbelleksiz; sitemap'e ve /api/blog'a GİRMEZ.
// Yayındaki sayfayla AYNI görünüm (BlogArticleView) — ikinci şablon yok.
// ============================================================================
import type { Metadata } from "next";
import { BlogArticleView } from "@/components/blog/BlogArticleView";
import { fetchBlogPreview, previewGrantParam } from "@/lib/blogPreview";
import { loadBlogProductCards, resolveBlogTagLabels } from "@/lib/blogProducts";

export const metadata: Metadata = {
  title: "Blog önizleme",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noarchive: true } },
};
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

type Props = { params: { slug: string }; searchParams?: { preview?: string | string[] } };

const DURUM: Record<string, string> = {
  draft: "Taslak", published: "Yayında", unpublished: "Yayından kaldırıldı",
};

function Mesaj({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-[760px] px-6 py-24 text-center text-lg text-[#62596d]">{children}</main>;
}

export default async function BlogOnizleme({ params, searchParams }: Props) {
  const grant = previewGrantParam(searchParams?.preview);
  const found = grant ? await fetchBlogPreview(grant, "tr", params.slug) : null;
  const post = found ? await resolveBlogTagLabels(found) : null;
  if (!post) {
    return <Mesaj>Önizleme bulunamadı ya da bağlantının süresi doldu. Blog Merkezi&apos;nden yeni bir önizleme bağlantısı alın.</Mesaj>;
  }
  const productCards = await loadBlogProductCards(post.content);
  return (
    <>
      <div role="status" className="bg-[#8b5cf6] px-4 py-2 text-center text-xs font-semibold text-white">
        ÖNİZLEME · {post.previewOfRevision ? "Yayınlanmamış revizyon" : (DURUM[post.state ?? "published"] ?? "Taslak")} · yalnız bu bağlantıyla görünür · arama motorlarına kapalı
      </div>
      <BlogArticleView post={post} productCards={productCards} />
    </>
  );
}
