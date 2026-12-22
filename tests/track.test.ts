import assert from "node:assert/strict";
import { test } from "node:test";
import { bookingCodes, findBooking } from "../src/data/tracker.ts";
import { readCode, summarize } from "../src/lib/track.ts";
import { registrationMessage, whatsappUrl } from "../src/lib/wa.ts";

const today = "2026-12-23";

test("kode lacak dibaca dari kalimat", () => {
  assert.equal(readCode("cek kz 2611 dong"), "KZ-2611");
  assert.equal(readCode("status KZ-2702?"), "KZ-2702");
  assert.equal(readCode("kz2540"), "KZ-2540");
  assert.equal(readCode("kode saya 2611"), null);
  assert.equal(readCode("KZ-26111"), null);
  assert.deepEqual(bookingCodes, ["KZ-2611", "KZ-2702", "KZ-2540"]);
  assert.equal(findBooking("kz-2611")?.code, "KZ-2611");
  assert.equal(findBooking("KZ-0000"), undefined);
});

test("ringkasan pendaftaran yang masih berjalan", () => {
  const view = summarize(findBooking("KZ-2611")!, today);
  assert.equal(view.paid, 27_000_000);
  assert.equal(view.remaining, 47_200_000);
  assert.equal(view.paidShare, 36);
  assert.equal(view.done, 2);
  assert.equal(view.active, "dokumen");
  assert.equal(view.missingDocs, 1);
  assert.equal(view.daysLeft, 87);
});

test("ringkasan pendaftaran yang sudah lunas dan yang masih menunggu porsi haji", () => {
  const paid = summarize(findBooking("KZ-2702")!, today);
  assert.equal(paid.remaining, 0);
  assert.equal(paid.paidShare, 100);
  assert.equal(paid.active, "tiket");
  assert.equal(paid.missingDocs, 0);
  assert.equal(paid.daysLeft, 24);
  const hajj = summarize(findBooking("KZ-2540")!, today);
  assert.equal(hajj.paid, 102_000_000);
  assert.equal(hajj.remaining, 147_000_000);
  assert.ok(hajj.daysLeft > 365 * 4);
  assert.ok(hajj.progress > 0 && hajj.progress < 100);
});

test("pesan pendaftaran memuat rincian dari mesin biaya", () => {
  const message = registrationMessage({ name: " Fatimah ", phone: "0812 3456 7890", city: "Depok", packageId: "zamrud", pilgrims: 3, room: "double", addons: ["kursiRoda"], departureId: "KZ-0327", note: "Ibu memakai kursi roda" }, "id");
  assert.match(message, /^Assalamualaikum Kafilah Zamrud/);
  assert.match(message, /Nama: Fatimah\n/);
  assert.match(message, /Paket: Umrah Zamrud \(9 hari\)/);
  assert.match(message, /Berangkat: 27 Maret 2027, Jakarta \(CGK\) \(KZ-0327\)/);
  assert.match(message, /Jemaah: 3 · kamar berdua/);
  assert.match(message, /Perkiraan biaya: Rp152\.400\.000 \(uang muka Rp22\.500\.000\)/);
  assert.match(message, /Catatan: Ibu memakai kursi roda$/);
  const english = registrationMessage({ name: "Yusuf", phone: "0812 3456 7890", packageId: "reguler", pilgrims: 1 }, "en");
  assert.match(english, /Package: Regular Umrah \(9 days\)/);
  assert.doesNotMatch(english, /City|Departure|Extras|Note/);
});

test("tautan WhatsApp tanpa nomor selama situs masih konsep", () => {
  const url = whatsappUrl("Assalamualaikum, saya ingin mendaftar & bertanya");
  assert.ok(url.startsWith("https://wa.me/?text="));
  assert.equal(new URL(url).searchParams.get("text"), "Assalamualaikum, saya ingin mendaftar & bertanya");
});
