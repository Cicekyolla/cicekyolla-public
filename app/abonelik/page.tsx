// /abonelik — SAYFA 1. Figma FINAL MASTER landing.
//
// Sunum = Figma (SubscriptionLanding). Veri = API (planlar + fiyatlar).
// Site'ın mevcut Header/Footer'ı kök layout'tan gelir; ikinci bir header/footer
// üretilmez (Figma export'undaki jenerik nav/footer, var olmayan sayfalara
// link verdiği ve global bileşenlerle çakıştığı için taşınmamıştır).

import type { Metadata } from 'next';
import { planlariGetir } from '@/lib/subscription';
import { SubscriptionLanding } from '@/components/subscription/SubscriptionLanding';
import { SubscriptionFonts } from '@/components/subscription/SubscriptionUI';
import { SUBSCRIPTION_FAQS } from '@/components/subscription/faq';
import { safeJsonLd } from '@/lib/jsonLdSafe';
import { absoluteUrl } from '@/lib/site-config';
import type { PublicPlan } from '@/components/subscription/SubscriptionLanding';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Çiçek Aboneliği — Düzenli Taze Çiçek',
  description:
    'Haftalık, 15 günlük veya aylık çiçek aboneliği. Teslimat gününü siz seçin, '
    + 'özenle hazırlanan taze çiçekler kapınıza gelsin. Dilediğiniz zaman ara verin.',
  alternates: { canonical: '/abonelik' },
  openGraph: {
    title: 'Çiçek Aboneliği — ÇiçekYolla',
    description: 'Düzenli taze çiçek ritüeli. Planınızı seçin, teslimat takviminizi oluşturun.',
    url: '/abonelik',
    type: 'website',
  },
};

// EK (13 Ara 2026, SEO): yapılandırılmış veri. SSS şeması görünür SSS ile AYNI diziden (faq.ts);
// fiyatlar API planlarından (koda gömülü değil). Puan/yorum YOK — gerçek veri olmadan eklenmez.
function faqSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: SUBSCRIPTION_FAQS.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}

function plansSchema(plans: PublicPlan[]) {
  const offers = plans
    .filter((p) => p.purchasable && Number.isFinite(p.priceMinor) && p.priceMinor > 0)
    .map((p) => ({
      '@type': 'Offer',
      name: `${p.name} — teslimat başına`,
      price: (p.priceMinor / 100).toFixed(2),
      priceCurrency: p.currency || 'TRY',
      availability: 'https://schema.org/InStock',
      url: absoluteUrl('/abonelik'),
    }));
  if (offers.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: 'Çiçek Aboneliği',
    description: 'Haftalık, 15 günlük veya aylık taze çiçek aboneliği; fiyatlar teslimat başınadır.',
    brand: { '@type': 'Brand', name: 'ÇiçekYolla' },
    url: absoluteUrl('/abonelik'),
    offers,
  };
}

export default async function AbonelikPage() {
  const plans = await planlariGetir();
  const productLd = plansSchema(plans);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(faqSchema()) }} />
      {productLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(productLd) }} /> : null}
      <SubscriptionFonts />
      <SubscriptionLanding plans={plans} />
    </>
  );
}
