import type { Text } from "../lib/types.ts";

/**
 * Identitas perusahaan. Kafilah Zamrud adalah nama rekaan untuk proyek konsep ini,
 * jadi alamat, nomor izin, dan angka di bawah hanyalah data contoh.
 */
export const site = {
  name: "Kafilah Zamrud",
  legal: "PT Kafilah Zamrud Wisata",
  tagline: { id: "Umrah & Haji Khusus", en: "Umrah & Special Hajj" } satisfies Text,
  since: 2009,
  /** false = situs masih berupa demo: muncul keterangan proyek konsep dan mesin pencari tidak mengindeks. */
  official: false,
  studio: { name: "ADFA STONES", url: "https://adfa-stones.vercel.app/?ref=kafilah-zamrud" },
  address: {
    street: "Jl. Wolter Monginsidi No. 46",
    area: "Kebayoran Baru",
    city: "Jakarta Selatan",
    postal: "12180",
  },
  hours: { id: "Senin sampai Sabtu, 08.30 sampai 17.00 WIB", en: "Monday to Saturday, 08:30 to 17:00 WIB" } satisfies Text,
  /** Sengaja kosong. Tanpa nomor, tautan WhatsApp membuka pilihan kontak milik pengunjung. */
  whatsapp: "",
  phoneLabel: "021-5550-0146",
  email: "salam@kafilahzamrud.example",
  /** Nomor izin contoh. Travel sungguhan wajib mencantumkan nomor izin PPIU dan PIHK dari Kementerian Agama. */
  licence: {
    ppiu: { id: "PPIU No. 00/2021 (contoh)", en: "PPIU No. 00/2021 (sample)" } satisfies Text,
    pihk: { id: "PIHK No. 00/2022 (contoh)", en: "PIHK No. 00/2022 (sample)" } satisfies Text,
  },
  assistant: "Safa",
} as const;

export const fullAddress = `${site.address.street}, ${site.address.area}, ${site.address.city} ${site.address.postal}`;
