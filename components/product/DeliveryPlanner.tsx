"use client";

/**
 * DeliveryPlanner — Premium teslimat planlayıcı (ürün detay).
 * ---------------------------------------------------------------------------
 * Akış: Adres seç (Google) -> /api/delivery-check (Delivery Engine V2) ->
 *   İstanbul aynı gün (Maltepe mesafe bandı + slot) | Kargo 1-3 iş günü | kapsam dışı.
 * Karar backend'den (admin verisi); Google sadece konum. Sahte slot YOK.
 * Tasarım: mevcut mor/lilac premium dil (Tailwind v4), soft shadow, mikro animasyon.
 * Additive: sipariş/ödeme mantığına dokunmaz; seçilen slot yukarı taşınır (onSelect).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCurrency } from "@/lib/currency";
import { MapPin, Zap, Clock, Truck, CalendarDays, Check, Loader2, ChevronDown, PackageCheck, AlertCircle, Package } from "lucide-react";
import AddressAutocomplete, { type AddressResult } from "@/components/delivery/AddressAutocomplete";
import DeliveryAlternatives from "@/components/product/DeliveryAlternatives";
import { farZoneListingHref } from "@/lib/farZoneListing";
import { readPendingDelivery, hasPendingAddress, PENDING_ADDRESS_EVENT } from "@/lib/pendingDelivery";
import { calendarMonths } from "@/lib/deliveryCalendar";
import { areaConflict, consumeConciergeSeed, dayOffsetFor, normalizeSlotLabel } from "@/lib/conciergeSeed";
import { useI18n, Num } from "@/lib/i18n";
import { localizeBandLabel } from "@/lib/deliveryBandLabel";

// --- Endpoint yanıt tipleri (backend sözleşmesi) ---------------------------
interface Slot {
  id: number;
  label: string;
  start_time: string;
  end_time: string;
  cutoff_time: string | null;
  extra_fee_minor: number;
  min_order_minor: number;
  remaining: number;
}
interface SameDay {
  available: boolean;
  side?: string;
  band?: string;
  est_min_minutes?: number | null;
  est_max_minutes?: number | null;
  cutoff_time?: string | null;
  cutoff_passed_today?: boolean;
  day_closed?: boolean;
  fee_minor?: number;
  min_order_minor?: number;
  distance_km?: number;
  slots?: Slot[];
  /** API 108: 'below_price_threshold' → adres uzak bandda, ürün eşik altında (kurye yok; kargo ayrıca değerlendirilir). */
  reason?: string;
  min_product_price_minor?: number | null;
}
interface CheckResult {
  product: { id: number | null; type: string | null; model: string };
  location: { side: string | null; distance_km: number; in_service_area: boolean; branch: string; city: string | null; district: string | null };
  date: string;
  same_day: SameDay;
  cargo: { available: boolean; est_text?: string; fee_minor?: number };
  message: string;
}

export interface SelectedDelivery {
  date: string;
  mode: "sameday" | "cargo";
  slot?: Slot;
  band?: string;
  /** Motorun ücreti (TRY kuruş): band ücreti + slot ek ücreti (kurye/özel araç) ya da kargo ücreti. Sepet/checkout toplamı bunu gösterir. */
  feeMinor?: number;
  address: AddressResult;
}

interface Props {
  /** id ZORUNLU (delivery-check bunu okur ve modeli DB'den çözer).
   *  product_type yalnız fallback; same_day_available / delivery_scope bu bileşende
   *  KULLANILMIYOR. Checkout'tan yeniden kullanılabilsin diye opsiyonel yapıldı —
   *  sepette bu alanlar yok, yalnız productId ve (teslimat içinde) categoryId var.
   *  Davranış değişmedi. */
  product: { id: number; product_type?: string; same_day_available?: boolean; delivery_scope?: string; categoryId?: number | null };
  /** Seçim tamamlandığında dolu, adres/tarih değişip seçim GEÇERSİZLEŞTİĞİNDE null gönderilir. */
  onSelect?: (sel: SelectedDelivery | null) => void;
  /** 15 Kas 2026: ürün bu adrese HİÇ gönderilemiyor ve sebep uzak bölge fiyat eşiğiyse dolu, aksi hâlde null.
   *  Ürün sayfası "Teslimatı Planla" butonunun yanında sebebi ve gidebilen ürünlerin linkini gösterir. */
  onBlocked?: (info: { amountText: string; href: string | null; district: string | null } | null) => void;
}

// --- Tarih yardımcıları -----------------------------------------------------
// Tarih etiketleri locale'e göre biçimlenir (yalnız SUNUM; ISO tarih/slot değeri değişmez).
function makeFmts(intl: string) {
  return {
    fmtDay: new Intl.DateTimeFormat(intl, { day: "numeric", month: "long" }),
    fmtWd: new Intl.DateTimeFormat(intl, { weekday: "long" }),
    fmtWdShort: new Intl.DateTimeFormat(intl, { weekday: "short" }),
    fmtMonth: new Intl.DateTimeFormat(intl, { month: "long", year: "numeric" }),
  };
}

function isoOf(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function labelOfFor(offset: number, f: ReturnType<typeof makeFmts>, today: string, tomorrow: string): { label: string; sub: string } {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return { label: offset === 0 ? today : offset === 1 ? tomorrow : f.fmtWd.format(d), sub: f.fmtDay.format(d) };
}

/** Slot/kargo ücreti ürün fiyatıyla AYNI para biriminde görünür; 'ürün $ +
 *  kargo ₺' gibi karışık ekran oluşamaz. Gerçek tahsilat yine TRY'dir. */
function feeTextFor(minor: number | undefined, free: string, money: (m: number) => string): string {
  if (minor == null || minor === 0) return free;
  return money(minor);
}

// --- Yaka (Anadolu/Avrupa) tespiti + aynı gün son alım kuralı ----------------
// İş kuralı (kullanıcı onaylı): Anadolu son alım 18:00, Avrupa son alım 17:00 — API yaka kuralıyla (istanbulYakaKurali) AYNI.
// (25 Kas 2026: Avrupa 16:00 → 17:00 — API yaka kuralıyla (istanbulYakaKurali: Avrupa 17:00) eşitlendi; sayfa
// "Son alım 17:00" sayacını gösterirken bütün dilimleri 16:00'da "Süresi geçti" yapıyordu.)
// Her slot ayrıca başlangıcından 1 saat önce kapanır (hazırlık/dağıtım payı).
// Slot kapanır: now >= min(yaka son alımı, slot başlangıcı − 1 saat).
// Backend `side` alanı DÖNMÜYOR; yaka adresten (ilçe → boylam fallback) çıkarılır.
type Side = "anadolu" | "avrupa";

// Türkçe karakterleri sadeleştir (Google ilçe adı "Kadıköy"/"Kadikoy" → "kadikoy").
function trNorm(s: string): string {
  return s
    .replace(/İ/g, "i").replace(/I/g, "i").replace(/ı/g, "i")
    .replace(/Ş/g, "s").replace(/ş/g, "s")
    .replace(/Ğ/g, "g").replace(/ğ/g, "g")
    .replace(/Ü/g, "u").replace(/ü/g, "u")
    .replace(/Ö/g, "o").replace(/ö/g, "o")
    .replace(/Ç/g, "c").replace(/ç/g, "c")
    .toLowerCase().trim();
}

// İstanbul'un Anadolu yakası ilçeleri (14). Liste tam kapsar; dışındaki bilinen
// İstanbul ilçesi Avrupa varsayılır.
const ANADOLU_DISTRICTS = new Set<string>([
  "adalar", "atasehir", "beykoz", "cekmekoy", "kadikoy", "kartal", "maltepe",
  "pendik", "sancaktepe", "sultanbeyli", "sile", "tuzla", "umraniye", "uskudar",
]);

function sideOf(addr: AddressResult | null): Side {
  const d = addr?.ilce ? trNorm(addr.ilce) : "";
  if (d && ANADOLU_DISTRICTS.has(d)) return "anadolu";
  if (d) return "avrupa"; // bilinen ilçe, Anadolu değilse Avrupa
  // İlçe yoksa boylam ile: Boğaz ~29.02; doğusu Anadolu.
  if (typeof addr?.lng === "number" && Number.isFinite(addr.lng)) {
    return addr.lng >= 29.02 ? "anadolu" : "avrupa";
  }
  return "anadolu"; // en gevşek varsayım; başlangıç−1s kuralı geçmişi yine de kapatır
}

const SIDE_LAST_PICKUP_MIN: Record<Side, number> = { anadolu: 18 * 60, avrupa: 17 * 60 };
const PREP_LEAD_MIN = 60; // slot başlangıcından önce kapanma payı (dakika)

// 'HH:MM...' -> günün dakikası (null/eşleşmezse null).
function hhmmToMin(v: string | null | undefined): number | null {
  if (!v) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(v);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export default function DeliveryPlanner({ product, onSelect, onBlocked }: Props) {
  const { t, intl, locale } = useI18n();
  // DİL DEĞİŞİMİ = SUNUM: t kimliği değişince check/slot YENİDEN ÇALIŞMAZ (slot korunur). Hata metinleri ref ile.
  const tRef = useRef(t);
  useEffect(() => { tRef.current = t; });
  const { money, moneyTRY } = useCurrency();
  const fmts = useMemo(() => makeFmts(intl), [intl]);
  const labelOf = useCallback((offset: number) => labelOfFor(offset, fmts, t("common.today"), t("common.tomorrow")), [fmts, t]);
  const feeText = useCallback((minor?: number) => feeTextFor(minor, t("common.free"), money), [t, money]);
  // Backend est_text TR sabitidir ("1-3 iş günü"); sunumda locale metni kullanılır (değer aynı: 1-3 iş günü).
  const etaText = t("common.businessDays13");
  const [address, setAddress] = useState<AddressResult | null>(null);
  const [dayOffset, setDayOffset] = useState(0);
  const [showCalendar, setShowCalendar] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [slotId, setSlotId] = useState<number | null>(null);
  const [errDetail, setErrDetail] = useState<string | null>(null);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const [todayClosed, setTodayClosed] = useState(false);
  const [mode, setMode] = useState<"sameday" | "cargo">("sameday");
  const reqSeq = useRef(0);
  const passedRef = useRef(false);
  // Web AI asistanı → "Bu ürünle devam et" (22 Kas 2026): tek seferlik gün / saat / semt ön-doldurma.
  // Kayıt yoksa davranış AYNEN eskisi gibi. Adres yine müşteri tarafından seçilir (semt yalnız arama metni).
  const rootRef = useRef<HTMLDivElement>(null);
  const seedDayRef = useRef<number | null>(null);
  const seedSlotRef = useRef<string | null>(null);
  const [seedPlace, setSeedPlace] = useState<string | null>(null);
  // Paket 2: sohbetteki ilçe kayıtlı adresten farklıysa kayıtlı adres OTOMATİK kullanılmaz; müşteri seçer.
  const overrideSavedRef = useRef(false);
  const [areaNote, setAreaNote] = useState<{ chat: string; saved: string } | null>(null);
  useEffect(() => {
    const seed = consumeConciergeSeed(window.location.pathname);
    if (!seed) return;
    const off = dayOffsetFor(seed.date, new Date());
    if (off != null) { seedDayRef.current = off; setDayOffset(off); }
    seedSlotRef.current = seed.time;
    const saved = readPendingDelivery();
    if (areaConflict(seed.district, saved?.district)) {
      overrideSavedRef.current = true;
      setAreaNote({ chat: seed.district as string, saved: saved?.district as string });
    }
    if (seed.place) setSeedPlace(seed.place);
    if (seed.focus) window.setTimeout(() => rootRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 350);
  }, []);

  const quickDays = useMemo(() => [0, 1, 2].map((i) => ({ offset: i, ...labelOf(i) })), [labelOf]);

  // POPUP → PDP: ortak kayıtta doğrulanmış adres varsa (Teslimat Adresi popup'ı / önceki PDP)
  // adres tekrar sorulmaz; aynı delivery-check motoru bu adresle çalışır. Slot/mode TAŞINMAZ
  // (ürün bazlı karar her PDP'de yeniden hesaplanır — state sızması yok).
  useEffect(() => {
    const seed = (force = false) => {
      if (!force && overrideSavedRef.current) return; // sohbetteki semt farklı → kayıtlı adres sessizce kullanılmaz
      const p = readPendingDelivery();
      if (!hasPendingAddress(p) || !p.address) return;
      setAddress({
        formattedAddress: p.address, placeId: p.placeId ?? "", placeName: p.placeName ?? null,
        lat: p.lat, lng: p.lng, il: p.city ?? null, ilce: p.district ?? null, mahalle: p.neighborhood ?? null,
      });
    };
    seed();
    // Popup aynı sayfada (PDP) adres yazarsa planlayıcı canlı güncellenir (müşterinin kendi seçimi → her zaman uygulanır).
    const onPicked = () => { setAreaNote(null); seed(true); };
    window.addEventListener(PENDING_ADDRESS_EVENT, onPicked);
    return () => window.removeEventListener(PENDING_ADDRESS_EVENT, onPicked);
  }, []);

  const check = useCallback(
    async (addr: AddressResult, offset: number) => {
      const latNum = Number(addr.lat);
      const lngNum = Number(addr.lng);
      if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return;
      const seq = ++reqSeq.current;
      setLoading(true);
      setSlotId(null);
      setErrDetail(null);
      try {
        // Boş string'ler backend Zod min(1)'i patlatır (422) -> undefined'a çevir.
        const VALID_TYPES = ["flower", "plant", "wreath", "artificial", "gift", "service"];
        const city = addr.il && addr.il.trim() ? addr.il.trim() : undefined;
        const district = addr.ilce && addr.ilce.trim() ? addr.ilce.trim() : undefined;
        const productType = VALID_TYPES.includes(product.product_type ?? "") ? product.product_type : undefined;
        // KRİTİK: pg BIGINT id'yi STRING döndürebilir -> Number()'a zorla (z.number() aksi halde 422).
        const pid = Number(product.id);
        const selectedDate = isoOf(offset);

        const payload: Record<string, unknown> = { lat: latNum, lng: lngNum, date: selectedDate };
        if (Number.isInteger(pid) && pid > 0) payload.product_id = pid;
        if (city) payload.city = city;
        if (district) payload.district = district;
        if (productType) payload.product_type = productType;

        const resp = await fetch("/api/delivery-check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await resp.json().catch(() => null);
        if (seq !== reqSeq.current) return;

        if (!resp.ok || !json?.data) {
          const detail =
            json?.details?.fieldErrors
              ? Object.entries(json.details.fieldErrors)
                  .map(([k, v]) => `${k}: ${(v as string[]).join(", ")}`)
                  .join(" · ")
              : json?.error ?? `HTTP ${resp.status}`;
          setErrDetail(tRef.current("planner.errPrefix", { status: resp.status, detail }));
          setResult(null);
        } else {
          setErrDetail(null);
          setResult(json.data);
          if (offset === 0) {
            const passed = !!json.data?.same_day?.cutoff_passed_today;
            setTodayClosed(passed);
            passedRef.current = passed;
          }
        }
      } catch {
        if (seq === reqSeq.current) {
          setErrDetail(tRef.current("planner.errNetwork"));
          setResult(null);
        }
      } finally {
        if (seq === reqSeq.current) setLoading(false);
      }
    },
    [product.id, product.product_type],
  );

  // Adres seçilince / gün değişince otomatik kontrol
  useEffect(() => {
    if (address) check(address, dayOffset);
  }, [address, dayOffset, check]);

  // ADRES/TARİH DEĞİŞTİ → ÖNCEKİ SEÇİM GEÇERSİZ.
  // check() slot'u içeride sıfırlıyordu ama yukarıya haber vermiyordu; CTA açık kalıp
  // sipariş ESKİ adres/saatle gidebiliyordu. onSelect ref üzerinden çağrılır: inline
  // arrow prop her render kimlik değiştirdiği için dependency'e konulamaz (sonsuz döngü).
  const onSelectRef = useRef(onSelect);
  useEffect(() => { onSelectRef.current = onSelect; });
  const invalidateArmed = useRef(false);
  useEffect(() => {
    if (!invalidateArmed.current) { invalidateArmed.current = true; return; } // ilk mount tetiklemez
    onSelectRef.current?.(null);
  }, [address, dayOffset]);

  // Bugün + aynı gün uygun iken kesme saatine kalan süre (ms). Sadece bugün anlamlı.
  const cutoffStr = result?.same_day?.cutoff_time ?? null;
  const sameDayAvail = !!result?.same_day?.available;
  function cutoffRemainingMs(cutoff: string, ts: number): number {
    const m = /^(\d{1,2}):(\d{2})/.exec(cutoff);
    if (!m) return 0;
    const d = new Date(ts);
    d.setHours(Number(m[1]), Number(m[2]), 0, 0);
    return d.getTime() - ts;
  }
  const remainingMs =
    dayOffset === 0 && cutoffStr ? cutoffRemainingMs(cutoffStr, nowTs) : null;

  // Slot bazlı "son alım geçti mi" — yalnız BUGÜN için anlamlı.
  // Etkin son alım = min(yaka son alımı, slot başlangıcı − PREP_LEAD_MIN).
  // DB cutoff_time yalnızca DAHA ERKEN ise daraltır (asla gevşetmez — eski bug:
  // geç/anlamsız bir cutoff_time değeri geçmiş slotu açık bırakıyordu).
  function slotCutoffPassed(s: Slot, ts: number): boolean {
    if (dayOffset !== 0) return false; // yalnız bugün
    const slotStartMin = hhmmToMin(s.start_time);
    if (slotStartMin == null) return false; // başlangıç okunamıyorsa güvenli tarafta kal
    const side = sideOf(address);
    let cutoffMin = Math.min(SIDE_LAST_PICKUP_MIN[side], slotStartMin - PREP_LEAD_MIN);
    const dbCutoffMin = hhmmToMin(s.cutoff_time);
    if (dbCutoffMin != null) cutoffMin = Math.min(cutoffMin, dbCutoffMin);
    const now = new Date(ts);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    return nowMin >= cutoffMin;
  }

  // Canlı sayaç: sadece bugün + aynı gün uygun + kesme geçmemişken saniyede bir tik.
  useEffect(() => {
    if (dayOffset !== 0 || !sameDayAvail || !cutoffStr || todayClosed) return;
    const id = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [dayOffset, sameDayAvail, cutoffStr, todayClosed]);

  // Kesme saati geçince: aynı gün slotlarını kapat + /api/delivery-check tekrar çağır.
  useEffect(() => {
    if (dayOffset !== 0 || !address || !sameDayAvail || !cutoffStr) return;
    if (cutoffRemainingMs(cutoffStr, nowTs) <= 0 && !passedRef.current) {
      passedRef.current = true;
      setTodayClosed(true);
      check(address, 0); // backend cutoff_passed_today=true döner -> slotlar kapanır
    }
  }, [nowTs, dayOffset, address, sameDayAvail, cutoffStr, check]);

  // Sonuç gelince varsayılan mod: aynı gün uygunsa 'sameday', değilse 'cargo'.
  useEffect(() => {
    if (!result) return;
    if (result.same_day?.available && (result.same_day.slots?.length ?? 0) > 0) {
      // Aynı gün: slot seçilene kadar seçim YOK (eski kargo/slot seçimi taşınmaz).
      setMode("sameday");
      onSelect?.(null);
    } else if (result.cargo?.available) {
      // Tek seçenek kargo → karar kendiliğinden kesinleşir: slot YOK, 1-3 iş günü.
      setMode("cargo");
      if (address) onSelect?.({ date: isoOf(dayOffset), mode: "cargo", feeMinor: Number(result.cargo?.fee_minor ?? 0), address });
    } else {
      onSelect?.(null); // satılamaz (fail closed)
    }
    // Uzak bölge fiyat eşiği: kurye yok + kargo da yok → müşteri sebebi butonun yanında da görür.
    const sdr = result.same_day;
    const blockedByThreshold = !(sdr?.available && (sdr.slots?.length ?? 0) > 0) && !result.cargo?.available
      && sdr?.reason === "below_price_threshold" && sdr.min_product_price_minor != null;
    onBlocked?.(blockedByThreshold ? {
      amountText: moneyTRY(Number(sdr!.min_product_price_minor)),
      href: farZoneListingHref(locale, result.location?.city, result.location?.district),
      district: result.location?.district ?? null,
    } : null);
  }, [result]); // eslint-disable-line react-hooks/exhaustive-deps

  // Asistandan gelen saat aralığı: sonuç gelince YALNIZ eşleşen, dolu olmayan ve saati geçmemiş slot seçilir (bir kez).
  useEffect(() => {
    const want = seedSlotRef.current;
    const slots = result?.same_day?.available ? result.same_day.slots ?? [] : [];
    if (!want || slots.length === 0) return;
    seedSlotRef.current = null;
    const s = slots.find((x) => normalizeSlotLabel(x.label) === normalizeSlotLabel(want) && x.remaining > 0 && !slotCutoffPassed(x, Date.now()));
    if (s) onPickSlot(s);
  }, [result]); // eslint-disable-line react-hooks/exhaustive-deps

  const onPickSlot = (s: Slot) => {
    setSlotId(s.id);
    if (address) onSelect?.({ date: isoOf(dayOffset), mode: "sameday", slot: s, band: result?.same_day.band, feeMinor: Number(result?.same_day?.fee_minor ?? 0) + Number(s.extra_fee_minor ?? 0), address });
  };

  const sd = result?.same_day;
  const cargo = result?.cargo;

  return (
    <div ref={rootRef} className="mt-6 rounded-2xl border border-[#EDE9FE] bg-[#FBFAFE] p-4 md:p-5">
      {/* Başlık */}
      <div className="flex items-center gap-2 text-[13px] font-semibold text-[#4B5563]">
        <MapPin className="w-4 h-4 text-[#7C3AED]" />
        {t("planner.title")}
        {sd?.available && (
          <span className="ml-auto inline-flex items-center gap-1 text-[11.5px] font-bold text-[#059669]">
            <Zap className="w-3.5 h-3.5" /> {t("planner.sameDayOk")}
          </span>
        )}
      </div>

      {/* Adres seçici */}
      <div className="mt-3">
        <AddressAutocomplete
          key={seedPlace ?? "address"}
          placeholder={t("planner.placeholder")}
          defaultValue={address?.formattedAddress ?? seedPlace ?? ""}
          onSelect={(r) => {
            // ADRES DEĞİŞTİ → eski teslimat seçimi (İstanbul slotu dahil) GEÇERSİZ:
            // pending temizlenir, CTA kilitlenir; karar yeni adresle yeniden hesaplanır.
            onSelect?.(null);
            setAddress(r); setResult(null); setTodayClosed(false); passedRef.current = false; setDayOffset(seedDayRef.current ?? 0); seedDayRef.current = null; setAreaNote(null);
          }}
        />
      </div>

      {areaNote && !address && (
        <p role="status" className="mt-3 flex items-start gap-1.5 rounded-xl bg-[#FFFBEB] px-3 py-2 text-[12px] leading-relaxed text-[#92400E]">
          <AlertCircle className="w-3.5 h-3.5 mt-[1px] shrink-0" />
          {t("planner.chatDistrict", { chat: areaNote.chat, saved: areaNote.saved })}
        </p>
      )}

      {/* Adres seçilmeden önce ipucu */}
      {!address && (
        <p className="mt-3 flex items-start gap-1.5 text-[12px] text-[#9CA3AF] leading-relaxed">
          <Clock className="w-3.5 h-3.5 mt-[1px] shrink-0" />
          {t("planner.hint")}
        </p>
      )}

      {address && (
        <>
          {/* Gün seçimi */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {quickDays.map((d) => {
              const isTodayClosed = d.offset === 0 && todayClosed;
              return (
                <button
                  key={d.offset}
                  disabled={isTodayClosed}
                  onClick={() => !isTodayClosed && setDayOffset(d.offset)}
                  className={`rounded-xl px-2 py-2.5 text-center transition-all border ${
                    isTodayClosed
                      ? "bg-[#F3F4F6] text-[#9CA3AF] border-[#EEE] cursor-not-allowed"
                      : dayOffset === d.offset
                      ? "bg-[#7C3AED] text-white border-[#7C3AED] shadow-[0_2px_10px_rgba(124,58,237,0.25)]"
                      : "bg-white text-[#374151] border-[#EDE9FE] hover:border-[#C4B5FD]"
                  }`}
                >
                  <div className="text-[13px] font-bold leading-tight">{d.label}</div>
                  <div className={`text-[11px] mt-0.5 ${isTodayClosed ? "text-[#B91C1C] font-semibold" : dayOffset === d.offset ? "text-white/80" : "text-[#9CA3AF]"}`}>
                    {isTodayClosed ? t("planner.closed") : d.sub}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 60 günlük takvim aç/kapa — aynı gün sayısı iki ayda geçebildiği için ay başlıklı */}
          <button
            onClick={() => setShowCalendar((v) => !v)}
            className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#7C3AED] hover:text-[#6D28D9] transition-colors"
          >
            <CalendarDays className="w-4 h-4" />
            {dayOffset > 2 ? t("planner.selected", { day: labelOf(dayOffset).label, date: labelOf(dayOffset).sub }) : t("planner.calendar")}
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showCalendar ? "rotate-180" : ""}`} />
          </button>

          {showCalendar && (
            <div className="mt-2 rounded-xl border border-[#EDE9FE] bg-white p-2 max-h-[340px] overflow-y-auto overscroll-contain">
              {calendarMonths(new Date()).map((m) => (
                <div key={m.key} className="mb-2 last:mb-0">
                  <div className="px-1 pb-1.5 pt-1 text-[12px] font-bold text-[#374151]">{fmts.fmtMonth.format(m.days[0].date)}</div>
                  <div className="grid grid-cols-5 gap-1.5">
              {m.days.map((d) => (
                <button
                  key={d.offset}
                  onClick={() => { setDayOffset(d.offset); setShowCalendar(false); }}
                  className={`rounded-lg py-1.5 text-center transition-all border ${
                    dayOffset === d.offset
                      ? "bg-[#7C3AED] text-white border-[#7C3AED]"
                      : "bg-[#FBFAFE] text-[#374151] border-transparent hover:border-[#C4B5FD]"
                  }`}
                >
                  <div className="text-[10.5px] font-semibold leading-none">{fmts.fmtWdShort.format(d.date)}</div>
                  <div className="text-[12px] font-bold mt-0.5">{d.date.getDate()}</div>
                </button>
              ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Sonuç alanı */}
          <div className="mt-4">
            {loading ? (
              <div className="flex items-center gap-2 text-[13px] text-[#7C3AED] py-3">
                <Loader2 className="w-4 h-4 animate-spin" /> {t("planner.checking")}
              </div>
            ) : errDetail ? (
              <div className="flex items-start gap-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3 text-[12.5px] text-[#B91C1C]">
                <AlertCircle className="w-4 h-4 mt-[1px] shrink-0" />
                {errDetail}
              </div>
            ) : !result ? null : (() => {
              const showSameday = !!(sd?.available && sd.slots && sd.slots.length > 0);
              const showCargo = !!cargo?.available;
              // 108: uzak band + ürün eşik altında → neden kurye yok, açık yazılır (eşik API'den; karar API'de).
              const thresholdNote = sd?.reason === "below_price_threshold" && sd.min_product_price_minor != null
                ? <p className="mb-2 flex items-start gap-1.5 text-[12px] leading-relaxed text-[#6B7280]" data-threshold-note><AlertCircle className="w-3.5 h-3.5 mt-[1px] shrink-0 text-[#9CA3AF]" />{t("planner.thresholdNote", { amount: moneyTRY(sd.min_product_price_minor) })}</p>
                : null;
              if (!showSameday && !showCargo) {
                // 15 Kas 2026: kargo da yoksa eski not ("bu ürün için kargo seçeneği geçerlidir") YANLIŞ olur → gösterilmez;
                // kart sebebi (fiyat eşiği) ve o adrese gidebilen ürünlerin linkini müşterinin dilinde kendisi söyler.
                const blockedMinor = sd?.reason === "below_price_threshold" && sd.min_product_price_minor != null ? Number(sd.min_product_price_minor) : null;
                return (
                  <DeliveryAlternatives
                    excludeId={product.id}
                    city={result.location?.city}
                    district={result.location?.district}
                    categoryId={product.categoryId}
                    thresholdText={blockedMinor != null ? moneyTRY(blockedMinor) : null}
                    thresholdHref={blockedMinor != null ? farZoneListingHref(locale, result.location?.city, result.location?.district) : null}
                  />
                );
              }
              const cargoFree = (cargo?.fee_minor ?? 0) === 0;
              return (
                <div>
                  <style>{`@keyframes cyExpand{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}`}</style>

                  {/* TESLİMAT SEÇENEĞİ KARTLARI */}
                  {thresholdNote}
                  <div className="text-[11px] font-bold text-[#9CA3AF] tracking-wider mb-2">{t("planner.option")}</div>
                  <div className={`grid gap-2.5 ${showSameday && showCargo ? "sm:grid-cols-2" : "grid-cols-1"}`}>
                    {showSameday && (
                      <button
                        onClick={() => { setMode("sameday"); if (slotId == null) onSelect?.(null); }}
                        className={`relative text-left rounded-[20px] border p-3.5 min-h-[92px] transition-all ${
                          mode === "sameday"
                            ? "border-[#7C3AED] bg-[#F5F3FF] shadow-[0_6px_20px_rgba(124,58,237,0.18)]"
                            : "border-[#EDE9FE] bg-white hover:border-[#C4B5FD] hover:shadow-[0_4px_16px_rgba(124,58,237,0.1)]"
                        }`}
                      >
                        <span className="absolute top-2.5 right-2.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded-md bg-[#D1FAE5] text-[#047857]">{t("planner.sameDayBadge")}</span>
                        {mode === "sameday" && <Check className="w-4 h-4 text-[#7C3AED] absolute bottom-2.5 right-2.5" />}
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#6D28D9] flex items-center justify-center mb-2">
                          <Truck className="w-[18px] h-[18px] text-white" />
                        </div>
                        <div className="text-[13.5px] font-bold text-[#111827]">{t("planner.sameDayTitle")}</div>
                        <div className="text-[11.5px] text-[#6B7280] mt-0.5">
                          {dayOffset === 0 ? t("planner.deliverToday") : t("planner.deliverSelected")}
                          {sd?.est_min_minutes != null && sd?.est_max_minutes != null ? <> · <Num>{sd.est_min_minutes}-{sd.est_max_minutes}</Num> {t("planner.min")}</> : ""}
                        </div>
                      </button>
                    )}
                    {showCargo && (
                      <button
                        onClick={() => { setMode("cargo"); if (address) onSelect?.({ date: isoOf(dayOffset), mode: "cargo", feeMinor: Number(result?.cargo?.fee_minor ?? 0), address }); }}
                        className={`relative text-left rounded-[20px] border p-3.5 min-h-[92px] transition-all ${
                          mode === "cargo"
                            ? "border-[#7C3AED] bg-[#F5F3FF] shadow-[0_6px_20px_rgba(124,58,237,0.18)]"
                            : "border-[#EDE9FE] bg-white hover:border-[#C4B5FD] hover:shadow-[0_4px_16px_rgba(124,58,237,0.1)]"
                        }`}
                      >
                        <span className="absolute top-2 right-2 text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-[#D1FAE5] text-[#047857] leading-[1.1] text-center"><Num>1-3</Num><br />{t("planner.businessDay")}</span>
                        {mode === "cargo" && <Check className="w-4 h-4 text-[#7C3AED] absolute bottom-2.5 right-2.5" />}
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#6D28D9] flex items-center justify-center mb-2">
                          <Package className="w-[18px] h-[18px] text-white" />
                        </div>
                        <div className="text-[13.5px] font-bold text-[#111827]">{cargoFree ? t("planner.freeCargo") : t("common.cargo")}</div>
                        <div className="text-[11.5px] text-[#6B7280] mt-0.5">{t("planner.nationwide")} · <Num>{etaText}</Num></div>
                      </button>
                    )}
                  </div>

                  {/* SEÇİLİ KARTA AİT ANİMASYONLU AÇILIR KUTU (~280ms) */}
                  <div key={mode} className="mt-3" style={{ animation: "cyExpand .28s ease-out" }}>
                    {mode === "sameday" && showSameday ? (
                      <div>
                        {/* band + süre + ücret + son alım */}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] mb-2">
                          <span className="inline-flex items-center gap-1 font-bold text-[#059669]"><Zap className="w-3.5 h-3.5" /> {t("planner.sameDaySmall")}</span>
                          {sd!.band && <span className="text-[#6B7280]">{localizeBandLabel(sd!.band.replace("İstanbul - ", ""), locale, t)}</span>}
                          {sd!.est_min_minutes != null && sd!.est_max_minutes != null && (
                            <span className="text-[#6B7280]">· <Num>{sd!.est_min_minutes}-{sd!.est_max_minutes}</Num> {t("planner.min")}</span>
                          )}
                          <span className="text-[#6B7280]">· {t("planner.deliveryFee", { fee: feeText(sd!.fee_minor) })}</span>
                          {sd!.cutoff_time && <span className="text-[#6B7280]">· {t("planner.lastPickup", { time: "" })}<Num>{String(sd!.cutoff_time).slice(0, 5)}</Num></span>}
                        </div>

                        {/* Cut-off canlı geri sayım (sadece BUGÜN; kesme saati API'den) */}
                        {dayOffset === 0 && remainingMs != null && remainingMs > 0 && (() => {
                          const urgent = remainingMs < 3_600_000;
                          const hh = String(Math.floor(remainingMs / 3_600_000)).padStart(2, "0");
                          const mm = String(Math.floor((remainingMs % 3_600_000) / 60_000)).padStart(2, "0");
                          const ss = String(Math.floor((remainingMs % 60_000) / 1_000)).padStart(2, "0");
                          return (
                            <div className={`flex items-center gap-2 rounded-xl px-3 py-2 mb-2.5 text-[12.5px] font-semibold border ${urgent ? "bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C] animate-pulse" : "bg-[#F5F3FF] border-[#DDD6FE] text-[#6D28D9]"}`}>
                              <Clock className="w-4 h-4 shrink-0" />
                              <span>{t("planner.remaining")}</span>
                              <Num className="ms-auto tabular-nums font-bold tracking-tight text-[14px]">{hh}:{mm}:{ss}</Num>
                            </div>
                          );
                        })()}

                        {/* Slot ızgarası */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {sd!.slots!.map((s) => {
                            const soldOut = s.remaining <= 0;
                            const timePassed = slotCutoffPassed(s, nowTs);
                            const disabled = soldOut || timePassed;
                            const activeSlot = slotId === s.id;
                            return (
                              <button
                                key={s.id}
                                disabled={disabled}
                                onClick={() => onPickSlot(s)}
                                className={`relative rounded-xl px-2 py-2.5 text-center transition-all border text-[13px] font-semibold ${disabled ? "bg-[#F3F4F6] text-[#C4C4C4] border-[#EEE] cursor-not-allowed line-through" : activeSlot ? "bg-[#7C3AED] text-white border-[#7C3AED] shadow-[0_2px_12px_rgba(124,58,237,0.3)]" : "bg-white text-[#374151] border-[#EDE9FE] hover:border-[#7C3AED] hover:shadow-[0_2px_8px_rgba(124,58,237,0.12)]"}`}
                              >
                                {activeSlot && <Check className="w-3.5 h-3.5 absolute top-1.5 right-1.5" />}
                                <Num>{s.label}</Num>
                                {!disabled && s.extra_fee_minor > 0 && (
                                  <div className={`text-[10px] font-medium mt-0.5 ${activeSlot ? "text-white/80" : "text-[#9CA3AF]"}`}>+{feeText(s.extra_fee_minor)}</div>
                                )}
                                {disabled && (
                                  <div className="text-[9.5px] font-semibold mt-0.5 text-[#B91C1C] no-underline">
                                    {timePassed ? t("planner.slotPassed") : t("planner.slotFull")}
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                        {slotId != null && (
                          <p className="mt-2.5 flex items-center gap-1.5 text-[12px] font-medium text-[#059669]">
                            <Check className="w-4 h-4" /> {t("planner.slotChosen")}
                          </p>
                        )}
                      </div>
                    ) : mode === "cargo" && showCargo ? (
                      <div className="rounded-[18px] border border-[#DDD6FE] bg-gradient-to-b from-[#F5F3FF] to-white p-4 shadow-[0_4px_18px_rgba(124,58,237,0.1)]">
                        <div className="flex items-center gap-2 mb-3">
                          <div className="w-8 h-8 rounded-lg bg-[#EDE9FE] flex items-center justify-center"><Package className="w-4 h-4 text-[#7C3AED]" /></div>
                          <div className="text-[13px] font-extrabold tracking-wide text-[#6D28D9]">{cargoFree ? t("planner.freeCargoBadge") : t("planner.cargoUpper")}</div>
                        </div>
                        <ul className="space-y-1.5 text-[12.5px] text-[#374151]">
                          <li className="flex items-center gap-2"><Check className="w-4 h-4 text-[#059669] shrink-0" /> {t("planner.prepared")}</li>
                          <li className="flex items-center gap-2"><Truck className="w-4 h-4 text-[#7C3AED] shrink-0" /> {t("planner.cargoDesc", { eta: etaText })}</li>
                        </ul>
                        <div className="grid grid-cols-2 gap-2 mt-3">
                          <div className="rounded-xl bg-white border border-[#EDE9FE] p-2.5">
                            <div className="text-[10.5px] text-[#9CA3AF] font-semibold">{t("planner.estDelivery")}</div>
                            <div className="text-[13px] font-bold text-[#111827] mt-0.5"><Num>{etaText}</Num></div>
                          </div>
                          <div className="rounded-xl bg-white border border-[#EDE9FE] p-2.5">
                            <div className="text-[10.5px] text-[#9CA3AF] font-semibold">{t("planner.cargoFee")}</div>
                            <div className="text-[13px] font-bold text-[#7C3AED] mt-0.5"><Num>{cargoFree ? t("common.free") : feeText(cargo!.fee_minor)}</Num></div>
                          </div>
                        </div>
                        <p className="text-[11px] text-[#9CA3AF] mt-2.5">{t("planner.cargoNote")}</p>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })()}
          </div>
        </>
      )}
    </div>
  );
}
