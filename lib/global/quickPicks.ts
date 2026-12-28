// ============================================================================
// GLOBAL — TELEFON İLK EKRAN ÜRÜN ŞERİDİ (28 Ara 2026, ADDITIVE, İNGİLİZCE PİLOT).
// Neden: telefonda ilk ürün /en'de 2,8, İstanbul sayfasında 3,2 ekran aşağıdaydı; ChatGPT ziyaretinin %67'si
// hiçbir ürünü açmadan çıkıyordu (7–28 Ara). Şerit sayfanın KENDİ ürün listesinin ilk kayıtlarını gösterir:
// yeni istek yok, seçim/sıra Global Merkezi'nden. Kapatmak / yaymak: yalnız QUICK_PICKS_LOCALES.
// ============================================================================
import type { GlobalLocale } from "./config";

export const QUICK_PICKS_LOCALES: ReadonlySet<GlobalLocale> = new Set<GlobalLocale>(["en"]);
export const QUICK_PICKS_LIMIT = 8;

export interface QuickPick {
  id: number;
  href: string;
  name: string;
  image: string | null;
  priceMinor: number;
  derivatives?: { webp?: string; avif?: string; responsive?: Record<string, string> } | null;
  blurhash?: string | null;
}

/** Pilot dışı dilde boş. Görseli veya geçerli fiyatı olmayan ürün atlanır; sıra korunur. */
export function pickQuick(locale: GlobalLocale, items: readonly QuickPick[]): QuickPick[] {
  if (!QUICK_PICKS_LOCALES.has(locale)) return [];
  return items.filter((p) => !!p.image && Number.isFinite(p.priceMinor) && p.priceMinor > 0).slice(0, QUICK_PICKS_LIMIT);
}
