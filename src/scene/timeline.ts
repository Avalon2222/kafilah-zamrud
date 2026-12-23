import type { FlightState } from "./flight.ts";
import type { PhotoState } from "./photo.ts";

export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const span = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Muncul di a sampai b, bertahan, lalu hilang di c sampai d. */
export const band = (p: number, a: number, b: number, c: number, d: number) => Math.min(smooth(span(p, a, b)), 1 - smooth(span(p, c, d)));

export type PhotoKey = "kantor" | "bandara" | "gerbang" | "haram";

export type Layer =
  | { kind: "photo"; key: PhotoKey; state: PhotoState; /** Bagian layar yang digambar, dari kiri (0) ke kanan (1). */ clip?: [number, number] }
  | { kind: "flight"; state: FlightState };

/** Batas tiap babak pada posisi scroll 0..1. */
export const acts = {
  kantor: [0, 0.2] as const,
  wipe: [0.15, 0.2] as const,
  bandara: [0.15, 0.345] as const,
  terbang: [0.335, 0.776] as const,
  gerbang: [0.776, 0.925] as const,
  haram: [0.925, 1] as const,
};

/** Titik di sepanjang penerbangan (0..1) untuk posisi scroll tertentu. */
export const flightAt = (p: number) => span(p, acts.terbang[0], 0.772);

/** Babak yang sedang berlangsung, 0 sampai 4. */
export function actAt(p: number): number {
  if (p < 0.175) return 0;
  if (p < 0.34) return 1;
  if (p < 0.655) return 2;
  if (p < acts.gerbang[0]) return 3;
  return 4;
}

const base: PhotoState = { focusX: 0.5, focusY: 0.5, zoom: 1, push: 0, sketch: 1, reveal: 1, originX: 0.5, originY: 0.5, flash: 0, dim: 1, bleed: 0 };

const ASPECT = { gerbang: 2400 / 2999, haram: 2000 / 3000 };

/**
 * Menyusun gambar untuk satu posisi scroll. `view` adalah lebar dibagi tinggi layar,
 * `intro` berjalan 0..1 setelah adegan pertama siap supaya garis emas tergambar sendiri.
 */
export function compose(p: number, view: number, intro: number): Layer[] {
  const tall = view < 0.8;
  const layers: Layer[] = [];

  if (p < acts.kantor[1]) {
    const move = smooth(span(p, 0, acts.kantor[1]));
    const state: PhotoState = {
      ...base,
      focusX: tall ? lerp(0.44, 0.555, move) : 0.532,
      focusY: tall ? 0.56 : lerp(0.56, 0.53, move),
      zoom: lerp(1, tall ? 1.1 : 1.16, move),
      push: lerp(0, 0.16, move),
      sketch: Math.max(smooth(intro), span(p, 0, 0.02)),
      reveal: smooth(span(p, 0.028, 0.105)),
      originX: 0.533,
      originY: 0.45,
    };
    layers.push({ kind: "photo", key: "kantor", state });
  }

  if (p >= acts.bandara[0] && p < acts.bandara[1]) {
    const edge = 1 - smooth(span(p, acts.wipe[0], acts.wipe[1]));
    const move = smooth(span(p, 0.2, acts.bandara[1]));
    const state: PhotoState = {
      ...base,
      focusX: 0.5,
      focusY: lerp(0.56, 0.43, move),
      zoom: lerp(1, tall ? 1.5 : 1.85, move * move),
      push: lerp(0, 0.2, move),
      sketch: 1,
      reveal: smooth(span(p, 0.19, 0.24)),
      originX: 0.5,
      originY: 0.45,
      flash: smooth(span(p, 0.312, 0.343)),
    };
    layers.push({ kind: "photo", key: "bandara", state, ...(edge > 0 ? { clip: [edge, 1] as [number, number] } : {}) });
  }

  if (p >= acts.terbang[0] && p < acts.terbang[1]) {
    layers.push({
      kind: "flight",
      state: { u: flightAt(p), flash: 1 - smooth(span(p, acts.terbang[0], 0.368)), dim: 1 - smooth(span(p, 0.762, acts.terbang[1])) },
    });
  }

  if (p >= acts.gerbang[0] && p < acts.gerbang[1]) {
    const move = smooth(span(p, 0.818, 0.92));
    // Gerbang tampil utuh sebagai portal di tengah gelap, lalu kamera maju melewati lengkungnya.
    const whole = ASPECT.gerbang / view / 1.06;
    const start = tall ? 0.84 : Math.min(1, whole);
    const state: PhotoState = {
      ...base,
      focusX: 0.47,
      focusY: lerp(0.5, tall ? 0.57 : 0.6, move),
      zoom: lerp(start, tall ? 1.3 : 1.1, move),
      push: lerp(0, 0.42, move),
      sketch: smooth(span(p, acts.gerbang[0], 0.798)),
      reveal: smooth(span(p, 0.796, 0.845)),
      originX: 0.46,
      originY: 0.43,
      dim: smooth(span(p, acts.gerbang[0] - 0.002, 0.782)),
      flash: smooth(span(p, 0.893, acts.gerbang[1])),
    };
    layers.push({ kind: "photo", key: "gerbang", state });
  }

  if (p >= acts.haram[0]) {
    const move = smooth(span(p, acts.haram[0], 0.99));
    // Foto berhenti di atas teks penutup, jadi Ka'bah tetap terlihat utuh di layar tegak maupun lebar.
    const state: PhotoState = {
      ...base,
      focusX: tall ? lerp(0.5, 0.555, move) : 0.5,
      focusY: tall ? lerp(0.4, 0.86, move) : lerp(0.2, 0.82, move),
      zoom: tall ? lerp(1, 1.5, move) : lerp(1.0, 1.05, move),
      push: 0.1,
      bleed: tall ? 0.3 : 0.12,
      flash: 1 - smooth(span(p, acts.haram[0], 0.956)),
    };
    layers.push({ kind: "photo", key: "haram", state });
  }

  return layers;
}

/** Foto yang perlu ada di memori untuk posisi scroll ini. Yang lain boleh dilepas. */
export function wanted(p: number): { photos: PhotoKey[]; flight: boolean } {
  const photos: PhotoKey[] = [];
  if (p < 0.4) photos.push("kantor", "bandara");
  if (p > 0.6) photos.push("gerbang", "haram");
  return { photos, flight: p > 0.1 && p < 0.86 };
}
