// SEO kazısı iş 6 (14 Ara 2026): kategori daireleri banner_thumb (400w) kullanır.
// catalog.ts "@/lib" alias'ı içerdiği için node --test altında import edilemez → kaynak bekçisi.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

test("mapTreeToItems thumb'ı yalnız banner varken banner_thumb'dan alır", () => {
  const src = read("lib/catalog.ts");
  assert.ok(src.includes("thumb?: string;"));
  assert.ok(src.includes('const thumb = banner ? normalizeCategoryImage(raw.banner_thumb) : "";'));
  assert.ok(src.includes("thumb ? { id: n.slug, name: n.name, href, image, thumb } : { id: n.slug, name: n.name, href, image }"));
});

test("iki ray da önce thumb'ı kullanır", () => {
  for (const f of ["components/home/FloatingCategoryRail.tsx", "components/category/CategorySubcategoryRail.tsx"]) {
    assert.ok(read(f).includes("cat.thumb || cat.image"), f);
  }
});

test("ana sayfa koleksiyon kaydırıcısı da banner_thumb taşır; eski görsel değişirse türev düşer", () => {
  const src = read("lib/collectionSlider.ts");
  assert.ok(src.includes("...(nodeThumb(n) ? { thumb: nodeThumb(n) } : {}),"));
  const home = read("app/page.tsx");
  assert.ok(home.includes(`return { ...item, image: image ?? "", thumb: undefined };`));
});
