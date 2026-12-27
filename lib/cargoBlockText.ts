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
