import assert from "node:assert/strict";
import { test } from "node:test";
import { departures, findDeparture, monthsToPay, returnDate, seatStatus, upcoming } from "../src/data/departures.ts";
import { addDays, daysBetween, longDate, meters, monthName, number, rupiah, rupiahShort, shortDate, todayJakarta } from "../src/lib/format.ts";

const today = "2026-12-23";

test("status kursi: penuh, ditutup 30 hari sebelum berangkat, hampir penuh, tersedia", () => {
  assert.equal(seatStatus(findDeparture("KZ-0109")!, today), "full");
  assert.equal(seatStatus(findDeparture("KZ-0116")!, today), "closed");
  assert.equal(seatStatus(findDeparture("KZ-0206")!, today), "few");
  assert.equal(seatStatus(findDeparture("KZ-0123")!, today), "open");
  // Tepat 30 hari sebelum berangkat pendaftaran masih dibuka; sehari setelahnya ditutup.
  assert.equal(seatStatus(findDeparture("KZ-0123")!, "2026-12-24"), "open");
  assert.equal(seatStatus(findDeparture("KZ-0123")!, "2026-12-25"), "closed");
});

test("jadwal yang sudah lewat tidak ditampilkan dan urut dari yang terdekat", () => {
  const list = upcoming("2027-03-20");
  assert.ok(list.every((item) => item.date > "2027-03-20"));
  assert.equal(list[0]?.id, "KZ-0324");
  assert.deepEqual(list.map((item) => item.date), list.map((item) => item.date).sort());
  assert.equal(upcoming("2026-01-01").length, departures.length);
  assert.equal(upcoming("2030-01-01").length, 0);
});

test("tanggal pulang dan sisa bulan menabung", () => {
  assert.equal(returnDate(findDeparture("KZ-0320")!), "2027-03-28");
  assert.equal(returnDate(findDeparture("KZ-0226")!), "2027-03-12");
  assert.equal(monthsToPay("2027-03-27", today), 2);
  assert.equal(monthsToPay("2027-01-30", today), 0);
  assert.equal(monthsToPay("2026-12-01", today), 0);
});

test("format angka, rupiah, dan tanggal dalam dua bahasa", () => {
  assert.equal(rupiah(31_900_000), "Rp31.900.000");
  assert.equal(rupiah(31_900_000, "en"), "Rp31,900,000");
  assert.equal(rupiahShort(31_900_000), "Rp31,9 juta");
  assert.equal(rupiahShort(228_000_000, "en"), "Rp228 million");
  assert.equal(rupiahShort(1_500_000_000), "Rp1,5 miliar");
  assert.equal(number(12_400), "12.400");
  assert.equal(number(12_400, "en"), "12,400");
  assert.equal(shortDate("2027-03-20"), "20 Mar 2027");
  assert.equal(shortDate("2027-03-20", "en"), "Mar 20, 2027");
  assert.equal(longDate("2027-03-20"), "20 Maret 2027");
  assert.equal(longDate("2027-03-20", "en"), "March 20, 2027");
  assert.equal(monthName(2), "Februari");
  assert.equal(monthName(2, "en", true), "Feb");
  assert.equal(meters(450), "450 m");
  assert.equal(meters(1200, "en"), "1.2 km");
});

test("hitungan hari memakai tanggal Jakarta", () => {
  assert.equal(todayJakarta(new Date("2026-12-22T18:30:00Z")), "2026-12-23");
  assert.equal(todayJakarta(new Date("2026-12-22T16:59:00Z")), "2026-12-22");
  assert.equal(daysBetween("2026-12-23", "2027-03-20"), 87);
  assert.equal(daysBetween("2027-03-20", "2026-12-23"), -87);
  assert.equal(addDays("2027-03-27", -30), "2027-02-25");
  assert.equal(addDays("2027-12-31", 1), "2028-01-01");
});
