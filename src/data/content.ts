import type { Text } from "../lib/types.ts";
import { site } from "./site.ts";

/** Angka ringkas di bawah adegan pembuka. Semuanya data contoh. */
export const stats: { value: number; suffix?: string; label: Text }[] = [
  { value: 2026 - site.since, label: { id: "tahun memberangkatkan jemaah", en: "years of sending pilgrims" } },
  { value: 12400, suffix: "+", label: { id: "jemaah umrah dan haji", en: "umrah and hajj pilgrims" } },
  { value: 150, suffix: " m", label: { id: "jarak hotel terdekat ke pelataran", en: "from our closest hotel to the courtyard" } },
  { value: 1, suffix: " : 15", label: { id: "pendamping untuk tiap 15 jemaah", en: "team member for every 15 pilgrims" } },
];

/** Lima Pasti Umrah: lima hal yang dianjurkan pemerintah untuk diperiksa sebelum memilih travel. */
export const pasti: { title: Text; body: Text; proof: Text }[] = [
  {
    title: { id: "Pasti travelnya", en: "A licensed operator" },
    body: { id: "Penyelenggara umrah wajib punya izin PPIU, dan penyelenggara haji khusus wajib punya izin PIHK.", en: "An umrah operator must hold a PPIU licence, and a special-hajj operator a PIHK licence." },
    proof: { id: `${site.licence.ppiu.id} · ${site.licence.pihk.id}`, en: `${site.licence.ppiu.en} · ${site.licence.pihk.en}` },
  },
  {
    title: { id: "Pasti jadwalnya", en: "A confirmed schedule" },
    body: { id: "Tanggal berangkat dan pulang tertulis di kontrak, lengkap dengan nomor penerbangan.", en: "Departure and return dates are written in the contract, with the flight numbers." },
    proof: { id: "Tanggal dan kode rombongan tampil di halaman jadwal", en: "Dates and group codes are shown in the schedule" },
  },
  {
    title: { id: "Pasti terbangnya", en: "A confirmed flight" },
    body: { id: "Tiket pulang pergi sudah dipesan atas nama jemaah, bukan sekadar janji kursi.", en: "Return tickets are booked in the pilgrim's name, not just promised." },
    proof: { id: "Kode pemesanan tiket dikirim setelah pelunasan", en: "The booking reference is sent after final payment" },
  },
  {
    title: { id: "Pasti hotelnya", en: "A confirmed hotel" },
    body: { id: "Nama hotel, kelas bintang, dan jaraknya ke masjid disebut sejak awal.", en: "The hotel name, star rating and distance to the mosque are stated up front." },
    proof: { id: "Jarak hotel tertulis di tiap paket", en: "Hotel distance is listed on every package" },
  },
  {
    title: { id: "Pasti visanya", en: "A confirmed visa" },
    body: { id: "Visa terbit sebelum berangkat, dan statusnya bisa dipantau jemaah.", en: "The visa is issued before departure, and you can follow its status." },
    proof: { id: "Status visa tampil di halaman lacak pendaftaran", en: "Visa status appears in registration tracking" },
  },
];

export const faqs: { id: string; q: Text; a: Text }[] = [
  {
    id: "termasuk",
    q: { id: "Harga paket sudah termasuk apa saja?", en: "What does the package price include?" },
    a: {
      id: "Tiket pesawat pulang pergi, visa, hotel, makan tiga kali sehari, bus, pembimbing ibadah, manasik, asuransi perjalanan, dan perlengkapan. Yang belum termasuk: pembuatan paspor, vaksin, kelebihan bagasi, dan keperluan pribadi.",
      en: "Return flights, the visa, hotels, three meals a day, coach transport, a worship guide, manasik, travel insurance and the kit. Not included: passport fees, vaccinations, excess baggage and personal spending.",
    },
  },
  {
    id: "bayar",
    q: { id: "Bisa dicicil?", en: "Can I pay in instalments?" },
    a: {
      id: "Bisa. Setelah uang muka, sisa biaya boleh dicicil tanpa bunga sampai batas pelunasan, yaitu 30 hari sebelum berangkat. Kalkulator biaya menghitung cicilan per bulannya.",
      en: "Yes. After the deposit, the balance can be paid in interest-free instalments until the final payment date, 30 days before departure. The cost calculator works out the monthly amount.",
    },
  },
  {
    id: "dokumen",
    q: { id: "Dokumen apa yang perlu disiapkan?", en: "Which documents do I need?" },
    a: {
      id: "Paspor yang masih berlaku minimal 6 bulan, pas foto latar putih, KTP dan Kartu Keluarga, serta buku nikah untuk suami istri. Vaksin mengikuti ketentuan yang berlaku saat berangkat. Daftar lengkapnya ada di bagian Persiapan.",
      en: "A passport valid for at least 6 months, a photo on a white background, your ID card and family card, and a marriage certificate for couples. Vaccinations follow the rules in force when you travel. The full list is under Preparation.",
    },
  },
  {
    id: "lansia",
    q: { id: "Orang tua saya sudah lanjut usia, apakah aman?", en: "My parents are elderly. Is it safe?" },
    a: {
      id: "Kami menyiapkan pendamping untuk tiap 15 jemaah, kamar di lantai rendah bila tersedia, dan layanan kursi roda beserta pendorong untuk tawaf dan sa'i. Kondisi kesehatan sebaiknya disampaikan saat mendaftar.",
      en: "We assign one team member for every 15 pilgrims, lower-floor rooms where available, and a wheelchair with an attendant for tawaf and sa'i. Please tell us about any health conditions when you register.",
    },
  },
  {
    id: "batal",
    q: { id: "Bagaimana kalau saya batal berangkat?", en: "What if I have to cancel?" },
    a: {
      id: "Pembatalan lebih dari 45 hari sebelum berangkat dikenai biaya administrasi dan biaya yang sudah dibayarkan ke pihak ketiga. Setelah itu potongannya mengikuti biaya tiket, visa, dan hotel yang sudah terbit. Jadwal juga bisa dipindah ke keberangkatan berikutnya.",
      en: "Cancelling more than 45 days before departure incurs an administration fee plus anything already paid to third parties. After that, deductions follow the tickets, visa and hotel already issued. You can also move to a later departure.",
    },
  },
  {
    id: "haji",
    q: { id: "Berapa lama masa tunggu haji khusus?", en: "How long is the wait for special hajj?" },
    a: {
      id: "Sekitar 5 sampai 7 tahun, mengikuti nomor porsi dan kuota tiap tahun. Setoran awal setara USD 4.000 untuk mendapatkan nomor porsi, lalu sisanya ditabung selama masa tunggu.",
      en: "About 5 to 7 years, depending on your queue number and each year's quota. An initial deposit equal to USD 4,000 secures the queue number, and the balance is saved up during the wait.",
    },
  },
  {
    id: "kota",
    q: { id: "Saya tinggal di luar Jakarta, bisa ikut?", en: "I live outside Jakarta. Can I join?" },
    a: {
      id: "Bisa. Pendaftaran dan manasik dapat diikuti secara daring, dan beberapa jadwal berangkat dari Surabaya. Jemaah dari kota lain bergabung di bandara keberangkatan.",
      en: "Yes. Registration and manasik can be done online, and some departures leave from Surabaya. Pilgrims from other cities join the group at the departure airport.",
    },
  },
  {
    id: "anak",
    q: { id: "Apakah anak-anak boleh ikut?", en: "Can children come along?" },
    a: {
      id: "Boleh. Anak usia 2 tahun ke atas dihitung satu kursi dengan harga paket, sedangkan bayi di bawah 2 tahun hanya dikenai biaya tiket bayi dan visa. Sampaikan usia anak saat mendaftar supaya kamar dan tempat duduknya diatur berdekatan.",
      en: "Yes. Children aged 2 and over take a seat at the package price, while infants under 2 pay only the infant fare and visa. Tell us their ages when you register so rooms and seats are kept together.",
    },
  },
  {
    id: "mahram",
    q: { id: "Perempuan boleh berangkat tanpa mahram?", en: "Can women travel without a mahram?" },
    a: {
      id: "Aturan visa mengikuti ketentuan Arab Saudi yang berlaku saat pengajuan. Tim kami menjelaskan ketentuan terbarunya saat konsultasi dan mengatur kamar bersama jemaah perempuan lain.",
      en: "Visa rules follow the Saudi regulations in force when you apply. Our team explains the current rules during your consultation and arranges a room shared with other women.",
    },
  },
];

/** Testimoni contoh. Nama dan isi dibuat untuk demo. */
export const voices: { name: string; from: Text; text: Text }[] = [
  {
    name: "Ibu Rahma",
    from: { id: "Umrah Reguler, Bekasi", en: "Regular Umrah, Bekasi" },
    text: {
      id: "Ibu saya 71 tahun dan memakai kursi roda. Pendampingnya sabar sekali, dari bandara sampai tawaf selesai kami tidak pernah ditinggal.",
      en: "My mother is 71 and uses a wheelchair. The attendant was endlessly patient. From the airport to the end of tawaf we were never left alone.",
    },
  },
  {
    name: "Bpk. Dimas",
    from: { id: "Umrah Zamrud, Tangerang Selatan", en: "Zamrud Umrah, South Tangerang" },
    text: {
      id: "Hotelnya benar-benar di depan pelataran, persis seperti yang tertulis. Status visa dan cicilan bisa saya pantau sendiri dari ponsel.",
      en: "The hotel really was right on the courtyard, exactly as described. I could follow the visa and instalments myself from my phone.",
    },
  },
  {
    name: "Ibu Laila",
    from: { id: "Umrah Akhir Ramadhan, Bandung", en: "Late Ramadan Umrah, Bandung" },
    text: {
      id: "Sepuluh malam terakhir di Makkah itu padat sekali. Tim mengatur jadwal makan dan istirahat supaya kami tetap kuat beribadah.",
      en: "The last ten nights in Makkah are intense. The team planned meals and rest so we kept the strength to worship.",
    },
  },
];

export type CheckGroup = { id: string; name: Text; items: { id: string; label: Text }[] };

export const checklist: CheckGroup[] = [
  {
    id: "dokumen",
    name: { id: "Dokumen", en: "Documents" },
    items: [
      { id: "paspor", label: { id: "Paspor berlaku minimal 6 bulan, nama minimal dua kata", en: "Passport valid for 6+ months, with at least two names" } },
      { id: "foto", label: { id: "Pas foto 4x6 latar putih, wajah terlihat jelas", en: "4x6 photo on a white background, face clearly visible" } },
      { id: "ktp", label: { id: "KTP dan Kartu Keluarga", en: "ID card and family card" } },
      { id: "nikah", label: { id: "Buku nikah (untuk suami istri)", en: "Marriage certificate (for couples)" } },
      { id: "vaksin", label: { id: "Vaksin sesuai ketentuan yang berlaku", en: "Vaccinations as currently required" } },
    ],
  },
  {
    id: "kesehatan",
    name: { id: "Kesehatan", en: "Health" },
    items: [
      { id: "obat", label: { id: "Obat pribadi untuk selama perjalanan", en: "Personal medication for the whole trip" } },
      { id: "dokter", label: { id: "Surat dokter untuk kondisi khusus", en: "Doctor's letter for any special condition" } },
      { id: "jalan", label: { id: "Latihan jalan kaki 30 menit tiap hari", en: "A 30-minute walk every day" } },
      { id: "masker", label: { id: "Masker dan pelembap bibir", en: "Masks and lip balm" } },
    ],
  },
  {
    id: "pakaian",
    name: { id: "Pakaian", en: "Clothing" },
    items: [
      { id: "ihram", label: { id: "Dua set kain ihram, atau pakaian ihram perempuan", en: "Two sets of ihram cloth, or women's ihram clothing" } },
      { id: "sabuk", label: { id: "Sabuk ihram dan tas kecil", en: "Ihram belt and a small bag" } },
      { id: "sandal", label: { id: "Sandal yang nyaman dan kantongnya", en: "Comfortable sandals and a bag for them" } },
      { id: "harian", label: { id: "Pakaian harian secukupnya", en: "Enough everyday clothes" } },
    ],
  },
  {
    id: "lain",
    name: { id: "Lainnya", en: "Other" },
    items: [
      { id: "riyal", label: { id: "Uang riyal secukupnya", en: "Some Saudi riyals" } },
      { id: "adaptor", label: { id: "Adaptor colokan tipe G", en: "Type G plug adapter" } },
      { id: "semprot", label: { id: "Botol semprot air", en: "Water spray bottle" } },
      { id: "doa", label: { id: "Buku doa dan catatan titipan doa", en: "Prayer book and a list of prayer requests" } },
    ],
  },
];

export type ManasikStep = { id: "ihram" | "tawaf" | "sai" | "tahallul"; name: Text; short: Text; body: Text; points: Text[] };

/** Urutan umrah secara umum. Rincian hukum dan bacaan lengkap disampaikan pembimbing saat manasik. */
export const manasik: ManasikStep[] = [
  {
    id: "ihram",
    name: { id: "Ihram", en: "Ihram" },
    short: { id: "Niat di miqat", en: "Intention at the miqat" },
    body: {
      id: "Umrah dimulai dengan niat ihram di miqat. Dengan penerbangan langsung ke Jeddah, niat diucapkan di dalam pesawat saat melintasi Yalamlam, jadi pakaian ihram sudah dikenakan sejak dari bandara.",
      en: "Umrah begins with the intention of ihram at the miqat. On a direct flight to Jeddah, the intention is made on board when crossing Yalamlam, so ihram clothing is already worn from the airport.",
    },
    points: [
      { id: "Laki-laki memakai dua helai kain tanpa jahitan", en: "Men wear two unstitched cloths" },
      { id: "Perempuan memakai pakaian yang menutup aurat, wajah dan telapak tangan terbuka", en: "Women wear clothing that covers the body, with face and hands uncovered" },
      { id: "Setelah niat, talbiyah dilantunkan sampai tiba di Masjidil Haram", en: "After the intention, the talbiyah is recited until reaching the Grand Mosque" },
    ],
  },
  {
    id: "tawaf",
    name: { id: "Tawaf", en: "Tawaf" },
    short: { id: "Tujuh putaran", en: "Seven circuits" },
    body: {
      id: "Mengelilingi Ka'bah tujuh putaran berlawanan arah jarum jam, dengan Ka'bah di sisi kiri. Tiap putaran dimulai dan berakhir di garis sejajar Hajar Aswad.",
      en: "Walking around the Kaaba seven times, anticlockwise, with the Kaaba on your left. Each circuit starts and ends in line with the Black Stone.",
    },
    points: [
      { id: "Dimulai dari sudut Hajar Aswad sambil mengangkat tangan dan bertakbir", en: "Begin at the Black Stone corner, raising a hand and saying the takbir" },
      { id: "Dalam keadaan suci dari hadas", en: "In a state of ritual purity" },
      { id: "Selesai tawaf, salat sunnah dua rakaat di belakang Maqam Ibrahim bila memungkinkan", en: "Afterwards, two units of prayer behind Maqam Ibrahim where possible" },
    ],
  },
  {
    id: "sai",
    name: { id: "Sa'i", en: "Sa'i" },
    short: { id: "Shafa ke Marwah", en: "Safa to Marwah" },
    body: {
      id: "Berjalan tujuh kali antara bukit Shafa dan Marwah. Berangkat dari Shafa ke Marwah dihitung satu, kembali ke Shafa dihitung dua, dan berakhir di Marwah.",
      en: "Walking seven times between the hills of Safa and Marwah. Safa to Marwah counts as one, the return as two, and it ends at Marwah.",
    },
    points: [
      { id: "Jarak sekali jalan sekitar 400 meter, seluruhnya hampir 3 kilometer", en: "One way is about 400 metres, nearly 3 kilometres in all" },
      { id: "Di antara dua lampu hijau, laki-laki disunnahkan berlari kecil", en: "Between the two green lights, men are encouraged to jog lightly" },
      { id: "Tersedia jalur kursi roda di lantai atas", en: "Wheelchair lanes are available on the upper floors" },
    ],
  },
  {
    id: "tahallul",
    name: { id: "Tahallul", en: "Tahallul" },
    short: { id: "Mencukur rambut", en: "Cutting the hair" },
    body: {
      id: "Umrah ditutup dengan mencukur atau memotong rambut. Setelah itu larangan ihram selesai dan jemaah kembali ke hotel untuk beristirahat.",
      en: "Umrah ends with shaving or trimming the hair. The restrictions of ihram are then lifted and pilgrims return to the hotel to rest.",
    },
    points: [
      { id: "Laki-laki mencukur habis atau memendekkan rambut", en: "Men shave the head or shorten the hair" },
      { id: "Perempuan memotong ujung rambut seruas jari", en: "Women trim a fingertip's length from the ends" },
      { id: "Pembimbing memastikan setiap jemaah sudah menyelesaikan urutannya", en: "Your guide checks that every pilgrim has completed each step" },
    ],
  },
];
