import { stepOrder } from "../data/tracker.ts";
import type { Booking, StepId } from "../data/tracker.ts";
import { daysBetween } from "./format.ts";

/** Kode lacak di dalam sebuah kalimat: "cek kz 2611" menjadi "KZ-2611". */
export function readCode(text: string): string | null {
  const match = text.match(/\bkz[\s-]?(\d{4})\b/i);
  return match ? `KZ-${match[1]}` : null;
}

export type BookingView = {
  paid: number;
  remaining: number;
  paidShare: number;
  done: number;
  /** 0 sampai 100. */
  progress: number;
  active: StepId | null;
  missingDocs: number;
  /** Hari menuju keberangkatan. Negatif berarti tanggalnya sudah lewat. */
  daysLeft: number;
};

/** Ringkasan satu pemesanan: pembayaran, tahap yang sudah selesai, dan hitung mundur. */
export function summarize(booking: Booking, today: string): BookingView {
  const paid = booking.payments.reduce((sum, item) => sum + item.amount, 0);
  const done = stepOrder.filter((id) => booking.steps[id].state === "done").length;
  const active = stepOrder.find((id) => booking.steps[id].state === "active") ?? null;
  return {
    paid,
    remaining: Math.max(0, booking.total - paid),
    paidShare: Math.min(100, Math.round((paid / booking.total) * 100)),
    done,
    progress: Math.round(((done + (active ? 0.5 : 0)) / stepOrder.length) * 100),
    active,
    missingDocs: booking.documents.filter((item) => !item.ok).length,
    daysLeft: daysBetween(today, booking.date),
  };
}
