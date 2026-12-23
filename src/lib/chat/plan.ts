import { airports, findDeparture, seatStatus, upcoming } from "../../data/departures.ts";
import type { Departure } from "../../data/departures.ts";
import { addonIds, addons, findPackage, packages } from "../../data/packages.ts";
import type { AddonId, PackageKind } from "../../data/packages.ts";
import { stepNames } from "../../data/tracker.ts";
import type { Booking } from "../../data/tracker.ts";
import { addDays, longDate, meters, monthName, rupiah, rupiahShort, shortDate } from "../format.ts";
import { cleanInput, quote, rooms, savingsPlan, withinBudget } from "../price.ts";
import type { QuoteInput, Room } from "../price.ts";
import { summarize } from "../track.ts";
import type { Lang } from "../types.ts";

/** Kebutuhan yang terbaca dari obrolan. Bagian yang belum disebut dibiarkan kosong. */
export type Brief = { pack?: string; pilgrims?: number; room?: Room; budget?: number; month?: number; addons?: AddonId[] };

export type Card = {
  title: string;
  headline: string;
  lines: string[];
  /** 0 sampai 100, hanya untuk kartu lacak. */
  meter?: number;
  action: { type: "cost"; input: QuoteInput; departureId?: string } | { type: "track"; code: string };
};

/** Cocok sebagai kata utuh, termasuk dengan akhiran -nya, -kah, -lah. */
export const has = (text: string, pattern: string) => new RegExp(`(^|[^a-z0-9])(${pattern})(nya|kah|lah)?(?![a-z])`, "i").test(text);

const packWords: [string, string][] = [
  ["ramadhan-akhir", "akhir ramadh?an|ramadh?an akhir|(10|sepuluh) (malam|hari) terakhir|iktikaf|itikaf|i'tikaf|lailatul qadar|late ramadan|last ten (nights|days)|idul ?fitri|lebaran di"],
  ["ramadhan-awal", "awal ramadh?an|ramadh?an awal|early ramadan|ramadh?an|bulan puasa"],
  ["haji-khusus", "haji khusus|haji plus|onh plus|special hajj|haji|hajj"],
  ["turki", "turki|turkey|türkiye|turkiye|istanbul"],
  ["thaif", "thaif|taif"],
  ["zamrud", "zamrud|bintang (5|lima)|(five|5)[- ]star|vip|hotel (paling |ter)dekat|paling dekat|premium|mewah|luxury"],
  ["reguler", "reguler|regular|biasa|standar|standard|hemat|termurah|paling murah|murah|cheapest|ekonomis"],
];

const explicit = "reguler|regular|zamrud|ramadh?an|turki|turkey|istanbul|haji|hajj";
/** Thaif disebut sebagai paket. */
const thaifPack = "(plus|paket|umrah) (thaif|taif)";
/** Thaif disebut sebagai tur tambahan: "tur ke Thaif", "tambah tur Thaif", "day trip to Taif". */
const thaifTrip = "(tur|tour|trip|wisata|jalan-jalan|tambah|tambahan|add|extra)( [a-z]+){0,2} (thaif|taif)";
const thaifExtra = (text: string) => has(text, "thaif|taif") && (has(text, explicit) || (has(text, thaifTrip) && !has(text, thaifPack)));

export function readPack(text: string): string | undefined {
  // "Reguler tambah tur Thaif" tetap paket reguler: Thaif di situ layanan tambahan.
  if (thaifExtra(text)) return packWords.find(([id, words]) => id !== "thaif" && has(text, words))?.[0];
  return packWords.find(([, words]) => has(text, words))?.[0];
}

const namedPacks: [string, string][] = [
  ["reguler", "reguler|regular"],
  ["zamrud", "zamrud"],
  ["thaif", thaifPack],
  ["turki", "turki|turkey|türkiye|turkiye|istanbul"],
  ["ramadhan-awal", "awal ramadh?an|ramadh?an awal|early ramadan"],
  ["ramadhan-akhir", "akhir ramadh?an|ramadh?an akhir|late ramadan|last ten (nights|days)"],
  ["haji-khusus", "haji|hajj"],
];
const compareWords = "beda|perbedaan|membedakan|banding|bandingkan|dibanding|dibandingkan|perbandingan|versus|vs|compare[ds]?|comparison|differences?|different|mending|mendingan|pilih (yang )?mana|which (one )?(is|would be) better";

/** Paket yang disebut dengan namanya. Dua atau lebih berarti pengunjung sedang menimbang, belum memilih. */
export function packsNamed(text: string): string[] {
  const found = namedPacks.filter(([, words]) => has(text, words)).map(([id]) => id);
  // "Ramadhan" tanpa awal atau akhir dihitung satu paket.
  if (has(text, "ramadh?an") && !found.some((id) => id.startsWith("ramadhan"))) found.push("ramadhan-awal");
  return found;
}
/** Pesan ini membandingkan paket, jadi bukan permintaan hitungan untuk satu paket. */
export const compares = (text: string) => has(text, compareWords) || packsNamed(text).length > 1;

const counts: Record<string, number> = { satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const together: Record<string, number> = { berdua: 2, bertiga: 3, berempat: 4, berlima: 5, berenam: 6 };

const roomPhrase = /(se)?kamar\s+(isi\s+)?(berdua|bertiga|berempat|2|3|4|dua|tiga|empat)|(berdua|bertiga|berempat)\s+sekamar|double|twin|triple|quad|(two|three|four) to a room/gi;

export function readRoom(text: string): Room | undefined {
  if (has(text, "double|twin|berdua sekamar|sekamar berdua|kamar (isi )?(berdua|2|dua)|two to a room")) return "double";
  if (has(text, "triple|bertiga sekamar|sekamar bertiga|kamar (isi )?(bertiga|3|tiga)|three to a room")) return "triple";
  if (has(text, "quad|berempat sekamar|sekamar berempat|kamar (isi )?(berempat|4|empat)|four to a room")) return "quad";
  return undefined;
}

export function readPilgrims(raw: string): number | undefined {
  // Bagian tentang kamar dibuang dulu supaya "kamar berdua" tidak terbaca sebagai dua jemaah.
  const text = raw.replace(roomPhrase, " ");
  const words = Object.keys(counts).join("|");
  const match = text.match(new RegExp(`(?:^|[^\\d.,a-z])(\\d{1,2}|${words})\\s*(?:orang|org|jemaah|jamaah|pax|dewasa|people|persons?|pilgrims?|adults?)(?![a-z])`, "i"));
  if (match) {
    const value = counts[match[1]!.toLowerCase()] ?? Number(match[1]);
    return value >= 1 && value <= 20 ? value : undefined;
  }
  // "Untuk 2" atau "for two" tanpa kata orang, selama angkanya bukan lama hari, harga, atau jumlah kamar.
  const loose = text.match(
    new RegExp(`(?:^|[^a-z])(?:for|untuk|buat)\\s+(\\d{1,2}|${words})(?!\\s*(?:hari|days?|malam|nights?|minggu|weeks?|bulan|months?|tahun|years?|juta|jt|million|miliar|ribu|rb|kamar|rooms?|bintang|stars?|%|[.,]\\d))(?![a-z\\d])`, "i"),
  );
  if (loose) {
    const value = counts[loose[1]!.toLowerCase()] ?? Number(loose[1]);
    if (value >= 1 && value <= 20) return value;
  }
  for (const [word, value] of Object.entries(together)) if (has(text, word)) return value;
  if (has(text, "suami istri|suami dan istri|saya dan (istri|suami)|(istri|suami) dan saya|pasangan|couple|husband and wife|my wife and i|my husband and i|me and my (wife|husband)")) return 2;
  if (has(text, "sendiri|sendirian|alone|solo|just me|by myself")) return 1;
  return undefined;
}

/** "1.250" dan "1,250" dibaca seribu dua ratus lima puluh, "31,9" dibaca tiga puluh satu koma sembilan. */
function parseAmount(raw: string): number {
  const text = raw.trim();
  if (/^\d{1,3}([.,]\d{3})+$/.test(text)) return Number(text.replace(/[.,]/g, ""));
  return Number(text.replace(",", "."));
}

export function readBudget(text: string): number | undefined {
  if (!has(text, "budget|bujet|anggaran|dana|uang|tabungan|punya|ada|modal|maksimal|max|di bawah|under|below|kisaran|sekitar|around|afford")) return undefined;
  const match = text.match(/(\d[\d.,]*)\s*(miliar|milyar|billion|juta|jt|million|mio)(?![a-z])/i);
  if (!match) return undefined;
  const scale = /^(miliar|milyar|billion)$/i.test(match[2]!) ? 1e9 : 1e6;
  const value = parseAmount(match[1]!) * scale;
  return value >= 5e6 && value <= 5e9 ? value : undefined;
}

const monthWords = ["januari|january|jan", "februari|february|feb", "maret|march|mar", "april|apr", "mei|may", "juni|june|jun", "juli|july|jul", "agustus|august|agu|aug", "september|sep|sept", "oktober|october|okt|oct", "november|nov", "desember|december|des|dec"];

export function readMonth(text: string): number | undefined {
  const index = monthWords.findIndex((words) => has(text, words));
  return index >= 0 ? index + 1 : undefined;
}

export function readAddons(text: string): AddonId[] {
  const found: AddonId[] = [];
  if (has(text, "kursi roda|wheelchair")) found.push("kursiRoda");
  if (has(text, "kereta|kereta cepat|haramain|train")) found.push("kereta");
  // "Plus Thaif" di samping paket lain adalah paket yang sedang ditimbang, bukan layanan tambahan.
  if (thaifExtra(text) && !packsNamed(text).includes("thaif")) found.push("thaif");
  if (has(text, "asuransi plus|insurance plus|tambah asuransi|extra insurance")) found.push("asuransi");
  return found;
}

export function readBrief(text: string): Brief {
  const brief: Brief = {};
  // Dua paket dalam satu pesan: belum ada yang dipilih, jadi paket dan layanan tambahannya tidak dicatat.
  const weighing = packsNamed(text).length > 1;
  const pack = weighing ? undefined : readPack(text);
  const pilgrims = readPilgrims(text);
  const room = readRoom(text);
  const budget = readBudget(text);
  const month = readMonth(text);
  const extras = weighing ? [] : readAddons(text);
  if (pack) brief.pack = pack;
  if (pilgrims) brief.pilgrims = pilgrims;
  if (room) brief.room = room;
  if (budget) brief.budget = budget;
  if (month) brief.month = month;
  if (extras.length) brief.addons = extras;
  return brief;
}

/** Rapikan keluaran model bahasa: nilai di luar pilihan dibuang, bukan dipaksakan. */
export function cleanBrief(raw: unknown): Brief {
  const brief: Brief = {};
  if (!raw || typeof raw !== "object") return brief;
  const data = raw as Record<string, unknown>;
  if (typeof data.pack === "string" && findPackage(data.pack)) brief.pack = data.pack;
  if (rooms.includes(data.room as Room)) brief.room = data.room as Room;
  return brief;
}

export type ReadyBrief = Brief & { pack: string };
export const isReady = (brief: Brief): brief is ReadyBrief => Boolean(brief.pack && findPackage(brief.pack));

const roomNames: Record<Room, { id: string; en: string }> = {
  quad: { id: "kamar berempat", en: "quad room" },
  triple: { id: "kamar bertiga", en: "triple room" },
  double: { id: "kamar berdua", en: "double room" },
};

/** Jadwal terdekat yang masih bisa didaftar untuk satu paket. */
export function nextOpen(packageId: string, today: string): Departure | undefined {
  return upcoming(today).find((item) => item.packageId === packageId && ["open", "few"].includes(seatStatus(item, today)));
}

/** Pesan ini menanyakan cicilan. */
export const asksPlan = (text: string) => has(text, "cicil|cicilan|dicicil|angsur|angsuran|per bulan|sebulan|instal?ments?|monthly|a month|per month");

/**
 * Kartu biaya. Kalau jemaah menyebut bulan atau bandara berangkat, jadwal di kartu mengikuti
 * permintaan itu selama masih ada yang dibuka; kalau tidak ada, kartu mengatakannya.
 * Rencana cicilan ikut ditulis kalau ditanyakan.
 */
export function costCard(brief: ReadyBrief, lang: Lang, today: string, wish: { month?: number; from?: Departure["from"]; plan?: boolean } = {}): Card {
  const id = lang === "id";
  const input = cleanInput({ packageId: brief.pack, pilgrims: brief.pilgrims ?? 1, room: brief.room ?? "quad", addons: brief.addons ?? [] });
  const result = quote(input);
  const pack = result.pack;
  const asked = wish.month !== undefined || wish.from !== undefined;
  const wished = asked
    ? upcoming(today).find(
        (item) =>
          item.packageId === pack.id &&
          ["open", "few"].includes(seatStatus(item, today)) &&
          (wish.month === undefined || Number(item.date.slice(5, 7)) === wish.month) &&
          (wish.from === undefined || item.from === wish.from),
      )
    : undefined;
  const next = wished ?? nextOpen(pack.id, today);
  const extras = input.addons.map((item) => addons[item].name[lang]);
  const lines = [
    `${id ? "Per orang" : "Per person"}: ${rupiah(result.perPerson, lang)} (${roomNames[input.room][lang]}${extras.length ? `, ${extras.join(", ")}` : ""})`,
    `${pack.days} ${id ? "hari" : "days"} · ${id ? `hotel bintang ${pack.stars}, ${meters(pack.makkahMeters, lang)} dari pelataran` : `${pack.stars}-star hotel, ${meters(pack.makkahMeters, lang)} from the courtyard`}`,
    `${id ? "Uang muka" : "Deposit"}: ${rupiah(result.deposit, lang)}`,
  ];
  if (asked && !wished) {
    const scope = `${wish.month !== undefined ? ` ${id ? "bulan" : "in"} ${monthName(wish.month, lang)}` : ""}${wish.from ? ` ${id ? "dari" : "from"} ${airports[wish.from]}` : ""}`;
    lines.push(id ? `Belum ada jadwal paket ini${scope} yang masih dibuka.` : `This package has no open departure${scope} yet.`);
  }
  if (next) lines.push(`${wished ? (id ? "Berangkat" : "Departure") : id ? "Berangkat terdekat" : "Next departure"}: ${shortDate(next.date, lang)} ${id ? "dari" : "from"} ${airports[next.from]}, ${id ? `sisa ${next.left} kursi` : `${next.left} seats left`}`);
  if (wish.plan) {
    const plan = savingsPlan(result, next, today);
    if (pack.kind === "haji") lines.push(id ? "Setoran awal mengamankan nomor porsi; sisanya dilunasi mengikuti jadwal dari pemerintah." : "The initial deposit secures your queue number; the balance follows the government's schedule.");
    else if (plan && next) lines.push(id ? `Dicicil ${plan.months} bulan: ${rupiah(plan.monthly, lang)} per bulan, lunas paling lambat ${shortDate(addDays(next.date, -30), lang)}` : `Over ${plan.months} months: ${rupiah(plan.monthly, lang)} a month, settled by ${shortDate(addDays(next.date, -30), lang)}`);
    else if (next) lines.push(id ? "Keberangkatan sudah dekat, jadi sisa biaya dilunasi sekaligus setelah uang muka." : "Departure is close, so the balance is paid in full after the deposit.");
  }
  if (brief.budget) {
    const fits = brief.budget >= result.perPerson;
    lines.push(
      fits
        ? id
          ? `Anggaran ${rupiahShort(brief.budget, lang)} per orang cukup untuk paket ini.`
          : `A budget of ${rupiahShort(brief.budget, lang)} per person covers this package.`
        : id
          ? `Anggaran ${rupiahShort(brief.budget, lang)} per orang masih di bawah harga paket ini.`
          : `A budget of ${rupiahShort(brief.budget, lang)} per person falls short of this package.`,
    );
  }
  return {
    title: `${pack.name[lang]} · ${input.pilgrims} ${id ? "jemaah" : input.pilgrims === 1 ? "pilgrim" : "pilgrims"}`,
    headline: rupiah(result.total, lang),
    lines,
    action: { type: "cost", input, ...(next ? { departureId: next.id } : {}) },
  };
}

/** Paket yang masuk anggaran per orang, sebagai baris teks. */
export function budgetLines(budget: number, lang: Lang): string[] {
  return withinBudget(budget)
    .slice(0, 4)
    .map((pack) => `• ${pack.name[lang]}: ${rupiah(pack.price, lang)} (${pack.days} ${lang === "id" ? "hari" : "days"})`);
}

export const priceList = (lang: Lang) => packages.map((pack) => `• ${pack.name[lang]}: ${lang === "id" ? "mulai" : "from"} ${rupiah(pack.price, lang)} (${pack.days} ${lang === "id" ? "hari" : "days"})`);

/** Bandara keberangkatan yang disebut di pesan. */
export function readFrom(text: string): Departure["from"] | undefined {
  if (has(text.toLowerCase(), "surabaya|sub|juanda")) return "SUB";
  if (has(text.toLowerCase(), "jakarta|cgk|soekarno|soetta|cengkareng")) return "CGK";
  return undefined;
}

/**
 * Jadwal berikutnya sebagai baris teks, bisa disaring per paket, bulan, dan bandara.
 * Jadwal yang masih bisa didaftar didahulukan; yang penuh atau sudah ditutup hanya muncul kalau tidak ada pilihan lain.
 */
export function departureLines(lang: Lang, today: string, filter: { pack?: string; kind?: PackageKind; month?: number; from?: Departure["from"] } = {}, limit = 4): string[] {
  const id = lang === "id";
  const match = upcoming(today).filter(
    (item) =>
      (!filter.pack || item.packageId === filter.pack) &&
      (!filter.kind || findPackage(item.packageId)?.kind === filter.kind) &&
      (!filter.month || Number(item.date.slice(5, 7)) === filter.month) &&
      (!filter.from || item.from === filter.from),
  );
  const open = match.filter((item) => ["open", "few"].includes(seatStatus(item, today)));
  return (open.length ? open : match).slice(0, limit).map((item) => {
    const pack = findPackage(item.packageId)!;
    const status = seatStatus(item, today);
    const seats = status === "full" ? (id ? "penuh" : "full") : status === "closed" ? (id ? "pendaftaran ditutup" : "registration closed") : id ? `sisa ${item.left} kursi` : `${item.left} seats left`;
    return `• ${shortDate(item.date, lang)} · ${pack.name[lang]} · ${airports[item.from]} · ${seats} (${item.id})`;
  });
}

export function trackCard(booking: Booking, lang: Lang, today: string): Card {
  const id = lang === "id";
  const view = summarize(booking, today);
  const pack = findPackage(booking.packageId)!;
  const active = view.active ? booking.steps[view.active] : null;
  const lines = [
    `${pack.name[lang]} · ${booking.pilgrims} ${id ? "jemaah" : booking.pilgrims === 1 ? "pilgrim" : "pilgrims"} · ${booking.estimated ? (id ? "perkiraan berangkat" : "estimated departure") : id ? "berangkat" : "departs"} ${booking.estimated ? booking.date.slice(0, 4) : longDate(booking.date, lang)}`,
    `${id ? "Terbayar" : "Paid"}: ${rupiah(view.paid, lang)} ${id ? "dari" : "of"} ${rupiah(booking.total, lang)}`,
  ];
  if (view.active) lines.push(`${id ? "Sedang berjalan" : "In progress"}: ${stepNames[view.active][lang]}${active?.note ? ` (${active.note[lang]})` : ""}`);
  return {
    title: `${booking.code} · ${booking.name}`,
    headline: id ? `${view.done} dari 8 tahap selesai` : `${view.done} of 8 steps done`,
    lines,
    meter: view.progress,
    action: { type: "track", code: booking.code },
  };
}

/** Semua teks di sebuah kartu, untuk memeriksa angka pada jawaban model. */
export const cardText = (card: Card) => [card.title, card.headline, ...card.lines].join(" ");

/** Harga layanan tambahan, satu baris per layanan. */
export function addonLines(lang: Lang, only?: readonly AddonId[]): string[] {
  return addonIds.filter((item) => !only?.length || only.includes(item)).map((item) => `• ${addons[item].name[lang]}: ${rupiah(addons[item].price, lang)} ${lang === "id" ? "per orang" : "per person"}. ${addons[item].note[lang]}`);
}

export const monthLabel = (month: number, lang: Lang) => monthName(month, lang);
export { findDeparture };
