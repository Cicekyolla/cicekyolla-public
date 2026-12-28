// GLOBAL — telefonda H1'in hemen altındaki yana kayan ürün şeridi (yalnız <768px). Kural ve gerekçe: lib/global/quickPicks.ts.
import Link from "next/link";
import { ProductImage } from "@/components/product/ProductImage";
import { V80Money } from "@/components/global/v80/V80Money";
import type { QuickPick } from "@/lib/global/quickPicks";

/** `bleed`: kabın yan boşluğu kadar taşma (şerit ekran kenarına kadar kayar). */
export function QuickPicks({ items, title, bleed }: { items: readonly QuickPick[]; title: string; bleed: string }) {
  if (items.length === 0) return null;
  return (
    <section data-quick-picks aria-label={title} className="mb-6 md:hidden">
      <p className="mb-2 text-[13px] font-semibold text-[#4B3F57]">{title}</p>
      <ul className={`m-0 flex list-none gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${bleed}`}>
        {items.map((p) => (
          <li key={p.id} className="w-[118px] shrink-0">
            <Link href={p.href} prefetch={false} data-product-id={p.id} className="block text-[#24182F] no-underline">
              <span className="relative block aspect-square overflow-hidden rounded-2xl border border-[#EAE4F1] bg-white">
                <ProductImage src={p.image} alt="" padding="0px" derivatives={p.derivatives} blurhash={p.blurhash} sizes="118px" avifMedia={false} />
              </span>
              <span className="mt-1.5 block truncate text-[13px] leading-5">{p.name}</span>
              <span className="block text-[15px] font-semibold leading-5"><V80Money minor={p.priceMinor} /></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
