import assert from "node:assert/strict";
import { test } from "node:test";
import { faqs } from "../src/data/content.ts";
import { site } from "../src/data/site.ts";
import { systemPrompt } from "../src/lib/chat/knowledge.ts";
import { amountsIn, readModelReply } from "../src/lib/chat/model.ts";
import { cleanBrief, readBrief, readBudget, readFrom, readMonth, readPilgrims } from "../src/lib/chat/plan.ts";
import { sections } from "../src/lib/chat/quick.ts";
import { localAnswer } from "../src/lib/chat/reply.ts";
import type { Turn } from "../src/lib/chat/reply.ts";
import { quote } from "../src/lib/price.ts";

const today = "2026-12-23";
const user = (...texts: string[]): Turn[] => texts.map((text) => ({ role: "user", text }));
const ask = (...texts: string[]) => localAnswer(user(...texts), "id", today);
const model = (reply: string, extra: Record<string, unknown> = {}) => JSON.stringify({ reply, section: "", brief: {}, code: "", ...extra });

test("kebutuhan dibaca dari kalimat sehari-hari", () => {
  assert.deepEqual(readBrief("umrah reguler untuk 2 orang, kamar berdua"), { pack: "reguler", pilgrims: 2, room: "double" });
  assert.deepEqual(readBrief("zamrud berempat sekeluarga, tambah asuransi"), { pack: "zamrud", pilgrims: 4, addons: ["asuransi"] });
  assert.deepEqual(readBrief("reguler 5 orang tambah tur thaif dan kursi roda"), { pack: "reguler", pilgrims: 5, addons: ["kursiRoda", "thaif"] });
  assert.deepEqual(readBrief("2 people zamrud double room"), { pack: "zamrud", pilgrims: 2, room: "double" });
  assert.deepEqual(readBrief("dana 40jt bulan maret"), { budget: 40_000_000, month: 3 });
  assert.equal(readBrief("umroh akhir ramadhan").pack, "ramadhan-akhir");
  assert.equal(readBrief("haji plus").pack, "haji-khusus");
  assert.equal(readBrief("yang ke istanbul").pack, "turki");
});

test("jumlah jemaah, anggaran, bulan, dan bandara", () => {
  assert.equal(readPilgrims("kami berlima"), 5);
  assert.equal(readPilgrims("saya dan istri"), 2);
  assert.equal(readPilgrims("untuk 12 jemaah"), 12);
  assert.equal(readPilgrims("zamrud for 2 in a double room"), 2);
  assert.equal(readPilgrims("untuk 9 hari"), undefined);
  assert.equal(readPilgrims("4 orang, kamar berdua"), 4);
  assert.equal(readPilgrims("kamar berdua"), undefined);
  assert.equal(readBudget("budget 1,5 miliar"), 1_500_000_000);
  assert.equal(readBudget("dana 45jt"), 45_000_000);
  assert.equal(readBudget("paket 9 hari"), undefined);
  assert.equal(readMonth("bulan maret"), 3);
  assert.equal(readMonth("in November"), 11);
  assert.equal(readFrom("berangkat dari Surabaya"), "SUB");
  assert.equal(readFrom("dari cengkareng"), "CGK");
  assert.equal(readFrom("dari mana saja"), undefined);
});

test("isian dari model dibersihkan sebelum dipakai", () => {
  assert.deepEqual(cleanBrief({ pack: "istana", pilgrims: 99, room: "suite", budget: -1, month: 15, addons: ["jet"] }), {});
  assert.deepEqual(cleanBrief({ pack: "zamrud", room: "double" }), { pack: "zamrud", room: "double" });
  assert.deepEqual(cleanBrief(null), {});
});

test("paket yang jelas dijawab dengan kartu biaya dari mesin hitung", () => {
  const reply = ask("umrah reguler untuk 2 orang, kamar berdua");
  const input = { packageId: "reguler", pilgrims: 2, room: "double" as const, addons: [] };
  assert.equal(reply.section, "biaya");
  assert.deepEqual(reply.card?.action, { type: "cost", input, departureId: "KZ-0130" });
  assert.equal(reply.card?.headline, "Rp74.200.000");
  assert.equal(quote(input).total, 74_200_000);
});

test("obrolan sebelumnya diingat, yang kurang ditanyakan", () => {
  const first = ask("berapa biayanya?");
  assert.equal(first.card, undefined);
  assert.match(first.text, /Paket yang mana/);
  const second = ask("umrah zamrud", "untuk 3 orang berapa?");
  assert.equal(second.card?.headline, "Rp124.500.000");
  const english = localAnswer(user("how much is the zamrud package for 2 in a double room?"), "en", today);
  assert.equal(english.card?.headline, "Rp98,600,000");
});

test("anggaran dijawab dengan paket yang masuk", () => {
  const fits = ask("budget 37 juta per orang dapat paket apa?");
  assert.match(fits.text, /Umrah Plus Thaif/);
  assert.match(fits.text, /Umrah Reguler/);
  assert.doesNotMatch(fits.text, /Zamrud/);
  const none = ask("budget 20 juta per orang");
  assert.match(none.text, /belum ada paket yang masuk/);
  assert.match(none.text, /Rp31\.900\.000/);
});

test("jadwal bisa disaring per bulan, paket, dan bandara; yang masih dibuka didahulukan", () => {
  const nearest = ask("jadwal terdekat?");
  assert.equal(nearest.section, "jadwal");
  assert.doesNotMatch(nearest.text, /penuh|ditutup/);
  assert.match(nearest.text, /KZ-0123/);
  const ramadan = ask("jadwal umrah ramadhan");
  assert.match(ramadan.text, /Umrah Awal Ramadhan/);
  assert.match(ramadan.text, /Umrah Akhir Ramadhan/);
  const surabaya = ask("boleh berangkat dari surabaya?");
  assert.match(surabaya.text, /^Keberangkatan dari Surabaya/);
  assert.doesNotMatch(surabaya.text, /Jakarta \(CGK\)/);
  const march = localAnswer(user("is there a departure from Surabaya in March?"), "en", today);
  assert.match(march.text, /KZ-0324/);
  const empty = ask("jadwal bulan mei");
  assert.match(empty.text, /Belum ada keberangkatan bulan Mei/);
});

test("kode lacak dijawab dengan kartu status, kode tak dikenal tidak dikarang", () => {
  const found = ask("cek pendaftaran kz 2611");
  assert.deepEqual(found.card?.action, { type: "track", code: "KZ-2611" });
  assert.equal(found.section, "lacak");
  assert.ok(found.card?.lines.some((line) => /Rp27\.000\.000 dari Rp74\.200\.000/.test(line)));
  const missing = ask("cek KZ-0000");
  assert.equal(missing.card, undefined);
  assert.match(missing.text, /tidak ditemukan/);
});

test("asisten jujur bahwa ini proyek konsep", () => {
  for (const question of ["apakah travel ini beneran?", "ini perusahaan asli?", "izin PPIU kalian terdaftar?"]) {
    const reply = ask(question);
    assert.match(reply.text, /proyek konsep/, question);
    assert.match(reply.text, new RegExp(site.studio.name), question);
  }
  assert.match(localAnswer(user("is this a real company?"), "en", today).text, /concept project/);
});

test("hukum ibadah tidak dijawab asisten, diarahkan ke pembimbing", () => {
  for (const question of ["boleh tawaf tanpa wudhu?", "apakah sah umrah kalau sedang haid?", "hukum memakai parfum saat ihram apa?", "wajib potong rambut semua?"]) {
    const reply = ask(question);
    assert.match(reply.text, /pembimbing/, question);
    assert.equal(reply.section, "manasik", question);
  }
  assert.match(localAnswer(user("can I do tawaf without wudu?"), "en", today).text, /worship guide/);
  // Pertanyaan praktis yang memakai kata "boleh" tetap dijawab.
  assert.equal(ask("bisa dicicil?").section, "biaya");
  assert.equal(ask("anak kecil boleh ikut umrah?").text, faqs.find((item) => item.id === "anak")!.a.id);
  assert.equal(ask("perempuan boleh berangkat tanpa mahram?").text, faqs.find((item) => item.id === "mahram")!.a.id);
});

test("pertanyaan umum dijawab dari data halaman", () => {
  assert.match(ask("orang tua saya pakai kursi roda").text, /kursi roda/);
  assert.equal(ask("orang tua saya pakai kursi roda").card, undefined);
  assert.match(ask("haji khusus masa tunggunya berapa lama?").text, /5 sampai 7 tahun/);
  assert.match(ask("harga kereta cepat berapa?").text, /Rp1\.250\.000/);
  assert.match(ask("kalau batal berangkat gimana?").text, /Pembatalan/);
  assert.match(ask("hotelnya jauh nggak dari masjid?").text, /150 m/);
  assert.match(ask("halo").text, /Safa/);
});

test("nominal rupiah dikenali dalam berbagai cara tulis", () => {
  assert.deepEqual(amountsIn("Rp31,9 juta dan 228 juta, Rp74.200.000, Rp7.5 million, 9 hari, 450 m"), [31_900_000, 228_000_000, 74_200_000, 7_500_000]);
  assert.deepEqual(amountsIn("tidak ada angka uang di sini, hanya 12 hari"), []);
});

test("jawaban model diperiksa: harga karangan dan putusan hukum ditolak", () => {
  assert.equal(readModelReply("bukan json", user("halo"), "id", today), null);
  assert.equal(readModelReply(model("Harganya Rp19.500.000 saja."), user("ada promo?"), "id", today), null);
  assert.equal(readModelReply(model("Tawaf tanpa wudhu hukumnya tidak sah."), user("halo"), "id", today), null);
  assert.deepEqual(readModelReply(model("Kantor kami buka Senin sampai Sabtu.", { section: "daftar" }), user("jam buka?"), "id", today), { text: "Kantor kami buka Senin sampai Sabtu.", section: "daftar" });
  // Bagian yang tidak dikenal dibuang, gaya tulis dirapikan.
  assert.deepEqual(readModelReply(model("**Halo**, ada yang bisa dibantu?", { section: "promo" }), user("hai"), "id", today), { text: "Halo, ada yang bisa dibantu?" });
});

test("jawaban model: kartu selalu dari mesin, janji kartu kosong diganti pertanyaan balik", () => {
  const withCard = readModelReply(model("Umrah Reguler mulai Rp31.900.000 per orang."), user("reguler berapa?"), "id", today);
  assert.equal(withCard?.card?.headline, "Rp31.900.000");
  assert.equal(withCard?.section, "biaya");
  // "2 orang" bukan isi kamar: tebakan kamar dari model hanya dipakai kalau pengunjung menyebut kamar.
  const guessed = readModelReply(model("Berikut harga Umrah Zamrud dengan kamar berdua:", { brief: { pack: "zamrud", room: "double" } }), user("paket yang hotelnya nempel masjid buat 2 orang berapa?"), "id", today);
  assert.equal(guessed?.card?.headline, "Rp83.000.000");
  assert.doesNotMatch(guessed?.text ?? "", /berdua/);
  const roomed = readModelReply(model("Ini rinciannya.", { brief: { pack: "zamrud", room: "double" } }), user("paket yang hotelnya nempel masjid, kamar untuk dua orang saja, berapa?"), "id", today);
  assert.equal(roomed?.card?.headline, "Rp98.600.000");
  const promised = readModelReply(model("Berikut kartu biaya untuk Anda."), user("berapa biayanya?"), "id", today);
  assert.equal(promised?.card, undefined);
  assert.match(promised?.text ?? "", /Paket yang mana/);
  // Jawaban mesin tanpa kartu (kode tidak dikenal) dipakai apa adanya.
  assert.match(readModelReply(model("Pendaftaran Anda sudah lunas."), user("cek KZ-0000"), "id", today)?.text ?? "", /tidak ditemukan/);
});

test("membandingkan paket tidak memunculkan kartu biaya", () => {
  const thaif = ask("assalamualaikum, saya baru pertama kali mau umrah. bedanya plus thaif sama reguler apa ya?");
  assert.equal(thaif.card, undefined);
  assert.match(thaif.text, /Umrah Reguler/);
  assert.match(thaif.text, /Umrah Plus Thaif/);
  const both = ask("reguler atau zamrud untuk 2 orang, berapa?");
  assert.equal(both.card, undefined);
  assert.match(both.text, /Rp31\.900\.000[\s\S]*Rp41\.500\.000[\s\S]*untuk 2 jemaah/);
  // Sesudah itu cukup menyebut paketnya.
  const picked = localAnswer(user("reguler atau zamrud untuk 2 orang, berapa?", "zamrud"), "id", today);
  assert.equal(picked.card?.headline, "Rp83.000.000");
  assert.equal(localAnswer(user("untuk 3 orang berapa?", "yang reguler aja"), "id", today).card?.headline, "Rp95.700.000");
  assert.equal(localAnswer(user("reguler untuk 2 orang berapa?", "kalau zamrud?"), "id", today).card?.headline, "Rp83.000.000");
  // Menyebut paket tanpa pernah meminta hitungan hanya menampilkan ringkasannya.
  assert.equal(localAnswer(user("halo", "zamrud"), "id", today).card, undefined);
  assert.equal(localAnswer(user("reguler untuk 2 orang berapa?", "zamrud hotelnya di mana?"), "id", today).card, undefined);
  assert.equal(ask("mending zamrud atau yang lain ya untuk 2 orang?").card, undefined);
  // Paket yang ditimbang tidak terbawa ke pertanyaan berikutnya.
  const next = localAnswer(user("bedanya plus thaif sama reguler apa ya?", "untuk 2 orang berapa?"), "id", today);
  assert.equal(next.card, undefined);
  assert.match(next.text, /Paket yang mana/);
  // Thaif sebagai layanan tambahan tetap terbaca.
  assert.equal(ask("reguler 2 orang tambah tur thaif berapa?").card?.headline, "Rp65.700.000");
  assert.equal(ask("umrah plus thaif untuk 2 orang berapa?").card?.headline, "Rp73.000.000");
  // Menanyakan tur Thaif sebagai tambahan bukan memilih paket Plus Thaif.
  const extras = ask("kalau naik kereta cepat ke madinah nambah berapa? terus ada tur ke thaif nggak?");
  assert.equal(extras.card, undefined);
  assert.match(extras.text, /Rp1\.250\.000[\s\S]*Rp950\.000/);
  assert.equal(readModelReply(model("Kereta cepat Haramain Rp1.250.000 per orang, tur sehari ke Thaif Rp950.000 per orang."), user("kalau naik kereta cepat ke madinah nambah berapa? terus ada tur ke thaif nggak?"), "id", today)?.card, undefined);
  // Model yang ikut menulis id paket dirapikan, dan tidak dipasangi kartu.
  const viaModel = readModelReply(model("Umrah Plus Thaif (id thaif) 12 hari, Umrah Reguler [reguler] 9 hari."), user("bedanya plus thaif sama reguler apa ya?"), "id", today);
  assert.equal(viaModel?.text, "Umrah Plus Thaif 12 hari, Umrah Reguler 9 hari.");
  assert.equal(viaModel?.card, undefined);
  // Pengantar yang mengumumkan rincian tanpa isinya diganti jawaban mesin.
  const empty = readModelReply(model("Berikut rincian biaya untuk paket Reguler, kamar berdua per orang."), user("mending reguler ya, biayanya gimana?"), "id", today);
  assert.match(empty?.text ?? "", /Rp31\.900\.000/);
});

test("syarat dan batas waktu tidak dijawab dengan daftar jadwal", () => {
  const docs = localAnswer(user("What documents do I need, and how long before departure should I register?"), "en", today);
  assert.equal(docs.section, "persiapan");
  assert.match(docs.text, /passport/i);
  assert.match(docs.text, /30 days before departure/);
  assert.match(ask("paling lambat daftar kapan?").text, /30 hari sebelum berangkat/);
  // Pertanyaan jadwal biasa tetap dijawab dengan jadwal.
  assert.equal(ask("kapan keberangkatan bulan maret?").section, "jadwal");
  assert.match(ask("kapan keberangkatan bulan maret?").text, /Mar 2027/);
});

test("cicilan ditulis mesin di kartu, pengantar model yang salah kamar diganti", () => {
  const plan = ask("bisa dicicil berapa kali? kalau zamrud berdua cicilannya berapa per bulan?");
  assert.equal(plan.card?.headline, "Rp83.000.000");
  assert.ok(plan.card?.lines.includes("Dicicil 2 bulan: Rp34.000.000 per bulan, lunas paling lambat 25 Feb 2027"));
  // Tanpa pertanyaan cicilan, kartunya tetap ringkas.
  assert.ok(!ask("zamrud untuk 2 orang berapa?").card?.lines.some((line) => /cicil/i.test(line)));
  assert.ok(ask("reguler 2 orang berangkat januari, bisa dicicil?").card?.lines.some((line) => /dilunasi sekaligus/.test(line)));
  assert.ok(ask("haji khusus untuk 2 orang, cicilannya gimana?").card?.lines.some((line) => /nomor porsi/.test(line)));
  const english = localAnswer(user("how much is zamrud for 2 people, and what is the monthly instalment?"), "en", today);
  assert.ok(english.card?.lines.includes("Over 2 months: Rp34,000,000 a month, settled by Feb 25, 2027"));

  const viaModel = readModelReply(model("Untuk kamar berdua, cicilan per bulan akan ditentukan oleh sistem."), user("kalau zamrud berdua cicilannya berapa per bulan?"), "id", today);
  assert.equal(viaModel?.card?.headline, "Rp83.000.000");
  assert.doesNotMatch(viaModel?.text ?? "", /kamar berdua/);
  assert.ok(viaModel?.card?.lines.some((line) => /Dicicil 2 bulan/.test(line)));
  // Pengantar yang cocok dengan kartu dibiarkan.
  assert.match(readModelReply(model("Berikut rincian Umrah Zamrud untuk kamar berdua."), user("zamrud 2 orang kamar berdua berapa?"), "id", today)?.text ?? "", /kamar berdua/);
});

test("kesehatan jemaah: tanpa jaminan aman, diarahkan ke dokter", () => {
  for (const text of ["ibu saya 71 tahun pakai kursi roda, aman nggak", "saya hamil 5 bulan, aman ikut umrah?", "ayah saya punya penyakit jantung, bisa ikut?"]) {
    const reply = ask(text);
    assert.equal(reply.section, "tanya", text);
    assert.match(reply.text, /dokter/, text);
    assert.doesNotMatch(reply.text, /izin|Pasti/, text);
  }
  assert.match(ask("ibu saya 71 tahun pakai kursi roda, aman nggak").text, /Rp1\.500\.000/);
  assert.match(localAnswer(user("my father is 78 and uses a wheelchair, is it safe?"), "en", today).text, /doctor/);
  assert.match(ask("anak saya sakit asma boleh ikut?").text, /dokter/);
  assert.doesNotMatch(ask("anak saya sakit asma boleh ikut?").text, /^Boleh/);
  assert.match(ask("anak umur 5 tahun boleh ikut?").text, /^Boleh/);
  // Jadwal yang juga menyebut keadaan jemaah dijawab keduanya.
  const alone = localAnswer(user("I am travelling alone as a woman from Surabaya, when does it leave?"), "en", today);
  assert.equal(alone.section, "jadwal");
  assert.match(alone.text, /Saudi regulations/);
  assert.match(alone.text, /Surabaya \(SUB\)/);
  assert.doesNotMatch(ask("jadwal dari surabaya kapan saja?").text, /Arab Saudi|dokter/);
  // Pertanyaan izin tetap dijawab dengan Lima Pasti.
  assert.equal(ask("travel ini aman dan terdaftar nggak?").section, "legal");
  // Model tidak boleh menjamin keselamatan.
  assert.equal(readModelReply(model("Ibu Anda dapat ikut umrah dengan aman."), user("ibu saya 71 tahun, aman nggak?"), "id", today), null);
  assert.equal(readModelReply(model("Your father can travel safely with us."), user("my father is 78, is it safe?"), "en", today), null);
  assert.ok(readModelReply(model("Kami menyiapkan pendamping untuk tiap 15 jemaah. Mohon konsultasikan dengan dokter Anda."), user("ibu saya 71 tahun, aman nggak?"), "id", today));
});

test("hitungan yang menyebut bulan atau bandara memakai jadwal yang diminta", () => {
  const ask = (text: string, lang: "id" | "en" = "id") => localAnswer([{ role: "user", text }], lang, today);
  const march = ask("umrah zamrud untuk 2 orang kamar berdua, berangkat Maret");
  assert.equal(march.card?.headline, "Rp98.600.000");
  assert.match(march.card?.lines.join("\n") ?? "", /Berangkat: 27 Mar 2027 dari Jakarta \(CGK\)/);
  assert.equal(march.card?.action.type === "cost" ? march.card.action.departureId : "", "KZ-0327");
  // Bulan tanpa jadwal: kartunya tetap ada, dengan keterangan dan jadwal terdekat.
  const february = ask("umrah zamrud untuk 2 orang kamar berdua, berangkat Februari").card?.lines.join("\n") ?? "";
  assert.match(february, /Belum ada jadwal paket ini bulan Februari/);
  assert.match(february, /Berangkat terdekat: 27 Mar 2027/);
  assert.match(ask("umrah reguler 3 orang berangkat dari Surabaya").card?.lines.join("\n") ?? "", /dari Surabaya \(SUB\)/);
  assert.match(ask("regular umrah for 2 in a double room leaving in March", "en").card?.lines.join("\n") ?? "", /Departure: Mar 20, 2027 from Jakarta/);
  // Kata "jadwal" tetap berarti daftar jadwal.
  assert.equal(ask("jadwal umrah reguler untuk 2 orang").card, undefined);
});

test("petunjuk untuk model ringkas dan memuat fakta kunci", () => {
  for (const lang of ["id", "en"] as const) {
    const prompt = systemPrompt(lang, today);
    assert.ok(prompt.length < 12_000, `${lang}: ${prompt.length} karakter`);
    assert.match(prompt, /KZ-0327/);
    assert.match(prompt, /31\.900\.000|31,900,000/);
    assert.match(prompt, new RegExp(site.assistant));
  }
  for (const section of sections) assert.match(systemPrompt("id", today), new RegExp(section));
});
