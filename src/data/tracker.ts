import type { Text } from "../lib/types.ts";

export type StepId = "daftar" | "dp" | "dokumen" | "manasik" | "visa" | "lunas" | "tiket" | "berangkat";
export type StepState = "done" | "active" | "todo";

export type Booking = {
  code: string;
  /** Nama disamarkan. */
  name: string;
  packageId: string;
  /** Tanggal berangkat (ISO). Untuk haji khusus: perkiraan tahun berangkat mengikuti nomor porsi. */
  date: string;
  estimated?: boolean;
  pilgrims: number;
  room: "quad" | "triple" | "double";
  total: number;
  payments: { date: string; label: Text; amount: number }[];
  steps: Record<StepId, { state: StepState; date?: string; note?: Text }>;
  documents: { name: Text; ok: boolean }[];
  guide: string;
  note: Text;
};

export const stepNames: Record<StepId, Text> = {
  daftar: { id: "Pendaftaran", en: "Registration" },
  dp: { id: "Uang muka", en: "Deposit" },
  dokumen: { id: "Dokumen", en: "Documents" },
  manasik: { id: "Manasik", en: "Manasik" },
  visa: { id: "Visa", en: "Visa" },
  lunas: { id: "Pelunasan", en: "Final payment" },
  tiket: { id: "Tiket dan perlengkapan", en: "Tickets and kit" },
  berangkat: { id: "Berangkat", en: "Departure" },
};

export const stepOrder = Object.keys(stepNames) as StepId[];

const passport: Text = { id: "Paspor (berlaku minimal 6 bulan)", en: "Passport (valid for at least 6 months)" };
const photo: Text = { id: "Pas foto latar putih", en: "Photo on a white background" };
const idCard: Text = { id: "KTP dan Kartu Keluarga", en: "ID card and family card" };
const marriage: Text = { id: "Buku nikah", en: "Marriage certificate" };
const vaccine: Text = { id: "Kartu vaksin meningitis", en: "Meningitis vaccination card" };

/** Data pemesanan contoh untuk mencoba fitur lacak. */
export const bookings: Booking[] = [
  {
    code: "KZ-2611",
    name: "Bpk. Ahmad R. dan istri",
    packageId: "reguler",
    date: "2027-03-20",
    pilgrims: 2,
    room: "double",
    total: 74_200_000,
    payments: [
      { date: "2026-11-26", label: { id: "Uang muka 2 jemaah", en: "Deposit for 2 pilgrims" }, amount: 15_000_000 },
      { date: "2026-12-15", label: { id: "Cicilan ke-1", en: "Instalment 1" }, amount: 12_000_000 },
    ],
    steps: {
      daftar: { state: "done", date: "2026-11-26" },
      dp: { state: "done", date: "2026-11-26" },
      dokumen: { state: "active", note: { id: "Kartu vaksin belum diunggah", en: "Vaccination card not uploaded yet" } },
      manasik: { state: "todo", date: "2027-02-14", note: { id: "Manasik pertama di kantor Kebayoran", en: "First manasik at the Kebayoran office" } },
      visa: { state: "todo" },
      lunas: { state: "todo", date: "2027-02-18", note: { id: "Batas pelunasan", en: "Final payment due" } },
      tiket: { state: "todo" },
      berangkat: { state: "todo", date: "2027-03-20" },
    },
    documents: [
      { name: passport, ok: true },
      { name: photo, ok: true },
      { name: idCard, ok: true },
      { name: marriage, ok: true },
      { name: vaccine, ok: false },
    ],
    guide: "Ust. Hilmi F.",
    note: { id: "Tinggal satu dokumen lagi. Unggah kartu vaksin supaya berkas bisa diajukan untuk visa.", en: "One document to go. Upload the vaccination card so the file can go in for the visa." },
  },
  {
    code: "KZ-2702",
    name: "Ibu Siti N. dan keluarga",
    packageId: "zamrud",
    date: "2027-01-16",
    pilgrims: 4,
    room: "quad",
    total: 166_000_000,
    payments: [
      { date: "2026-09-02", label: { id: "Uang muka 4 jemaah", en: "Deposit for 4 pilgrims" }, amount: 30_000_000 },
      { date: "2026-10-10", label: { id: "Cicilan ke-1", en: "Instalment 1" }, amount: 60_000_000 },
      { date: "2026-12-08", label: { id: "Pelunasan", en: "Final payment" }, amount: 76_000_000 },
    ],
    steps: {
      daftar: { state: "done", date: "2026-09-02" },
      dp: { state: "done", date: "2026-09-02" },
      dokumen: { state: "done", date: "2026-10-21" },
      manasik: { state: "done", date: "2026-12-13", note: { id: "Tiga sesi selesai", en: "Three sessions completed" } },
      visa: { state: "done", date: "2026-12-19" },
      lunas: { state: "done", date: "2026-12-08" },
      tiket: { state: "active", note: { id: "Koper dan tiket dibagikan 9 Januari 2027", en: "Suitcases and tickets handed out on 9 January 2027" } },
      berangkat: { state: "todo", date: "2027-01-16" },
    },
    documents: [
      { name: passport, ok: true },
      { name: photo, ok: true },
      { name: idCard, ok: true },
      { name: vaccine, ok: true },
    ],
    guide: "Ust. Hilmi F.",
    note: { id: "Semua berkas lengkap dan visa sudah terbit. Kumpul di Terminal 3 pukul 08.30 WIB.", en: "All documents are complete and the visas are issued. Meet at Terminal 3 at 08:30 WIB." },
  },
  {
    code: "KZ-2540",
    name: "Bpk. Yusuf H.",
    packageId: "haji-khusus",
    date: "2031-04-01",
    estimated: true,
    pilgrims: 1,
    room: "double",
    total: 249_000_000,
    payments: [
      { date: "2025-10-04", label: { id: "Setoran awal porsi", en: "Initial queue deposit" }, amount: 66_000_000 },
      { date: "2026-04-06", label: { id: "Tabungan tahap 1", en: "Savings stage 1" }, amount: 18_000_000 },
      { date: "2026-10-05", label: { id: "Tabungan tahap 2", en: "Savings stage 2" }, amount: 18_000_000 },
    ],
    steps: {
      daftar: { state: "done", date: "2025-10-04" },
      dp: { state: "done", date: "2025-10-04", note: { id: "Nomor porsi sudah terbit", en: "Queue number issued" } },
      dokumen: { state: "done", date: "2025-10-20" },
      manasik: { state: "active", note: { id: "Manasik rutin tiap tiga bulan selama masa tunggu", en: "Manasik every three months during the wait" } },
      visa: { state: "todo" },
      lunas: { state: "todo", note: { id: "Mengikuti jadwal pelunasan dari pemerintah", en: "Follows the government's payment schedule" } },
      tiket: { state: "todo" },
      berangkat: { state: "todo", date: "2031-04-01" },
    },
    documents: [
      { name: passport, ok: true },
      { name: photo, ok: true },
      { name: idCard, ok: true },
      { name: { id: "Bukti setoran awal dan nomor porsi", en: "Deposit receipt and queue number" }, ok: true },
    ],
    guide: "Ust. Dr. Fauzan A.",
    note: { id: "Nomor porsi aktif. Perkiraan berangkat 2031, mengikuti urutan porsi dan kuota tiap tahun.", en: "The queue number is active. Estimated departure is 2031, depending on the queue and each year's quota." },
  },
];

export const bookingCodes = bookings.map((item) => item.code);
export const findBooking = (code: string) => bookings.find((item) => item.code === code.toUpperCase());
