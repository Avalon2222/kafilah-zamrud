# Kafilah Zamrud

**Scroll to depart.** Website travel umrah dan haji khusus yang perjalanannya ikut berjalan saat halaman di-scroll: dari kantor pendaftaran ke bandara, pesawat lepas landas dan menembus awan, senja di atas lautan awan, mendarat di Jeddah, Makkah pada malam hari, lalu berakhir di depan Ka'bah. Kantor, bandara, dan Makkah adalah foto asli yang disambung seperti film; penerbangannya digambar langsung di peramban, yaitu pesawat tiga dimensi berlivery Kafilah Zamrud yang terbang di atas foto langit asli. Di bawahnya ada kalkulator biaya, jadwal keberangkatan, simulasi manasik, pelacak pendaftaran, dan asisten tanya jawab yang bisa berhitung.

> **Proyek konsep** rancangan [ADFA STONES](https://adfastones.com/?ref=kafilah-zamrud). Kafilah Zamrud adalah nama rekaan. Alamat, nomor izin, paket, harga, jadwal, jemaah, dan testimoni di dalamnya adalah data contoh untuk memperlihatkan cara kerja situsnya.

Demo: [kafilahzamrud.adfastones.com](https://kafilahzamrud.adfastones.com)

![Beranda](docs/screenshots/beranda.jpg)

## 🇬🇧 In English

A concept website for an umrah and hajj travel agency. "Kafilah Zamrud" is a made-up company, and every address, licence number, package, price, date and testimonial is sample data; the page says so itself.

The opening is a scroll-driven film in five acts. The ground scenes are five real photographs, and the flight between them is rendered live in the browser: a 3D airliner in Kafilah Zamrud livery, lit to match the real sky photograph behind it. It starts in the registration office, a boarding pass wipes the view across to the airport terminal, and the light from the terminal windows carries you outside. The aircraft rolls down the runway, rotates and lifts off, the gear folds away, and the frame whites out as it enters cloud. Above the clouds the camera drifts from beside the aircraft to behind it while the day turns into a golden dusk. It drops through cloud once more and lands at Jeddah under the runway lights, with a puff of tyre smoke at touchdown. Night falls on the way to Makkah. The camera tilts down under a marble arch until the Kaaba sits in the middle of the frame, and the last shot opens from the Kaaba to the whole courtyard and the pilgrims circling it. The photographs only pan, push in gently and cross-dissolve; nothing is warped and no image is generated. The aircraft is a model built in code, not a photograph. A counter at the bottom of the screen shows the distance left to the Kaaba, from 7,917 km down to the last few metres, and the flight panel (altitude, speed, time in Jakarta and Jeddah) follows the aircraft: zero feet until the wheels leave the runway, 38,000 feet in the cruise. There is no video to download.

Below the journey: seven packages with a route map and day-by-day itinerary; twenty departures with seats left; a cost calculator (pilgrims, room sharing, extras, deposit and interest-free instalments) with a shareable link; an interactive manasik guide where you count the seven circuits of tawaf and the seven trips of sa'i; a packing and documents checklist saved on your device; a registration tracker with eight stages, payments and documents; and a registration form that writes the WhatsApp message for you. The chat assistant turns "zamrud umrah for 2 in a double room, leaving in March" into a cost card that fills in the calculator, and a tracking code into a status card. Figures always come from the pricing engine, never from the language model, and questions about religious rulings are passed to a human guide.

Indonesian by default, English with one click. No trackers, no third-party requests, self-hosted fonts.

## Adegan scroll

| | |
| --- | --- |
| ![Kantor](docs/screenshots/kantor.jpg) | ![Bandara](docs/screenshots/bandara.jpg) |
| **01 Daftar.** Kantor pendaftaran, dengan daftar periksa yang tercentang satu per satu. Kartu naik pesawat lalu menyapu layar dan membawa foto bandara di belakangnya. | **02 Bandara.** Terminal keberangkatan dengan papan jadwal. Kamera maju pelan ke jendela sampai cahaya di luar memenuhi layar. |
| ![Lepas landas](docs/screenshots/terbang.jpg) | ![Di atas awan](docs/screenshots/jelajah.jpg) |
| **03 Terbang.** Pesawat melaju di landasan, hidungnya terangkat, roda lepas lalu terlipat, dan layar memutih saat pesawat masuk awan. Panel di layar menampilkan ketinggian, kecepatan, sisa jarak, dan jam di Jakarta serta Jeddah. | **Di atas awan.** Pesawat menjelajah di atas lautan awan dengan jejak uap di belakang mesinnya. Kamera terbang di sampingnya, lalu pelan-pelan pindah ke belakang. |
| ![Senja](docs/screenshots/senja.jpg) | ![Mendarat](docs/screenshots/mendarat.jpg) |
| **Miqat.** Siang berganti senja. Kamera sudah di belakang pesawat dan menghadap matahari, tepat saat rombongan melintasi miqat. | **04 Mendarat.** Pesawat turun menembus awan, menyentuh landasan Jeddah saat magrib dengan lampu landasan menyala, lalu layar meredup: malam turun dalam perjalanan ke Makkah. |
| ![Makkah malam](docs/screenshots/malam.jpg) | ![Talbiyah](docs/screenshots/talbiyah.jpg) |
| **05 Makkah.** Masjidil Haram dari atas pada malam hari. | **Talbiyah.** Langit malam di dalam lengkung marmer, tempat talbiyah muncul. |
| ![Lengkung](docs/screenshots/lengkung.jpg) | ![Sampai](docs/screenshots/makkah.jpg) |
| **Ka'bah.** Kamera turun sampai Ka'bah berada tepat di tengah lengkung. | **Sampai.** Pandangan terbuka dari Ka'bah ke seluruh pelataran dan jemaah yang tawaf, lalu halaman berlanjut ke paket. |

Cara kerjanya:

- Tidak ada video dan tidak ada gambar buatan. Kantor, bandara, Makkah, lengkung, dan Ka'bah adalah lima foto asli; tiap foto punya potongan lebar untuk laptop dan potongan tegak untuk ponsel.
- Adegan terbang digambar langsung di peramban. Pesawatnya model tiga dimensi yang dibangun dari kode: badan, sayap yang melentur saat terangkat, mesin dengan kipas berputar, roda yang terlipat, dan livery Kafilah Zamrud. Latar di belakangnya empat foto langit asli: padang rumput, lautan awan, senja, dan magrib.
- Cahaya pesawat mengikuti fotonya. Arah matahari diambil dari letak matahari pada foto senja, bayangan pesawat jatuh di landasan saat lepas landas, dan saat magrib yang menyala tinggal lampu navigasi, lampu pendarat, jendela kabin, dan lampu landasan.
- Foto langit dipetakan menurut sudut pandang, bukan ditempel ke layar. Cakrawala tetap pada tempatnya saat kamera mendongak atau menyapu mengikuti pesawat, dan latarnya mengabur mendatar saat kamera menyapu cepat, seperti di kamera sungguhan.
- Kamera mencari sendiri tempat pesawat. Ruang kosong di luar panel penerbangan dan kartu keterangan diukur dari halaman, lalu jarak kamera dan geseran lensa dihitung sampai pesawat pas di ruang itu. Karena itu pesawat tidak pernah tertutup teks, di laptop, tablet, maupun ponsel, dalam dua bahasa.
- Geraknya sengaja sederhana seperti kamera di atas rel: geser dan maju pelan, lalu dua foto melebur. Foto tidak pernah ditekuk atau ditarik, jadi tidak ada bagian yang tampak meleleh.
- Perpindahannya mengikuti cerita: kartu naik pesawat menyapu dari kantor ke bandara, cahaya jendela terminal membawa ke luar, layar memutih saat pesawat menembus awan, dan layar meredup saat malam turun. Latar penerbangan hanya berganti saat layar putih penuh.
- Dari lengkung ke pelataran, Ka'bah muncul di titik dan ukuran yang sama pada kedua foto, baru kemudian kamera mundur. Sambungannya terasa seperti satu gerakan.
- Angka di layar bukan hiasan: jarak ke Ka'bah dihitung dari koordinat kantor, bandara, Jeddah, dan Makkah. Panel penerbangan mengikuti pesawatnya: nol kaki sampai roda lepas dari landasan, 38.000 kaki saat menjelajah, dan beberapa ratus kilometer tersisa saat melintasi miqat.
- Film digambar dengan WebGL tanpa pustaka tambahan: satu kanvas untuk foto dan satu lagi untuk pesawat. Foto dimuat menjelang adegannya dan dilepas setelah lewat, supaya memori ponsel tidak penuh. Ponsel memakai tekstur pesawat setengah ukuran.
- Supaya scroll tetap lancar, pekerjaan berat dijauhkan dari utas utama: foto dibuka di belakang layar sebelum dikirim ke kartu grafis, rangka pesawat disusun di *web worker*, dan shader disusun tanpa menahan halaman. Di laptop dan tablet keempat foto langit disiapkan sejak awal, jadi pergantian adegan tidak menunggu apa pun.
- Kalau perangkat tidak mendukung WebGL2 atau memorinya kecil, adegan terbang otomatis memakai empat foto penerbangan sebagai gantinya. Kalau gambarnya tersendat, ketajaman kanvas pesawat diturunkan sedikit demi sedikit sampai lancar lagi.
- Tanpa WebGL sama sekali, adegan diganti gambar diam dan seluruh isi tetap terbaca. Pengaturan *reduce motion* dihormati (pesawat hanya bergerak mengikuti scroll), dan ada tautan "Lewati animasi" untuk pengguna keyboard.
- `?adegan=0.5` menahan film di satu posisi (0 sampai 1), berguna untuk memeriksa atau memotret satu adegan.

## Fitur

- **Paket dan rute.** Tujuh paket (umrah reguler, hotel terdekat, plus Thaif, plus Turki, dua paket Ramadhan, haji khusus) yang bisa disaring. Tiap paket punya peta rute, jam terbang, rencana hari demi hari, dan daftar yang sudah termasuk.
- **Jadwal keberangkatan.** Dua puluh tanggal dengan sisa kursi dan status pendaftaran, bisa disaring per jenis paket dan bandara berangkat (Jakarta atau Surabaya). Pendaftaran tertutup otomatis 30 hari sebelum berangkat.
- **Kalkulator biaya.** Pilih paket, jumlah jemaah, isi kamar, layanan tambahan, dan tanggal. Hasilnya total, biaya per orang, uang muka, dan rencana cicilan tanpa bunga sampai batas pelunasan. Tautannya bisa disalin, dan tombol "Daftar dengan rincian ini" membawa angkanya ke formulir.
- **Manasik interaktif.** Empat tahap umrah: ihram, tawaf, sa'i, tahallul. Tujuh putaran tawaf dan tujuh perjalanan Shafa ke Marwah bisa dihitung satu per satu di diagramnya.
- **Checklist persiapan.** Tujuh belas hal yang perlu disiapkan, dari dokumen sampai kesehatan. Centangnya tersimpan di perangkat pengunjung.
- **Lacak pendaftaran.** Masukkan kode untuk melihat delapan tahap dari pendaftaran sampai berangkat, pembayaran, kelengkapan dokumen, dan catatan tim.
- **Tanya jawab "Safa".** Tulis "umrah zamrud untuk 2 orang kamar berdua, berangkat Maret" dan asisten menampilkan kartu biaya dengan tombol yang langsung mengisi kalkulator. Bisa juga dari anggaran ("budget 35 juta dapat paket apa?"), jadwal ("ada keberangkatan dari Surabaya?"), atau kode lacak ("cek KZ-2611"). Bekerja tanpa kunci API; dengan `GROQ_API_KEY`, percakapannya ditangani model bahasa.
- **Angka tidak pernah dari model.** Biaya, jadwal, dan status selalu dihitung mesin, dan jawaban model yang menyebut nominal di luar data ditolak otomatis.
- **Tidak memberi fatwa.** Pertanyaan hukum ibadah diarahkan ke pembimbing, bukan dijawab asisten.
- **Formulir pendaftaran** yang menyusun pesan WhatsApp di perangkat pengunjung. Isian tidak dikirim ke server mana pun.
- **Dua bahasa**, Indonesia dan Inggris. Tanpa pelacak, tanpa cookie pihak ketiga, font di-host sendiri.

| Paket | Rute dan isi paket |
| --- | --- |
| ![Paket](docs/screenshots/paket.jpg) | ![Rute](docs/screenshots/rute.jpg) |

| Kalkulator biaya | Manasik interaktif |
| --- | --- |
| ![Kalkulator](docs/screenshots/biaya.jpg) | ![Manasik](docs/screenshots/manasik.jpg) |

| Lacak pendaftaran | Tanya jawab |
| --- | --- |
| ![Lacak](docs/screenshots/lacak.jpg) | ![Tanya jawab](docs/screenshots/obrolan.jpg) |

Tampilan HP:

<img src="docs/screenshots/hp-kantor.jpg" width="200" alt="Adegan kantor di HP"> <img src="docs/screenshots/hp-terbang.jpg" width="200" alt="Adegan terbang di HP"> <img src="docs/screenshots/hp-makkah.jpg" width="200" alt="Lengkung dan Ka'bah di HP"> <img src="docs/screenshots/hp-manasik.jpg" width="200" alt="Manasik di HP">

## Mode demo dan mode resmi

Satu sakelar di `src/data/site.ts` menentukan perilaku situs:

```ts
official: false,
```

| | `official: false` (sekarang) | `official: true` |
| --- | --- | --- |
| Keterangan "Proyek konsep" | Tampil di atas halaman dan di footer | Hilang |
| Tombol WhatsApp | Membuka WhatsApp tanpa nomor tujuan | Langsung ke nomor admin |
| Mesin pencari | Diminta tidak mengindeks | Boleh mengindeks |

Untuk memakainya di travel sungguhan, isi nama, alamat, nomor admin, serta nomor izin PPIU dan PIHK di `site.ts`, ganti data di `src/data/`, lalu ubah satu baris itu.

## Data

Semua isi halaman tinggal di berkas data dan mudah diganti:

- `src/data/site.ts`: nama, alamat, kontak, nomor izin.
- `src/data/packages.ts`: paket, harga, hotel, rencana perjalanan, dan layanan tambahan.
- `src/data/departures.ts`: tanggal keberangkatan, bandara, dan sisa kursi.
- `src/data/tracker.ts`: pendaftaran contoh yang punya halaman lacak.
- `src/data/content.ts`: angka ringkas, tahapan manasik, checklist, testimoni, dan pertanyaan umum.
- `src/lib/price.ts`: aturan hitung biaya, uang muka, dan cicilan.

Testimoni dan nama jemaah di dalamnya adalah contoh penulisan, bukan kutipan orang sungguhan. Panduan manasik hanya gambaran umum urutan ibadah; bacaan dan rincian hukumnya tetap dari pembimbing.

## Menjalankan

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`. Beberapa parameter berguna untuk demo:

- `?lang=en` membuka versi bahasa Inggris.
- `?paket=zamrud&jemaah=3&kamar=double&tambah=kursiRoda#biaya` langsung mengisi kalkulator.
- `?kode=KZ-2611#lacak` langsung membuka status pendaftaran tersebut. Kode contoh lain: `KZ-2702` dan `KZ-2540`.

```bash
npm test          # 66 tes untuk mesin biaya, jadwal, pelacak, tanya jawab, adegan, naskah penerbangan, dan konsistensi data
npm run typecheck
npm run build
```

Tanya jawab berjalan tanpa konfigurasi. Untuk jawaban dari model bahasa, isi `GROQ_API_KEY` (lihat `.env.example`); faktanya tetap dibatasi pada data di `src/data/`. Setiap permintaan menulis satu baris `[chat]` di log server berisi mode dan model yang dipakai, tanpa isi percakapan, sehingga mudah dicek apakah model bahasa sedang aktif.

## Struktur

```
src/scene/       mesin film scroll: lini waktu (urutan foto, gerak kamera, leburan) dan penggambar WebGL
src/scene/air/   adegan terbang: model pesawat, naskah kamera dan cahaya, penggambar pesawat dan langit
src/components/  tampilan tiap bagian halaman
src/data/        isi: perusahaan, paket, jadwal, pendaftaran contoh
src/lib/         mesin: biaya, pelacak, format, tanya jawab
src/app/         halaman, gaya, dan rute /api/chat
public/media/    foto untuk film (film/) dan untuk bagian halaman lainnya
tools/           skrip pengolah foto sumber menjadi potongan film; tools/plane/ untuk bahan adegan terbang
tests/           tes mesin dan konsistensi data
```

Foto di `public/media/` dihasilkan `tools/build_assets.py` dari foto sumber: potongan lebar dan tegak tiap adegan, papan nama kantor yang dipasang mengikuti perspektif dinding, dan gambar pratinjau tautan. Skrip itu hanya diperlukan kalau fotonya diganti.

Bahan adegan terbang dihasilkan tiga skrip di `tools/plane/`: `bake.ts` menghitung bayangan halus di lekuk-lekuk pesawat untuk tiap titik modelnya (oklusi ambien), `textures.py` menggambar livery, jendela, dan pintu ke tekstur pesawat, dan `plates.py` memotong foto langit. Ketiganya hanya diperlukan kalau model atau fotonya diubah.

Dibangun dengan Next.js 16, React 19, TypeScript, WebGL, dan CSS biasa.

## Kredit

Foto dari [Unsplash](https://unsplash.com), dipakai sesuai lisensinya:

- Kantor: Aalo Lens
- Bandara: Paul Cuoco
- Langit adegan terbang: Paws and Prints (padang rumput saat lepas landas), Emmanuel Appiah (lautan awan), Jerry Zhang (senja di atas awan), Jacek Jakubowski (magrib saat mendarat)
- Foto pengganti adegan terbang, tampil kalau pesawat tiga dimensi tidak bisa digambar: Artturi Jalli dan Jorgen Hendriksen (lepas landas), Solstice Hannan dan Benoît Deschasaux (di atas awan), undeadleigh dan Nellie Adamyan (senja), Etienne Jong dan Vansh Singh (mendarat)
- Masjidil Haram dari atas pada malam hari: Ben Latif
- Lengkung dan Ka'bah: yzn
- Ka'bah dan jemaah tawaf (penutup film dan "Makkah, malam"): Mseesquare Shahiq
- Masjid Nabawi: Sulthan Auliya
- Makkah senja: tasnim umar
- Serambi: Ali Kazal
- Gerbang pada gambar pratinjau tautan: Hushaan (@fromtinyisles)

Yang diubah dari foto aslinya: papan nama "Kafilah Zamrud" di foto kantor ditambahkan untuk proyek konsep ini (tempat aslinya bukan kantor travel); pada foto lepas landas versi layar lebar, nama maskapai dan nomor registrasi dihapus lalu fotonya dibalik kiri-kanan; potongan tegak foto penutup disambung warna gelap di bagian bawah sebagai tempat teks; foto padang rumput dipotong di bagian bawah dan dikaburkan sedikit, seperti latar di luar fokus lensa panjang; foto langit disambung dengan cerminannya di kiri dan kanan supaya sapuan kamera tidak kehabisan langit. Selebihnya hanya dipotong dan diperkecil.

Pesawat pada adegan terbang bukan foto. Modelnya dibangun dari kode di `src/scene/air/aircraft.ts` dan tidak meniru maskapai mana pun; landasan, lampu, bayangan, dan jejak uapnya juga digambar langsung.

Font: Fraunces, DM Sans, DM Mono, dan Amiri (SIL Open Font License).

## Lisensi

Hak cipta dilindungi, bukan open source. Lihat [LICENSE](LICENSE).
