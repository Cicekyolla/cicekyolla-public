// ============================================================================
// cargoDistrictFaq.ts — İstanbul dışı (kargo) ilçe sayfalarına gerçek veriden SSS (SEO kazısı iş 8, 14 Ara 2026)
// ----------------------------------------------------------------------------
// Ölçüm: ~1.015 İstanbul dışı il/ilçe sayfası aynı şablon (≈334 kelime, iki ilçe arasında %84 ortak
// metin, SSS yok) — ama GSC 3 ay: ~468 ilçe sayfası 2.152 tık / 82 B gösterim (sitenin en büyük
// organik grubu). Bu yüzden kaldırma/noindex YOK; sayfaya YALNIZ GERÇEK veriyle (Delivery Motor
// mahalle listesi, sayfada gösterilen ürünler, kargo kuralı) ilçeye özgü SSS eklenir.
// PİLOT: önce 10 ilçe (aşağıda); kontrol grubu benzer trafikli 10 ilçe (bkz. bellek kaydı).
// Kurallar: fiyat/ücretsiz teslimat/uydurma rakam yok; "çiçekçi", "çiçek siparişi", "taze çiçek" doğal.
// Saf modül: düz `node --test` ile sınanır.
// ============================================================================
import { yonelme } from "./turkish.ts";

/** Pilot ilçeler (GSC 3 ay sırasının 11–30 arası, tek sıralar). */
export const CARGO_FAQ_PILOT: ReadonlySet<string> = new Set([
  "/cankiri/sabanozu", "/hatay/hassa", "/agri/patnos", "/gumushane/kose", "/hatay/yayladagi",
  "/denizli/bekilli", "/bingol/genc", "/balikesir/ivrindi", "/rize/findikli", "/denizli/serinhisar",
]);

export function isCargoFaqPilot(path: string): boolean {
  return CARGO_FAQ_PILOT.has(path.replace(/\/+$/, ""));
}

export type FaqItem = { q: string; a: string };

/** "Aksorguç Mah" → "Aksorguç Mahallesi"; "Abdoğlu Mah (cennet Köyü)" → "Abdoğlu Mahallesi (Cennet Köyü)". */
export function neighborhoodLabel(name: string): string {
  const n = name.trim().replace(/\s+/g, " ");
  return n
    .replace(/\sMah\.?(?=\s*\(|$)/i, " Mahallesi")
    .replace(/\(\s*(\S)/, (_m, c: string) => `(${c.toLocaleUpperCase("tr")}`);
}

function list(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} ve ${names[names.length - 1]}`;
}

export function cargoDistrictFaq(input: {
  district: string;
  city: string;
  neighborhoods: string[];
  products: string[];
}): FaqItem[] {
  const d = input.district.trim();
  const c = input.city.trim();
  if (!d || !c) return [];
  const out: FaqItem[] = [
    {
      q: `${yonelme(d)} çiçek siparişi nasıl verilir?`,
      a: `${d} için kargoyla gönderilebilen çiçekler bu sayfada listelenir. Ürünü seçip ${d}, ${c} teslimat adresini girdiğinizde online çiçek siparişiniz tamamlanır; dilerseniz WhatsApp'tan da sipariş verebilirsiniz.`,
    },
    {
      q: `${yonelme(d)} aynı gün çiçek teslimatı var mı?`,
      a: `${d} siparişleri İstanbul'daki atölyemizde hazırlanır, korumalı paketlenir ve kargoyla 1–3 iş günü içinde teslim edilir. Aynı gün teslimat yalnız İstanbul'un 39 ilçesinde yapılır.`,
    },
  ];
  const hoods = [...new Set(input.neighborhoods.map(neighborhoodLabel).filter(Boolean))];
  if (hoods.length > 0) {
    const sample = hoods.slice(0, 8);
    out.push({
      q: `${d} içinde hangi mahallelere çiçek gönderilir?`,
      a: hoods.length > sample.length
        ? `${d} genelindeki ${hoods.length} mahallenin tümüne kargoyla çiçek gönderilir; örneğin ${list(sample)}. Mahallenizi sipariş adımında adresinizle birlikte yazmanız yeterlidir.`
        : `${d} genelinde ${list(sample)} adreslerine kargoyla çiçek gönderilir. Mahallenizi sipariş adımında adresinizle birlikte yazmanız yeterlidir.`,
    });
  }
  const products = [...new Set(input.products.map((p) => p.trim()).filter(Boolean))].slice(0, 3);
  if (products.length > 0) {
    out.push({
      q: `${yonelme(d)} hangi çiçekler gönderilebilir?`,
      a: `Kargo yolculuğuna dayanıklı saksı çiçekleri ve aranjmanlar gönderilir; örneğin ${list(products)}. Online çiçekçi olarak her siparişteki taze çiçek seçimini yola çıkmadan önce kontrol eder, özenle paketleriz.`,
    });
  }
  return out;
}

export function cargoFaqJsonLd(items: FaqItem[]): string | null {
  if (items.length === 0) return null;
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  });
}
