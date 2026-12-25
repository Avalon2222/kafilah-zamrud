import type { Vec3 } from "./space.ts";

/**
 * Pesawat berbadan lebar bermesin dua, dibangun dari rumus: penampang-penampang yang disambung menjadi
 * kulit. Ukurannya mengikuti pesawat penumpang jarak jauh yang umum (panjang 63 m, bentang 60 m).
 * Satuan meter. Sumbu x ke arah hidung, y ke atas, z ke sayap kanan. Titik nol di tengah badan,
 * kira-kira di atas sayap.
 */

export type Mesh = {
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  /** Tiga angka per titik: bahan, ikut lentur sayap (0 atau 1), dan terang ambien (diisi dari berkas oklusi). */
  extra: Float32Array;
  index: Uint32Array;
};

/** Bahan permukaan. Dua yang pertama mengambil warna dari tekstur, sisanya berwarna tetap. */
export const MAT = { fuselage: 0, atlas: 1, chrome: 2, duct: 3, rubber: 4, strut: 5, exhaust: 6, fan: 7 } as const;

export const LENGTH = 63;
export const RADIUS = 2.98;
/** Jarak hidung dari titik nol. */
export const NOSE = 29;
/** Tinggi tanah terhadap titik nol saat roda menapak. */
export const GROUND = -5.35;
export const SEMISPAN = 30.05;
export const ENGINE = { z: 9.7, y: -2.95, lip: 23.1, length: 6.9, fanAt: 1.35, fanRadius: 1.4 } as const;
export const NOSE_GEAR = { s: 6.9, pivotY: -2.55 } as const;
export const MAIN_GEAR = { s: 34.3, z: 4.9, pivotY: -1.9, pivotZ: 3.0 } as const;

/** Bagian tekstur kedua (sayap, ekor, mesin). Tiap bagian: sudut kiri atas lalu lebar dan tinggi, 0..1. */
export const ATLAS = {
  wingTop: { u: 0, v: 0, w: 0.5, h: 0.5 },
  wingBottom: { u: 0.5, v: 0, w: 0.5, h: 0.5 },
  fin: { u: 0, v: 0.5, w: 0.34, h: 0.5 },
  stabilizer: { u: 0.34, v: 0.5, w: 0.24, h: 0.25 },
  cowl: { u: 0.58, v: 0.5, w: 0.42, h: 0.25 },
  fan: { u: 0.34, v: 0.75, w: 0.24, h: 0.25 },
  white: { u: 0.64, v: 0.8125, w: 0, h: 0 },
  grey: { u: 0.76, v: 0.8125, w: 0, h: 0 },
} as const;
/** Rentang yang dipetakan ke tiap bagian tekstur: sayap dari atas, sirip dari samping, dan seterusnya. */
export const SPAN = {
  wing: { z: [0, 31], s: [21, 45] },
  fin: { s: [47.5, 62], y: [2, 12.7] },
  stabilizer: { z: [0, 10.4], s: [52.4, 62.8] },
} as const;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.min(1, Math.max(0, t));

type Options = { mat: number | ((r: number, c: number) => number); flex?: number; wrap?: boolean; inward?: boolean };

class Builder {
  p: number[] = [];
  n: number[] = [];
  t: number[] = [];
  e: number[] = [];
  i: number[] = [];

  get count() {
    return this.p.length / 3;
  }

  /**
   * Kisi titik `rows` x `cols` menjadi kulit berbayang halus. `wrap` menyambung kolom terakhir ke kolom
   * pertama. Arah luar ditentukan dari titik berat kulitnya, jadi urutan titik bebas.
   */
  skin(rows: number, cols: number, at: (r: number, c: number) => Vec3, uv: (r: number, c: number, point: Vec3) => [number, number], o: Options) {
    const base = this.count;
    const width = o.wrap ? cols + 1 : cols;
    const pts: Vec3[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < width; c++) pts.push(at(r, o.wrap ? c % cols : c));
    const get = (r: number, c: number) => pts[r * width + c]!;
    const normals: Vec3[] = [];
    const centre: Vec3 = [0, 0, 0];
    for (const point of pts) {
      centre[0] += point[0] / pts.length;
      centre[1] += point[1] / pts.length;
      centre[2] += point[2] / pts.length;
    }
    let facing = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < width; c++) {
        const cc = o.wrap ? c % cols : c;
        const left = o.wrap ? (cc - 1 + cols) % cols : Math.max(0, cc - 1);
        const right = o.wrap ? (cc + 1) % cols : Math.min(cols - 1, cc + 1);
        const a = get(r, left);
        const b = get(r, right);
        const d = get(Math.max(0, r - 1), cc);
        const u = get(Math.min(rows - 1, r + 1), cc);
        const tu: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const tv: Vec3 = [u[0] - d[0], u[1] - d[1], u[2] - d[2]];
        const normal: Vec3 = [tu[1] * tv[2] - tu[2] * tv[1], tu[2] * tv[0] - tu[0] * tv[2], tu[0] * tv[1] - tu[1] * tv[0]];
        const size = Math.hypot(normal[0], normal[1], normal[2]);
        if (size > 1e-9) {
          normal[0] /= size;
          normal[1] /= size;
          normal[2] /= size;
          const point = get(r, cc);
          facing += normal[0] * (point[0] - centre[0]) + normal[1] * (point[1] - centre[1]) + normal[2] * (point[2] - centre[2]);
        } else {
          normal[0] = normal[1] = normal[2] = 0;
        }
        normals.push(normal);
      }
    }
    const sign = facing < 0 !== Boolean(o.inward) ? -1 : 1;
    // Baris yang menguncup jadi satu titik (ujung hidung, ujung sayap) mengambil arah rata-rata baris tetangganya.
    for (let r = 0; r < rows; r++) {
      const empty = normals[r * width]!.every((value) => value === 0) && normals[r * width + Math.floor(width / 2)]!.every((value) => value === 0);
      if (!empty) continue;
      const from = r === 0 ? 1 : r - 1;
      const sum: Vec3 = [0, 0, 0];
      for (let c = 0; c < width; c++) {
        const other = normals[from * width + c]!;
        sum[0] += other[0];
        sum[1] += other[1];
        sum[2] += other[2];
      }
      const size = Math.hypot(sum[0], sum[1], sum[2]) || 1;
      for (let c = 0; c < width; c++) normals[r * width + c] = [sum[0] / size, sum[1] / size, sum[2] / size];
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < width; c++) {
        const point = get(r, c);
        const normal = normals[r * width + c]!;
        this.p.push(point[0], point[1], point[2]);
        this.n.push(normal[0] * sign, normal[1] * sign, normal[2] * sign);
        const [tu, tv] = uv(r, c, point);
        this.t.push(tu, tv);
        this.e.push(typeof o.mat === "number" ? o.mat : o.mat(r, c), o.flex ?? 0, 1);
      }
    }
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < width - 1; c++) {
        const a = r * width + c;
        const b = a + 1;
        const d = a + width;
        const f = d + 1;
        // Urutan titik segitiga disesuaikan supaya sisi depannya menghadap ke luar.
        const pa = pts[a]!;
        const pb = pts[b]!;
        const pd = pts[d]!;
        const pf = pts[f]!;
        const e1: Vec3 = [pd[0] - pa[0], pd[1] - pa[1], pd[2] - pa[2]];
        const e2: Vec3 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
        const e3: Vec3 = [pf[0] - pa[0], pf[1] - pa[1], pf[2] - pa[2]];
        const face: Vec3 = [
          e1[1] * e2[2] - e1[2] * e2[1] + (e1[1] * e3[2] - e1[2] * e3[1]) + (e3[1] * e2[2] - e3[2] * e2[1]),
          e1[2] * e2[0] - e1[0] * e2[2] + (e1[2] * e3[0] - e1[0] * e3[2]) + (e3[2] * e2[0] - e3[0] * e2[2]),
          e1[0] * e2[1] - e1[1] * e2[0] + (e1[0] * e3[1] - e1[1] * e3[0]) + (e3[0] * e2[1] - e3[1] * e2[0]),
        ];
        const na = normals[a]!;
        const nf = normals[f]!;
        const along = (face[0] * (na[0] + nf[0]) + face[1] * (na[1] + nf[1]) + face[2] * (na[2] + nf[2])) * sign;
        if (along >= 0) this.i.push(base + a, base + d, base + b, base + b, base + d, base + f);
        else this.i.push(base + a, base + b, base + d, base + b, base + f, base + d);
      }
    }
  }

  /** Menyalin semua titik sejak `fromVertex` ke sisi kiri pesawat (z dibalik). */
  mirror(fromVertex: number, fromIndex: number) {
    const base = this.count;
    for (let v = fromVertex; v < base; v++) {
      this.p.push(this.p[v * 3]!, this.p[v * 3 + 1]!, -this.p[v * 3 + 2]!);
      this.n.push(this.n[v * 3]!, this.n[v * 3 + 1]!, -this.n[v * 3 + 2]!);
      this.t.push(this.t[v * 2]!, this.t[v * 2 + 1]!);
      this.e.push(this.e[v * 3]!, this.e[v * 3 + 1]!, this.e[v * 3 + 2]!);
    }
    const end = this.i.length;
    for (let k = fromIndex; k < end; k += 3) {
      this.i.push(this.i[k]! - fromVertex + base, this.i[k + 2]! - fromVertex + base, this.i[k + 1]! - fromVertex + base);
    }
  }

  finish(): Mesh {
    return {
      position: new Float32Array(this.p),
      normal: new Float32Array(this.n),
      uv: new Float32Array(this.t),
      extra: new Float32Array(this.e),
      index: new Uint32Array(this.i),
    };
  }
}

/** Garis atas, garis bawah, dan setengah lebar badan pada jarak `s` meter dari hidung. */
export function fuselageAt(s: number): { top: number; bottom: number; half: number; centre: number } {
  const tip = -1.0;
  let top = RADIUS + 0.04;
  let bottom = -RADIUS - 0.04;
  let half = RADIUS;
  if (s < 9.5) {
    const t = clamp(s / 9.5);
    top = lerp(tip, RADIUS + 0.04, (1 - (1 - t) ** 1.9) ** 0.72);
    bottom = lerp(tip, -RADIUS - 0.04, (1 - (1 - t) ** 2.3) ** 0.62);
    half = RADIUS * (1 - (1 - t) ** 2.15) ** 0.6;
  } else if (s > 38) {
    const t = clamp((s - 38) / 25);
    top = RADIUS + 0.04 - 0.95 * t ** 1.6;
    bottom = -RADIUS - 0.04 + (RADIUS + 1.36) * t ** 1.22;
    half = lerp(RADIUS, 0.34, t ** 1.75);
  }
  // Titik terlebar sedikit di bawah tengah, supaya bagian atas hidung lebih penuh seperti atap kokpit.
  return { top, bottom, half, centre: bottom + (top - bottom) * 0.47 };
}

function fuselage(b: Builder) {
  const stations: number[] = [];
  for (let k = 0; k <= 44; k++) stations.push(9.5 * (1 - Math.cos((k / 44) * Math.PI * 0.5)) ** 1.15);
  for (let k = 1; k <= 22; k++) stations.push(lerp(9.5, 38, k / 22));
  for (let k = 1; k <= 40; k++) stations.push(lerp(38, LENGTH, k / 40));
  stations.push(LENGTH + 0.3);
  const cols = 72;
  b.skin(
    stations.length,
    cols,
    (r, c) => {
      const s = stations[r]!;
      const end = r === stations.length - 1;
      const box = fuselageAt(Math.min(s, LENGTH));
      const angle = -Math.PI / 2 + (c / cols) * Math.PI * 2;
      const shrink = end ? 0 : 1;
      const up = Math.sin(angle);
      const radius = up >= 0 ? box.top - box.centre : box.centre - box.bottom;
      return [NOSE - s, box.centre + radius * up * shrink, box.half * Math.cos(angle) * shrink];
    },
    (r, c) => [Math.min(1, stations[r]! / LENGTH), c / cols],
    { mat: MAT.fuselage, wrap: true },
  );
}

/** Tebal profil sayap pada x (0 di tepi depan, 1 di tepi belakang), dalam pecahan panjang profil. */
function foil(x: number, thick: number, camber: number): [number, number] {
  const half = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
  const line = camber * (x < 0.4 ? (0.8 * x - x * x) / 0.16 : (0.2 + 0.8 * x - x * x) / 0.36);
  return [line + half, line - half];
}

type Station = { span: number; le: number; off: number; chord: number; thick: number; twist: number };

const between = (a: Station, b: Station, t: number): Station => ({
  span: lerp(a.span, b.span, t),
  le: lerp(a.le, b.le, t),
  off: lerp(a.off, b.off, t),
  chord: lerp(a.chord, b.chord, t),
  thick: lerp(a.thick, b.thick, t),
  twist: lerp(a.twist, b.twist, t),
});

/** Menyusun deretan penampang dari beberapa penampang kunci. */
function stationsOf(keys: Station[], counts: number[]): Station[] {
  const list: Station[] = [keys[0]!];
  for (let k = 0; k < keys.length - 1; k++) {
    const n = counts[k]!;
    for (let j = 1; j <= n; j++) list.push(between(keys[k]!, keys[k + 1]!, j / n));
  }
  return list;
}

const AROUND = 25;

/**
 * Permukaan berprofil sayap. `place` menaruh titik: bentang, jarak dari hidung, simpangan tegak lurus
 * permukaan, dan tinggi dasar penampangnya.
 */
function lifting(
  b: Builder,
  list: Station[],
  camber: number,
  place: (span: number, s: number, lift: number) => Vec3,
  uv: (upper: boolean, point: Vec3) => [number, number],
  o: Options,
) {
  const cols = AROUND * 2 + 1;
  b.skin(
    list.length + 1,
    cols,
    (r, c) => {
      const last = r === list.length;
      const st = list[Math.min(r, list.length - 1)]!;
      const upper = c <= AROUND;
      const x = upper ? (1 + Math.cos((c / AROUND) * Math.PI)) / 2 : (1 - Math.cos(((c - AROUND) / AROUND) * Math.PI)) / 2;
      const [above, below] = foil(x, st.thick, camber);
      const lift = (upper ? above : below) * st.chord;
      const twist = (st.twist * Math.PI) / 180;
      // Ujung sayap ditutup: baris terakhir menguncup ke garis tengah profilnya.
      const flat = last ? 0 : 1;
      const along = x * st.chord * Math.cos(twist) + lift * flat * Math.sin(twist);
      const rise = -x * st.chord * Math.sin(twist) + lift * flat * Math.cos(twist);
      return place(st.span + (last ? 0.04 : 0), st.le + along, st.off + rise);
    },
    (r, c, point) => uv(c <= AROUND, point),
    o,
  );
}

const map = (value: number, range: readonly [number, number] | readonly number[]) => (value - range[0]!) / (range[1]! - range[0]!);

/** Tinggi tepi depan sayap pada bentang z (sebelum lentur). */
const wingHeight = (z: number) => -1.82 + Math.max(0, z - RADIUS) * Math.tan((6.2 * Math.PI) / 180);

export const WING_KEYS: Station[] = [
  { span: 0, le: 21.9, off: wingHeight(0) - 0.05, chord: 13.3, thick: 0.15, twist: 2.4 },
  { span: RADIUS, le: 23.6, off: wingHeight(RADIUS), chord: 11.6, thick: 0.14, twist: 2.2 },
  { span: 9.7, le: 28.3, off: wingHeight(9.7), chord: 6.9, thick: 0.115, twist: 0.8 },
  { span: 28.4, le: 41.4, off: wingHeight(28.4), chord: 2.4, thick: 0.1, twist: -2.2 },
  { span: 29.5, le: 42.95, off: wingHeight(29.5), chord: 1.25, thick: 0.095, twist: -2.4 },
  { span: SEMISPAN, le: 44.15, off: wingHeight(SEMISPAN), chord: 0.34, thick: 0.09, twist: -2.5 },
];

function wings(b: Builder) {
  const startV = b.count;
  const startI = b.i.length;
  const list = stationsOf(WING_KEYS, [4, 12, 26, 5, 4]);
  lifting(
    b,
    list,
    0.018,
    (span, s, lift) => [NOSE - s, lift, span],
    (upper, point) => {
      const region = upper ? ATLAS.wingTop : ATLAS.wingBottom;
      return [region.u + clamp(map(point[2], SPAN.wing.z)) * region.w, region.v + clamp(map(NOSE - point[0], SPAN.wing.s)) * region.h];
    },
    { mat: MAT.atlas, flex: 1 },
  );

  // Rumah rel sirip sayap: empat tabung ramping di bawah tepi belakang.
  for (const z of [5.6, 13.2, 18.4, 23.6]) {
    const t = z < 9.7 ? map(z, [RADIUS, 9.7]) : map(z, [9.7, 28.4]);
    const a = z < 9.7 ? WING_KEYS[1]! : WING_KEYS[2]!;
    const c = z < 9.7 ? WING_KEYS[2]! : WING_KEYS[3]!;
    const st = between(a, c, t);
    const tail = st.le + st.chord;
    const from = tail - st.chord * 0.42;
    const to = tail + 0.9;
    const rows = 14;
    const size = lerp(0.36, 0.26, map(z, [5.6, 23.6]));
    b.skin(
      rows,
      14,
      (r, c2) => {
        const u = r / (rows - 1);
        const radius = size * Math.sin(Math.PI * clamp(u * 0.94 + 0.03)) ** 0.62;
        const angle = (c2 / 14) * Math.PI * 2;
        const s = lerp(from, to, u);
        const under = st.off - (s - st.le) * Math.sin((st.twist * Math.PI) / 180) - st.chord * st.thick * 0.42 * (1 - u) - 0.12 - 0.55 * u * u;
        return [NOSE - s, under + radius * 1.15 * Math.sin(angle), z + radius * Math.cos(angle)];
      },
      () => [ATLAS.grey.u, ATLAS.grey.v],
      { mat: MAT.atlas, wrap: true, flex: 1 },
    );
  }
  b.mirror(startV, startI);
}

/** Sambungan sayap dan badan: gembung di perut pesawat yang juga menjadi rumah roda utama. */
function bellyFairing(b: Builder) {
  const rows = 30;
  const cols = 36;
  b.skin(
    rows,
    cols,
    (r, c) => {
      const u = r / (rows - 1);
      const s = lerp(19.6, 40.2, u);
      const swell = Math.sin(Math.PI * u) ** 0.42;
      const angle = (c / cols) * Math.PI * 2;
      const halfWidth = lerp(1.6, 3.42, swell);
      const halfHeight = lerp(0.5, 1.5, swell);
      const centre = lerp(-2.55, -1.98, swell);
      const cs = Math.cos(angle);
      const sn = Math.sin(angle);
      // Penampang agak kotak supaya dasarnya rata seperti aslinya.
      const squash = (Math.abs(cs) ** 2.6 + Math.abs(sn) ** 2.6) ** (-1 / 2.6);
      return [NOSE - s, centre + halfHeight * sn * squash, halfWidth * cs * squash];
    },
    () => [ATLAS.white.u, ATLAS.white.v],
    { mat: MAT.atlas, wrap: true },
  );
}

export const FIN_KEYS: Station[] = [
  { span: 1.9, le: 48.3, off: 0, chord: 10.2, thick: 0.1, twist: 0 },
  { span: 3.0, le: 50.2, off: 0, chord: 8.5, thick: 0.095, twist: 0 },
  { span: 11.6, le: 57.9, off: 0, chord: 3.5, thick: 0.085, twist: 0 },
  { span: 12.45, le: 58.9, off: 0, chord: 2.7, thick: 0.08, twist: 0 },
];

export const STAB_KEYS: Station[] = [
  { span: 0, le: 52.9, off: 0.95, chord: 6.5, thick: 0.1, twist: 0 },
  { span: 9.3, le: 59.9, off: 0.95 + 9.3 * Math.tan((7 * Math.PI) / 180), chord: 2.2, thick: 0.09, twist: 0 },
  { span: 10.05, le: 60.75, off: 0.95 + 10.05 * Math.tan((7 * Math.PI) / 180), chord: 1.3, thick: 0.085, twist: 0 },
];

function tail(b: Builder) {
  lifting(
    b,
    stationsOf(FIN_KEYS, [3, 18, 3]),
    0,
    (span, s, lift) => [NOSE - s, span, lift],
    (_upper, point) => [ATLAS.fin.u + clamp(map(NOSE - point[0], SPAN.fin.s)) * ATLAS.fin.w, ATLAS.fin.v + (1 - clamp(map(point[1], SPAN.fin.y))) * ATLAS.fin.h],
    { mat: MAT.atlas },
  );
  const startV = b.count;
  const startI = b.i.length;
  lifting(
    b,
    stationsOf(STAB_KEYS, [14, 3]),
    0,
    (span, s, lift) => [NOSE - s, lift, span],
    (_upper, point) => [
      ATLAS.stabilizer.u + clamp(map(point[2], SPAN.stabilizer.z)) * ATLAS.stabilizer.w,
      ATLAS.stabilizer.v + clamp(map(NOSE - point[0], SPAN.stabilizer.s)) * ATLAS.stabilizer.h,
    ],
    { mat: MAT.atlas },
  );
  b.mirror(startV, startI);
}

type Profile = [number, number][];

/** Benda putar terhadap sumbu x. `profile` berisi [jarak sepanjang sumbu, jari-jari]. */
function revolve(b: Builder, profile: Profile, segments: number, centre: (x: number) => Vec3, uv: (r: number, c: number) => [number, number], o: Options) {
  b.skin(
    profile.length,
    segments,
    (r, c) => {
      const [x, radius] = profile[r]!;
      const angle = (c / segments) * Math.PI * 2;
      const origin = centre(x);
      return [origin[0], origin[1] + radius * Math.sin(angle), origin[2] + radius * Math.cos(angle)];
    },
    uv,
    { ...o, wrap: true },
  );
}

/** Kurva halus melalui titik-titik kunci profil (Catmull-Rom), supaya selubung mesin tidak bersudut. */
function curve(keys: Profile, perSpan: number): Profile {
  const out: Profile = [];
  const at = (k: number) => keys[Math.min(keys.length - 1, Math.max(0, k))]!;
  for (let k = 0; k < keys.length - 1; k++) {
    for (let j = 0; j < perSpan; j++) {
      const t = j / perSpan;
      const [p0, p1, p2, p3] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
      const spline = (a: number, c: number, d: number, e: number) => 0.5 * (2 * c + (d - a) * t + (2 * a - 5 * c + 4 * d - e) * t * t + (3 * c - a - 3 * d + e) * t * t * t);
      out.push([spline(p0[0], p1[0], p2[0], p3[0]), spline(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(keys[keys.length - 1]!);
  return out;
}

/** Garis luar selubung mesin: jari-jari pada jarak x dari bibir depan. */
const cowlKeys: Profile = [
  [0.0, 1.49],
  [0.07, 1.58],
  [0.3, 1.67],
  [0.9, 1.75],
  [1.8, 1.79],
  [2.8, 1.74],
  [3.7, 1.59],
  [4.55, 1.36],
];

function cowlRadius(x: number): number {
  for (let k = 1; k < cowlKeys.length; k++) {
    if (x <= cowlKeys[k]![0]) return lerp(cowlKeys[k - 1]![1], cowlKeys[k]![1], map(x, [cowlKeys[k - 1]![0], cowlKeys[k]![0]]));
  }
  return cowlKeys[cowlKeys.length - 1]![1];
}

function engines(b: Builder) {
  const startV = b.count;
  const startI = b.i.length;
  // Mesin sedikit mendongak, seperti aslinya.
  const pitch = (1.6 * Math.PI) / 180;
  const centre = (x: number): Vec3 => [NOSE - (ENGINE.lip + x), ENGINE.y - (x - 2.4) * Math.sin(pitch), ENGINE.z];
  const outer = curve(cowlKeys, 6);
  revolve(b, outer, 56, centre, (r, c) => [ATLAS.cowl.u + (c / 56) * ATLAS.cowl.w, ATLAS.cowl.v + clamp(outer[r]![0] / 4.6) * ATLAS.cowl.h], { mat: MAT.atlas, flex: 1 });
  // Bibir depan dari logam mengilap, lalu saluran udara yang gelap sampai ke kipas.
  const lip = curve(
    [
      [0.0, 1.49],
      [-0.035, 1.455],
      [0.0, 1.415],
      [0.12, 1.385],
      [0.32, 1.37],
    ],
    5,
  );
  revolve(b, lip, 56, centre, () => [0, 0], { mat: MAT.chrome, inward: true, flex: 1 });
  const duct: Profile = [
    [0.32, 1.37],
    [0.7, 1.385],
    [1.1, 1.4],
    [ENGINE.fanAt + 0.05, 1.405],
  ];
  revolve(b, duct, 56, centre, () => [0, 0], { mat: MAT.duct, inward: true, flex: 1 });
  // Celah keluaran kipas (gelap) dan selubung inti mesin.
  const gap: Profile = [
    [4.5, 1.34],
    [4.2, 1.2],
    [4.2, 0.95],
  ];
  revolve(b, gap, 40, centre, () => [0, 0], { mat: MAT.duct, flex: 1 });
  const core = curve(
    [
      [4.0, 1.04],
      [4.6, 1.0],
      [5.3, 0.86],
      [5.95, 0.69],
    ],
    5,
  );
  revolve(b, core, 40, centre, () => [0, 0], { mat: MAT.exhaust, flex: 1 });
  const plug: Profile = [
    [5.95, 0.69],
    [5.8, 0.6],
    [5.7, 0.5],
    [6.2, 0.36],
    [6.9, 0.03],
    [6.92, 0],
  ];
  revolve(b, plug, 32, centre, () => [0, 0], { mat: MAT.exhaust, flex: 1 });

  // Tiang mesin: bilah tipis dari punggung selubung ke bawah tepi depan sayap.
  const rows = 26;
  const cols = 18;
  const kink = WING_KEYS[2]!;
  b.skin(
    rows,
    cols,
    (r, c) => {
      const u = r / (rows - 1);
      const s = lerp(ENGINE.lip + 0.75, kink.le + 4.3, u);
      const x = s - ENGINE.lip;
      const onCowl = ENGINE.y - (x - 2.4) * Math.sin(pitch) + cowlRadius(Math.min(x, 4.55)) - 0.16;
      const underWing = kink.off - (s - kink.le) * Math.sin((kink.twist * Math.PI) / 180) - kink.chord * kink.thick * 0.36;
      const blend = smooth(clamp(map(s, [kink.le - 0.9, kink.le + 0.6])));
      const low = lerp(onCowl, underWing - 0.5 * (1 - u) - 0.05, blend * smooth(clamp(map(s, [ENGINE.lip + 4.2, kink.le + 1.2]))));
      const lowAft = s > ENGINE.lip + 4.6 ? lerp(low, underWing - 0.03, smooth(clamp(map(s, [ENGINE.lip + 4.6, kink.le + 4.0])))) : low;
      const high = lerp(ENGINE.y + 1.9 + 0.42 * smooth(clamp(map(s, [ENGINE.lip + 0.75, kink.le]))), underWing + 0.22, smooth(clamp(map(s, [kink.le - 0.2, kink.le + 0.5]))));
      const top = Math.max(high, lowAft + 0.04);
      const width = 0.25 * Math.sin(Math.PI * clamp(u * 0.92 + 0.04)) ** 0.5;
      const angle = (c / cols) * Math.PI * 2;
      const cs = Math.cos(angle);
      const sn = Math.sin(angle);
      const squash = (Math.abs(cs) ** 3 + Math.abs(sn) ** 3) ** (-1 / 3);
      return [NOSE - s, (top + lowAft) / 2 + ((top - lowAft) / 2) * sn * squash, ENGINE.z + width * cs * squash];
    },
    () => [ATLAS.white.u, ATLAS.white.v],
    { mat: MAT.atlas, wrap: true, flex: 1 },
  );
  b.mirror(startV, startI);
}

/** Kipas mesin dan kerucut tengahnya, berpusat di titik nol dan menghadap +x. Digambar di tiap mesin dan diputar. */
function fanMesh(): Mesh {
  const b = new Builder();
  const rings = 10;
  const segments = 48;
  b.skin(
    rings,
    segments,
    (r, c) => {
      const radius = lerp(0.36, ENGINE.fanRadius, r / (rings - 1));
      const angle = (c / segments) * Math.PI * 2;
      return [-0.03 * (r / (rings - 1)), radius * Math.sin(angle), radius * Math.cos(angle)];
    },
    (r, c) => {
      const radius = (lerp(0.36, ENGINE.fanRadius, r / (rings - 1)) / ENGINE.fanRadius) * 0.5;
      const angle = (c / segments) * Math.PI * 2;
      return [ATLAS.fan.u + (0.5 + radius * Math.cos(angle)) * ATLAS.fan.w, ATLAS.fan.v + (0.5 + radius * Math.sin(angle)) * ATLAS.fan.h];
    },
    { mat: MAT.fan, wrap: true },
  );
  const cone: Profile = [
    [0.62, 0],
    [0.6, 0.03],
    [0.45, 0.14],
    [0.22, 0.27],
    [0.0, 0.37],
  ];
  b.skin(
    cone.length,
    32,
    (r, c) => {
      const angle = (c / 32) * Math.PI * 2;
      return [cone[r]![0], cone[r]![1] * Math.sin(angle), cone[r]![1] * Math.cos(angle)];
    },
    (r, c) => {
      const radius = (cone[r]![1] / ENGINE.fanRadius) * 0.5;
      const angle = (c / 32) * Math.PI * 2;
      return [ATLAS.fan.u + (0.5 + radius * Math.cos(angle)) * ATLAS.fan.w, ATLAS.fan.v + (0.5 + radius * Math.sin(angle)) * ATLAS.fan.h];
    },
    { mat: MAT.fan, wrap: true },
  );
  return b.finish();
}

/** Tabung dengan kedua ujung tertutup, dari titik a ke titik c. */
function tube(b: Builder, a: Vec3, c: Vec3, radius: number, mat: number, segments = 12) {
  const axis: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const size = Math.hypot(axis[0], axis[1], axis[2]) || 1;
  const w: Vec3 = [axis[0] / size, axis[1] / size, axis[2] / size];
  const helper: Vec3 = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let u: Vec3 = [w[1] * helper[2] - w[2] * helper[1], w[2] * helper[0] - w[0] * helper[2], w[0] * helper[1] - w[1] * helper[0]];
  const us = Math.hypot(u[0], u[1], u[2]) || 1;
  u = [u[0] / us, u[1] / us, u[2] / us];
  const v: Vec3 = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
  const rows: [number, number][] = [
    [0, 0],
    [0, 0.82],
    [0.04, 1],
    [0.96, 1],
    [1, 0.82],
    [1, 0],
  ];
  b.skin(
    rows.length,
    segments,
    (r, k) => {
      const [t, scale] = rows[r]!;
      const angle = (k / segments) * Math.PI * 2;
      const rr = radius * scale;
      return [
        a[0] + axis[0] * t + (u[0] * Math.cos(angle) + v[0] * Math.sin(angle)) * rr,
        a[1] + axis[1] * t + (u[1] * Math.cos(angle) + v[1] * Math.sin(angle)) * rr,
        a[2] + axis[2] * t + (u[2] * Math.cos(angle) + v[2] * Math.sin(angle)) * rr,
      ];
    },
    () => [0, 0],
    { mat, wrap: true },
  );
}

/** Roda dengan sumbu sejajar z: pelek di tengah dan ban karet di luar. */
function wheel(b: Builder, centre: Vec3, radius: number, width: number) {
  const half = width / 2;
  const profile: [number, number, number][] = [
    [-half * 0.55, 0, MAT.strut],
    [-half * 0.6, radius * 0.5, MAT.strut],
    [-half * 0.86, radius * 0.56, MAT.rubber],
    [-half, radius * 0.8, MAT.rubber],
    [-half * 0.72, radius * 0.97, MAT.rubber],
    [0, radius, MAT.rubber],
    [half * 0.72, radius * 0.97, MAT.rubber],
    [half, radius * 0.8, MAT.rubber],
    [half * 0.86, radius * 0.56, MAT.rubber],
    [half * 0.6, radius * 0.5, MAT.strut],
    [half * 0.55, 0, MAT.strut],
  ];
  b.skin(
    profile.length,
    20,
    (r, c) => {
      const [dz, rr] = profile[r]!;
      const angle = (c / 20) * Math.PI * 2;
      return [centre[0] + rr * Math.cos(angle), centre[1] + rr * Math.sin(angle), centre[2] + dz];
    },
    () => [0, 0],
    { mat: (r) => profile[r]![2], wrap: true },
  );
}

/** Roda depan, digambar terhadap engselnya (titik nol = engsel). */
function noseGearMesh(): Mesh {
  const b = new Builder();
  const axle = GROUND + 0.52 - NOSE_GEAR.pivotY;
  tube(b, [0, 0, 0], [0.12, axle + 0.05, 0], 0.13, MAT.strut);
  tube(b, [0.12, axle, -0.5], [0.12, axle, 0.5], 0.08, MAT.strut, 8);
  tube(b, [0, -0.35, 0], [1.2, 0.25, 0], 0.07, MAT.strut, 8);
  wheel(b, [0.12, axle, -0.38], 0.52, 0.36);
  wheel(b, [0.12, axle, 0.38], 0.52, 0.36);
  return b.finish();
}

/** Satu set roda utama: tiang, balok, dan empat roda. Titik nol = engsel di pangkal sayap, roda di sisi +z. */
function mainGearMesh(): Mesh {
  const b = new Builder();
  const out = MAIN_GEAR.z - MAIN_GEAR.pivotZ;
  const axle = GROUND + 0.66 - MAIN_GEAR.pivotY;
  tube(b, [0, 0, 0.15], [0, axle + 0.1, out], 0.19, MAT.strut, 14);
  tube(b, [-0.2, -0.3, 0], [-1.3, axle * 0.55, out * 0.6], 0.08, MAT.strut, 8);
  tube(b, [-0.86, axle, out], [0.86, axle, out], 0.13, MAT.strut, 10);
  for (const dx of [-0.74, 0.74]) {
    tube(b, [dx, axle, out - 0.7], [dx, axle, out + 0.7], 0.09, MAT.strut, 8);
    for (const dz of [-0.56, 0.56]) wheel(b, [dx, axle, out + dz], 0.66, 0.46);
  }
  return b.finish();
}

/**
 * Naiknya sayap di jarak `z` dari tengah badan saat menanggung berat pesawat di udara (`flex` 0..1).
 * Angkanya sama dengan lenturan yang dihitung di shader.
 */
export function flexLift(z: number, flex: number): number {
  const bend = Math.max(Math.abs(z) - 3, 0) / 27;
  return flex * 3.4 * bend * bend;
}

export type Aircraft = {
  body: Mesh;
  fan: Mesh;
  noseGear: Mesh;
  mainGear: Mesh;
  /** Pusat kipas tiap mesin. */
  fans: Vec3[];
  /** Tempat lampu, untuk kilau navigasi, suar, dan lampu pendarat. */
  lights: { wingRight: Vec3; wingLeft: Vec3; tail: Vec3; top: Vec3; belly: Vec3; landingRight: Vec3; landingLeft: Vec3; nose: Vec3 };
};

export function buildAircraft(): Aircraft {
  const b = new Builder();
  fuselage(b);
  bellyFairing(b);
  wings(b);
  tail(b);
  engines(b);
  const tip = WING_KEYS[WING_KEYS.length - 1]!;
  const pitch = (1.6 * Math.PI) / 180;
  const fanY = ENGINE.y - (ENGINE.fanAt - 2.4) * Math.sin(pitch);
  return {
    body: b.finish(),
    fan: fanMesh(),
    noseGear: noseGearMesh(),
    mainGear: mainGearMesh(),
    fans: [
      [NOSE - ENGINE.lip - ENGINE.fanAt, fanY, ENGINE.z],
      [NOSE - ENGINE.lip - ENGINE.fanAt, fanY, -ENGINE.z],
    ],
    lights: {
      wingRight: [NOSE - tip.le - 0.2, tip.off + 0.02, SEMISPAN],
      wingLeft: [NOSE - tip.le - 0.2, tip.off + 0.02, -SEMISPAN],
      tail: [NOSE - LENGTH - 0.2, 1.7, 0],
      top: [NOSE - 26, RADIUS + 0.1, 0],
      belly: [NOSE - 31, -3.55, 0],
      landingRight: [NOSE - 24.6, -1.85, 3.3],
      landingLeft: [NOSE - 24.6, -1.85, -3.3],
      nose: [NOSE - NOSE_GEAR.s + 0.1, -3.6, 0],
    },
  };
}
