// ============================================================================
// GLOBAL — MAHALLE TOPLAMA (19 Ara 2026, ADDITIVE; saf modül, node --test ile test edilir).
//
// NEDEN: 13 dilde her dilin 975 İstanbul mahalle sayfası var. Az talep gören 8 dilde (fr nl it es pt zh ja ko)
// bu sayfalar son 3 ayda toplam 2–3 tık aldı; Google ana sorgularda 815 farklı sayfayı deneyip hiçbirini
// yukarı taşımıyor. Bu dillerde mahalle sayfası bağlı olduğu İLÇE sayfasına toplanır:
//  • mahalle adresi (eski hiyerarşik ya da ticari) → ilçe sayfasının kanonik adresine tek adım 301,
//  • sitemap'te mahalle düğümü basılmaz,
//  • hreflang kümelerinde (diğer dillerin ve Türkçe mahalle sayfasının kümesi dahil) bu dillerin mahalle sürümü yer almaz,
//  • ilçe sayfasındaki mahalle ızgarası bu dillerde basılmaz (301'e bağlantı verilmez).
// EN, RU, DE, AR, AZ mahalle sayfaları DEĞİŞMEZ. Veri (global_pages) değişmez; geri alma = bu kümeyi boşaltmak.
// ============================================================================

/** Mahallesi ilçeye toplanan diller. Boş küme → tüm davranış bugünkü gibi. */
export const CONSOLIDATED_NEIGHBORHOOD_LOCALES: ReadonlySet<string> = new Set(["fr", "nl", "it", "es", "pt", "zh", "ja", "ko"]);

const SLUG_PART = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Anahtar bir mahalle anahtarı mı? (şehir/ilçe/mahalle — üç geçerli parça) */
export function isNeighborhoodKey(key: string): boolean {
  const parts = key.split("/");
  return parts.length === 3 && parts.every((p) => SLUG_PART.test(p));
}

/** Bu dilde bu anahtar ilçeye toplanmış bir mahalle mi? */
export function isConsolidatedNeighborhood(
  locale: string,
  key: string,
  consolidated: ReadonlySet<string> = CONSOLIDATED_NEIGHBORHOOD_LOCALES,
): boolean {
  return consolidated.has(locale) && isNeighborhoodKey(key);
}

/** Mahalle anahtarının ilçe anahtarı (şehir/ilçe); mahalle değilse null. */
export function districtKeyOf(key: string): string | null {
  if (!isNeighborhoodKey(key)) return null;
  return key.split("/").slice(0, 2).join("/");
}

/**
 * Mahalle sayfasında kategori keşif kartı üst sınırı (EN RU DE AR AZ mahalleleri). 68 kategorinin tamamı her
 * mahallede ayrıca kart olarak basılınca sayfa başına ~90 kategori bağlantısı oluşuyordu; ürün sayısı en yüksek
 * 12 kategori kalır (eşitlikte gelen sıra korunur). Şehir / ilçe / merkez sayfalarında kart sayısı DEĞİŞMEZ.
 */
export const NEIGHBORHOOD_CATEGORY_TILE_LIMIT = 12;

export function limitNeighborhoodTiles<T extends { count: number }>(kind: string | null | undefined, tiles: readonly T[]): T[] {
  if (kind !== "neighborhood" || tiles.length <= NEIGHBORHOOD_CATEGORY_TILE_LIMIT) return [...tiles];
  return tiles
    .map((t, i) => ({ t, i }))
    .sort((a, b) => (b.t.count - a.t.count) || (a.i - b.i))
    .slice(0, NEIGHBORHOOD_CATEGORY_TILE_LIMIT)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.t);
}
