import { airports } from "../../data/departures.ts";
import { findPackage, packages } from "../../data/packages.ts";
import { findBooking } from "../../data/tracker.ts";
import { monthName, rupiah, rupiahShort, todayJakarta } from "../format.ts";
import { readCode } from "../track.ts";
import type { Lang } from "../types.ts";
import { asksPlan, budgetLines, compares, costCard, departureLines, has, isReady, packsNamed, priceList, readAddons, readBrief, readFrom, trackCard } from "./plan.ts";
import type { Brief, Card } from "./plan.ts";
import { conceptReply, packSummary, personalNote, quickReply, rulingReply } from "./quick.ts";
import type { Reply } from "./quick.ts";

export type Turn = { role: "user" | "assistant"; text: string };
export type Answer = Reply & { card?: Card };

/** Kebutuhan dari seluruh obrolan: pesan terbaru menimpa yang lama. */
export function briefFromTurns(turns: Turn[]): Brief {
  return turns.filter((turn) => turn.role === "user").reduce<Brief>((brief, turn) => ({ ...brief, ...readBrief(turn.text) }), {});
}

const scheduleWords = "jadwal|kapan|tanggal|keberangkatan|schedule|when|dates?|departures?";
const costWords = "biaya|harga|total|hitung|hitungkan|estimasi|tarif|berapaan|cost|price|how much|quote|estimate";
/** "Berapa" baru dianggap soal biaya kalau bukan berapa lama, berapa hari, berapa kursi, dan sejenisnya. */
const howMany = "berapa (lama|hari|malam|orang|kursi|jam|tahun|bulan|kali|jauh|meter|km)|masa tunggu";
const pricey = (text: string) => has(text, costWords) || (has(text, "berapa|brp") && !has(text, howMany));
/** Pertanyaan soal syarat dan batas waktu, yang menyebut "berangkat" tetapi tidak meminta daftar jadwal. */
const notSchedule = "manasik|visa|pelunasan|buka|tutup|ditutup|masa tunggu|batal|cancel|dokumen|documents?|syarat|persyaratan|requirements?|paspor|passport|vaksin|vaccin\\w*|paling lambat|batas (akhir|waktu|pendaftaran)|deadline|closes?|sebelum (berangkat|keberangkatan)|before (departure|leaving|we leave|i leave|the trip)|in advance";
const otherWords = "termasuk|include[sd]?|fasilitas|dokumen|syarat|paspor|visa|cicil|cicilan|dp|uang muka|batal|refund|masa tunggu|porsi|hotel|jarak|manasik|izin";

/** Kalimat pengantar kartu biaya. */
export const costIntro = (lang: Lang) => (lang === "id" ? "Ini rincian biayanya. Buka di kalkulator untuk mengatur kamar dan layanan tambahan." : "Here is the cost. Open it in the calculator to change the room and extras.");

/** Pesan ini meminta hitungan biaya: menyebut harga, jumlah jemaah, atau pilihan kamar. */
export function asksCost(text: string): boolean {
  const fresh = readBrief(text);
  if (compares(text)) return false;
  if (has(text, scheduleWords) && !pricey(text)) return false;
  if (has(text, otherWords) && !has(text, costWords) && fresh.pilgrims === undefined) return false;
  return pricey(text) || fresh.pilgrims !== undefined || fresh.room !== undefined || (Boolean(fresh.addons?.length) && Boolean(fresh.pack));
}

/**
 * Jawaban yang tidak diserahkan ke model bahasa: kartu lacak untuk kode pendaftaran, kartu biaya
 * untuk paket yang sudah jelas, pilihan paket untuk anggaran, jadwal berangkat, keterangan bahwa
 * situs ini proyek konsep, dan pertanyaan hukum ibadah. Null berarti pesan terakhir bukan salah satunya.
 */
export function engineAnswer(turns: Turn[], lang: Lang, today: string = todayJakarta()): Answer | null {
  const id = lang === "id";
  const text = turns.at(-1)?.text ?? "";

  const code = readCode(text);
  if (code) {
    const booking = findBooking(code);
    if (!booking) {
      return {
        section: "lacak",
        text: id ? `Kode ${code} tidak ditemukan. Periksa lagi kodenya di bukti pendaftaran, atau hubungi kantor kami.` : `Code ${code} was not found. Please check it against your registration receipt, or contact our office.`,
      };
    }
    return { section: "lacak", card: trackCard(booking, lang, today), text: id ? "Ini ringkasan pendaftarannya. Rincian lengkapnya ada di bagian Lacak." : "Here is the registration summary. The full detail is under Tracking." };
  }

  const concept = conceptReply(text, lang);
  if (concept) return concept;
  const fiqh = rulingReply(text, lang);
  if (fiqh) return fiqh;

  const fresh = readBrief(text);
  const brief = briefFromTurns(turns);

  // Anggaran tanpa menyebut paket: tampilkan paket yang masuk.
  if (fresh.budget && !fresh.pack) {
    const lines = budgetLines(fresh.budget, lang);
    if (!lines.length) {
      const cheapest = [...packages].sort((a, b) => a.price - b.price)[0]!;
      return {
        section: "paket",
        text: id
          ? `Dengan ${rupiahShort(fresh.budget, lang)} per orang belum ada paket yang masuk. Paket paling terjangkau adalah ${cheapest.name.id}, ${rupiah(cheapest.price, lang)} per orang, dan bisa dicicil setelah uang muka ${rupiah(cheapest.deposit, lang)}.`
          : `No package fits ${rupiahShort(fresh.budget, lang)} per person yet. The most affordable is ${cheapest.name.en} at ${rupiah(cheapest.price, lang)} per person, payable in instalments after a ${rupiah(cheapest.deposit, lang)} deposit.`,
      };
    }
    return {
      section: "paket",
      text: `${id ? `Dengan ${rupiahShort(fresh.budget, lang)} per orang, paket yang masuk:` : `With ${rupiahShort(fresh.budget, lang)} per person, these fit:`}\n${lines.join("\n")}\n${id ? "Sebutkan paket dan jumlah jemaah untuk rincian biayanya." : "Name a package and the number of pilgrims for the full cost."}`,
    };
  }

  // Jadwal: bisa per paket dan per bulan.
  const from = readFrom(text);
  const fromSurabaya = from === "SUB" && has(text, "berangkat|terbang|depart|departing|leave|leaving|fly|from");
  // Menyebut jumlah jemaah atau kamar beserta bulan berangkat berarti minta hitungan, bukan daftar jadwal.
  const quoteLike = (fresh.pilgrims !== undefined || fresh.room !== undefined) && isReady(brief) && !has(text, scheduleWords);
  if ((has(text, scheduleWords) || fresh.month || fromSurabaya) && !quoteLike && !pricey(text) && !has(text, notSchedule)) {
    // "Ramadhan" tanpa awal atau akhir berarti kedua paket Ramadhan.
    const ramadan = fresh.pack === "ramadhan-awal" && !has(text, "awal|early|puasa pertama");
    const filter = ramadan ? { kind: "ramadhan" as const, month: fresh.month, from } : { pack: fresh.pack, month: fresh.month, from };
    const lines = departureLines(lang, today, filter);
    // Pesan jadwal yang juga menyebut mahram, anak, atau kesehatan dijawab keduanya.
    const note = personalNote(text, lang);
    const lead = note ? `${note}\n` : "";
    const scope = `${ramadan ? (id ? " Umrah Ramadhan" : " for Ramadan umrah") : fresh.pack ? ` ${findPackage(fresh.pack)!.name[lang]}` : ""}${fresh.month ? ` ${id ? "bulan" : "in"} ${monthName(fresh.month, lang)}` : ""}${from ? ` ${id ? "dari" : "from"} ${airports[from]}` : ""}`;
    if (!lines.length) {
      const others = departureLines(lang, today, ramadan ? { kind: "ramadhan" } : { pack: fresh.pack }, 3);
      return {
        section: "jadwal",
        text: `${lead}${id ? `Belum ada keberangkatan${scope}.` : `There is no departure${scope} yet.`}${others.length ? `\n${id ? "Jadwal terdekat:" : "The nearest dates:"}\n${others.join("\n")}` : ""}`,
      };
    }
    return { section: "jadwal", text: `${lead}${id ? `Keberangkatan${scope}:` : `Departures${scope}:`}\n${lines.join("\n")}` };
  }

  // Dua paket ditanya harganya sekaligus: ringkasan keduanya, hitungan menunggu paket yang dipilih.
  const weighed = packsNamed(text);
  if (weighed.length > 1 && pricey(text)) {
    const who = fresh.pilgrims ? (id ? ` untuk ${fresh.pilgrims} jemaah` : ` for ${fresh.pilgrims} pilgrims`) : "";
    return {
      section: "paket",
      text: `${weighed.map((item) => packSummary(item, lang)).join("\n")}\n${id ? `Harga di atas per orang untuk kamar berempat. Sebutkan paket yang dipilih, nanti saya hitungkan totalnya${who}.` : `These prices are per person in a quad room. Tell me which one and I will work out the total${who}.`}`,
    };
  }

  // Jawaban singkat yang menyebut paket sesudah meminta hitungan ("zamrud", "kalau yang reguler?") juga dihitung.
  const before = turns.filter((turn) => turn.role === "user").at(-2)?.text ?? "";
  const picks = Boolean(fresh.pack) && !compares(text) && text.trim().split(/\s+/).length <= 6 && !has(text, `${otherWords}|${scheduleWords}`) && (asksCost(before) || (packsNamed(before).length > 1 && pricey(before)));

  if (asksCost(text) || picks) {
    if (isReady(brief)) {
      const note = brief.pilgrims ? "" : id ? " Hitungan ini untuk satu jemaah; sebutkan jumlahnya kalau lebih." : " This is for one pilgrim; tell me the number if there are more.";
      return { section: "biaya", card: costCard(brief, lang, today, { month: fresh.month, from, plan: asksPlan(text) }), text: `${costIntro(lang)}${note}` };
    }
  }

  return null;
}

/** Pertanyaan balik kalau paketnya belum disebut. Null kalau tidak ada yang perlu ditanyakan. */
export function askMissing(turns: Turn[], lang: Lang): Answer | null {
  const id = lang === "id";
  const text = turns.at(-1)?.text ?? "";
  if (!asksCost(text)) return null;
  const brief = briefFromTurns(turns);
  // Harga layanan tambahan dijawab dari daftar harganya, tidak perlu menanyakan paket.
  if (isReady(brief) || readAddons(text).length) return null;
  const who = brief.pilgrims ? (id ? ` untuk ${brief.pilgrims} jemaah` : ` for ${brief.pilgrims} pilgrims`) : "";
  return {
    section: "paket",
    text: `${id ? `Paket yang mana${who}? Harga per orang untuk kamar berempat:` : `Which package${who}? Prices per person in a quad room:`}\n${priceList(lang).join("\n")}`,
  };
}

/** Jawaban tanpa model bahasa: hasil hitung mesin, pertanyaan balik, atau jawaban kata kunci. */
export function localAnswer(turns: Turn[], lang: Lang, today: string = todayJakarta()): Answer {
  return engineAnswer(turns, lang, today) ?? askMissing(turns, lang) ?? quickReply(turns.at(-1)?.text ?? "", lang, today);
}
