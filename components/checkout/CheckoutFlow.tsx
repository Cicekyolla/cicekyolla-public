"use client";

// ---------------------------------------------------------------------------
// CHECKOUT FLOW — faz anahtarı. Önce AccountGate (Adım 1: Hesap), "Misafir Devam"
// → mevcut CheckoutForm (Alıcı bilgileri). CheckoutForm ve order POST DEĞİŞMEZ.
// ADDITIVE: mevcut formu ve /api/orders akışını olduğu gibi sarar.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
import AccountGate from "./AccountGate";
import CheckoutWizard from "./CheckoutWizard";
import type { PendingDelivery } from "@/lib/pendingDelivery";

export interface CheckoutAddon {
  id: number; productId?: number; variantId?: number | null; name: string; priceMinor: number; image: string | null; category: string;
  /** Revenue Optimizer önerisi: paneldeki GERÇEK rozet (yoksa rozet gösterilmez). */
  badge?: string | null;
  /** Gerçek sayıdan üretilmiş kısa not (ör. "Bugün 5 kişi ekledi"); yoksa null. */
  note?: string | null;
  /** Panelden gelen öneri mi (sepet ürünü değil). */
  offer?: boolean;
}
/** Panelde açık paket: ürünler CheckoutAddon olarak da listededir (productId ile eşlenir). */
export interface CheckoutBundle { id: number; name: string; description: string | null; productIds: number[]; totalMinor: number; names: string[] }

type Props = {
  productName: string;
  productId: number | null;
  variantId?: number | null;
  priceMinor: number;
  productSlug: string;
  coverUrl?: string | null;
  addons?: CheckoutAddon[];
  bundles?: CheckoutBundle[];
  quantity?: number;
  initialAddonQty?: Record<number, number>;
  totalMinor?: number;
  returnPath?: string;
  delivery?: PendingDelivery;
  onComplete?: () => void;
  /** Teslimat checkout içinde düzenlenince sepete geri yazar (tek kaynak sepettir). */
  onDeliveryChange?: (delivery: PendingDelivery) => void;
  /** Kart ödemesi başladı (PayTR init başarılı) — sepet sahibine iletilir. */
  onCardPaymentStarted?: (info: { merchantOid: string; draftKey: string }) => void;
};

export default function CheckoutFlow({ productName, productId, variantId, priceMinor, productSlug, coverUrl, addons, bundles, quantity = 1, initialAddonQty, totalMinor, returnPath, delivery, onComplete, onDeliveryChange, onCardPaymentStarted }: Props) {
  const [phase, setPhase] = useState<"gate" | "form">("gate");
  // Hesap adımındaki "Düzenle" ile gelindiyse sihirbaz teslimat panelini açık başlatır.
  const [openDeliveryEditor, setOpenDeliveryEditor] = useState(false);

  // Form her zaman BAŞTAN görünür: hesap adımındaki kaydırma konumu taşınmaz
  // (form çizildikten sonra, sayfadaki yumuşak kaydırmaya takılmadan).
  useEffect(() => {
    if (phase === "form") window.scrollTo({ top: 0, behavior: "instant" });
  }, [phase]);

  if (phase === "gate") {
    return (
      <AccountGate
        productName={productName}
        productId={productId}
        priceMinor={priceMinor}
        coverUrl={coverUrl}
        productSlug={productSlug}
        quantity={quantity}
        totalMinor={totalMinor}
        returnPath={returnPath}
        delivery={delivery}
        onContinue={() => setPhase("form")}
        onEditDelivery={() => { setOpenDeliveryEditor(true); setPhase("form"); }}
      />
    );
  }

  // Premium sipariş hazırlama deneyimi (Alıcı → Kart → Gönderen → Özet).
  return <CheckoutWizard productName={productName} productId={productId} variantId={variantId} priceMinor={priceMinor} productSlug={productSlug} coverUrl={coverUrl} addons={addons} bundles={bundles} quantity={quantity} initialAddonQty={initialAddonQty} delivery={delivery} onComplete={onComplete} onDeliveryChange={onDeliveryChange} initialEditDelivery={openDeliveryEditor} onCardPaymentStarted={onCardPaymentStarted} />;
}
