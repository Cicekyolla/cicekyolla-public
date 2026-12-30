// =============================================================================
// productFetchOutcome.ts — "ürün yok" ile "API'ye ulaşılamadı" ayrımı (SAF, birim testli)
// -----------------------------------------------------------------------------
// OLAY (3–6 Ara 2026, Search Console): yayında ve site haritasında olan ürün sayfaları
// Googlebot'a ara ara 404 döndü. Neden: ürün okuması API hatasında / ağ hatasında da
// `null` dönüyordu ve ürün sayfası `null` görünce notFound() çağırıyordu. Yani API'nin
// yanıt vermediği bir an, "bu ürün yok" ile aynı sonuca çıkıyordu (404, 60 sn önbellekli).
//
// Kural: yalnız API'nin KESİN "yok" dediği yanıt 404'tür. API'ye ulaşılamadıysa ürün
// sayfası hata fırlatır → Next önbellekteki son iyi sayfayı sunmaya devam eder; önbellek
// yoksa 5xx döner. Arama motoru 5xx'i geçici sayar ve yeniden dener; 404'ü kalıcı sayar.
// =============================================================================

/** API'nin ürün için verdiği yanıt "bu ürün yok" anlamına mı geliyor? */
export function isDefinitiveMiss(status: number): boolean {
  if (status < 400 || status >= 500) return false;
  // Kimlik/yetki (401, 403), süre aşımı (408), erken istek (425) ve hız sınırı (429)
  // ürünün yokluğunu göstermez: istek tekrarlanınca ürün dönebilir.
  return ![401, 403, 408, 425, 429].includes(status);
}

/**
 * EK (30 Ara 2026): SEO kaydı / liste için aynı kural (blog yazısı, yer sayfası, /sayfa/N).
 * Okunamayan kayıt "yok" DEĞİLDİR → sayfa 404 yerine hata verir (son iyi sayfa ya da 5xx).
 */
export class ContentApiUnavailableError extends Error {
  constructor(what: string) {
    super(`icerik_api_ulasilamadi: ${what}`);
    this.name = "ContentApiUnavailableError";
  }
}

/** Ürün API'sine ulaşılamadı (5xx, ağ hatası, yetki/hız sınırı). 404 DEĞİLDİR. */
export class ProductApiUnavailableError extends Error {
  readonly slug: string;
  constructor(slug: string) {
    super(`urun_api_ulasilamadi: ${slug}`);
    this.name = "ProductApiUnavailableError";
    this.slug = slug;
  }
}
