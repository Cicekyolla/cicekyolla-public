/** PASTA (29 Ara 2026): tipi "gift" OLAN ve TR slug'ı "pasta" kelimesi taşıyan ürün. Ad çeviriyle değişir, slug her
 *  dilde TR'dir. Tip şartı gerekli: "…-katli-pasta-aranjmani" bir ÇİÇEK aranjmanıdır, pasta değildir. */
export const isCakeProduct = (p: { productType?: string; slug?: string }): boolean =>
  p.productType === "gift" && /(?:^|-)pasta(?:-|$)/.test(p.slug || "");
