// lib/blogRevision.ts — yayındaki yazının REVİZYON taslağı (ADDITIVE, 30 Kas 2026). SAF modül (lib/blogTags.test.ts).
//
// Blog Merkezi, yayındaki bir yazının canlı alanlarına dokunmadan ayrı bir revizyon saklayabilir:
//   blok.revision = { title, text, label, note, kind, seoTitle, metaDescription, imageAlt, tags, faqSchema, savedAt }
// (alan adları bloğun kendi adlarıdır). Canlı sayfa, liste, /api/blog ve sitemap `revision` alanını HİÇ
// okumaz (lib/blogMerge.ts fromBlock yalnız bilinen alanları alır) → revizyon kaydı canlı çıktıyı değiştirmez.
// Revizyon YALNIZ imzalı önizlemede, bu dosyadaki bindirmeyle görünür.
// Adres (slug), yayın durumu, index durumu, canonical, yayın tarihi ve ana sayfa ayarı revizyona GİRMEZ.

export type RevisionBlock = Record<string, unknown>;

/** Revizyonun taşıyabildiği blok alanları (başka hiçbir alan bindirilmez). */
export const REVISION_BLOCK_FIELDS = [
  "title", "text", "label", "note", "kind", "seoTitle", "metaDescription", "imageAlt", "tags", "faqSchema",
] as const;

export function hasBlogRevision(block: RevisionBlock | null | undefined): boolean {
  const r = block?.revision;
  return !!r && typeof r === "object" && !Array.isArray(r) && typeof (r as RevisionBlock).title === "string" && !!((r as RevisionBlock).title as string).trim();
}

/** Önizleme için: revizyon varsa izinli alanları canlı bloğun üzerine bindirir; yoksa blok aynen döner. */
export function applyBlogRevision(block: RevisionBlock): RevisionBlock {
  if (!hasBlogRevision(block)) return block;
  const rev = block.revision as RevisionBlock;
  const out: RevisionBlock = { ...block };
  for (const k of REVISION_BLOCK_FIELDS) {
    if (k in rev) out[k] = rev[k];
  }
  delete out.revision;
  delete out.previous;
  return out;
}
