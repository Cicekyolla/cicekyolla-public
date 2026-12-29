// "Çiçeğinizi nereye gönderelim?" penceresinin KENDİLİĞİNDEN açılma istisnası (29 Ara 2026, ADDITIVE).
// Neden: 13 dilin kategori sayfasında pencere telefonda ekranın ~%40'ını kaplayıp ürünleri örtüyordu.
// Müşterinin açtığı pencere ("Değiştir") ve adresin ürün/sepet adımında sorulması AYNEN sürer.
import { isGlobalLocale, parseLocalePath } from "./global/config.ts";

/** Pencerenin alt sayfa (bottom sheet) olarak açıldığı genişlik — Tailwind `sm` altı. */
export const ADDRESS_SHEET_MAX_WIDTH = 639;

/** Global kategori sayfası + telefon genişliği → kendiliğinden açılmaz. */
export function addressPopupCoversProducts(pathname: string, viewportWidth: number): boolean {
  if (viewportWidth > ADDRESS_SHEET_MAX_WIDTH) return false;
  const [locale, ...segs] = pathname.split("/").filter(Boolean);
  return isGlobalLocale(locale) && parseLocalePath(locale, segs).kind === "category";
}
