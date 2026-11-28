// lib/blogPreviewPath.ts — blog önizleme adres kuralları (SAF: içe aktarma yok → middleware + node --test).
// Ayrıntı: lib/blogPreview.ts.
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** TR blog yazısı adresi + `preview` sorgusu → önizleme rotası hedefi. Uymuyorsa null (istek aynen devam eder). */
export function trBlogPreviewRewrite(pathname: string, searchParams: URLSearchParams): { slug: string; grant: string } | null {
  const grant = searchParams.get("preview");
  if (!grant) return null;
  const m = /^\/blog\/([^/]+)\/?$/.exec(pathname);
  if (!m || !SLUG_RE.test(m[1])) return null;
  return { slug: m[1], grant };
}

/**
 * Dil blog yazısı adresi (/<dil>/blog/<slug>) + `preview` sorgusu mu? Bu istekler yeniden yazılmaz (dil
 * rotası zaten dinamiktir); middleware yalnız yanıtı arama motorlarına ve ara önbelleklere kapatır.
 */
export function isLocaleBlogPreviewRequest(pathname: string, searchParams: URLSearchParams): boolean {
  if (!searchParams.get("preview")) return false;
  const m = /^\/[a-z]{2}\/blog\/([^/]+)\/?$/.exec(pathname);
  return !!m && SLUG_RE.test(m[1]);
}

/** Sorgu değeri → izin metni (dizi / boş / aşırı uzun değer reddedilir). */
export function previewGrantParam(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === "string" && s.length > 20 && s.length <= 600 ? s : null;
}
