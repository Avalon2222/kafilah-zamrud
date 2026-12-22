import { monthsToPay } from "../data/departures.ts";
import type { Departure } from "../data/departures.ts";
import { addonIds, addons, findPackage, packages } from "../data/packages.ts";
import type { AddonId, Package } from "../data/packages.ts";

export type Room = "quad" | "triple" | "double";
export const rooms: Room[] = ["quad", "triple", "double"];
export const roomSize: Record<Room, number> = { quad: 4, triple: 3, double: 2 };

export type QuoteInput = {
  packageId: string;
  pilgrims: number;
  room: Room;
  addons: AddonId[];
};

export type Quote = {
  input: QuoteInput;
  pack: Package;
  /** Rincian per orang. */
  lines: { id: "paket" | "kamar" | AddonId; amount: number }[];
  perPerson: number;
  total: number;
  deposit: number;
  remaining: number;
};

export const MAX_PILGRIMS = 20;

/** Merapikan masukan: paket yang tidak dikenal diganti paket pertama, jumlah jemaah dijaga 1 sampai 20. */
export function cleanInput(raw: Partial<QuoteInput>): QuoteInput {
  const pack = findPackage(raw.packageId ?? "") ?? packages[0]!;
  const pilgrims = Math.min(MAX_PILGRIMS, Math.max(1, Math.round(Number(raw.pilgrims) || 1)));
  const room = rooms.includes(raw.room as Room) ? (raw.room as Room) : "quad";
  // Layanan yang sudah termasuk di paket tidak dihitung dua kali.
  const chosen = addonIds.filter((id) => (raw.addons ?? []).includes(id) && !pack.included.includes(id));
  return { packageId: pack.id, pilgrims, room, addons: chosen };
}

/** Menghitung biaya dari harga paket, pilihan kamar, dan layanan tambahan. */
export function quote(raw: Partial<QuoteInput>): Quote {
  const input = cleanInput(raw);
  const pack = findPackage(input.packageId)!;
  const lines: Quote["lines"] = [{ id: "paket", amount: pack.price }];
  if (input.room !== "quad") lines.push({ id: "kamar", amount: pack.rooms[input.room] });
  for (const id of input.addons) lines.push({ id, amount: addons[id].price });
  const perPerson = lines.reduce((sum, line) => sum + line.amount, 0);
  const total = perPerson * input.pilgrims;
  const deposit = pack.deposit * input.pilgrims;
  return { input, pack, lines, perPerson, total, deposit, remaining: total - deposit };
}

export type SavingsPlan = { months: number; monthly: number } | null;

/**
 * Rencana cicilan sisa biaya sampai batas pelunasan. Null kalau waktunya kurang dari satu bulan,
 * artinya sisa biaya dilunasi sekaligus.
 */
export function savingsPlan(result: Quote, departure: Departure | undefined, today: string): SavingsPlan {
  if (!departure) return null;
  const months = monthsToPay(departure.date, today);
  if (months < 1) return null;
  const monthly = Math.ceil(result.remaining / months / 50_000) * 50_000;
  return { months, monthly };
}

/** Paket yang harga per orangnya masuk anggaran, dari yang paling mendekati anggaran. */
export function withinBudget(budgetPerPerson: number): Package[] {
  return packages.filter((pack) => pack.price <= budgetPerPerson).sort((a, b) => b.price - a.price);
}

/** Masukan kalkulator dari parameter URL: ?paket=zamrud&jemaah=2&kamar=double&tambah=kereta,asuransi */
export function inputFromQuery(query: URLSearchParams): Partial<QuoteInput> | null {
  if (!query.has("paket") && !query.has("jemaah")) return null;
  return {
    packageId: query.get("paket") ?? undefined,
    pilgrims: Number(query.get("jemaah")) || undefined,
    room: (query.get("kamar") as Room) ?? undefined,
    addons: (query.get("tambah") ?? "").split(",").filter(Boolean) as AddonId[],
  };
}

export function queryFromInput(input: QuoteInput): string {
  const query = new URLSearchParams({ paket: input.packageId, jemaah: String(input.pilgrims), kamar: input.room });
  if (input.addons.length) query.set("tambah", input.addons.join(","));
  return query.toString();
}
