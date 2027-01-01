// components/DeliveryFactsNote.tsx — TESLİMAT BİLGİ NOTU (14 Kas 2026, ADDITIVE).
// Saatler işletme sahibinin yaka kuralından (lib/istanbulYakaKurali.ts); ilçe notu yalnız motor
// ilçeyi standart kurye kapsamında sayıyor ve daha erken kapatmıyorsa basılır (aksi: ödeme adımı geçerli).
import { fetchMotorIlceKarari } from "@/lib/deliveryFacts";
import { YAKA_KURALI, yakaBilgisi, type YakaBilgisi } from "@/lib/istanbulYakaKurali";

type NoteLocale = "tr" | "en" | "de";
/** 1 Oca 2027: yalnız İstanbul özeti (ana sayfa) olan diller; ilçe notu TR / EN / DE'de. */
export type CityNoteLocale = NoteLocale | "fr" | "nl" | "it" | "es" | "pt" | "az" | "ru" | "ar" | "zh" | "ja" | "ko";
type NoteVariant = "pillar" | "global" | "home";

const A = YAKA_KURALI.anadolu;
const E = YAKA_KURALI.avrupa;

const COPY = {
  tr: {
    districtTitle: (place: string) => `${place} için aynı gün teslimat`,
    cutoff: (b: YakaBilgisi) => `Aynı gün teslimat için son sipariş saati: ${b.siparisSonSaat} (${b.yaka === "anadolu" ? "Anadolu Yakası" : "Avrupa Yakası"}, İstanbul saati).`,
    delivery: (b: { teslimatSonSaat: string }) => `Teslimatlar saat ${b.teslimatSonSaat}'ye kadar yapılabilir.`,
    cityTitle: "İstanbul içi aynı gün teslimat",
    cityCutoff: `Aynı gün teslimat için son sipariş saati: Anadolu Yakası ${A.siparisSonSaat}, Avrupa Yakası ${E.siparisSonSaat} (İstanbul saati).`,
    caveat: "Çok uzak adreslerde ve özel araç gerektiren teslimatlarda uygunluk, adres girildiğinde ödeme adımında belirlenir.",
    abroad: "Yurt dışından da sipariş verebilirsiniz: yurt dışında çıkarılmış Visa ve Mastercard kartlarla ödeme alınır, tahsilat Türk lirasıdır.",
  },
  en: {
    districtTitle: (place: string) => `Same-day delivery to ${place}`,
    cutoff: (b: YakaBilgisi) => `Last order time for same-day delivery: ${b.siparisSonSaat} (${b.yaka === "anadolu" ? "Asian side" : "European side"}, Istanbul time).`,
    delivery: (b: { teslimatSonSaat: string }) => `Deliveries can be made until ${b.teslimatSonSaat}.`,
    cityTitle: "Same-day delivery in Istanbul",
    cityCutoff: `Last order time for same-day delivery: Asian side ${A.siparisSonSaat}, European side ${E.siparisSonSaat} (Istanbul time).`,
    caveat: "For very distant addresses and deliveries that need a special vehicle, availability is checked for the address at checkout.",
    abroad: "You can order from abroad: Visa and Mastercard cards issued outside Turkey are accepted, and payment is charged in Turkish lira.",
  },
  de: {
    districtTitle: (place: string) => `Taggleiche Lieferung nach ${place}`,
    cutoff: (b: YakaBilgisi) => `Bestellschluss für die Lieferung am selben Tag: ${b.siparisSonSaat} Uhr (${b.yaka === "anadolu" ? "asiatische Seite" : "europäische Seite"}, Istanbuler Zeit).`,
    delivery: (b: { teslimatSonSaat: string }) => `Zustellungen sind bis ${b.teslimatSonSaat} Uhr möglich.`,
    cityTitle: "Taggleiche Lieferung in Istanbul",
    cityCutoff: `Bestellschluss für die Lieferung am selben Tag: asiatische Seite ${A.siparisSonSaat} Uhr, europäische Seite ${E.siparisSonSaat} Uhr (Istanbuler Zeit).`,
    caveat: "Bei sehr weit entfernten Adressen und Lieferungen mit Sonderfahrzeug wird die Verfügbarkeit im Checkout für die Adresse geprüft.",
    abroad: "Sie können aus Deutschland und dem Ausland bestellen: Im Ausland ausgegebene Visa- und Mastercard-Karten werden akzeptiert, abgerechnet wird in Türkischer Lira.",
  },
} as const;

interface CityCopy { cityTitle: string; cityCutoff: string; delivery: (b: { teslimatSonSaat: string }) => string; caveat: string; abroad: string }
const a = A.siparisSonSaat;
const e = E.siparisSonSaat;
const CITY_COPY: Record<CityNoteLocale, CityCopy> = {
  tr: COPY.tr, en: COPY.en, de: COPY.de,
  fr: {
    cityTitle: "Livraison le jour même à Istanbul",
    cityCutoff: `Heure limite de commande pour une livraison le jour même : rive asiatique ${a}, rive européenne ${e} (heure d'Istanbul).`,
    delivery: (b) => `Les livraisons sont possibles jusqu'à ${b.teslimatSonSaat}.`,
    caveat: "Pour les adresses très éloignées et les livraisons nécessitant un véhicule spécial, la disponibilité est vérifiée lors du paiement.",
    abroad: "Vous pouvez commander depuis l'étranger : les cartes Visa et Mastercard émises hors de Turquie sont acceptées et le paiement est débité en livres turques.",
  },
  nl: {
    cityTitle: "Bezorging op dezelfde dag in Istanbul",
    cityCutoff: `Uiterste besteltijd voor bezorging op dezelfde dag: Aziatische kant ${a}, Europese kant ${e} (tijd in Istanbul).`,
    delivery: (b) => `Bezorgen kan tot ${b.teslimatSonSaat}.`,
    caveat: "Voor zeer afgelegen adressen en bezorgingen met een speciaal voertuig wordt de beschikbaarheid bij het afrekenen gecontroleerd.",
    abroad: "U kunt vanuit het buitenland bestellen: buiten Turkije uitgegeven Visa- en Mastercard-kaarten worden geaccepteerd; er wordt afgerekend in Turkse lira.",
  },
  it: {
    cityTitle: "Consegna in giornata a Istanbul",
    cityCutoff: `Orario limite per la consegna in giornata: lato asiatico ${a}, lato europeo ${e} (ora di Istanbul).`,
    delivery: (b) => `Le consegne sono possibili fino alle ${b.teslimatSonSaat}.`,
    caveat: "Per indirizzi molto lontani e consegne che richiedono un veicolo speciale, la disponibilità viene verificata al momento del pagamento.",
    abroad: "Puoi ordinare dall'estero: accettiamo carte Visa e Mastercard emesse fuori dalla Turchia; l'addebito avviene in lire turche.",
  },
  es: {
    cityTitle: "Entrega el mismo día en Estambul",
    cityCutoff: `Hora límite de pedido para la entrega el mismo día: lado asiático ${a}, lado europeo ${e} (hora de Estambul).`,
    delivery: (b) => `Las entregas se realizan hasta las ${b.teslimatSonSaat}.`,
    caveat: "Para direcciones muy alejadas y entregas que requieren un vehículo especial, la disponibilidad se comprueba al pagar.",
    abroad: "Puede pedir desde el extranjero: se aceptan tarjetas Visa y Mastercard emitidas fuera de Turquía y el cobro se realiza en liras turcas.",
  },
  pt: {
    cityTitle: "Entrega no mesmo dia em Istambul",
    cityCutoff: `Hora limite para encomendas com entrega no mesmo dia: lado asiático ${a}, lado europeu ${e} (hora de Istambul).`,
    delivery: (b) => `As entregas podem ser feitas até às ${b.teslimatSonSaat}.`,
    caveat: "Para endereços muito distantes e entregas que exigem um veículo especial, a disponibilidade é verificada no pagamento.",
    abroad: "Pode encomendar a partir do estrangeiro: são aceites cartões Visa e Mastercard emitidos fora da Turquia e a cobrança é feita em liras turcas.",
  },
  az: {
    cityTitle: "İstanbul daxilində eyni gün çatdırılma",
    cityCutoff: `Eyni gün çatdırılma üçün son sifariş saatı: Asiya tərəfi ${a}, Avropa tərəfi ${e} (İstanbul vaxtı).`,
    delivery: (b) => `Çatdırılma saat ${b.teslimatSonSaat}-a qədər mümkündür.`,
    caveat: "Çox uzaq ünvanlar və xüsusi nəqliyyat tələb edən çatdırılmalar üçün uyğunluq ödəniş mərhələsində yoxlanılır.",
    abroad: "Xaricdən də sifariş verə bilərsiniz: Türkiyədən kənarda verilmiş Visa və Mastercard kartları qəbul olunur, ödəniş türk lirəsi ilə alınır.",
  },
  ru: {
    cityTitle: "Доставка в тот же день по Стамбулу",
    cityCutoff: `Заказы на доставку в тот же день принимаются: азиатская сторона — до ${a}, европейская сторона — до ${e} (по времени Стамбула).`,
    delivery: (b) => `Доставка возможна до ${b.teslimatSonSaat}.`,
    caveat: "Для очень удалённых адресов и доставок, требующих специального транспорта, возможность доставки проверяется при оформлении заказа.",
    abroad: "Заказать можно из-за границы: принимаются карты Visa и Mastercard, выпущенные за пределами Турции; оплата списывается в турецких лирах.",
  },
  ar: {
    cityTitle: "توصيل في نفس اليوم داخل إسطنبول",
    cityCutoff: `آخر موعد للطلب للتوصيل في نفس اليوم: الجانب الآسيوي ${a}، الجانب الأوروبي ${e} (بتوقيت إسطنبول).`,
    delivery: (b) => `يمكن التوصيل حتى الساعة ${b.teslimatSonSaat}.`,
    caveat: "بالنسبة للعناوين البعيدة جدًا والتوصيلات التي تتطلب مركبة خاصة، يتم التحقق من إمكانية التوصيل عند إتمام الطلب.",
    abroad: "يمكنك الطلب من خارج تركيا: نقبل بطاقات Visa وMastercard الصادرة خارج تركيا، ويتم الدفع بالليرة التركية.",
  },
  zh: {
    cityTitle: "伊斯坦布尔当日送达",
    cityCutoff: `当日送达的最晚下单时间：亚洲区 ${a}，欧洲区 ${e}（伊斯坦布尔时间）。`,
    delivery: (b) => `最晚可配送至 ${b.teslimatSonSaat}。`,
    caveat: "对于非常偏远的地址以及需要特殊车辆的配送，将在结账时确认是否可送达。",
    abroad: "您可以从国外下单：接受土耳其境外发行的 Visa 和 Mastercard 卡，以土耳其里拉扣款。",
  },
  ja: {
    cityTitle: "イスタンブール市内の当日配達",
    cityCutoff: `当日配達のご注文締切：アジア側 ${a}、ヨーロッパ側 ${e}（イスタンブール時間）。`,
    delivery: (b) => `配達は ${b.teslimatSonSaat} まで可能です。`,
    caveat: "非常に遠方のご住所や特別な車両が必要な配達については、ご購入手続きの際に配達可否を確認します。",
    abroad: "海外からもご注文いただけます。トルコ国外で発行された Visa・Mastercard をご利用いただけ、お支払いはトルコリラで請求されます。",
  },
  ko: {
    cityTitle: "이스탄불 당일 배송",
    cityCutoff: `당일 배송 주문 마감: 아시아 지역 ${a}, 유럽 지역 ${e} (이스탄불 시간).`,
    delivery: (b) => `배송은 ${b.teslimatSonSaat}까지 가능합니다.`,
    caveat: "매우 먼 주소나 특수 차량이 필요한 배송은 결제 단계에서 배송 가능 여부를 확인합니다.",
    abroad: "해외에서도 주문할 수 있습니다. 튀르키예 외 지역에서 발급된 Visa 및 Mastercard 카드를 사용할 수 있으며 결제는 튀르키예 리라로 청구됩니다.",
  },
};

const BOX: Record<NoteVariant, string> = {
  pillar: "mt-10 max-w-3xl rounded-[22px] border border-[#ebe7f2] bg-white p-6 text-[15px] leading-7 text-[#475467] shadow-[0_14px_45px_rgba(45,22,72,.05)]",
  global: "mt-6 max-w-[720px] rounded-[18px] border border-[#EFE9E1] bg-[#FBFAF7] px-5 py-4 text-[13.5px] leading-6 text-[#374151]",
  home: "mx-auto my-6 w-[calc(100%-2rem)] max-w-[1180px] rounded-[18px] border border-[#ebe7f2] bg-white px-5 py-4 text-[14px] leading-6 text-[#475467]",
};
const TITLE: Record<NoteVariant, string> = {
  pillar: "font-bold text-[#111827]",
  global: "text-[15px] font-semibold text-[#1C0838]",
  home: "font-semibold text-[#111827]",
};

/**
 * district verilirse o ilçenin yaka bilgisi (ilçe/mahalle sayfaları; motor kontrolü geçmezse null);
 * verilmezse İstanbul özeti (iki yaka). abroad: yurt dışından sipariş + yabancı kart cümlesi.
 */
export async function DeliveryFactsNote({ locale, variant, district, place, abroad = false }: {
  locale: CityNoteLocale; variant: NoteVariant; district?: string; place?: string; abroad?: boolean;
}) {
  if (district) {
    const c = locale === "tr" || locale === "en" || locale === "de" ? COPY[locale] : null;
    if (!place || !c) return null;
    const bilgi = yakaBilgisi(district, await fetchMotorIlceKarari(district));
    if (!bilgi) return null;
    return (
      <aside className={BOX[variant]} data-delivery-facts={district} data-yaka={bilgi.yaka}>
        <p className={TITLE[variant]}>{c.districtTitle(place)}</p>
        <p className="mt-1">{c.cutoff(bilgi)}</p>
        <p className="mt-1">{c.delivery(bilgi)}</p>
        <p className="mt-1">{c.caveat}</p>
      </aside>
    );
  }
  const c = CITY_COPY[locale];
  return (
    <aside className={BOX[variant]} data-delivery-facts="istanbul">
      <p className={TITLE[variant]}>{c.cityTitle}</p>
      <p className="mt-1">{c.cityCutoff}</p>
      <p className="mt-1">{c.delivery(A)}</p>
      <p className="mt-1">{c.caveat}</p>
      {abroad ? <p className="mt-1">{c.abroad}</p> : null}
    </aside>
  );
}
