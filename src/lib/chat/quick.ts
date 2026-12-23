import { faqs, manasik, pasti } from "../../data/content.ts";
import { addons, findPackage, packages } from "../../data/packages.ts";
import { fullAddress, site } from "../../data/site.ts";
import { bookingCodes } from "../../data/tracker.ts";
import { meters, rupiah } from "../format.ts";
import type { Lang } from "../types.ts";
import { addonLines, departureLines, has, packsNamed, priceList, readAddons, readFrom, readPack } from "./plan.ts";

export const sections = ["paket", "jadwal", "biaya", "manasik", "persiapan", "lacak", "legal", "tanya", "daftar"] as const;
export type Section = (typeof sections)[number];
export type Reply = { text: string; section?: Section };

const faq = (id: string, lang: Lang) => faqs.find((item) => item.id === id)!.a[lang];

const conceptNote = (lang: Lang): Reply => ({
  text:
    lang === "id"
      ? `${site.name} adalah proyek konsep buatan ${site.studio.name}, bukan biro perjalanan sungguhan. Paket, harga, jadwal, dan nomor izinnya adalah data contoh, jadi tidak ada pendaftaran atau pembayaran yang diproses. Fiturnya nyata dan bisa dicoba: kalkulator biaya, lacak pendaftaran, dan obrolan ini.`
      : `${site.name} is a concept project by ${site.studio.name}, not a real travel operator. The packages, prices, schedule and licence numbers are sample data, so no registration or payment is processed. The features are real and you can try them: the cost calculator, registration tracking and this chat.`,
});

/** Pertanyaan apakah travel ini nyata selalu dijawab apa adanya. Null kalau pesannya bukan soal itu. */
export function conceptReply(raw: string, lang: Lang): Reply | null {
  const text = raw.toLowerCase();
  const asked =
    has(text, "beneran|sungguhan|fiktif|bohongan|palsu|abal-abal|penipuan|scam|real company|fake|proyek konsep|concept project|data contoh|sample data|adfa|siapa yang (buat|bikin|membuat)|who (made|built)") ||
    /(perusahaan|travel|biro|pt|situs|web|website|izin|ppiu|pihk)\s+(ini\s+|kalian\s+|anda\s+)?(asli|nyata|resmi|demo|terdaftar)|(is|are) (this|it|you)( a| an)? (real|legit|actual|licensed)|(cuma|hanya|just a) demo|apakah (ini )?(resmi|asli|nyata)/i.test(text);
  return asked ? conceptNote(lang) : null;
}

const ritual = "ihram|tawaf|thawaf|sa'?i|tahallul|haid|menstruasi|nifas|wudhu|wudu|salat|shalat|sholat|puasa|niat|miqat|badal|jamrah|wukuf|talbiyah|parfum|wewangian|mencukur|potong (rambut|kuku)";
const worship = `${ritual}|umrah|umroh|haji|ibadah`;
const ruling = "hukum|haram|halal|sah|batal|membatalkan|bid'?ah|makruh|fatwa|dalil|mazhab|madzhab|dosa|dam|fidyah|kafarat|bolehkah|apakah boleh|permissible|is it allowed|invalid|invalidate|sinful|ruling";
// "Boleh" saja terlalu umum (boleh dicicil, boleh bawa anak), jadi baru dihitung kalau menyangkut ritualnya langsung.
const permission = "boleh|wajib|can i|may i|is it ok|is it okay|allowed";

/** Pertanyaan hukum ibadah tidak dijawab asisten; diarahkan ke pembimbing. Null kalau pesannya bukan soal itu. */
export function rulingReply(raw: string, lang: Lang): Reply | null {
  const text = raw.toLowerCase();
  if (!(has(text, ruling) && has(text, worship)) && !(has(text, permission) && has(text, ritual))) return null;
  // Soal mahram dijawab dari sisi aturan visa di tanya jawab.
  if (has(text, "mahram")) return null;
  return {
    text:
      lang === "id"
        ? "Soal hukum ibadah bukan wewenang saya untuk menjawab. Pertanyaan seperti ini sebaiknya disampaikan langsung ke pembimbing ibadah saat manasik atau konsultasi, supaya jawabannya sesuai keadaan Anda. Urutan umrah secara umum bisa dilihat di bagian Manasik."
        : "Questions on religious rulings are not mine to answer. Please put them to our worship guide at manasik or during a consultation, so the answer fits your situation. The general sequence of umrah is under Manasik.",
    section: "manasik",
  };
}

/** Harga layanan tambahan yang ditanyakan. Null kalau pesannya bukan soal layanan tambahan. */
export function addonReply(raw: string, lang: Lang): Reply | null {
  const id = lang === "id";
  const text = raw.toLowerCase();
  const asked = readAddons(text);
  if (has(text, "thaif|taif") && !asked.includes("thaif") && has(text, "tur|tour|tambah|add")) asked.push("thaif");
  if (!asked.length && !has(text, "layanan tambahan|tambahan apa|add-?ons?|extras")) return null;
  return {
    text: `${id ? "Harga layanan tambahan, di luar harga paket:" : "Prices for extras, on top of the package:"}\n${addonLines(lang, asked).join("\n")}\n${id ? "Semuanya bisa dipilih di kalkulator biaya." : "You can add any of them in the cost calculator."}`,
    section: "biaya",
  };
}

export const packSummary = (id: string, lang: Lang): string => {
  const pack = findPackage(id)!;
  const ind = lang === "id";
  const nights = `${pack.nights.makkah} ${ind ? "malam Makkah" : "nights in Makkah"}, ${pack.nights.madinah} ${ind ? "malam Madinah" : "nights in Madinah"}${pack.nights.other ? `, ${pack.nights.other.nights} ${ind ? "malam" : "nights in"} ${pack.nights.other.place[lang]}` : ""}`;
  return `${pack.name[lang]}: ${pack.tagline[lang]}\n${pack.days} ${ind ? "hari" : "days"} (${nights}) · ${ind ? `hotel bintang ${pack.stars}, ${meters(pack.makkahMeters, lang)} dari pelataran` : `${pack.stars}-star hotel, ${meters(pack.makkahMeters, lang)} from the courtyard`} · ${ind ? "mulai" : "from"} ${rupiah(pack.price, lang)}`;
};

const chairWords = "lansia|lanjut usia|orang ?tua|sepuh|kursi roda|wheelchair|elderly|difabel|disabilitas|disabilit\\w*|[6-9]\\d (tahun|thn|th)|[6-9]\\d years? old";
const illWords = "sakit|penyakit|hamil|kehamilan|pregnan\\w*|jantung|diabetes|asma|stroke|illness|sick|heart (condition|disease)";
/** Pertanyaan seputar kesehatan jemaah: lansia, kursi roda, hamil, atau penyakit. */
const healthWords = `${chairWords}|${illWords}`;

const womenWords = "perempuan|wanita|muslimah|ibu-ibu|woman|women|female|lady|ladies";
const aloneWords = "sendiri|sendirian|seorang diri|alone|solo|by (my|her)self|on (my|her) own";

/**
 * Keadaan jemaah yang ikut disebut dalam pesan: berangkat tanpa mahram, membawa anak, atau soal kesehatan.
 * Dipakai juga untuk melengkapi jawaban jadwal. String kosong kalau tidak ada.
 */
export function personalNote(text: string, lang: Lang): string {
  const id = lang === "id";
  if (has(text, "mahram|mahrom|muhrim") || (has(text, womenWords) && has(text, aloneWords))) return faq("mahram", lang);
  // Anak yang sedang sakit dijawab sebagai soal kesehatan, bukan sekadar "boleh ikut".
  if (has(text, "anak|anak-anak|bayi|balita|child|children|kids?|infants?|baby|babies") && !has(text, illWords)) return faq("anak", lang);
  if (has(text, healthWords)) {
    const doctor = id ? "Layak tidaknya berangkat sebaiknya dikonsultasikan dengan dokter Anda." : "Whether it is right to travel is best checked with your doctor.";
    const chair = has(text, chairWords) ? (id ? ` Layanan kursi roda dan pendorong ${rupiah(addons.kursiRoda.price, lang)} per orang.` : ` The wheelchair and attendant service is ${rupiah(addons.kursiRoda.price, lang)} per person.`) : "";
    return `${faq("lansia", lang)} ${doctor}${chair}`;
  }
  return "";
}

/** Jawaban kata kunci dari data di berkas, dipakai saat model bahasa tidak tersedia. */
export function quickReply(raw: string, lang: Lang, today: string): Reply {
  const id = lang === "id";
  const text = raw.toLowerCase();
  const pack = readPack(text);

  const concept = conceptReply(raw, lang);
  if (concept) return concept;
  const fiqh = rulingReply(raw, lang);
  if (fiqh) return fiqh;

  // Kesehatan didahulukan dari izin, supaya "aman nggak untuk ibu saya" tidak dijawab dengan nomor izin.
  const personal = personalNote(raw, lang);
  if (personal) return { text: personal, section: "tanya" };

  if (has(text, "izin|legal|ppiu|pihk|kemenag|resmi|terdaftar|licen[cs]e|licensed|5 pasti|lima pasti|aman|terpercaya|trusted|safe")) {
    return {
      text: `${id ? "Lima hal yang perlu dipastikan sebelum memilih travel umrah:" : "Five things to confirm before choosing an umrah operator:"}\n${pasti.map((item, index) => `${index + 1}. ${item.title[lang]}`).join("\n")}\n${id ? `Nomor izin di situs ini masih contoh (${site.licence.ppiu.id}), karena ${site.name} adalah proyek konsep.` : `The licence numbers on this site are samples (${site.licence.ppiu.en}), because ${site.name} is a concept project.`}`,
      section: "legal",
    };
  }

  if (has(text, "batal|pembatalan|refund|cancel|cancellation|reschedule|pindah jadwal|uang kembali")) return { text: faq("batal", lang), section: "tanya" };

  if (has(text, "cicil|dicicil|mencicil|nyicil|cicilan|angsur|diangsur|angsuran|dp|uang muka|bayar|membayar|pembayaran|pelunasan|tabungan|menabung|nabung|installments?|instalments?|deposit|payment|pay")) {
    return {
      text: `${faq("bayar", lang)} ${id ? `Uang muka umrah mulai ${rupiah(packages[0]!.deposit, lang)} per orang.` : `The umrah deposit starts at ${rupiah(packages[0]!.deposit, lang)} per person.`}`,
      section: "biaya",
    };
  }

  // Batas waktu mendaftar dan melunasi, sama dengan aturan jadwal di halaman.
  const closing = has(text, "paling lambat|batas (akhir|waktu|pendaftaran)|deadline|ditutup|closes?|sebelum (berangkat|keberangkatan)|before (departure|leaving|we leave|i leave|the trip)|in advance")
    ? id
      ? "Pendaftaran ditutup 30 hari sebelum berangkat karena proses visa, dan sisa biaya dilunasi paling lambat pada batas yang sama."
      : "Registration closes 30 days before departure because of visa processing, and the balance is due by the same date."
    : "";

  if (has(text, "dokumen|syarat|persyaratan|paspor|passport|vaksin|vaccin\\w*|meningitis|documents?|requirements?|bawa apa|perlengkapan|packing|koper")) {
    return { text: `${faq("dokumen", lang)}${closing ? ` ${closing}` : ""}`, section: "persiapan" };
  }

  if (closing) return { text: closing, section: "jadwal" };

  const extras = addonReply(raw, lang);
  if (extras) return extras;

  if (has(text, "lacak|status|cek pendaftaran|kode|pantau|tracking|track|visa saya|my visa|progress")) {
    return {
      text: id
        ? `Setiap pendaftaran punya kode lacak. Tulis kodenya di sini atau buka bagian Lacak. Kode contoh yang bisa dicoba: ${bookingCodes.join(", ")}.`
        : `Every registration has a tracking code. Type it here or open Tracking. Sample codes you can try: ${bookingCodes.join(", ")}.`,
      section: "lacak",
    };
  }

  if (has(text, "manasik|urutan|tata cara|rukun|tawaf|thawaf|sa'?i|ihram|tahallul|miqat|how to perform|steps of umrah")) {
    return {
      text: `${id ? "Urutan umrah secara umum:" : "The general sequence of umrah:"}\n${manasik.map((step, index) => `${index + 1}. ${step.name[lang]}: ${step.short[lang]}`).join("\n")}\n${id ? "Manasik diadakan tiga kali sebelum berangkat, dan ada simulasi tawaf serta sa'i di bagian Manasik." : "Manasik is held three times before departure, and there is a tawaf and sa'i walkthrough under Manasik."}`,
      section: "manasik",
    };
  }

  if (has(text, "jadwal|kapan|tanggal|keberangkatan|berangkat|schedule|when|dates?|departures?|kursi|seats?")) {
    const lines = departureLines(lang, today, { pack, from: readFrom(text) });
    return {
      text: lines.length ? `${id ? "Keberangkatan terdekat:" : "Upcoming departures:"}\n${lines.join("\n")}` : id ? "Jadwal berikutnya belum dibuka. Tinggalkan kontak di formulir pendaftaran, kami kabari saat jadwalnya terbit." : "The next schedule is not open yet. Leave your details in the registration form and we will let you know.",
      section: "jadwal",
    };
  }

  // Dua paket disebut sekaligus: tampilkan ringkasan keduanya supaya mudah ditimbang.
  const weighed = packsNamed(text);
  if (weighed.length > 1 && !has(text, "masa tunggu|antre|antrean|antri|porsi|waiting|queue")) return { text: weighed.map((item) => packSummary(item, lang)).join("\n"), section: "paket" };

  if (has(text, "masa tunggu|antre|antrean|antri|porsi|waiting|queue|berapa (lama|tahun)") || (pack === "haji-khusus" && !has(text, "biaya|harga|price|cost"))) {
    return { text: `${faq("haji", lang)}\n${packSummary("haji-khusus", lang)}`, section: "paket" };
  }

  if (has(text, "termasuk|include[sd]?|fasilitas|dapat apa|facilities|what do i get")) {
    return { text: faq("termasuk", lang), section: "paket" };
  }

  if (has(text, "hotel|penginapan|jarak|dekat|bintang|stars?|distance|how far")) {
    return {
      text: `${id ? "Jarak hotel ke pelataran Masjidil Haram:" : "Hotel distance to the Grand Mosque courtyard:"}\n${packages.map((item) => `• ${item.name[lang]}: ${id ? `bintang ${item.stars}` : `${item.stars}-star`}, ${meters(item.makkahMeters, lang)}`).join("\n")}`,
      section: "paket",
    };
  }

  if (has(text, "pesawat|maskapai|penerbangan|terbang|transit|langsung|flight|airline|direct")) {
    return {
      text: id
        ? "Paket umrah memakai penerbangan langsung Jakarta ke Jeddah, sekitar 9 jam 40 menit, dan pulang ke Jakarta. Beberapa jadwal berangkat dari Surabaya. Nomor penerbangan tertulis di kontrak."
        : "Umrah packages use a direct flight from Jakarta to Jeddah, about 9 hours 40 minutes, and return to Jakarta. Some departures leave from Surabaya. Flight numbers are written in the contract.",
      section: "jadwal",
    };
  }

  if (has(text, "luar kota|luar jakarta|surabaya|bandung|medan|makassar|daerah|online|daring|other city|outside jakarta")) return { text: faq("kota", lang), section: "tanya" };

  if (has(text, "alamat|kantor|lokasi|address|office|where are you|jam buka|jam kerja|jam operasional|hours|telepon|telp|phone|email|whatsapp|wa|kontak|contact|hubungi")) {
    return {
      text: id ? `Kantor: ${fullAddress}. ${site.hours.id}. Telepon ${site.phoneLabel}, email ${site.email}.` : `Office: ${fullAddress}. ${site.hours.en}. Phone ${site.phoneLabel}, email ${site.email}.`,
      section: "daftar",
    };
  }

  if (has(text, "daftar|mendaftar|booking|pesan|register|sign up|ikut")) {
    return {
      text: id
        ? "Pilih paket dan jadwal, lalu isi formulir di bagian Daftar. Pesannya terkirim lewat WhatsApp lengkap dengan rincian biaya, dan tim kami menghubungi Anda untuk konsultasi."
        : "Pick a package and a date, then fill in the form under Register. It is sent over WhatsApp with the cost breakdown, and our team contacts you for a consultation.",
      section: "daftar",
    };
  }

  if (pack) return { text: packSummary(pack, lang), section: "paket" };

  if (has(text, "harga|biaya|tarif|berapa|price|cost|how much|paket|packages?|pilihan|umrah|umroh")) {
    return {
      text: `${id ? "Harga per orang untuk kamar berempat:" : "Prices per person in a quad room:"}\n${priceList(lang).join("\n")}\n${id ? "Sebutkan paket dan jumlah jemaah, nanti saya hitungkan totalnya." : "Tell me the package and number of pilgrims and I will work out the total."}`,
      section: "paket",
    };
  }

  if (has(text, "assalamu'?alaikum|salam|halo|hai|hi|hello|pagi|siang|sore|malam|permisi|hey")) {
    return {
      text: id
        ? `${has(text, "assalamu'?alaikum|salam") ? "Waalaikumsalam. " : "Halo. "}Saya ${site.assistant}. Saya bisa menghitung biaya paket, menampilkan jadwal berangkat, mengecek pendaftaran dari kode lacak, atau menjawab soal dokumen dan pembayaran.`
        : `${has(text, "assalamu'?alaikum|salam") ? "Wa alaikum salam. " : "Hello. "}I am ${site.assistant}. I can work out package costs, show departure dates, check a registration from its tracking code, or answer questions on documents and payments.`,
    };
  }

  if (has(text, "terima kasih|makasih|thanks|thank you|thx|oke|ok|siap|jazakallah|syukran|alhamdulillah")) {
    return { text: id ? "Sama-sama. Kalau ada yang ingin dihitung atau ditanyakan lagi, tulis saja." : "You are welcome. If there is anything else to work out or ask, just type it." };
  }

  return {
    text: id
      ? `Saya belum menangkap maksudnya. Coba salah satu ini: "umrah reguler untuk 2 orang", "budget 35 juta dapat paket apa?", "jadwal bulan Maret", "cek ${bookingCodes[0]}", atau tanyakan soal dokumen dan cicilan.`
      : `I did not quite catch that. Try one of these: "regular umrah for 2 people", "what fits a 35 million budget?", "departures in March", "check ${bookingCodes[0]}", or ask about documents and instalments.`,
  };
}
