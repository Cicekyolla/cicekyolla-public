// lib/cargoBlockText.ts — ADDITIVE. Eski içerik kalıbı "{yer} için taze çiçekler."
// İstanbul dışındaki il/ilçe/mahalle sayfalarında da kayıtlı; oralara kesme çiçek
// gitmez (kargoya uygun ürünler: orkide, saksı bitkisi, sukulent, yapay çiçek).
// Kayıt değişmez, yalnız çıktı. Kalıba birebir uymayan (elle yazılmış) metne ve
// İstanbul sayfalarına dokunulmaz.
const LEGACY = /^(\s*)([^.<>]+) için taze çiçekler\.(\s*)$/;

export function cargoBlockText(text: string, cargoMode: boolean): string {
  if (!cargoMode) return text;
  return text.replace(LEGACY, (_m, a: string, place: string, b: string) =>
    `${a}${place} için kargoyla gönderilebilen orkideler, saksı bitkileri ve yapay çiçekler.${b}`);
}

// ADDITIVE (28 Ara 2026): İstanbul dışı MAHALLE sayfaları. İl/ilçe/mahalle hiyerarşisindeki
// adresler (/adana/ceyhan/…) kargoyla 1–3 iş gününde teslim alır; kayıtlı iki metin tersini söylüyor:
//   1) envanter cümlesi "{yer} bölgesine aynı gün taze çiçek teslimatı."
//   2) onaysız AI metni (content_source "ai-content"): "aynı gün", "Ceyhan merkez depomuz" vb.
// Kayıt değişmez, yalnız çıktı. Operatör onaylı içeriğe, İstanbul'a ve il/ilçe sayfalarına dokunulmaz.
const LEGACY_HOOD = /^(\s*)([^.<>]+) bölgesine aynı gün taze çiçek teslimatı\.(\s*)$/;

type HoodCopy = {
  page_type: string;
  content_source?: string | null;
  intro_html: string | null;
  body_blocks: Array<{ type: string; text?: string }>;
  faq: unknown[];
};

export function cargoNeighborhoodCopy<T extends HoodCopy>(page: T, path: string): T {
  const parts = path.split("/").filter(Boolean);
  if (page.page_type !== "neighborhood" || parts.length !== 3 || parts[0] === "istanbul") return page;
  const body_blocks = (page.body_blocks ?? []).map((block) =>
    block.text
      ? { ...block, text: block.text.replace(LEGACY_HOOD, (_m, a: string, place: string, b: string) =>
          `${a}${place} için orkide, saksı bitkisi ve yapay çiçek siparişleri kargoyla 1–3 iş gününde teslim edilir.${b}`) }
      : block);
  // Onaysız AI tanıtımı ve soruları (FAQ şeması dahil) çıktıya girmez.
  return page.content_source === "ai-content"
    ? { ...page, body_blocks, intro_html: null, faq: [] }
    : { ...page, body_blocks };
}
