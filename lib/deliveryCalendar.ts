// Ürün sayfası / sipariş adımı teslimat takvimi (30 Ara 2026: 30 → 60 gün).
// Teslimat motoru (API) 90 güne kadar tarih kabul eder; burası yalnız ekranda KAÇ gün
// gösterileceğini belirler. Gün sayısı aynı olduğu için iki farklı ay karışmasın diye
// günler ay ay gruplanır.

/** Takvimde gösterilen gün sayısı (bugün dahil). */
export const CALENDAR_DAYS = 60;

export interface CalendarDay { offset: number; date: Date }
export interface CalendarMonth { key: string; days: CalendarDay[] }

/** Bugünden başlayarak `count` günü, yerel takvime göre aylara ayırır (yaz saati geçişinden etkilenmez). */
export function calendarMonths(today: Date, count: number = CALENDAR_DAYS): CalendarMonth[] {
  const months: CalendarMonth[] = [];
  for (let offset = 0; offset < count; offset++) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, 12);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const last = months[months.length - 1];
    if (last?.key === key) last.days.push({ offset, date });
    else months.push({ key, days: [{ offset, date }] });
  }
  return months;
}
