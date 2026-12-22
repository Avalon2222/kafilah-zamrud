import { findPackage } from "./packages.ts";

export type Departure = {
  id: string;
  packageId: string;
  /** Tanggal berangkat, format ISO. */
  date: string;
  from: "CGK" | "SUB";
  /** Kursi yang masih tersedia. Angka contoh, bukan data pemesanan sungguhan. */
  left: number;
};

/**
 * Jadwal contoh tahun 1448 dan 1449 H. Tanggal Ramadhan dan haji mengikuti perkiraan kalender,
 * jadi bisa bergeser satu hari menunggu penetapan resmi.
 */
export const departures: Departure[] = [
  { id: "KZ-0109", packageId: "reguler", date: "2027-01-09", from: "CGK", left: 0 },
  { id: "KZ-0116", packageId: "zamrud", date: "2027-01-16", from: "CGK", left: 6 },
  { id: "KZ-0123", packageId: "thaif", date: "2027-01-23", from: "CGK", left: 14 },
  { id: "KZ-0130", packageId: "reguler", date: "2027-01-30", from: "SUB", left: 21 },
  { id: "KZ-0206", packageId: "ramadhan-awal", date: "2027-02-06", from: "CGK", left: 9 },
  { id: "KZ-0226", packageId: "ramadhan-akhir", date: "2027-02-26", from: "CGK", left: 4 },
  { id: "KZ-0313", packageId: "turki", date: "2027-03-13", from: "CGK", left: 23 },
  { id: "KZ-0320", packageId: "reguler", date: "2027-03-20", from: "CGK", left: 27 },
  { id: "KZ-0324", packageId: "thaif", date: "2027-03-24", from: "SUB", left: 30 },
  { id: "KZ-0327", packageId: "zamrud", date: "2027-03-27", from: "CGK", left: 18 },
  { id: "KZ-0430", packageId: "haji-khusus", date: "2027-04-30", from: "CGK", left: 0 },
  { id: "KZ-0710", packageId: "reguler", date: "2027-07-10", from: "CGK", left: 38 },
  { id: "KZ-0807", packageId: "zamrud", date: "2027-08-07", from: "CGK", left: 26 },
  { id: "KZ-0904", packageId: "thaif", date: "2027-09-04", from: "CGK", left: 41 },
  { id: "KZ-1002", packageId: "turki", date: "2027-10-02", from: "CGK", left: 36 },
  { id: "KZ-1106", packageId: "reguler", date: "2027-11-06", from: "SUB", left: 42 },
  { id: "KZ-1218", packageId: "zamrud", date: "2027-12-18", from: "CGK", left: 28 },
  { id: "KZ-0126", packageId: "ramadhan-awal", date: "2028-01-26", from: "CGK", left: 45 },
  { id: "KZ-0214", packageId: "ramadhan-akhir", date: "2028-02-14", from: "CGK", left: 30 },
  { id: "KZ-0418", packageId: "haji-khusus", date: "2028-04-18", from: "CGK", left: 0 },
];

export const airports: Record<Departure["from"], string> = { CGK: "Jakarta (CGK)", SUB: "Surabaya (SUB)" };

export const findDeparture = (id: string) => departures.find((item) => item.id === id.toUpperCase());

const DAY = 86_400_000;
const stamp = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** Tanggal pulang: tanggal berangkat ditambah lama paket. */
export function returnDate(departure: Departure): string {
  const days = findPackage(departure.packageId)?.days ?? 9;
  return new Date(stamp(departure.date) + (days - 1) * DAY).toISOString().slice(0, 10);
}

export type SeatStatus = "open" | "few" | "full" | "closed";

/** Pendaftaran ditutup 30 hari sebelum berangkat karena proses visa. */
export function seatStatus(departure: Departure, today: string): SeatStatus {
  if (departure.left <= 0) return "full";
  if (stamp(departure.date) - stamp(today) < 30 * DAY) return "closed";
  return departure.left <= 9 ? "few" : "open";
}

/** Jadwal yang belum lewat, berurutan dari yang terdekat. */
export function upcoming(today: string, list: Departure[] = departures): Departure[] {
  return list.filter((item) => item.date > today).sort((a, b) => a.date.localeCompare(b.date));
}

/** Jumlah bulan penuh dari hari ini sampai batas pelunasan (30 hari sebelum berangkat). */
export function monthsToPay(date: string, today: string): number {
  return Math.max(0, Math.floor((stamp(date) - 30 * DAY - stamp(today)) / (30.44 * DAY)));
}
