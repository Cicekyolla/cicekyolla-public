// lib/blogTags.ts — blog etiketlerinin GÖRÜNEN ADI (ADDITIVE, 30 Kas 2026). SAF modül (lib/blogTags.test.ts).
//
// SORUN: etiketin adı kayıt anında bloğa yazılıyordu ve bazı kayıtlarda adres parçasından üretilmişti
// ("Az İsik İsteyen Saksi Bitkileri", "Kutuda Guller"). ÇÖZÜM: kategori etiketinin adı kayıttan DEĞİL,
// her çizimde kategorinin sitede görünen gerçek adından okunur (TR: kategori ağacı; dil: o dilin katalogu).
// Böylece kayıtlı seçimler dokunulmadan doğru adla basılır; kategori adı değişirse etiket de değişir.
// Kategori olmayan etiketler (ilçe / yer sayfaları) ve adı çözülemeyenler kayıtlı adıyla kalır.
// Etiketin YOLU hiçbir koşulda değişmez.

export type BlogTag = { path: string; label: string };
type TreeNode = { name?: unknown; slug?: unknown; children?: unknown };

/** Kategori ağacı → "/kategori/<slug>" → ad. */
export function categoryTagNames(tree: readonly TreeNode[] | null | undefined): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (nodes: readonly TreeNode[]) => {
    for (const n of nodes) {
      const slug = typeof n?.slug === "string" ? n.slug.trim() : "";
      const name = typeof n?.name === "string" ? n.name.trim() : "";
      if (slug && name && !out.has(`/kategori/${slug}`)) out.set(`/kategori/${slug}`, name);
      if (Array.isArray(n?.children)) walk(n.children as TreeNode[]);
    }
  };
  if (Array.isArray(tree)) walk(tree);
  return out;
}

/** Dil katalogu → "/<dil>/<kategori-segmenti>/<slug>" → o dildeki ad. */
export function localeCategoryTagNames(
  locale: string,
  categorySegment: string,
  categories: readonly { slug: string; name: string }[] | null | undefined,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of categories ?? []) {
    if (c?.slug && c?.name) out.set(`/${locale}/${categorySegment}/${c.slug}`, c.name.trim());
  }
  return out;
}

/** Bu etiketlerden herhangi biri TR kategori etiketi mi? (Değilse ağaç hiç çekilmez.) */
export function hasCategoryTag(tags: readonly BlogTag[] | undefined): boolean {
  return !!tags && tags.some((t) => t.path.startsWith("/kategori/"));
}

/** Adı çözülen etiketin adı güncellenir; yol, sıra ve çözülemeyen etiketler aynen kalır. */
export function withResolvedTagLabels<T extends BlogTag>(tags: readonly T[] | undefined, names: Map<string, string>): T[] | undefined {
  if (!tags || tags.length === 0) return tags as T[] | undefined;
  return tags.map((t) => {
    const name = names.get(t.path.replace(/\/+$/, ""));
    return name && name !== t.label ? { ...t, label: name } : t;
  });
}
