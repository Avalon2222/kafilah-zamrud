import assert from "node:assert/strict";
import { test } from "node:test";
import { checklist, faqs, manasik, pasti, stats, voices } from "../src/data/content.ts";
import { departures } from "../src/data/departures.ts";
import { addonIds, addons, findPackage, kinds, packages } from "../src/data/packages.ts";
import { site } from "../src/data/site.ts";
import { bookings, stepOrder } from "../src/data/tracker.ts";
import { sections } from "../src/lib/chat/quick.ts";
import { quote } from "../src/lib/price.ts";

/** Semua pasangan teks { id, en } di dalam sebuah data. */
function texts(value: unknown, found: { id: string; en: string }[] = []): { id: string; en: string }[] {
  if (Array.isArray(value)) value.forEach((item) => texts(item, found));
  else if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record.id === "string" && typeof record.en === "string") found.push({ id: record.id, en: record.en });
    else Object.values(record).forEach((item) => texts(item, found));
  }
  return found;
}

test("setiap teks punya versi Indonesia dan Inggris", () => {
  const all = texts([packages, addons, kinds, faqs, pasti, stats, voices, checklist, manasik, bookings, site]);
  assert.ok(all.length > 250);
  for (const item of all) {
    assert.ok(item.id.trim().length > 1, `teks Indonesia kosong: ${item.en}`);
    assert.ok(item.en.trim().length > 1, `teks Inggris kosong: ${item.id}`);
  }
});

test("teks Indonesia memakai bahasa baku yang santai, tanpa kata gaul", () => {
  for (const item of texts([packages, addons, faqs, pasti, stats, voices, checklist, manasik, bookings])) {
    assert.doesNotMatch(item.id, /\b(gw|gue|lu|bro|aja|bikin|gampang|cuma|banget|nggak|gak)\b/i, item.id);
  }
});

test("paket: harga, kamar, dan rute masuk akal", () => {
  assert.equal(new Set(packages.map((pack) => pack.id)).size, packages.length);
  for (const pack of packages) {
    assert.ok(pack.kind in kinds);
    // Harga referensi minimal umrah dari pemerintah berada di kisaran Rp23 juta.
    assert.ok(pack.price >= 23_000_000, pack.id);
    assert.ok(pack.deposit > 0 && pack.deposit < pack.price / 2, pack.id);
    assert.ok(pack.rooms.triple > 0 && pack.rooms.triple < pack.rooms.double, pack.id);
    assert.ok(pack.nights.makkah + pack.nights.madinah + (pack.nights.other?.nights ?? 0) < pack.days, pack.id);
    assert.ok(pack.stars === 4 || pack.stars === 5, pack.id);
    assert.equal(pack.itinerary[0]?.place, "jakarta", pack.id);
    assert.equal(pack.itinerary.at(-1)?.place, "jakarta", pack.id);
    assert.ok(pack.itinerary.some((day) => day.place === "makkah") && pack.itinerary.some((day) => day.place === "madinah"), pack.id);
    assert.ok(pack.includes.length >= 5, pack.id);
    for (const id of pack.included) assert.ok(addonIds.includes(id), `${pack.id}: ${id}`);
  }
  assert.equal(findPackage("haji-khusus")?.kind, "haji");
  assert.equal(findPackage("tidak-ada"), undefined);
});

test("jadwal: kode unik, paket dikenal, kursi tidak melebihi rombongan", () => {
  assert.equal(new Set(departures.map((item) => item.id)).size, departures.length);
  for (const item of departures) {
    const pack = findPackage(item.packageId);
    assert.ok(pack, item.id);
    assert.equal(item.id, `KZ-${item.date.slice(5, 7)}${item.date.slice(8, 10)}`);
    assert.ok(item.left >= 0 && item.left <= pack.group, item.id);
    assert.match(item.date, /^20(27|28)-\d\d-\d\d$/);
  }
});

test("jadwal: tidak ada umrah yang berangkat saat musim haji", () => {
  // Visa umrah ditutup menjelang dan selama musim haji 1448 H (Arafah sekitar 15 Mei 2027).
  const duringHajj = departures.filter((item) => item.date >= "2027-04-10" && item.date <= "2027-06-15" && findPackage(item.packageId)?.kind !== "haji");
  assert.deepEqual(duringHajj, []);
});

test("data lacak: total sama dengan mesin biaya, pembayaran tidak melebihi total", () => {
  for (const booking of bookings) {
    assert.match(booking.code, /^KZ-\d{4}$/);
    const result = quote({ packageId: booking.packageId, pilgrims: booking.pilgrims, room: booking.room });
    assert.equal(booking.total, result.total, booking.code);
    const paid = booking.payments.reduce((sum, item) => sum + item.amount, 0);
    assert.ok(paid <= booking.total, booking.code);
    assert.equal(booking.payments[0]?.amount, result.deposit, `${booking.code}: pembayaran pertama adalah uang muka`);
    // Tahap berurutan: selesai, lalu paling banyak satu yang sedang berjalan, lalu sisanya menunggu.
    const states = stepOrder.map((id) => booking.steps[id].state).join(",");
    assert.match(states, /^(done,)*(active,)?(todo,?)*$/, booking.code);
  }
});

test("isi halaman: tanya jawab, manasik, dan daftar persiapan lengkap", () => {
  assert.equal(new Set(faqs.map((item) => item.id)).size, faqs.length);
  assert.ok(faqs.length >= 8);
  assert.equal(pasti.length, 5);
  assert.deepEqual(manasik.map((step) => step.id), ["ihram", "tawaf", "sai", "tahallul"]);
  const keys = checklist.flatMap((group) => group.items.map((item) => `${group.id}.${item.id}`));
  assert.equal(new Set(keys).size, keys.length);
});

test("situs konsep: ditandai sebagai demo, tanpa nomor WhatsApp, izin bertanda contoh", () => {
  assert.equal(site.official, false);
  assert.equal(site.whatsapp, "");
  assert.match(site.licence.ppiu.id, /contoh/);
  assert.match(site.licence.pihk.id, /contoh/);
  assert.match(site.email, /\.example$/);
  assert.match(site.studio.url, /^https:\/\/adfa-stones\.vercel\.app\/\?ref=kafilah-zamrud$/);
});

test("bagian yang dirujuk asisten sesuai dengan bagian di halaman", () => {
  assert.deepEqual([...sections], ["paket", "jadwal", "biaya", "manasik", "persiapan", "lacak", "legal", "tanya", "daftar"]);
});
