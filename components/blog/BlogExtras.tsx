/**
 * §Blog ek öğeleri (ADDITIVE, 29 Kas 2026) — TR blog detay sayfası.
 *
 *  • BlogTags: yazının altındaki etiketler. Her etiket MEVCUT bir kategori / etiket sayfasına
 *    gider (Blog Merkezi yalnız var olan sayfaları seçtirir). Etiket yoksa HİÇBİR şey basılmaz.
 *  • BlogProductCard: `[[urun:slug]]` kısa kodunun kartı. Mağazadaki ürün kartının AYNISIDIR
 *    (components/home/ProductCard — 4:5 görsel, güncel fiyat, sepete ekle); ikinci kart yok.
 *
 * Renkler bu sayfanın mevcut paletidir (blog detay şablonu ile aynı değerler).
 */
import Link from "next/link";
import { ProductCard, type Product } from "@/components/home/ProductCard";

export function BlogTags({ tags }: { tags?: { path: string; label: string }[] }) {
  if (!tags || tags.length === 0) return null;
  return (
    <nav aria-label="Etiketler" className="mt-12 border-t border-[#e8e1f0] pt-8">
      <p className="mb-4 text-xs font-bold uppercase tracking-[.22em] text-[#8b5cf6]">Etiketler</p>
      <ul className="flex flex-wrap gap-2.5">
        {tags.map((t) => (
          <li key={t.path}>
            <Link
              href={t.path}
              className="inline-flex rounded-full border border-[#e6dff0] bg-white px-4 py-2 text-sm font-semibold text-[#6f667b] transition-colors hover:border-[#8b5cf6] hover:text-[#8b5cf6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b5cf6]"
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function BlogProductCard({ product, href }: { product: Product; href?: string }) {
  return (
    <div className="mx-auto my-10 w-full max-w-[320px]">
      <ProductCard product={product} idx={0} href={href} />
    </div>
  );
}
