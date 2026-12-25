import { clamp01, keyed, lerp, smooth, span } from "../timeline.ts";
import { ENGINE, GROUND, MAIN_GEAR, NOSE, SEMISPAN, flexLift } from "./aircraft.ts";
import type { Aircraft } from "./aircraft.ts";
import type { Ground, Light, Plate, SkyFrame, Sprite } from "./skyshot.ts";
import { add, aim, compose, dot, length, mix3, normalize, project, rotation, scale, sub, transformPoint, translation } from "./space.ts";
import type { Camera, Mat4, Vec3 } from "./space.ts";

/**
 * Naskah adegan terbang: untuk tiap posisi scroll, di mana pesawat berada, dari mana kamera melihatnya,
 * seperti apa cahayanya, dan foto langit mana yang jadi latar. Semuanya hitungan murni tanpa layar,
 * jadi bisa diuji.
 *
 * Ada tiga babak dengan dunia masing-masing. Pergantian dunia selalu terjadi saat layar putih penuh,
 * yaitu ketika pesawat menembus awan:
 *   lepas landas (siang, landasan) → jelajah (lautan awan, siang lalu senja) → mendarat (magrib, landasan)
 */

/** Rentang posisi scroll selama lapisan pesawat tampil. */
export const air = [0.283, 0.748] as const;
/** Layar putih penuh: pesawat masuk awan setelah lepas landas, lalu turun menembus awan menjelang Jeddah. */
export const cloud = [0.412, 0.621] as const;
/** Saat roda lepas dari landasan dan saat roda menyentuh landasan. */
export const liftoff = 0.349;
export const touchdown = 0.69;

export type Scene = "lepas" | "awan" | "senja" | "darat";
export type PlateKey = "padang" | "lautan" | "emas" | "magrib";

/** Kotak pada layar dalam pecahan lebar dan tinggi, titik nol di kiri atas. */
export type Box = { left: number; top: number; right: number; bottom: number };

export type Stage = {
  /** Lebar dibagi tinggi layar. */
  view: number;
  /** Ruang kosong untuk pesawat pada tiap adegan, di luar panel penerbangan dan kartu keterangan. */
  boxes: Record<Scene, Box>;
  /** Tinggi layar (0 = tepi atas) tempat matahari sebaiknya berada pada adegan senja, di luar panel. */
  sun?: number;
  /** Detik berjalan, untuk gerak kecil yang membuat adegan terasa hidup. 0 = diam sepenuhnya. */
  time: number;
  /** Layar tegak (ponsel): foto latar memakai potongan persegi. */
  upright: boolean;
};

/**
 * Tiap foto latar: letak garis cakrawala (0 = tepi atas), sudut tegak yang dicakup tinggi foto, dan
 * rasio lebar terhadap tinggi untuk potongan lebar dan potongan ponsel.
 */
export const plates: Record<PlateKey, { horizon: number; span: number; wide: number; tall: number; sunAbove?: number }> = {
  padang: { horizon: 0.6425, span: 0.555, wide: 2880 / 1498, tall: 2880 / 1498 },
  lautan: { horizon: 0.3025, span: 0.82, wide: 1.5, tall: 1 },
  // Matahari pada foto senja berada tepat di tengah lebarnya, sekitar enam derajat di atas hamparan awan.
  emas: { horizon: 0.55, span: 0.82, wide: 4 / 3, tall: 1, sunAbove: 0.1 },
  magrib: { horizon: 0.957, span: 0.56, wide: 1.5, tall: 1 },
};

const rad = (degrees: number) => (degrees * Math.PI) / 180;
type Keys = readonly (readonly [number, number])[];

/** Kurva halus yang melewati titik kunci tanpa berhenti di tiap titik, untuk gerak kamera yang mengalir. */
export function curve(p: number, keys: Keys): number {
  const last = keys.length - 1;
  if (p <= keys[0]![0]) return keys[0]![1];
  if (p >= keys[last]![0]) return keys[last]![1];
  let i = 0;
  while (i < last - 1 && p >= keys[i + 1]![0]) i++;
  const slope = (a: number, b: number) => (keys[b]![1] - keys[a]![1]) / (keys[b]![0] - keys[a]![0]);
  const [x0, y0] = keys[i]!;
  const [x1, y1] = keys[i + 1]!;
  const m0 = i > 0 ? slope(i - 1, i + 1) : slope(i, i + 1);
  const m1 = i + 2 <= last ? slope(i, i + 2) : slope(i, i + 1);
  const h = x1 - x0;
  const t = (p - x0) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m1;
}

const overlaps = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/**
 * Kotak kosong terbaik untuk pesawat: di dalam `bounds`, tidak menyentuh satu pun `obstacles`
 * (panel dan kartu), dan memberi pesawat ukuran terbesar. `shape` adalah lebar dibagi tinggi
 * pesawat di layar. `low` memberi nilai lebih pada kotak yang letaknya rendah di layar.
 */
export function freeBox(obstacles: Box[], bounds: Box, view: number, shape: number, gap = 0.02, low = 0): Box {
  const blocks = obstacles.filter((box) => box.right > box.left && box.bottom > box.top && overlaps(box, bounds));
  const xs = [bounds.left, bounds.right];
  const ys = [bounds.top, bounds.bottom];
  for (const box of blocks) {
    xs.push(box.left - gap / view, box.right + gap / view);
    ys.push(box.top - gap, box.bottom + gap);
  }
  let best = bounds;
  let bestScore = -1;
  for (const left of xs) {
    for (const right of xs) {
      if (right - left < 0.05 || left < bounds.left - 1e-6 || right > bounds.right + 1e-6) continue;
      for (const top of ys) {
        for (const bottom of ys) {
          if (bottom - top < 0.05 || top < bounds.top - 1e-6 || bottom > bounds.bottom + 1e-6) continue;
          const box = { left, top, right, bottom };
          if (blocks.some((block) => overlaps(box, block))) continue;
          // Tinggi pesawat (dalam tinggi layar) kalau dimuat di kotak ini, ditambah sedikit nilai untuk kotak yang lega.
          const fitted = Math.min(bottom - top, ((right - left) * view) / shape);
          const score = fitted + 0.12 * (right - left) * (bottom - top) + (low * (top + bottom)) / 2;
          if (score > bestScore) {
            bestScore = score;
            best = box;
          }
        }
      }
    }
  }
  // Layar yang terlalu sesak untuk panel dan kartu sekaligus: kartu boleh menutupi pesawat, panel tidak.
  if (bestScore < 0 && blocks.length > 1) return freeBox(blocks.slice(0, -1), bounds, view, shape, gap, low);
  return best;
}

const mixBox = (a: Box, b: Box, t: number): Box => ({
  left: lerp(a.left, b.left, t),
  top: lerp(a.top, b.top, t),
  right: lerp(a.right, b.right, t),
  bottom: lerp(a.bottom, b.bottom, t),
});

/** Titik-titik terluar pesawat (sumbu pesawat), untuk menghitung tempatnya di layar. */
export function outline(gear: number, flex: number): Vec3[] {
  const tip = flexLift(SEMISPAN, flex);
  const points: Vec3[] = [
    [NOSE, -0.4, 0],
    [NOSE - 4, 2.2, 0],
    [-34.3, 1.7, 0],
    [-32.6, 12.5, 0],
    [-27.5, 12.5, 0],
    [-15.5, 1.3 + tip, SEMISPAN],
    [-15.5, 1.3 + tip, -SEMISPAN],
    [-33, 2.2, 10.1],
    [-33, 2.2, -10.1],
    [NOSE - ENGINE.lip, ENGINE.y - 1.9, ENGINE.z],
    [NOSE - ENGINE.lip, ENGINE.y - 1.9, -ENGINE.z],
    [0, -3.6, 0],
  ];
  if (gear > 0.5) {
    points.push([NOSE - 6.9, GROUND, 0], [NOSE - MAIN_GEAR.s, GROUND, MAIN_GEAR.z + 1], [NOSE - MAIN_GEAR.s, GROUND, -MAIN_GEAR.z - 1]);
  }
  return points;
}

/** Kotak yang ditempati pesawat di layar (pecahan, titik nol di kiri atas). */
export function planeBox(camera: Camera, matrix: Mat4, gear: number, flex: number): Box {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const point of outline(gear, flex)) {
    const at = project(camera, transformPoint(matrix, point));
    left = Math.min(left, at.x);
    right = Math.max(right, at.x);
    top = Math.min(top, -at.y);
    bottom = Math.max(bottom, -at.y);
  }
  return { left: left / 2 + 0.5, right: right / 2 + 0.5, top: top / 2 + 0.5, bottom: bottom / 2 + 0.5 };
}

type Shot = {
  /** Arah kamera dilihat dari pesawat: 0 = tepat di depan hidung, 90 = di samping kanan, 180 = di belakang. */
  around: number;
  /** Tinggi kamera terhadap pesawat, radian. Negatif = kamera lebih rendah dan mendongak. */
  above: number;
  fov: number;
  roll: number;
  box: Box;
  /** Bagian kotak yang boleh diisi pesawat, 0..1. */
  fill: number;
  /** Kamera tidak boleh lebih rendah dari ini (tinggi dunia), kalau ada tanah. */
  floor?: number;
};

/**
 * Menaruh kamera supaya pesawat pas mengisi kotaknya: jarak dicari sampai ukurannya cocok, lalu lensa
 * digeser supaya pesawat jatuh di tengah kotak. Sudut pandang tidak berubah oleh geseran ini, jadi
 * cakrawala tetap pada tempat yang benar.
 */
export function frameShot(shot: Shot, matrix: Mat4, gear: number, flex: number, view: number): Camera {
  const focus = transformPoint(matrix, [-3, 1, 0]);
  const points = outline(gear, flex).map((point) => transformPoint(matrix, point));
  const wide = (shot.box.right - shot.box.left) * shot.fill;
  const high = (shot.box.bottom - shot.box.top) * shot.fill;
  let distance = 260;
  let above = shot.above;
  let camera = aim([0, 0, 0], [1, 0, 0], shot.fov, view);
  let centre = { x: 0, y: 0 };
  for (let pass = 0; pass < 6; pass++) {
    if (shot.floor !== undefined) {
      // Kamera berdiri di tanah: tidak bisa turun lebih rendah dari setinggi orang.
      const lowest = Math.asin(Math.max(-1, Math.min(1, (shot.floor - focus[1]) / distance)));
      above = Math.max(shot.above, lowest);
    }
    const eye: Vec3 = [
      focus[0] + distance * Math.cos(above) * Math.cos(shot.around),
      focus[1] + distance * Math.sin(above),
      focus[2] + distance * Math.cos(above) * Math.sin(shot.around),
    ];
    camera = aim(eye, focus, shot.fov, view, shot.roll);
    let left = Infinity;
    let right = -Infinity;
    let low = Infinity;
    let top = -Infinity;
    for (const point of points) {
      const at = project(camera, point);
      left = Math.min(left, at.x);
      right = Math.max(right, at.x);
      low = Math.min(low, at.y);
      top = Math.max(top, at.y);
    }
    centre = { x: (left + right) / 2, y: (low + top) / 2 };
    const ratio = Math.max((right - left) / (wide * 2), (top - low) / (high * 2));
    if (Math.abs(ratio - 1) < 0.002) break;
    distance *= ratio;
  }
  const targetX = (shot.box.left + shot.box.right) - 1;
  const targetY = 1 - (shot.box.top + shot.box.bottom);
  return { ...camera, shiftX: targetX - centre.x, shiftY: targetY - centre.y };
}

/**
 * Foto latar untuk satu frame. `from` dan `to` adalah titik foto (0 = tepi kiri) yang berada di tengah
 * layar pada awal dan akhir sapuan kamera, `t` kemajuan sapuannya. Titik itu dijaga supaya layar tidak
 * pernah melewati tepi foto.
 */
export function backdrop(key: PlateKey, stage: Stage, camera: Camera, from: number, to: number, t: number): Plate {
  const info = plates[key];
  const aspect = stage.upright ? info.tall : info.wide;
  const width = info.span * aspect;
  const reach = camera.tan * camera.aspect;
  // Arah yang jatuh di tengah layar; berbeda dari arah kamera kalau lensanya digeser.
  const centre = Math.atan2(camera.forward[2], camera.forward[0]) + Math.atan(-camera.shiftX * reach);
  const half = Math.min(0.5, Math.atan(reach) / width + 0.012);
  const u = lerp(Math.max(from, half), Math.min(to, 1 - half), t);
  return { key, alpha: 1, horizon: info.horizon, span: info.span, aspect, turn: centre - (Math.max(half, Math.min(1 - half, u)) - 0.5) * width };
}

// ------------------------------------------------------------------ cahaya
const day: Light = {
  sun: normalize([0.34, 0.78, 0.52]),
  sunColor: [1.3, 1.24, 1.12],
  skyTop: [0.2, 0.37, 0.74],
  skyHorizon: [0.6, 0.72, 0.86],
  ground: [0.17, 0.18, 0.1],
  exposure: 1,
  haze: [0.74, 0.82, 0.92],
  hazeAmount: 0.05,
};
const high: Light = {
  sun: normalize([0.5, 0.8, 0.34]),
  sunColor: [1.42, 1.36, 1.24],
  skyTop: [0.12, 0.25, 0.62],
  skyHorizon: [0.56, 0.68, 0.84],
  ground: [0.4, 0.44, 0.52],
  exposure: 1,
  haze: [0.76, 0.84, 0.94],
  hazeAmount: 0.05,
};
const gold: Light = {
  sun: normalize([0.9, 0.09, -0.42]),
  sunColor: [2.1, 1.05, 0.4],
  skyTop: [0.2, 0.17, 0.25],
  skyHorizon: [0.72, 0.4, 0.22],
  ground: [0.17, 0.11, 0.13],
  exposure: 0.95,
  haze: [0.93, 0.66, 0.44],
  hazeAmount: 0.1,
};
// Magrib: matahari sudah di bawah cakrawala. Yang tersisa pendar jingga dari arah belakang pesawat dan langit biru tua.
const dusk: Light = {
  sun: normalize([0.25, 0.07, -0.96]),
  sunColor: [0.95, 0.42, 0.16],
  skyTop: [0.06, 0.1, 0.22],
  skyHorizon: [0.34, 0.22, 0.17],
  ground: [0.02, 0.02, 0.03],
  exposure: 0.92,
  haze: [0.3, 0.2, 0.2],
  hazeAmount: 0.06,
};

function mixLight(a: Light, b: Light, t: number): Light {
  return {
    sun: normalize(mix3(a.sun, b.sun, t)),
    sunColor: mix3(a.sunColor, b.sunColor, t),
    skyTop: mix3(a.skyTop, b.skyTop, t),
    skyHorizon: mix3(a.skyHorizon, b.skyHorizon, t),
    ground: mix3(a.ground, b.ground, t),
    exposure: lerp(a.exposure, b.exposure, t),
    haze: mix3(a.haze, b.haze, t),
    hazeAmount: lerp(a.hazeAmount, b.hazeAmount, t),
  };
}

// ------------------------------------------------------------------ lampu pesawat
const LAMPS: Aircraft["lights"] = {
  wingRight: [-15.35, 1.14, SEMISPAN],
  wingLeft: [-15.35, 1.14, -SEMISPAN],
  tail: [-34.2, 1.7, 0],
  top: [3, 3.08, 0],
  belly: [-2, -3.55, 0],
  landingRight: [4.4, -1.85, 3.3],
  landingLeft: [4.4, -1.85, -3.3],
  nose: [22.2, -3.6, 0],
};

type Craft = { matrix: Mat4; gear: number; flex: number; fan: number; night: number; visible: boolean };

/** Lampu navigasi, suar, kilat ujung sayap, dan lampu pendarat. `night` 0..1 mengatur seberapa terlihat. */
function lamps(craft: Craft, camera: Camera, time: number, landing: number): Sprite[] {
  const list: Sprite[] = [];
  const night = craft.night;
  const tip = flexLift(SEMISPAN, craft.flex);
  const world = (local: Vec3, lift = 0): Vec3 => transformPoint(craft.matrix, [local[0], local[1] + lift, local[2]]);
  const far = (at: Vec3) => length(sub(at, camera.eye));
  const glow = (at: Vec3, color: Vec3, power: number, metres: number, streak = 0) => {
    if (power <= 0.01) return;
    const size = metres + far(at) * 0.006;
    list.push({ kind: "glow", at, size: [size, size], color, alpha: Math.min(1.6, power), pull: 1.2, streak });
  };
  const steady = 0.3 + 0.7 * night;
  glow(world(LAMPS.wingRight, tip), [0.15, 1, 0.42], steady * 0.8, 1.5);
  glow(world(LAMPS.wingLeft, tip), [1, 0.14, 0.1], steady * 0.8, 1.5);
  glow(world(LAMPS.tail), [1, 0.97, 0.9], steady * 0.6, 1.3);
  if (time > 0) {
    // Suar merah berkedip sekali sedetik, kilat putih di ujung sayap berkedip dua kali berturut-turut.
    const beat = (time % 1.1) / 1.1;
    const beacon = Math.max(0, 1 - Math.abs(beat - 0.08) / 0.07);
    glow(world(LAMPS.top), [1, 0.12, 0.08], beacon * (0.5 + 0.7 * night), 2.2);
    glow(world(LAMPS.belly), [1, 0.12, 0.08], beacon * (0.5 + 0.7 * night), 2.2);
    const pulse = (time % 1.3) / 1.3;
    const strobe = Math.max(0, 1 - Math.abs(pulse - 0.5) / 0.035) + Math.max(0, 1 - Math.abs(pulse - 0.62) / 0.035);
    glow(world(LAMPS.wingRight, tip), [1, 1, 1], strobe * (0.5 + 0.9 * night), 3.2, 0.4);
    glow(world(LAMPS.wingLeft, tip), [1, 1, 1], strobe * (0.5 + 0.9 * night), 3.2, 0.4);
  }
  if (landing > 0.01) {
    // Lampu pendarat menyorot ke depan: menyilaukan kalau pesawat menghadap kamera, redup dari samping.
    const nose = normalize(sub(transformPoint(craft.matrix, [1, -0.05, 0]), transformPoint(craft.matrix, [0, 0, 0])));
    for (const key of ["landingRight", "landingLeft", "nose"] as const) {
      const at = world(LAMPS[key]);
      const facing = Math.max(0, dot(nose, normalize(sub(camera.eye, at))));
      const beam = Math.pow(facing, 2.6);
      glow(at, [1, 0.97, 0.9], landing * (0.2 + 1.5 * beam), 2 + 11 * beam, 0.9 * beam);
    }
  }
  return list;
}

// ------------------------------------------------------------------ babak 1: lepas landas
function takeoff(p: number, stage: Stage): { frame: SkyFrame; needs: PlateKey[] } {
  const { view, time } = stage;
  const box = stage.boxes.lepas;
  const narrow = 1 - smooth(span(((box.right - box.left) * view) / (box.bottom - box.top), 1.1, 2.2));
  const a = span(p, air[0], cloud[0]);
  const up = span(p, liftoff, cloud[0]);
  const height = 430 * Math.pow(up, 1.7);
  const travel = 40 + 700 * a + 2300 * a * a;
  const pitch = rad(keyed(p, [[0.334, 0], [0.352, 11.5], [cloud[0], 13.5]]));
  const sway = time > 0 ? Math.sin(time * 0.5) * smooth(span(height, 2, 60)) : 0;

  // Sampai roda lepas, pesawat berputar pada roda utamanya: hidung naik, roda belakang masih di landasan.
  const axle: Vec3 = [NOSE - MAIN_GEAR.s, GROUND, 0];
  const matrix = compose(
    translation([travel, height, 0]),
    translation(axle),
    rotation("z", pitch),
    rotation("x", rad(0.8) * sway),
    translation(scale(axle, -1)),
  );
  const craft: Craft = {
    matrix,
    gear: 1 - smooth(span(p, 0.361, 0.385)),
    flex: keyed(p, [[air[0], 0.1], [0.334, 0.3], [0.353, 1]]) + (time > 0 ? 0.03 * Math.sin(time * 1.7) : 0),
    fan: time * 9,
    night: 0,
    visible: true,
  };

  // Kamera berdiri di tepi landasan: pesawat datang dari kiri, lewat di depan, lalu menanjak menjauh.
  const drift = time > 0 ? rad(0.2) * Math.sin(time * 0.33) : 0;
  const around = rad(lerp(curve(p, [[air[0], 60], [0.334, 82], [0.352, 96], [cloud[0], 131]]), curve(p, [[air[0], 50], [0.334, 66], [0.352, 80], [cloud[0], 122]]), narrow)) + drift;
  const above = rad(lerp(curve(p, [[air[0], -0.7], [0.345, -0.7], [0.365, -3.2], [cloud[0], -8.5]]), curve(p, [[air[0], -0.7], [0.345, -0.8], [0.365, -6], [cloud[0], -15]]), narrow));
  const camera = frameShot(
    { around, above, fov: rad(lerp(12.5, 14, a)), roll: 0, box, fill: lerp(0.94, 0.8, smooth(span(p, 0.36, cloud[0]))), floor: GROUND + 1.7 },
    matrix,
    craft.gear,
    craft.flex,
    view,
  );

  // Latar ikut menyapu, tapi lebih pelan dari kamera, supaya tidak kehabisan langit.
  const plate: Plate = { ...backdrop("padang", stage, camera, 0.22, 0.78, a), blur: lerp(0.011, 0.003, smooth(span(p, 0.35, 0.4))) };
  const ground: Ground = {
    level: GROUND,
    dusk: 0,
    streak: lerp(0.86, 0.97, a),
    reach: 2600,
    shadow: 1 - smooth(span(height, 14, 46)),
    shade: [travel - 3, 0, 0.45 * (1 - smooth(span(height, 0, 16)))],
  };
  const mist = Math.max(keyed(p, [[air[0], 1], [0.297, 0.9], [0.327, 0]]), keyed(p, [[0.384, 0], [cloud[0], 1]]));
  return {
    needs: ["padang"],
    frame: {
      camera,
      plane: craft,
      light: day,
      plates: [plate],
      mist,
      mistColor: [1, 0.99, 0.97],
      dim: 1,
      sprites: lamps(craft, camera, time, 0.5 * (1 - smooth(span(p, 0.37, 0.39)))),
      ground,
      time,
    },
  };
}

// ------------------------------------------------------------------ babak 2: jelajah
function cruise(p: number, stage: Stage): { frame: SkyFrame; needs: PlateKey[] } {
  const { view, time } = stage;
  const turn = smooth(span(p, 0.497, 0.548));
  const box = mixBox(stage.boxes.awan, stage.boxes.senja, turn);
  const narrow = 1 - smooth(span(((box.right - box.left) * view) / (box.bottom - box.top), 1.1, 2.2));
  const float = time > 0 ? 1 : 0;
  const matrix = compose(
    translation([0, 0.5 * float * Math.sin(time * 0.6), 0]),
    rotation("z", rad(2.4 + 0.25 * float * Math.sin(time * 0.43))),
    rotation("x", rad(1.1) * float * Math.sin(time * 0.37)),
  );
  const craft: Craft = {
    matrix,
    gear: 0,
    flex: 1 + 0.035 * float * Math.sin(time * 1.3),
    fan: time * 9,
    night: 0.3 * smooth(span(p, 0.53, 0.6)),
    visible: true,
  };

  // Kamera terbang di samping pesawat, lalu pelan-pelan mundur ke belakangnya sampai menghadap matahari.
  const around = rad(lerp(curve(p, [[cloud[0], 76], [0.497, 96], [0.548, 148], [cloud[1], 161]]), curve(p, [[cloud[0], 58], [0.497, 74], [0.548, 150], [cloud[1], 163]]), narrow)) + (float ? rad(0.25) * Math.sin(time * 0.29) : 0);
  const fov = rad(lerp(22, 25, span(p, cloud[0], cloud[1])));
  const sunAbove = plates.emas.sunAbove!;
  // Saat senja, tinggi kamera dipilih supaya matahari jatuh di bagian layar yang kosong: di atas pesawat,
  // tidak di balik panel. Jarak matahari dari pesawat di layar sama dengan beda sudutnya dibagi sudut lensa.
  const target = stage.boxes.senja;
  const facing = Math.max(rad(-6), Math.min(rad(8), ((target.top + target.bottom) / 2 - (stage.sun ?? 0.2)) * fov - sunAbove));
  const beside = rad(lerp(lerp(9, 7, span(p, cloud[0], 0.497)), lerp(17, 14, span(p, cloud[0], 0.497)), narrow));
  const above = lerp(beside, facing, turn) + (float ? rad(0.15) * Math.sin(time * 0.41 + 1) : 0);
  const camera = frameShot({ around, above, fov, roll: float ? rad(0.3) * Math.sin(time * 0.21) : 0, box, fill: 0.9 }, matrix, 0, craft.flex, view);

  const sea = backdrop("lautan", stage, camera, 0.34, 0.66, span(p, cloud[0], 0.548));
  // Matahari pada foto senja berada di tengah lebarnya. Fotonya digeser supaya matahari tampak di kiri
  // tengah layar, dari empat persepuluh sampai tiga persepuluh lebar layar, berapa pun bentuk layarnya.
  const wide = (2 * Math.atan(camera.tan * camera.aspect)) / (plates.emas.span * (stage.upright ? plates.emas.tall : plates.emas.wide));
  const sunset: Plate = { ...backdrop("emas", stage, camera, 0.497 + 0.1 * wide, 0.497 + 0.2 * wide, span(p, 0.497, cloud[1])), alpha: turn };
  const toSun: Vec3 = [Math.cos(sunAbove) * Math.cos(sunset.turn), Math.sin(sunAbove), Math.cos(sunAbove) * Math.sin(sunset.turn)];
  const golden = { ...gold, sun: toSun };
  const late = smooth(span(p, 0.56, cloud[1]));
  const light = mixLight(mixLight(high, golden, turn), { ...golden, sunColor: scale(golden.sunColor, 0.8), skyTop: scale(golden.skyTop, 0.8) }, late * turn);

  // Jejak mesin: dua pita uap yang melebar dan memudar di belakang pesawat.
  const sprites: Sprite[] = [];
  const tint = mix3([1, 1, 1], [1, 0.76, 0.56], turn);
  // Dari belakang, jejak itu melintang di depan kamera dan mengganggu, jadi memudar selagi kamera berputar.
  const behind = 1 - smooth(span(p, 0.5, 0.535));
  for (const z of [ENGINE.z, -ENGINE.z]) {
    // Uap baru terbentuk beberapa puluh meter di belakang mesin, lalu membentang lurus mengikuti lintasan terbang.
    const from = transformPoint(matrix, [-24, ENGINE.y + flexLift(ENGINE.z, craft.flex) + 0.4, z]);
    const to: Vec3 = [from[0] - 1500, from[1] + 5, from[2] + z * 0.5];
    sprites.push({ kind: "trail", at: from, to, size: [1.5, 26], color: tint, alpha: 0.7 * behind, solid: 1, seed: z > 0 ? 0.3 : 0.7 });
  }
  sprites.push(...lamps(craft, camera, time, 0));

  // Di tengah pergantian siang ke senja, cahaya menyapu layar sebentar supaya dua foto melebur tanpa terasa.
  const wash = 0.42 * Math.min(smooth(span(p, 0.489, 0.518)), 1 - smooth(span(p, 0.518, 0.549)));
  const mist = Math.max(keyed(p, [[cloud[0], 1], [0.447, 0]]), keyed(p, [[0.596, 0], [cloud[1], 1]]), wash);
  return {
    needs: turn >= 1 ? ["emas"] : turn > 0 ? ["lautan", "emas"] : ["lautan"],
    frame: {
      camera,
      plane: craft,
      light,
      plates: turn >= 1 ? [sunset] : turn > 0 ? [sea, sunset] : [sea],
      mist,
      mistColor: mix3([0.97, 0.98, 0.99], [1, 0.87, 0.7], smooth(span(p, 0.495, 0.53))),
      dim: 1,
      sprites,
      time,
    },
  };
}

// ------------------------------------------------------------------ babak 3: mendarat
/** Ujung landasan tempat pesawat mendarat, pada sumbu x dunia. */
const THRESHOLD = 900;

function runwayLights(camera: Camera): Sprite[] {
  const list: Sprite[] = [];
  const eye = camera.eye;
  const edge = Math.hypot(camera.tan, camera.tan * camera.aspect) * 1.2 + Math.abs(camera.shiftX) * camera.tan * camera.aspect + 0.05;
  const lamp = (at: Vec3, color: Vec3, power: number, metres: number, along = 0, pool = false) => {
    const to = sub(at, eye);
    const distance = length(to);
    const ahead = dot(to, camera.forward);
    // Yang di luar pandangan kamera tidak perlu digambar.
    if (ahead < 5 || distance > 3400 || Math.sqrt(Math.max(0, distance * distance - ahead * ahead)) / ahead > edge) return;
    // Lampu yang ditanam di landasan menyorot searah landasan, jadi dari samping tampak redup.
    const facing = along > 0 ? 0.3 + 0.7 * Math.pow(Math.abs(to[0]) / distance, 3) : 1;
    const strength = power * facing * Math.min(1, 1.3 - distance / 3000);
    if (strength < 0.03) return;
    const size = metres + distance * 0.01;
    list.push({ kind: "glow", at, size: [size, size], color, alpha: strength, pull: 0 });
    // Pantulan lampu di aspal: pendar pipih tepat di bawahnya.
    if (pool) list.push({ kind: "glow", at: [at[0], GROUND + 0.05, at[2]], size: [size * 2.6, size * 0.5], color, alpha: strength * 0.3, pull: 0 });
  };
  const y = GROUND + 0.5;
  const end = THRESHOLD + 3600;
  for (let x = Math.max(Math.floor((eye[0] - 1800) / 30) * 30, THRESHOLD); x < eye[0] + 1800 && x < end; x += 30) {
    const amber = x > end - 600;
    for (const z of [-30.5, 30.5]) lamp([x, y, z], amber ? [1, 0.72, 0.3] : [1, 0.94, 0.8], 1.15, 1.1, 0, true);
    lamp([x + 15, GROUND + 0.12, 0], [1, 0.96, 0.88], 0.8, 0.6, 1);
    if (x < THRESHOLD + 900) for (const z of [-10, 10]) lamp([x, GROUND + 0.12, z], [1, 0.96, 0.88], 0.6, 0.5, 1);
    if (x % 60 === 0) for (const z of [-201.5, -178.5]) lamp([x, y - 0.2, z], [0.25, 0.45, 1], 0.7, 0.8);
  }
  // Deret lampu pendekatan sebelum ujung landasan dan palang hijau tepat di ambangnya.
  for (let x = THRESHOLD - 720; x < THRESHOLD; x += 60) for (const z of [-3, 0, 3]) lamp([x, GROUND + 1.2, z], [1, 0.95, 0.85], 1, 1, 1);
  for (let z = -28; z <= 28; z += 4) lamp([THRESHOLD - 2, y, z], [0.3, 1, 0.5], 0.9, 0.8, 1);
  return list;
}

function landing(p: number, stage: Stage): { frame: SkyFrame; needs: PlateKey[] } {
  const { view, time } = stage;
  const box = stage.boxes.darat;
  const narrow = 1 - smooth(span(((box.right - box.left) * view) / (box.bottom - box.top), 1.1, 2.2));
  const b = span(p, cloud[1], air[1]);
  const down = span(p, cloud[1], touchdown);
  const height = 110 * Math.pow(1 - down, 1.55);
  const landed = smooth(span(p, touchdown, touchdown + 0.004));
  const travel = THRESHOLD - 1180 + 3300 * (b - 0.3 * b * b * b);
  const pitch = rad(keyed(p, [[cloud[1], 2.8], [0.672, 3.4], [0.688, 6.2], [touchdown + 0.003, 5.6], [0.707, 0]]));
  const float = time > 0 ? 1 - landed : 0;

  const axle: Vec3 = [NOSE - MAIN_GEAR.s, GROUND, 0];
  const matrix = compose(
    translation([travel, height + 0.35 * float * Math.sin(time * 0.8), 0]),
    translation(axle),
    rotation("z", pitch),
    rotation("x", rad(1.3) * float * Math.sin(time * 0.6)),
    translation(scale(axle, -1)),
  );
  const craft: Craft = { matrix, gear: 1, flex: keyed(p, [[touchdown, 1], [touchdown + 0.016, 0.3]]), fan: time * 7, night: 1, visible: true };

  // Kamera menunggu di samping landasan: pesawat datang menghadap kamera, menyentuh landasan, lalu melaju lewat.
  const around = rad(lerp(curve(p, [[cloud[1], 40], [0.662, 57], [touchdown, 86], [0.72, 110], [air[1], 122]]), curve(p, [[cloud[1], 33], [0.662, 46], [touchdown, 70], [0.72, 104], [air[1], 120]]), narrow)) + (time > 0 ? rad(0.2) * Math.sin(time * 0.3) : 0);
  const above = rad(lerp(curve(p, [[cloud[1], -2.6], [0.672, -1.3], [touchdown, -0.5], [air[1], 0.1]]), curve(p, [[cloud[1], -9], [0.672, -5], [touchdown, -1.2], [air[1], 0]]), narrow));
  const camera = frameShot({ around, above, fov: rad(lerp(13, 15, b)), roll: 0, box, fill: 0.92, floor: GROUND + 1.7 }, matrix, 1, craft.flex, view);

  const plate: Plate = { ...backdrop("magrib", stage, camera, 0.28, 0.72, b), blur: 0.004 * (1 - b) };
  const sprites: Sprite[] = runwayLights(camera);
  // Asap ban: roda yang diam dipaksa berputar saat menyentuh landasan. Gumpalan asapnya tertinggal di
  // sepanjang beberapa puluh meter pertama, membesar, lalu hilang.
  const rolled = (at: number) => THRESHOLD - 1180 + 3300 * (span(at, cloud[1], air[1]) - 0.3 * span(at, cloud[1], air[1]) ** 3);
  for (let k = 0; k < 6; k++) {
    const born = touchdown + k * 0.0009;
    const age = span(p, born, born + 0.017);
    if (p < born || age >= 1) continue;
    const size = 3.5 + 24 * age;
    for (const z of [-MAIN_GEAR.z, MAIN_GEAR.z]) {
      sprites.push({
        kind: "smoke",
        at: [rolled(born) + NOSE - MAIN_GEAR.s - 2 - 22 * age, GROUND + 1 + size * 0.24, z],
        size: [size * 1.5, size],
        color: [0.46, 0.42, 0.44],
        alpha: 0.75 * (1 - k / 7) * Math.pow(1 - age, 1.3) * smooth(span(age, 0, 0.05)),
        solid: 1,
        seed: k * 0.37 + (z > 0 ? 0.2 : 0.6),
      });
    }
  }
  sprites.push(...lamps(craft, camera, time, 1));

  const near = 1 - smooth(span(height, 4, 70));
  const ground: Ground = {
    level: GROUND,
    dusk: 1,
    streak: lerp(0.9, 0.35, smooth(span(p, touchdown, air[1]))),
    reach: 3000,
    shadow: 0,
    shade: [travel - 3, 0, 0.5 * (1 - smooth(span(height, 0, 20)))],
    lamp: { at: [travel + 62, GROUND, 0], power: 0.55 * near },
  };
  return {
    needs: ["magrib"],
    frame: {
      camera,
      plane: craft,
      light: dusk,
      plates: [plate],
      mist: keyed(p, [[cloud[1], 1], [0.652, 0]]),
      mistColor: [1, 0.87, 0.7],
      dim: 1 - 0.88 * smooth(span(p, 0.699, 0.737)),
      sprites,
      ground,
      time,
    },
  };
}

export type AirFrame = {
  /** Seberapa tampak lapisan pesawat di atas film foto, 0..1. */
  alpha: number;
  frame: SkyFrame;
  /** Foto latar yang harus sudah dimuat supaya frame ini bisa digambar. */
  needs: PlateKey[];
};

/** Gambar lapisan pesawat untuk satu posisi scroll, atau null di luar adegan terbang. */
export function flightFrame(p: number, stage: Stage): AirFrame | null {
  if (p <= air[0] || p >= air[1]) return null;
  const part = p < cloud[0] ? takeoff(p, stage) : p < cloud[1] ? cruise(p, stage) : landing(p, stage);
  const alpha = Math.min(smooth(span(p, air[0], 0.3)), 1 - smooth(span(p, 0.727, air[1])));
  return { alpha: clamp01(alpha), frame: part.frame, needs: part.needs };
}

/**
 * Foto latar yang perlu ada di memori di sekitar posisi ini: yang sedang tampil dan yang berikutnya di
 * kedua arah. Tidak pernah lebih dari dua sekaligus, supaya memori ponsel tidak penuh.
 */
export function airPlates(p: number): PlateKey[] {
  if (p < 0.2 || p > air[1] + 0.02) return [];
  if (p < 0.375) return ["padang"];
  if (p < 0.43) return ["padang", "lautan"];
  if (p < 0.585) return ["lautan", "emas"];
  if (p < 0.64) return ["emas", "magrib"];
  return ["magrib"];
}

/** Rasio lebar terhadap tinggi pesawat di layar pada tiap adegan, untuk memilih ruang kosong terbaik. */
export const shapes: Record<Scene, number> = { lepas: 3.4, awan: 3.2, senja: 2.4, darat: 3 };

export const scenes: readonly Scene[] = ["lepas", "awan", "senja", "darat"];

/** Ruang untuk pesawat kalau belum ada ukuran panel dan kartu: seluruh layar di antara kepala halaman dan rel bawah. */
export const openBox: Box = { left: 0.04, top: 0.14, right: 0.96, bottom: 0.86 };

/**
 * Tata letak adegan terbang untuk satu ukuran layar. `panel` adalah panel penerbangan, `notes` kartu
 * keterangan tiap adegan (null kalau tidak tampil), semuanya dalam pecahan layar. Pesawat ditaruh di
 * bidang terbesar yang tidak tertutup keduanya, dan matahari senja di atasnya, di luar panel.
 */
export function stageLayout(view: number, bounds: Box, panel: Box | null, notes: Partial<Record<Scene, Box | null>>): { boxes: Record<Scene, Box>; sun: number } {
  const boxes = {} as Record<Scene, Box>;
  for (const scene of scenes) {
    const blocks = [panel, notes[scene] ?? null].filter((box): box is Box => box !== null);
    // Saat mendarat, yang ada di bawah pesawat hanya tanah gelap. Pesawat lebih baik agak rendah di
    // layar supaya langit magribnya yang mengisi gambar.
    boxes[scene] = freeBox(blocks, bounds, view, shapes[scene], 0.02, scene === "darat" ? 0.25 : 0);
  }
  // Matahari tampak di sekitar sepertiga lebar layar dari kiri. Kalau di sana ada panel di atas pesawat,
  // matahari ditaruh di bawah panel itu.
  const middle = (boxes.senja.top + boxes.senja.bottom) / 2;
  let ceiling = bounds.top;
  for (const block of [panel, notes.senja ?? null]) {
    if (block && block.left < 0.43 && block.right > 0.27 && block.bottom < middle) ceiling = Math.max(ceiling, block.bottom);
  }
  return { boxes, sun: Math.max(0.16, ceiling + 0.06) };
}
