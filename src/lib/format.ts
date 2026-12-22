import type { Lang } from "./types.ts";

const locale = (lang: Lang) => (lang === "id" ? "id-ID" : "en-US");

export function number(value: number, lang: Lang = "id", digits = 0): string {
  return value.toLocaleString(locale(lang), { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

/** Rupiah penuh: Rp31.900.000. */
export function rupiah(value: number, lang: Lang = "id"): string {
  return `Rp${number(Math.round(value), lang)}`;
}

/** Rupiah ringkas: Rp31,9 juta, Rp228 juta. */
export function rupiahShort(value: number, lang: Lang = "id"): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `Rp${number(value / 1e9, lang, 2)} ${lang === "id" ? "miliar" : "billion"}`;
  if (abs >= 1e6) return `Rp${number(value / 1e6, lang, abs >= 1e8 ? 0 : 1)} ${lang === "id" ? "juta" : "million"}`;
  return rupiah(value, lang);
}

const monthsId = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const monthsEn = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const monthName = (month: number, lang: Lang = "id", short = false) => {
  const name = (lang === "id" ? monthsId : monthsEn)[month - 1]!;
  return short ? name.slice(0, 3).replace("Agu", "Agu") : name;
};

/** Tanggal ISO (2027-01-09) menjadi "9 Jan 2027". */
export function shortDate(iso: string, lang: Lang = "id"): string {
  const [year, month, day] = iso.split("-").map(Number) as [number, number, number];
  const name = monthName(month, lang, true);
  return lang === "id" ? `${day} ${name} ${year}` : `${name} ${day}, ${year}`;
}

/** Tanggal ISO menjadi "9 Januari 2027". */
export function longDate(iso: string, lang: Lang = "id"): string {
  const [year, month, day] = iso.split("-").map(Number) as [number, number, number];
  return lang === "id" ? `${day} ${monthName(month, lang)} ${year}` : `${monthName(month, lang)} ${day}, ${year}`;
}

/** Hari ini menurut waktu Jakarta, format ISO. */
export function todayJakarta(now: Date = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

/** Selisih hari dari a ke b. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function meters(value: number, lang: Lang = "id"): string {
  return value >= 1000 ? `${number(value / 1000, lang, 1)} km` : `${number(value, lang)} m`;
}

/** Tanggal ISO yang digeser sekian hari. */
export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
