// ============================================================================
// EK (14 Ara 2026 — GLOBAL TARAMA TUZAĞI): 13 dil lokasyon/niyet sayfalarındaki kategori
// süzgeci bağlantıları (?category=…) taramaya kapatılır.
//
// Canlı ölçüm: her İstanbul sayfasında ~68 süzgeç bağlantısı; 13 dil × ~1.000 sayfa ≈ 880 bin
// parametreli URL. Bu adreslerin canonical'ı zaten süzgeçsiz sayfadır (dizine girmezler), ama
// Googlebot tarama bütçesini onlara harcıyor ve yavaş sunucuyu yoruyor.
//
// Kapsam dar: YALNIZ 13 dil öneki + yalnız `category` parametresi. Sayfalama (?page=) açık kalır
// (sayfa ≥ 2 kendi canonical'ını taşır). TR sayfalarında bu süzgeç yok; TR'ye kural yazılmaz.
// ============================================================================
import { GLOBAL_LOCALES } from "./config.ts";

export function globalFilterDisallows(): string[] {
  return GLOBAL_LOCALES.flatMap((l) => [`/${l}/*?category=`, `/${l}/*&category=`]);
}
