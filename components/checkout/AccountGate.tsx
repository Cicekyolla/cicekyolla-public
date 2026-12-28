"use client";

// ---------------------------------------------------------------------------
// ACCOUNT GATE (Checkout Adım 1) — CONVERSION FIRST · GUEST ONLY (V1).
// Kullanıcı ürün + teslimat seçimini yaptı; bu ekran siparişi BAŞLATIR.
// V1: yalnız "Misafir Olarak Devam Et". Sahte login/OTP/session/social YOK.
// Gelecekte auth eklenince açılacak entegrasyon noktaları YORUM olarak bırakıldı.
// ADDITIVE: order/checkout/payment/auth mantığına DOKUNMAZ. "Devam" → Alıcı Bilgileri.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
import { useCurrency } from "@/lib/currency";
import Link from "next/link";
import { motion } from "motion/react";
import { ShieldCheck, Truck, Lock, FileCheck, CreditCard, Sparkles, Users, MapPin, Calendar, Clock, Package, ArrowRight, Pencil, LogIn, UserPlus } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { FlowerGuaranteeBadge } from "@/components/FlowerGuaranteeBadge";
import { useProductName } from "@/lib/i18n/content";
import { ProductImage } from "@/components/product/ProductImage";
import { readPendingDelivery, type PendingDelivery } from "@/lib/pendingDelivery";
import { cartTotalMinor, deliveryMethodLabel } from "@/lib/deliveryFee";
import { localizeBandLabel } from "@/lib/deliveryBandLabel";
import { CheckoutProgress } from "./CheckoutProgress";

// Para yazımı bileşen içinde useCurrency().approx ile alınır (checkout = yaklaşık).

function formatDate(d: string | undefined, intl: string): string | null {
  if (!d) return null;
  const dt = new Date(d + "T00:00:00");
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString(intl, { day: "numeric", month: "long", weekday: "long" });
}

const TRUST_ICONS = [ShieldCheck, Truck, Lock, FileCheck, CreditCard, Sparkles, Users] as const;
const TRUST_KEYS = ["co.gate.secure256", "co.trust.sameDay", "co.gate.ssl", "co.gate.kvkk", "co.gate.secureOrder", "co.gate.florists", "co.gate.happy"] as const;

type Props = {
  productName: string;
  /** Görünen ad overlay'i için (Faz 2); payload/operasyon productName (TR) kullanır. */
  productId?: number | null;
  priceMinor: number;
  coverUrl?: string | null;
  productSlug: string;
  quantity?: number;
  totalMinor?: number;
  returnPath?: string;
  delivery?: PendingDelivery;
  onContinue: () => void;
  /** Teslimatı checkout içinde düzenle (ürün sayfasına GİTMEZ). */
  onEditDelivery?: () => void;
};

export default function AccountGate({ productName, productId, priceMinor, coverUrl, productSlug, quantity = 1, totalMinor, returnPath, delivery, onContinue, onEditDelivery }: Props) {
  // Checkout yolundaki tutarlar yaklaşıktır (gerçek tahsilat TRY) → "≈".
  const { approx: money } = useCurrency();
  const [pd, setPd] = useState<PendingDelivery | null>(delivery ?? null);
  const [member, setMember] = useState<{ name: string; email: string } | null>(null);
  const [accountLoading, setAccountLoading] = useState(true);
  useEffect(() => {
    setPd(delivery ?? readPendingDelivery());
    fetch("/api/account", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((account) => setMember(account?.customer ?? null))
      .catch(() => setMember(null))
      .finally(() => setAccountLoading(false));
  }, [delivery]);

  const { t, intl, locale } = useI18n();
  const shownName = useProductName(productId, productName);
  const TRUST = TRUST_ICONS.map((icon, i) => ({ icon, label: t(TRUST_KEYS[i] as "co.gate.ssl") }));
  const dateStr = formatDate(pd?.date, intl);
  // TESLİMAT ÜCRETİ (25 Eyl 2026): hesap adımı özeti de motorun ücretini ve yöntem adını gösterir; toplam ücreti içerir
  // (sepet/checkout/sunucu ile aynı formül). Kargo ücretsizse mevcut "Ücretsiz Kargo" etiketi kalır.
  const gateDeliveryFee = Math.max(0, Math.round(Number(pd?.deliveryFeeMinor ?? 0)) || 0);
  const typeStr = pd?.mode === "cargo" ? t("co.gate.freeCargo") : pd?.mode === "sameday" ? localizeBandLabel(deliveryMethodLabel(pd, { sameDay: t("co.trust.sameDay"), cargo: t("co.gate.freeCargo"), none: t("co.trust.sameDay") }), locale, t) : null;
  const gateTotal = cartTotalMinor(totalMinor ?? priceMinor * quantity, 0, gateDeliveryFee);
  // TEK HUNİ: giriş sonrası dönüş her zaman checkout'un kendisidir.
  // Eski fallback /hizli-siparis'e dönüyordu; o route artık ürün sayfasına
  // yönlendiriyor ve müşteri giriş yaptıktan sonra sepetini kaybediyormuş gibi
  // hissedecekti. productSlug prop'u özet kartındaki "Düzenle" için duruyor.
  const loginReturnPath = returnPath ?? "/checkout";

  const Summary = (
    <motion.aside
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      // V85 — checkout'taki ürün hafızası paneliyle AYNI koyu aile, böylece
      // hesap adımı kompozisyonun doğal devamı olur. Auth mantığı DEĞİŞMEDİ.
      className="lg:sticky lg:top-6 overflow-hidden rounded-[22px] p-5 shadow-[0_28px_70px_-34px_rgba(76,29,149,0.85)]"
      style={{ background: "linear-gradient(175deg, #0F0224 0%, #1A0638 55%, #110328 100%)" }}
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-[9px] tracking-[0.32em] uppercase font-bold" style={{ color: "#C4B5FD" }}>{t("co.yourOrder")}</h3>
        {/* Checkout'tan ÇIKMAZ: teslimat düzenleme panelini açar. Önce
            /urun/[slug]'a Link'ti ve müşteri siparişe baştan başlıyordu. */}
        {onEditDelivery && (
          <button type="button" onClick={onEditDelivery} className="flex items-center gap-1 text-[12px] font-semibold text-white/70 hover:text-white transition-colors">
            <Pencil className="w-3 h-3" /> {t("common.edit")}
          </button>
        )}
      </div>

      <div className="relative w-full overflow-hidden rounded-[16px] bg-white" style={{ aspectRatio: "4/5" }}>
        <ProductImage src={coverUrl ?? undefined} alt={shownName} padding="10px" protect={false} sizes="(max-width:1024px) 100vw, 360px" avifMedia={false} />
      </div>
      <p className="mt-3.5 text-white font-semibold leading-snug" style={{ fontFamily: "var(--font-display)", fontSize: "19px", letterSpacing: "-0.01em" }}>{shownName}</p>
      <div className="mt-1 flex items-baseline gap-2">
        {quantity > 1 && <span className="text-white/40 text-[12px]">×{quantity}</span>}
        <span className="text-white/70 text-[13.5px] font-medium">{money(priceMinor * quantity)}</span>
      </div>

      {(pd?.address || pd?.placeName || dateStr || pd?.slotLabel || typeStr) && (
        <div className="mt-4 pt-4 space-y-2.5" style={{ borderTop: "1px solid rgba(196,181,253,0.13)" }}>
          <p className="text-[10px] tracking-[0.14em] uppercase font-bold" style={{ color: "#C4B5FD" }}>{t("co.gate.deliveryInfo")}</p>
          {pd?.placeName && <Row icon={MapPin} label={t("co.gate.selectedPlace")} value={pd.placeName} />}
          {(pd?.address || pd?.neighborhood) && (
            <Row
              icon={MapPin}
              label={t("co.gate.deliveryAddress")}
              value={`${pd.neighborhood ? pd.neighborhood + ", " : ""}${pd.district ? pd.district : ""}${pd.city ? " / " + pd.city : ""}${pd.address ? " — " + pd.address : ""}`}
            />
          )}
          {dateStr && <Row icon={Calendar} label={t("co.gate.deliveryDate")} value={dateStr} />}
          {pd?.slotLabel && <Row icon={Clock} label={t("co.gate.time")} value={pd.slotLabel} />}
          {typeStr && <Row icon={Package} label={t("co.gate.deliveryType")} value={typeStr} />}
        </div>
      )}

      <div className="mt-4 pt-4 space-y-1.5" style={{ borderTop: "1px solid rgba(196,181,253,0.13)" }}>
        {pd?.mode && (
          <div className="flex items-center justify-between text-[12px] text-white/40" data-delivery-fee-row>
            <span>{t("common.deliveryFee")}</span>{gateDeliveryFee > 0 ? <span>{money(gateDeliveryFee)}</span> : <span className="text-[#86EFAC]">{t("common.free")}</span>}
          </div>
        )}
        <div className="flex items-baseline justify-between">
          <span className="text-[12px] text-white/40">{t("common.total")}</span>
          <span className="text-white font-semibold" style={{ fontFamily: "var(--font-display)", fontSize: "26px", letterSpacing: "-0.02em" }}>{money(gateTotal)}</span>
        </div>
      </div>

      {/* %100 ÇiçekYolla Garantisi — checkout'un İLK ekranı (hesap adımı) da
          sipariş özeti paneli gösteriyor; mühür yalnız CheckoutWizard'a eklenince
          müşteri checkout'a girdiğinde onu göremiyordu. Wizard'daki kullanımla
          birebir aynı: ödeme güvenliği rozeti değil, sakin marka güven imzası. */}
      <div className="mt-5 flex items-center gap-2.5">
        <FlowerGuaranteeBadge color="#ffffff" className="h-9 w-9 shrink-0 opacity-70 lg:h-11 lg:w-11" />
        <span className="text-[11.5px] font-semibold text-white/55">{t("pdp.guaranteeTitle")}</span>
      </div>
    </motion.aside>
  );

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
      {/* Başlık */}
      <div className="text-center mb-5 lg:mb-8">
        <div className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#7C3AED] mb-3">
          <span style={{ fontFamily: "var(--font-display)" }}>Çiçek Yolla</span> <span>❤️</span>
        </div>
        <h1 className="text-3xl lg:text-[34px] font-bold text-[#111827]" style={{ fontFamily: "var(--font-display)", letterSpacing: "-0.02em" }}>
          {t("co.gate.title")}
        </h1>
        <p className="text-[15px] text-[#6B7280] mt-3 max-w-lg mx-auto leading-relaxed">
          {t("co.gate.lead")}
        </p>
      </div>

      {/* Tek anlatı — kendi 5 adımlı çubuğu kaldırıldı (Teslimat'ı 1. sıraya koyuyor,
          Wizard ise 2. sıraya koyuyordu). Hesap seçimi "Bilgiler" fazının girişidir. */}
      <div className="mb-6 lg:mb-10">
        <CheckoutProgress current={2} />
      </div>

      <div className="grid lg:grid-cols-[1fr_360px] gap-6 lg:gap-8 items-start">
        {/* Sol/İçerik — mobilde özetten ÖNCE (devam düğmesi ilk ekranda) */}
        <div className="order-1 space-y-5">
          {/* Misafir kartı — tek büyük CTA */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-[22px] border border-[#EDE9FE] bg-gradient-to-b from-white to-[#FBFAFF] p-6 lg:p-8"
          >
            {accountLoading ? <p className="text-[14px] text-[#6B7280]">{t("co.gate.checking")}</p> : member ? <>
              <h2 className="text-[20px] font-bold text-[#111827]" style={{ fontFamily: "var(--font-display)" }}>{t("co.gate.continueAs", { name: member.name })}</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-[#6B7280]">{t("co.gate.memberDesc", { email: member.email })}</p>
              <button onClick={onContinue} className="group mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#7C3AED] py-4 text-[15px] font-bold text-white shadow-[0_12px_30px_-10px_rgba(124,58,237,0.6)] hover:bg-[#6D28D9]">{t("co.gate.continueMember")} <ArrowRight className="h-4 w-4" /></button>
            </> : <>
              <h2 className="text-[20px] font-bold text-[#111827]" style={{ fontFamily: "var(--font-display)" }}>{t("co.gate.question")}</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-[#6B7280]">{t("co.gate.desc")}</p>
              {/* 28 Ara 2026: misafir devam BİRİNCİL ve ilk sırada; giriş/üyelik seçeneği aynen durur (yalnız sıra + görünüm). */}
              <button data-gate-guest onClick={onContinue} className="group mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#7C3AED] py-4 text-[15px] font-bold text-white shadow-[0_12px_30px_-10px_rgba(124,58,237,0.6)] hover:bg-[#6D28D9]">{t("co.gate.guest")} <ArrowRight className="h-4 w-4" /></button>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Link href={`/giris?next=${encodeURIComponent(loginReturnPath)}`} className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5E7EB] bg-white px-3 py-3 text-center text-[13px] font-semibold text-[#4B5563] hover:border-[#C4B5FD] hover:text-[#7C3AED]"><LogIn className="h-4 w-4 shrink-0" /> {t("co.gate.login")}</Link>
                <Link href={`/giris?next=${encodeURIComponent(loginReturnPath)}#uye-ol`} className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5E7EB] bg-white px-3 py-3 text-center text-[13px] font-semibold text-[#4B5563] hover:border-[#C4B5FD] hover:text-[#7C3AED]"><UserPlus className="h-4 w-4 shrink-0" /> {t("co.gate.register")}</Link>
              </div>
            </>}
          </motion.div>

          {/* Güven bloğu */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-[22px] border border-[#F1F0F5] bg-white p-5"
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
              {TRUST.map(({ icon: Icon, label }) => (
                <div key={label} className="flex items-center gap-2 text-[12.5px] text-[#4B5563] font-medium">
                  <Icon className="w-4 h-4 text-[#22C55E] shrink-0" />
                  <span className="leading-tight">{label}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Sağ/Özet — mobilde SONRA */}
        <div className="order-2">{Summary}</div>
      </div>
    </motion.div>
  );
}

function Row({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="w-3.5 h-3.5 mt-[3px] shrink-0" style={{ color: "#8B5CF6" }} />
      <div className="min-w-0">
        <p className="text-[10px] text-white/35 font-medium uppercase tracking-wide">{label}</p>
        <p className="text-[12.5px] text-white/75 font-medium leading-snug break-words">{value}</p>
      </div>
    </div>
  );
}
