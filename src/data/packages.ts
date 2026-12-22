import type { Text } from "../lib/types.ts";

export type PackageKind = "umrah" | "plus" | "ramadhan" | "haji";
export type Place = "jakarta" | "jeddah" | "makkah" | "madinah" | "thaif" | "istanbul" | "armuzna";

export type Day = { day: string; place: Place; title: Text; body: Text };

export type Package = {
  id: string;
  kind: PackageKind;
  name: Text;
  tagline: Text;
  days: number;
  nights: { makkah: number; madinah: number; other?: { place: Text; nights: number } };
  stars: 4 | 5;
  /** Jarak berjalan kaki dari hotel ke pelataran masjid, dalam meter. */
  makkahMeters: number;
  madinahMeters: number;
  /** Harga per orang untuk kamar berempat. */
  price: number;
  /** Tambahan per orang untuk kamar bertiga dan berdua. */
  rooms: { triple: number; double: number };
  /** Uang muka per orang. */
  deposit: number;
  /** Jemaah per rombongan. */
  group: number;
  badge?: Text;
  includes: Text[];
  /** Layanan tambahan yang sudah termasuk di paket ini. */
  included: AddonId[];
  itinerary: Day[];
};

export type AddonId = "kursiRoda" | "kereta" | "thaif" | "asuransi";

export const addons: Record<AddonId, { name: Text; note: Text; price: number }> = {
  kursiRoda: {
    name: { id: "Kursi roda dan pendorong", en: "Wheelchair and attendant" },
    note: { id: "Pendamping mendorong selama tawaf dan sa'i.", en: "An attendant pushes during tawaf and sa'i." },
    price: 1_500_000,
  },
  kereta: {
    name: { id: "Kereta cepat Haramain", en: "Haramain high-speed train" },
    note: { id: "Makkah ke Madinah sekitar 2,5 jam, pengganti bus.", en: "Makkah to Madinah in about 2.5 hours, instead of the coach." },
    price: 1_250_000,
  },
  thaif: {
    name: { id: "Tur sehari ke Thaif", en: "Day trip to Taif" },
    note: { id: "Kota sejuk di pegunungan, 1,5 jam dari Makkah.", en: "A cool mountain town, 1.5 hours from Makkah." },
    price: 950_000,
  },
  asuransi: {
    name: { id: "Asuransi perjalanan plus", en: "Travel insurance plus" },
    note: { id: "Perlindungan di atas asuransi standar yang sudah termasuk.", en: "Cover on top of the standard insurance already included." },
    price: 400_000,
  },
};

export const addonIds = Object.keys(addons) as AddonId[];

export const kinds: Record<PackageKind, Text> = {
  umrah: { id: "Umrah", en: "Umrah" },
  plus: { id: "Umrah Plus", en: "Umrah Plus" },
  ramadhan: { id: "Ramadhan", en: "Ramadan" },
  haji: { id: "Haji Khusus", en: "Special Hajj" },
};

const base: Text[] = [
  { id: "Tiket pesawat pulang pergi kelas ekonomi", en: "Return economy flights" },
  { id: "Visa umrah dan asuransi perjalanan", en: "Umrah visa and travel insurance" },
  { id: "Hotel, makan tiga kali sehari, bus AC", en: "Hotels, three meals a day, air-conditioned coach" },
  { id: "Pembimbing ibadah dan tim pendamping", en: "A worship guide and a support team" },
  { id: "Manasik tiga kali sebelum berangkat", en: "Three manasik sessions before departure" },
  { id: "Perlengkapan: koper, kain ihram atau mukena, buku doa", en: "Kit: suitcase, ihram cloth or prayer robe, prayer book" },
];

const makkahFirst = (makkah: string, madinah: string, home: string): Day[] => [
  {
    day: "1",
    place: "jakarta",
    title: { id: "Berangkat dari Jakarta", en: "Depart from Jakarta" },
    body: { id: "Kumpul di bandara empat jam sebelum terbang. Niat ihram dipandu pembimbing menjelang miqat Yalamlam.", en: "Meet at the airport four hours before the flight. Your guide leads the intention for ihram shortly before the miqat at Yalamlam." },
  },
  {
    day: "1",
    place: "jeddah",
    title: { id: "Tiba di Jeddah", en: "Arrive in Jeddah" },
    body: { id: "Tim kami menjemput, lalu bus menuju Makkah sekitar satu setengah jam.", en: "Our team meets you, then the coach heads to Makkah, about an hour and a half away." },
  },
  {
    day: makkah,
    place: "makkah",
    title: { id: "Umrah dan ibadah di Makkah", en: "Umrah and worship in Makkah" },
    body: { id: "Umrah pertama didampingi pembimbing. Hari berikutnya diisi salat di Masjidil Haram, kajian, dan ziarah ke Jabal Tsur, Arafah, Mina, dan Jabal Nur.", en: "Your first umrah is guided. The following days are for prayers at the Grand Mosque, study circles and visits to Jabal Thawr, Arafat, Mina and Jabal Nur." },
  },
  {
    day: madinah,
    place: "madinah",
    title: { id: "Madinah dan Masjid Nabawi", en: "Madinah and the Prophet's Mosque" },
    body: { id: "Salat di Masjid Nabawi, ziarah ke Raudhah sesuai jadwal izin, Masjid Quba, Jabal Uhud, dan kebun kurma.", en: "Prayers at the Prophet's Mosque, a visit to the Rawdah at the permitted time, Quba Mosque, Mount Uhud and a date farm." },
  },
  {
    day: home,
    place: "jakarta",
    title: { id: "Pulang ke Tanah Air", en: "Return home" },
    body: { id: "Penerbangan pulang, tiba di Jakarta keesokan harinya. Air zamzam dibagikan sesuai jatah maskapai.", en: "The flight home lands in Jakarta the next day. Zamzam water is handed out according to the airline allowance." },
  },
];

export const packages: Package[] = [
  {
    id: "reguler",
    kind: "umrah",
    name: { id: "Umrah Reguler", en: "Regular Umrah" },
    tagline: { id: "Paket yang paling banyak dipilih: hotel bintang 4, jadwal padat tapi tidak terburu-buru.", en: "Our most chosen package: four-star hotels and a full but unhurried schedule." },
    days: 9,
    nights: { makkah: 4, madinah: 3 },
    stars: 4,
    makkahMeters: 450,
    madinahMeters: 250,
    price: 31_900_000,
    rooms: { triple: 2_400_000, double: 5_200_000 },
    deposit: 7_500_000,
    group: 45,
    badge: { id: "Paling diminati", en: "Most popular" },
    includes: base,
    included: [],
    itinerary: makkahFirst("2-5", "5-8", "8-9"),
  },
  {
    id: "zamrud",
    kind: "umrah",
    name: { id: "Umrah Zamrud", en: "Zamrud Umrah" },
    tagline: { id: "Hotel bintang 5 di depan pelataran, kereta cepat ke Madinah, rombongan lebih kecil.", en: "Five-star hotels facing the courtyard, the high-speed train to Madinah and a smaller group." },
    days: 9,
    nights: { makkah: 4, madinah: 3 },
    stars: 5,
    makkahMeters: 150,
    madinahMeters: 100,
    price: 41_500_000,
    rooms: { triple: 3_600_000, double: 7_800_000 },
    deposit: 7_500_000,
    group: 30,
    badge: { id: "Hotel terdekat", en: "Closest hotels" },
    includes: [...base.slice(0, 2), { id: "Hotel bintang 5, makan prasmanan di hotel, bus AC", en: "Five-star hotels, buffet meals in the hotel, air-conditioned coach" }, ...base.slice(3), { id: "Kereta cepat Haramain Makkah ke Madinah", en: "Haramain high-speed train from Makkah to Madinah" }],
    included: ["kereta"],
    itinerary: makkahFirst("2-5", "5-8", "8-9"),
  },
  {
    id: "thaif",
    kind: "plus",
    name: { id: "Umrah Plus Thaif", en: "Umrah Plus Taif" },
    tagline: { id: "Lebih lama di Makkah, ditambah sehari di Thaif yang sejuk.", en: "Longer in Makkah, plus a day in cool, green Taif." },
    days: 12,
    nights: { makkah: 6, madinah: 4 },
    stars: 4,
    makkahMeters: 450,
    madinahMeters: 250,
    price: 36_500_000,
    rooms: { triple: 2_900_000, double: 6_400_000 },
    deposit: 7_500_000,
    group: 45,
    includes: [...base, { id: "Tur sehari ke Thaif dengan kereta gantung", en: "A day trip to Taif with the cable car" }],
    included: ["thaif"],
    itinerary: [
      ...makkahFirst("2-7", "8-11", "11-12").slice(0, 3),
      {
        day: "6",
        place: "thaif",
        title: { id: "Sehari di Thaif", en: "A day in Taif" },
        body: { id: "Naik ke pegunungan Thaif: Masjid Abdullah bin Abbas, kebun mawar, dan kereta gantung Al Hada. Pulang lewat miqat Qarnul Manazil untuk umrah kedua.", en: "Up into the Taif mountains: Abdullah ibn Abbas Mosque, a rose farm and the Al Hada cable car. The return passes the miqat at Qarn al-Manazil for a second umrah." },
      },
      ...makkahFirst("2-7", "8-11", "11-12").slice(3),
    ],
  },
  {
    id: "turki",
    kind: "plus",
    name: { id: "Umrah Plus Turki", en: "Umrah Plus Türkiye" },
    tagline: { id: "Tiga malam di Istanbul sebelum menuju Tanah Suci.", en: "Three nights in Istanbul before the Holy Land." },
    days: 13,
    nights: { makkah: 5, madinah: 3, other: { place: { id: "Istanbul", en: "Istanbul" }, nights: 3 } },
    stars: 4,
    makkahMeters: 450,
    madinahMeters: 250,
    price: 46_900_000,
    rooms: { triple: 3_400_000, double: 7_400_000 },
    deposit: 7_500_000,
    group: 40,
    includes: [...base, { id: "Hotel dan tur kota di Istanbul", en: "Hotel and city tour in Istanbul" }],
    included: [],
    itinerary: [
      {
        day: "1",
        place: "jakarta",
        title: { id: "Berangkat dari Jakarta", en: "Depart from Jakarta" },
        body: { id: "Penerbangan malam menuju Istanbul.", en: "An evening flight to Istanbul." },
      },
      {
        day: "2-4",
        place: "istanbul",
        title: { id: "Istanbul", en: "Istanbul" },
        body: { id: "Masjid Biru, Hagia Sophia, Istana Topkapi, pelayaran Selat Bosphorus, dan Grand Bazaar.", en: "The Blue Mosque, Hagia Sophia, Topkapi Palace, a Bosphorus cruise and the Grand Bazaar." },
      },
      {
        day: "5-7",
        place: "madinah",
        title: { id: "Madinah dan Masjid Nabawi", en: "Madinah and the Prophet's Mosque" },
        body: { id: "Terbang ke Madinah. Salat di Masjid Nabawi, ziarah ke Raudhah sesuai jadwal izin, Masjid Quba, dan Jabal Uhud.", en: "Fly to Madinah. Prayers at the Prophet's Mosque, the Rawdah at the permitted time, Quba Mosque and Mount Uhud." },
      },
      {
        day: "8-12",
        place: "makkah",
        title: { id: "Umrah dan ibadah di Makkah", en: "Umrah and worship in Makkah" },
        body: { id: "Niat ihram di miqat Bir Ali, lalu umrah didampingi pembimbing. Hari berikutnya untuk ibadah dan ziarah di sekitar Makkah.", en: "Ihram at the miqat of Bir Ali, then a guided umrah. The following days are for worship and visits around Makkah." },
      },
      {
        day: "12-13",
        place: "jakarta",
        title: { id: "Pulang ke Tanah Air", en: "Return home" },
        body: { id: "Penerbangan pulang dari Jeddah, tiba di Jakarta keesokan harinya.", en: "The flight home leaves Jeddah and lands in Jakarta the next day." },
      },
    ],
  },
  {
    id: "ramadhan-awal",
    kind: "ramadhan",
    name: { id: "Umrah Awal Ramadhan", en: "Early Ramadan Umrah" },
    tagline: { id: "Puasa pertama dan tarawih di Masjidil Haram.", en: "The first fasts and tarawih at the Grand Mosque." },
    days: 12,
    nights: { makkah: 6, madinah: 4 },
    stars: 4,
    makkahMeters: 450,
    madinahMeters: 250,
    price: 42_900_000,
    rooms: { triple: 3_200_000, double: 7_000_000 },
    deposit: 10_000_000,
    group: 45,
    includes: [...base, { id: "Sahur dan buka puasa di hotel", en: "Suhoor and iftar at the hotel" }],
    included: [],
    itinerary: makkahFirst("2-7", "8-11", "11-12"),
  },
  {
    id: "ramadhan-akhir",
    kind: "ramadhan",
    name: { id: "Umrah Akhir Ramadhan", en: "Late Ramadan Umrah" },
    tagline: { id: "Sepuluh malam terakhir di Makkah, ruang untuk iktikaf, lalu Idulfitri di Madinah.", en: "The last ten nights in Makkah with room for i'tikaf, then Eid in Madinah." },
    days: 15,
    nights: { makkah: 10, madinah: 3 },
    stars: 5,
    makkahMeters: 150,
    madinahMeters: 100,
    price: 58_500_000,
    rooms: { triple: 4_800_000, double: 10_500_000 },
    deposit: 10_000_000,
    group: 30,
    badge: { id: "Kursi terbatas", en: "Limited seats" },
    includes: [...base.slice(0, 2), { id: "Hotel bintang 5, sahur dan buka puasa di hotel", en: "Five-star hotels, suhoor and iftar at the hotel" }, ...base.slice(3), { id: "Kereta cepat Haramain Makkah ke Madinah", en: "Haramain high-speed train from Makkah to Madinah" }],
    included: ["kereta"],
    itinerary: makkahFirst("2-11", "12-14", "14-15"),
  },
  {
    id: "haji-khusus",
    kind: "haji",
    name: { id: "Haji Khusus", en: "Special Hajj" },
    tagline: { id: "Kuota haji khusus resmi dengan masa tunggu lebih singkat, tenda Mina dekat jamarat, dan dokter rombongan.", en: "Official special-quota hajj with a shorter wait, Mina tents near the jamarat and a group doctor." },
    days: 26,
    nights: { makkah: 11, madinah: 8, other: { place: { id: "Arafah, Muzdalifah, Mina", en: "Arafat, Muzdalifah, Mina" }, nights: 5 } },
    stars: 5,
    makkahMeters: 150,
    madinahMeters: 100,
    price: 228_000_000,
    rooms: { triple: 9_000_000, double: 21_000_000 },
    deposit: 66_000_000,
    group: 90,
    badge: { id: "Kuota resmi", en: "Official quota" },
    includes: [
      { id: "Nomor porsi haji khusus atas nama jemaah", en: "A special-hajj queue number in the pilgrim's name" },
      { id: "Tiket pesawat pulang pergi dan visa haji", en: "Return flights and the hajj visa" },
      { id: "Hotel bintang 5 di Makkah dan Madinah", en: "Five-star hotels in Makkah and Madinah" },
      { id: "Tenda ber-AC di Arafah dan Mina", en: "Air-conditioned tents at Arafat and Mina" },
      { id: "Pembimbing, dokter, dan perawat rombongan", en: "A guide, a doctor and a nurse with the group" },
      { id: "Manasik rutin selama masa tunggu", en: "Regular manasik during the waiting years" },
      { id: "Kereta cepat Haramain Makkah ke Madinah", en: "Haramain high-speed train from Makkah to Madinah" },
    ],
    included: ["kereta"],
    itinerary: [
      {
        day: "1",
        place: "jakarta",
        title: { id: "Berangkat dari Jakarta", en: "Depart from Jakarta" },
        body: { id: "Pelepasan rombongan di Jakarta, lalu terbang menuju Madinah.", en: "A group send-off in Jakarta, then the flight to Madinah." },
      },
      {
        day: "2-9",
        place: "madinah",
        title: { id: "Madinah, salat Arbain", en: "Madinah, the forty prayers" },
        body: { id: "Delapan malam di Madinah untuk salat berjemaah di Masjid Nabawi dan ziarah.", en: "Eight nights in Madinah for congregational prayers at the Prophet's Mosque and visits." },
      },
      {
        day: "10-15",
        place: "makkah",
        title: { id: "Makkah, umrah wajib", en: "Makkah, the obligatory umrah" },
        body: { id: "Niat ihram di Bir Ali, umrah, lalu persiapan menuju puncak haji.", en: "Ihram at Bir Ali, umrah, then preparation for the days of hajj." },
      },
      {
        day: "16-20",
        place: "armuzna",
        title: { id: "Arafah, Muzdalifah, Mina", en: "Arafat, Muzdalifah, Mina" },
        body: { id: "Wukuf di Arafah, mabit di Muzdalifah dan Mina, melontar jamrah, tawaf ifadah, dan sa'i.", en: "Standing at Arafat, the nights at Muzdalifah and Mina, the stoning, tawaf al-ifadah and sa'i." },
      },
      {
        day: "21-25",
        place: "makkah",
        title: { id: "Makkah, tawaf wada", en: "Makkah, the farewell tawaf" },
        body: { id: "Istirahat, ibadah sunnah, lalu tawaf wada sebelum meninggalkan Makkah.", en: "Rest, voluntary worship, then the farewell tawaf before leaving Makkah." },
      },
      {
        day: "25-26",
        place: "jakarta",
        title: { id: "Pulang ke Tanah Air", en: "Return home" },
        body: { id: "Penerbangan pulang dari Jeddah, tiba di Jakarta keesokan harinya.", en: "The flight home leaves Jeddah and lands in Jakarta the next day." },
      },
    ],
  },
];

export const findPackage = (id: string) => packages.find((item) => item.id === id);
