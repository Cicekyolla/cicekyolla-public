"use client";
/**
 * §Blog → satış ölçümü, istemci dinleyicisi (ADDITIVE, 30 Kas 2026). Kurallar: lib/blogAttributionCore.ts.
 *
 * Blog yazısı sayfasında tek bir tıklama dinleyicisi kurar; SAYFAYA HİÇBİR ÖĞE EKLEMEZ (null döner) →
 * yazının HTML çıktısı ölçümden etkilenmez. Ölçtükleri:
 *   • `[[urun:slug]]` kartına tıklama — kart, BlogContent'in zaten bastığı `data-blog-product` kabının içindedir.
 *     Ürünün kimliği / adı sayfanın sunucuda çözdüğü listeden gelir (DOM'dan tahmin edilmez).
 *   • WhatsApp ve telefon bağlantılarına tıklama (yüzen düğme ve alt bilgi dahil).
 * Dinleyici tıklamayı yalnız GÖZLER: gezinmeyi engellemez, geciktirmez.
 */
import { useEffect } from "react";
import { noteBlogContactClick, noteBlogProductCardClick } from "@/lib/blogAttribution";
import { contactKindOfHref } from "@/lib/blogAttributionCore";

export type BlogTrackedProduct = { id: number; name: string; slug: string };

export function BlogTracker({ products }: { products?: Record<string, BlogTrackedProduct> }) {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      const card = target?.closest?.("[data-blog-product]");
      if (card) {
        const hit = products?.[card.getAttribute("data-blog-product") ?? ""];
        if (hit) noteBlogProductCardClick(hit);
        return;
      }
      const a = target?.closest?.("a[href]");
      const kind = a ? contactKindOfHref(a.getAttribute("href")) : null;
      if (kind) noteBlogContactClick(kind);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [products]);
  return null;
}
