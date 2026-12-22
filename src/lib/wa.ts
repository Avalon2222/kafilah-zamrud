import { airports, findDeparture } from "../data/departures.ts";
import { addons } from "../data/packages.ts";
import { site } from "../data/site.ts";
import { longDate, rupiah } from "./format.ts";
import { quote } from "./price.ts";
import type { QuoteInput } from "./price.ts";
import type { Lang } from "./types.ts";

export type Registration = Partial<QuoteInput> & { name: string; phone: string; city?: string; departureId?: string; note?: string };

const roomNames = { quad: { id: "berempat", en: "quad" }, triple: { id: "bertiga", en: "triple" }, double: { id: "berdua", en: "double" } };

/** Pesan pendaftaran yang siap dikirim lewat WhatsApp. Angkanya dihitung mesin yang sama dengan kalkulator. */
export function registrationMessage(form: Registration, lang: Lang): string {
  const id = lang === "id";
  const result = quote(form);
  const departure = form.departureId ? findDeparture(form.departureId) : undefined;
  const extras = result.input.addons.map((item) => addons[item].name[lang]).join(", ");
  const lines = [
    id ? `Assalamualaikum ${site.name}, saya ingin mendaftar.` : `Assalamualaikum ${site.name}, I would like to register.`,
    "",
    `${id ? "Nama" : "Name"}: ${form.name.trim()}`,
    `${id ? "Nomor WhatsApp" : "WhatsApp number"}: ${form.phone.trim()}`,
    ...(form.city?.trim() ? [`${id ? "Kota" : "City"}: ${form.city.trim()}`] : []),
    `${id ? "Paket" : "Package"}: ${result.pack.name[lang]} (${result.pack.days} ${id ? "hari" : "days"})`,
    ...(departure ? [`${id ? "Berangkat" : "Departure"}: ${longDate(departure.date, lang)}, ${airports[departure.from]} (${departure.id})`] : []),
    `${id ? "Jemaah" : "Pilgrims"}: ${result.input.pilgrims} · ${id ? `kamar ${roomNames[result.input.room].id}` : `${roomNames[result.input.room].en} room`}`,
    ...(extras ? [`${id ? "Tambahan" : "Extras"}: ${extras}`] : []),
    `${id ? "Perkiraan biaya" : "Estimated cost"}: ${rupiah(result.total, lang)} (${id ? "uang muka" : "deposit"} ${rupiah(result.deposit, lang)})`,
    ...(form.note?.trim() ? [`${id ? "Catatan" : "Note"}: ${form.note.trim()}`] : []),
  ];
  return lines.join("\n");
}

/** Tanpa nomor (situs konsep), WhatsApp membuka pilihan kontak milik pengunjung. */
export function whatsappUrl(message: string): string {
  const number = site.whatsapp.replace(/\D/g, "");
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
