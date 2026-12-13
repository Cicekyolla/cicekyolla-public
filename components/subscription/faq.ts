// faq.ts — /abonelik SSS tek kaynağı (SAF veri, sunucu + istemci ortak).
// EK (13 Ara 2026, SEO): Metinler SubscriptionLanding'deki listeden BİREBİR taşındı; görünür SSS
// ve FAQPage şeması aynı diziden üretilir (şema ≠ sayfa metni olmasın).

export interface SubscriptionFaq {
  q: string;
  a: string;
}

export const SUBSCRIPTION_FAQS: readonly SubscriptionFaq[] = [
  { q: 'Çiçeklerim ne zaman teslim edilir?', a: 'Abone olurken teslimat gününü kendin seçersin. Seçtiğin güne göre düzenli teslimat programın oluşturulur. Teslimat saatini belirttiğin aralıkta kapıda olacak şekilde planlanır.' },
  { q: 'Hangi tür çiçekler gönderilir?', a: 'Her teslimatında mevsimin en taze ve güzel çiçekleri özenle seçilir. Güller, şakayıklar, ortancalar, lale, kasımpatı ve daha fazlası — her seferinde farklı bir sürpriz.' },
  // EK (13 Ara 2026, operatör onaylı): talep sonrası aynı gün WhatsApp dönüş sözü.
  { q: 'Abonelik talebimden sonra ne olur?', a: 'Bu adımda ödeme alınmaz. Talebiniz bize ulaştığı gün ekibimiz WhatsApp’tan size döner; teslimat programınızı ve ödemeyi birlikte netleştirir.' },
  { q: 'Teslimatı atlayabilir veya ara verebilir miyim?', a: 'Evet, istediğin teslimatı kolayca atlayabilir ya da aboneliğine dilediğin süre ara verebilirsin.' },
  { q: 'Aboneliği ne zaman iptal edebilirim?', a: 'Dilediğin zaman, herhangi bir ceza ödemeden iptal edebilirsin.' },
  { q: 'Teslimat adresimi değiştirebilir miyim?', a: 'Evet. Teslimat adresini istediğin zaman güncelleyebilirsin. Değişiklik bir sonraki teslimatından itibaren geçerli olur.' },
  { q: 'Çiçekler ne kadar süre dayanır?', a: 'Çiçeklerimiz tam açmadan önce gönderilir. Beraberinde gelen bakım rehberimiz ve özel çiçek besini ömrü uzatır.' },
];
