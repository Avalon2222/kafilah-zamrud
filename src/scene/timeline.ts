export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const span = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Muncul di a sampai b, bertahan, lalu hilang di c sampai d. */
export const band = (p: number, a: number, b: number, c: number, d: number) => Math.min(smooth(span(p, a, b)), 1 - smooth(span(p, c, d)));

type Keys = readonly (readonly [number, number])[];

/** Nilai di antara titik kunci [posisi, nilai], dengan peralihan yang halus. */
export function keyed(u: number, keys: Keys): number {
  if (u <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [u1, v1] = keys[i]!;
    if (u <= u1) {
      const [u0, v0] = keys[i - 1]!;
      return lerp(v0, v1, smooth((u - u0) / (u1 - u0 || 1)));
    }
  }
  return keys[keys.length - 1]![1];
}

export type ShotKey = "kantor" | "bandara" | "lepas" | "awan" | "senja" | "darat" | "makkah" | "gerbang" | "kabah";

export type ShotState = {
  /** Titik foto yang berada di tengah layar (u dari kiri, v dari atas). */
  focusX: number;
  focusY: number;
  /** 1 = foto pas menutup layar. Selalu 1 atau lebih: foto tidak pernah mengecil di dalam layar. */
  zoom: number;
  /** 0..1, dipakai saat dua foto melebur. */
  alpha: number;
  /** 0..1, layar memutih: cahaya jendela atau awan yang ditembus pesawat. */
  white: number;
  /** 1 = terang penuh, 0 = gelap. Dipakai saat hari berganti malam. */
  dim: number;
};

export type Layer = { key: ShotKey; state: ShotState; /** Bagian layar yang digambar, dari kiri (0) ke kanan (1). */ clip?: [number, number] };

export const order: readonly ShotKey[] = ["kantor", "bandara", "lepas", "awan", "senja", "darat", "makkah", "gerbang", "kabah"];

/**
 * Rentang tiap foto pada posisi scroll 0..1. Dua foto bertetangga bertumpuk selama perpindahan,
 * dan tidak pernah ada tiga foto sekaligus.
 */
export const shots: Record<ShotKey, readonly [number, number]> = {
  kantor: [0, 0.184],
  bandara: [0.138, 0.313],
  lepas: [0.276, 0.428],
  awan: [0.391, 0.538],
  senja: [0.497, 0.639],
  darat: [0.603, 0.75],
  makkah: [0.713, 0.855],
  gerbang: [0.82, 0.966],
  kabah: [0.93, 1],
};

/** Kartu naik pesawat menyapu layar dari kanan ke kiri dan membawa foto bandara di belakangnya. */
export const wipe = [0.138, 0.184] as const;

/** Penerbangan berlangsung dari foto lepas landas sampai roda menyentuh landasan. */
export const flight = [0.294, 0.713] as const;
export const flightAt = (p: number) => span(p, flight[0], flight[1]);

/** Babak yang sedang berlangsung, 0 sampai 4: daftar, bandara, terbang, mendarat, Makkah. */
export function actAt(p: number): number {
  if (p < 0.161) return 0;
  if (p < flight[0]) return 1;
  if (p < 0.621) return 2;
  if (p < 0.731) return 3;
  return 4;
}

/** Rentang saat sebuah foto tampil sendirian: setelah leburan masuk selesai sampai leburan keluar mulai. */
export function solo(key: ShotKey): readonly [number, number] {
  const index = order.indexOf(key);
  const from = index > 0 ? shots[order[index - 1]!][1] : 0;
  const to = index < order.length - 1 ? shots[order[index + 1]!][0] : 1;
  return [from, to];
}

/**
 * Pita tampil untuk keterangan di atas sebuah foto: muncul setelah fotonya utuh dan hilang
 * tepat saat foto berikutnya mulai masuk. Bentuknya sama dengan atribut data-band.
 */
export function caption(key: ShotKey): string {
  const [from, to] = solo(key);
  return [from + 0.01, from + 0.027, to - 0.012, to + 0.004].map((value) => value.toFixed(3)).join(",");
}

const [takeoff, cruise, dusk, landing] = [solo("lepas"), solo("awan"), solo("senja"), solo("darat")];
const flownKeys: Keys = [[flight[0], 0], [takeoff[0], 0.002], [takeoff[1], 0.012], [cruise[0], 0.2], [cruise[1], 0.6], [dusk[0], 0.93], [dusk[1], 0.968], [landing[0], 0.994], [flight[1], 1]];
const altitudeKeys: Keys = [[flight[0], 0], [takeoff[0], 1500], [takeoff[1], 9000], [cruise[0], 38000], [cruise[1], 38000], [dusk[0], 34000], [dusk[1], 16000], [landing[0], 2400], [landing[1] - 0.012, 300], [flight[1], 0]];
const speedKeys: Keys = [[flight[0], 250], [takeoff[0], 330], [takeoff[1], 520], [cruise[0], 890], [cruise[1], 890], [dusk[0], 870], [dusk[1], 640], [landing[0], 300], [landing[1] - 0.012, 260], [flight[1], 240]];

// Angka yang sama untuk lapisan pesawat tiga dimensi: di sana pesawat masih melaju di landasan sampai
// rodanya lepas (0,349), menembus awan (0,412), turun menembus awan lagi (0,621), dan menyentuh landasan (0,69).
const flownAir: Keys = [[flight[0], 0], [0.349, 0.001], [0.412, 0.012], [0.447, 0.2], [0.497, 0.6], [0.548, 0.93], [0.596, 0.968], [0.621, 0.992], [0.69, 0.9995], [flight[1], 1]];
const altitudeAir: Keys = [[0.349, 0], [0.385, 550], [0.412, 1500], [0.447, 38000], [0.548, 38000], [0.596, 30000], [0.621, 1200], [0.652, 200], [0.69, 0]];
const speedAir: Keys = [[0.283, 20], [0.334, 270], [0.349, 300], [0.412, 480], [0.447, 890], [0.548, 890], [0.596, 760], [0.621, 420], [0.652, 290], [0.69, 260], [flight[1], 130], [0.748, 40]];

/**
 * Angka panel penerbangan mengikuti gambarnya: baru lepas landas, menjelajah di atas awan, turun saat
 * senja menjelang Jeddah, lalu mendarat. Sebagian besar jarak ditempuh saat adegan berganti, seperti
 * waktu yang dipercepat. `flown` adalah bagian jarak yang sudah ditempuh (0..1), ketinggian dalam kaki,
 * kecepatan dalam km/jam. `animated` dipakai selama yang tampil lapisan pesawat tiga dimensi, bukan fotonya.
 */
export function flightLog(p: number, animated = false): { flown: number; altitude: number; speed: number } {
  if (animated) return { flown: keyed(p, flownAir), altitude: keyed(p, altitudeAir), speed: keyed(p, speedAir) };
  return { flown: keyed(p, flownKeys), altitude: keyed(p, altitudeKeys), speed: keyed(p, speedKeys) };
}

/** Titik-titik penting adegan gerbang: talbiyah tampil selama langit malam masih memenuhi lengkung. */
export const gate = {
  talbiyah: [0.838, 0.85, 0.873, 0.884],
  tilt: [0.862, 0.91],
  through: 0.91,
} as const;

/** Lebar dibagi tinggi foto lepas landas versi layar lebar, dipakai untuk menaruh pesawat di kiri layar. */
const LEPAS_WIDE = 1.5;

type Move = { x: [number, number]; y: [number, number]; z: [number, number] };

/**
 * Gerak kamera tiap foto: geser dan maju pelan, seperti kamera di atas rel. Layar lebar dan
 * layar tegak memakai potongan foto yang berbeda, jadi titik fokusnya juga berbeda.
 */
const moves: Record<Exclude<ShotKey, "gerbang" | "kabah">, { wide: Move; tall: Move }> = {
  kantor: {
    wide: { x: [0.532, 0.532], y: [0.56, 0.53], z: [1, 1.16] },
    tall: { x: [0.51, 0.55], y: [0.56, 0.56], z: [1, 1.06] },
  },
  bandara: {
    wide: { x: [0.5, 0.5], y: [0.56, 0.44], z: [1, 1.3] },
    tall: { x: [0.47, 0.5], y: [0.56, 0.5], z: [1, 1.26] },
  },
  lepas: {
    wide: { x: [0.5, 0.5], y: [0.58, 0.55], z: [1.16, 1.1] },
    tall: { x: [0.48, 0.48], y: [0.6, 0.52], z: [1.1, 1] },
  },
  awan: {
    wide: { x: [0.5, 0.56], y: [0.52, 0.46], z: [1.05, 1.12] },
    tall: { x: [0.62, 0.5], y: [0.44, 0.54], z: [1.05, 1.12] },
  },
  senja: {
    wide: { x: [0.5, 0.5], y: [0.4, 0.58], z: [1.1, 1.1] },
    tall: { x: [0.4, 0.52], y: [0.44, 0.56], z: [1.1, 1.16] },
  },
  darat: {
    wide: { x: [0.52, 0.56], y: [0.46, 0.56], z: [1.06, 1.14] },
    tall: { x: [0.5, 0.5], y: [0.34, 0.46], z: [1.12, 1.2] },
  },
  makkah: {
    wide: { x: [0.5, 0.5], y: [0.3, 0.68], z: [1.04, 1.04] },
    tall: { x: [0.6, 0.52], y: [0.4, 0.6], z: [1.16, 1.2] },
  },
};

const still: ShotState = { focusX: 0.5, focusY: 0.5, zoom: 1, alpha: 1, white: 0, dim: 1 };

/** Naik dari a ke puncak di m, lalu turun lagi sampai b. */
const swell = (p: number, a: number, m: number, b: number) => (p < m ? smooth(span(p, a, m)) : 1 - smooth(span(p, m, b)));

/** Empat foto penerbangan. Selama pesawat tiga dimensi tampil, foto ini tidak dipakai. */
export const flightShots: readonly ShotKey[] = ["lepas", "awan", "senja", "darat"];

/**
 * Menyusun gambar untuk satu posisi scroll. `view` adalah lebar dibagi tinggi layar,
 * `intro` berjalan 0..1 setelah foto pertama siap supaya pembuka terasa hidup. `staged` benar selama
 * adegan terbang digambar oleh lapisan pesawat tiga dimensi: foto penerbangan dilewati, supaya tidak
 * ada dua pesawat yang berbeda saling membayang di awal dan akhir adegan.
 */
export function compose(p: number, view: number, intro: number, staged = false): Layer[] {
  const tall = view < 0.8;
  const layers: Layer[] = [];

  for (let index = 0; index < order.length; index++) {
    const key = order[index]!;
    const [from, to] = shots[key];
    const last = index === order.length - 1;
    if (p < from || (last ? p > to : p >= to)) continue;
    if (staged && flightShots.includes(key)) continue;

    const state: ShotState = { ...still };
    // Foto melebur masuk selama bertumpuk dengan foto sebelumnya. Bandara masuk lewat sapuan kartu.
    const before = index > 0 ? shots[order[index - 1]!][1] : from;
    if (index > 1) state.alpha = smooth(span(p, from, before));

    if (key === "gerbang") {
      // Langit malam di dalam lengkung, lalu kamera turun sampai Ka'bah berada di tengah dan berhenti di sana.
      const down = smooth(span(p, gate.tilt[0], gate.tilt[1]));
      const through = smooth(span(p, gate.through, to));
      state.focusX = tall ? lerp(0.5, 0.48, through) : 0.485;
      state.focusY = tall ? lerp(lerp(0.5, 0.6, down), 0.7, through) : lerp(0.36, 0.735, down);
      state.zoom = tall ? lerp(lerp(1, 1.12, down), 1.5, through) : 1;
    } else if (key === "kabah") {
      // Ka'bah muncul sebesar dan di titik yang sama dengan yang terlihat dari lengkung,
      // lalu kamera mundur sampai seluruh pelataran dan jemaah yang tawaf terlihat.
      const open = smooth(span(p, from + 0.01, 1));
      state.focusX = tall ? 0.5 : lerp(0.493, 0.5, open);
      state.focusY = tall ? lerp(0.405, 0.57, open) : lerp(0.522, 0.66, open);
      state.zoom = tall ? lerp(1.36, 1, open) : lerp(1.75, 1, open);
    } else {
      const move = tall ? moves[key].tall : moves[key].wide;
      const t = span(p, from, to);
      state.focusX = lerp(move.x[0], move.x[1], t);
      state.focusY = lerp(move.y[0], move.y[1], t);
      state.zoom = lerp(move.z[0], move.z[1], t);
    }

    if (key === "lepas" && !tall) {
      // Pesawat berada di kiri layar supaya panel penerbangan dan keterangan di kanan tidak menutupinya.
      const shown = Math.min(1, view / LEPAS_WIDE) / state.zoom;
      state.focusX = Math.max(0.105, 0.62 - 0.57 * shown) + shown / 2;
    }

    if (key === "kantor") state.zoom += (1 - intro) * (1 - intro) * 0.07;
    // Kamera maju ke jendela terminal; cahaya di luar memenuhi layar, lalu yang terlihat langit.
    if (key === "bandara" || key === "lepas") state.white = 0.55 * swell(p, 0.269, 0.3, 0.337);
    // Pesawat menembus awan.
    if (key === "lepas" || key === "awan") state.white = Math.max(state.white, 0.8 * swell(p, 0.375, 0.41, 0.449));
    // Matahari turun: cahaya siang berubah menjadi senja, lalu senja di landasan.
    if (key === "awan" || key === "senja") state.white = Math.max(state.white, 0.55 * swell(p, 0.489, 0.518, 0.547));
    if (key === "senja" || key === "darat") state.white = Math.max(state.white, 0.45 * swell(p, 0.596, 0.621, 0.648));
    // Terang lampu pelataran saat pandangan terbuka.
    if (key === "gerbang" || key === "kabah") state.white = Math.max(state.white, 0.34 * swell(p, 0.925, 0.948, 0.972));
    // Senja habis di landasan Jeddah, malam sudah turun saat tiba di Makkah.
    if (key === "darat") state.dim = 1 - 0.88 * smooth(span(p, 0.699, 0.737));
    if (key === "makkah") state.dim = lerp(0.16, 1, smooth(span(p, 0.721, 0.771)));

    const layer: Layer = { key, state };
    if (key === "bandara") {
      const edge = 1 - smooth(span(p, wipe[0], wipe[1]));
      if (edge > 0) layer.clip = [edge, 1];
    }
    layers.push(layer);
  }

  // Foto paling bawah selalu utuh; yang melebur hanya foto di atasnya.
  if (staged && layers[0]) layers[0].state.alpha = 1;
  return layers;
}

/** Foto yang sedang tampil pada posisi scroll ini. */
export function visible(p: number): ShotKey[] {
  return order.filter((key, index) => p >= shots[key][0] && (index === order.length - 1 ? p <= shots[key][1] : p < shots[key][1]));
}

/**
 * Foto yang perlu ada di memori: yang sedang tampil dan tetangganya di kedua arah.
 * Yang lain dilepas supaya memori ponsel tidak penuh.
 */
export function wanted(p: number): ShotKey[] {
  const shown = visible(p).map((key) => order.indexOf(key));
  const first = Math.max(0, Math.min(...shown) - 1);
  const final = Math.min(order.length - 1, Math.max(...shown) + 1);
  return order.slice(first, final + 1);
}
