# Kafilah Zamrud

**Scroll to depart.** Website travel umrah dan haji khusus yang perjalanannya ikut berjalan saat halaman di-scroll: garis emas di kantor pendaftaran berubah menjadi foto, kamera pindah ke bandara, pesawat lepas landas dan menembus awan, mendarat di Jeddah saat senja, lalu berakhir di depan Ka'bah. Di bawahnya ada kalkulator biaya, jadwal keberangkatan, simulasi manasik, pelacak pendaftaran, dan asisten tanya jawab yang bisa berhitung.

> **Proyek konsep** rancangan [ADFA STONES](https://adfa-stones.vercel.app/?ref=kafilah-zamrud). Kafilah Zamrud adalah nama rekaan. Alamat, nomor izin, paket, harga, jadwal, jemaah, dan testimoni di dalamnya adalah data contoh untuk memperlihatkan cara kerja situsnya.

Demo: [kafilah-zamrud.vercel.app](https://kafilah-zamrud.vercel.app)

![Beranda](docs/screenshots/beranda.jpg)

## 🇬🇧 In English

A concept website for an umrah and hajj travel agency. "Kafilah Zamrud" is a made-up company, and every address, licence number, package, price, date and testimonial is sample data; the page says so itself.

The opening is a scroll-driven journey rendered in the browser, in five acts. A gold line drawing of the registration office fills in and becomes the photograph, a boarding pass slides out, and the view wipes across to the airport terminal. From there a 3D aircraft takes off, climbs through the cloud layer, cruises above it while the light turns from morning to dusk, and lands on a lit runway in Jeddah. The last two acts walk through an arch towards the Grand Mosque and settle on the Kaaba. A counter at the bottom of the screen shows the distance left to the Kaaba, from 7,917 km down to the last few hundred metres. Everything is built from still photographs, line drawings, depth maps and one small aircraft model generated in code, so there is no video to download.

Below the journey: seven packages with a route map and day-by-day itinerary; twenty departures with seats left; a cost calculator (pilgrims, room sharing, extras, deposit and interest-free instalments) with a shareable link; an interactive manasik guide where you count the seven circuits of tawaf and the seven trips of sa'i; a packing and documents checklist saved on your device; a registration tracker with eight stages, payments and documents; and a registration form that writes the WhatsApp message for you. The chat assistant turns "zamrud umrah for 2 in a double room, leaving in March" into a cost card that fills in the calculator, and a tracking code into a status card. Figures always come from the pricing engine, never from the language model, and questions about religious rulings are passed to a human guide.

Indonesian by default, English with one click. No trackers, no third-party requests, self-hosted fonts.

## Adegan scroll

| | |
| --- | --- |
| ![Garis menjadi foto](docs/screenshots/garis.jpg) | ![Bandara](docs/screenshots/bandara.jpg) |
| **01 Daftar.** Kantor pendaftaran mula-mula hanya garis emas di atas kertas gelap. Garisnya terisi menjadi foto, kartu naik pesawat keluar, lalu layar bergeser ke bandara. | **02 Bandara.** Terminal keberangkatan dengan papan jadwal. Kamera maju pelan ke arah jendela sebelum adegan berpindah ke landasan. |
| ![Terbang](docs/screenshots/terbang.jpg) | ![Mendarat](docs/screenshots/mendarat.jpg) |
| **03 Terbang.** Pesawat tiga dimensi lepas landas, menembus awan, dan menjelajah di atasnya. Panel di layar menampilkan ketinggian, kecepatan, sisa jarak, dan jam di Jakarta serta Jeddah. | **04 Mendarat.** Cahaya berubah dari pagi ke senja selama penerbangan. Pesawat turun ke landasan yang lampunya sudah menyala. |
| ![Talbiyah](docs/screenshots/talbiyah.jpg) | ![Makkah](docs/screenshots/makkah.jpg) |
| **05 Makkah.** Dari balik lengkung gerbang, Ka'bah mulai terlihat dan talbiyah muncul di layar. | **Sampai.** Kamera turun dari menara ke pelataran dan berhenti di Ka'bah, lalu halaman berlanjut ke paket. |

Cara kerjanya:

- Tidak ada video. Empat adegan foto masing-masing memakai tiga berkas: foto, gambar garis, dan peta kedalaman. Shader menggambar garisnya lebih dulu, lalu mengisinya menjadi foto mengikuti posisi scroll.
- Peta kedalaman membuat benda dekat bergerak lebih cepat daripada yang jauh saat kamera maju, jadi foto diam terasa punya ruang.
- Penerbangan adalah adegan tiga dimensi (three.js). Badan, sayap, mesin, dan ekor pesawat dibentuk dari kode, tanpa berkas model. Awan, daratan, landasan, dan lampunya juga digambar dari kode.
- Angka di layar bukan hiasan: jarak ke Ka'bah dihitung dari koordinat kantor, bandara, Jeddah, dan Makkah, dan berkurang seiring perjalanan.
- Di layar tegak (HP), tiap adegan memakai titik fokus dan pembesaran sendiri supaya subjeknya tetap di tengah.
- Gambar dimuat menjelang adegannya dan dilepas setelah lewat, supaya memori ponsel tidak penuh.
- Tanpa WebGL, adegan diganti gambar diam dan seluruh isi tetap terbaca. Pengaturan *reduce motion* dihormati, dan ada tautan "Lewati animasi" untuk pengguna keyboard.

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

<img src="docs/screenshots/hp-kantor.jpg" width="200" alt="Adegan kantor di HP"> <img src="docs/screenshots/hp-terbang.jpg" width="200" alt="Adegan terbang di HP"> <img src="docs/screenshots/hp-makkah.jpg" width="200" alt="Adegan Makkah di HP"> <img src="docs/screenshots/hp-manasik.jpg" width="200" alt="Manasik di HP">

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
npm test          # 53 tes untuk mesin biaya, jadwal, pelacak, tanya jawab, adegan, dan konsistensi data
npm run typecheck
npm run build
```

Tanya jawab berjalan tanpa konfigurasi. Untuk jawaban dari model bahasa, isi `GROQ_API_KEY` (lihat `.env.example`); faktanya tetap dibatasi pada data di `src/data/`. Setiap permintaan menulis satu baris `[chat]` di log server berisi mode dan model yang dipakai, tanpa isi percakapan, sehingga mudah dicek apakah model bahasa sedang aktif.

## Struktur

```
src/scene/       mesin adegan scroll (three.js): foto, penerbangan, pesawat, dan lini waktu
src/components/  tampilan tiap bagian halaman
src/data/        isi: perusahaan, paket, jadwal, pendaftaran contoh
src/lib/         mesin: biaya, pelacak, format, tanya jawab
src/app/         halaman, gaya, dan rute /api/chat
public/media/    foto, gambar garis, dan peta kedalaman
tools/           skrip pengolah foto sumber menjadi bahan adegan
tests/           tes mesin dan konsistensi data
```

Bahan adegan di `public/media/` dihasilkan `tools/build_assets.py` dari foto sumber: gambar garis dari deteksi segmen garis, peta kedalaman dari model kedalaman, dan papan nama kantor yang dipasang mengikuti perspektif dinding. Skrip itu hanya diperlukan kalau fotonya diganti.

Dibangun dengan Next.js 16, React 19, TypeScript, three.js, dan CSS biasa.

## Kredit

Foto dari [Unsplash](https://unsplash.com), dipakai sesuai lisensinya:

- Kantor: Aalo Lens
- Bandara: Paul Cuoco
- Gerbang Masjidil Haram: Hushaan (@fromtinyisles)
- Ka'bah dan pelataran: ekrem osmanoglu
- Masjid Nabawi: Sulthan Auliya
- Makkah senja: tasnim umar
- Makkah malam: Mseesquare Shahiq
- Serambi: Ali Kazal

Papan nama "Kafilah Zamrud" di foto kantor ditambahkan untuk proyek konsep ini; tempat aslinya bukan kantor travel. Font: Fraunces, DM Sans, DM Mono, dan Amiri (SIL Open Font License).

## Lisensi

[MIT](LICENSE)
