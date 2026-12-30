import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { CALENDAR_DAYS, calendarMonths } from "./deliveryCalendar.ts";
import { dayOffsetFor } from "./conciergeSeed.ts";

const flat = (d: Date) => calendarMonths(d).flatMap((m) => m.days);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

test("takvim 60 gün gösterir, API'nin 90 gün sınırını aşmaz", () => {
  assert.equal(CALENDAR_DAYS, 60);
  assert.equal(flat(new Date(2026, 11, 30)).length, 60);
});

test("30 Aralık'ta 14 Şubat seçilebilir ve ocak 14'ten ayrı aydadır", () => {
  const months = calendarMonths(new Date(2026, 11, 30, 23, 59));
  assert.deepEqual(months.map((m) => m.key), ["2026-12", "2027-01", "2027-02"]);
  const feb = months[2].days.find((d) => d.date.getDate() === 14)!;
  assert.equal(iso(feb.date), "2027-02-14");
  assert.equal(feb.offset, 46);
});

test("her gün bir kez ve sırayla gelir; gösterilen gün = gönderilen gün (yaz saati geçişi dahil)", () => {
  for (const start of [new Date(2027, 1, 20, 23, 30), new Date(2027, 9, 1, 0, 10), new Date(2028, 0, 31, 0, 5)]) {
    flat(start).forEach((d, i) => {
      assert.equal(d.offset, i);
      const sent = new Date(start);
      sent.setDate(sent.getDate() + i);
      assert.equal(iso(d.date), iso(sent));
    });
  }
});

test("asistandan gelen gün de aynı aralığı kullanır", () => {
  const today = new Date(2026, 11, 30);
  assert.equal(dayOffsetFor("2027-02-14", today), 46);
  assert.equal(dayOffsetFor("2027-02-27", today), 59);
  assert.equal(dayOffsetFor("2027-02-28", today), null);
});

test("planlayıcı ortak sayıyı kullanır; 14 dilde de '60' yazar", () => {
  const planner = readFileSync(new URL("../components/product/DeliveryPlanner.tsx", import.meta.url), "utf8");
  assert.ok(planner.includes("calendarMonths("));
  assert.ok(!planner.includes("length: 30"));
  const dir = new URL("./i18n/dict/", import.meta.url);
  let n = 0;
  for (const f of readdirSync(dir)) {
    const line = readFileSync(new URL(f, dir), "utf8").split("\n").find((l) => l.includes('"planner.calendar"'));
    if (!line) continue;
    n++;
    assert.ok(line.includes("60") && !line.includes("30"), f);
  }
  assert.equal(n, 14);
});
