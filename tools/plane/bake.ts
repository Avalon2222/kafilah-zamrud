// Memanggang oklusi ambien pesawat: seberapa terbuka tiap titik terhadap langit di sekitarnya.
// Hasilnya satu byte per titik, urut: badan, kipas, roda depan, roda utama.
// Pakai: node --experimental-strip-types tools/plane/bake.ts <berkas oklusi> [berkas tata letak json]
import { writeFileSync } from "node:fs";
import {
  ATLAS, ENGINE, FIN_KEYS, GROUND, LENGTH, MAIN_GEAR, NOSE, NOSE_GEAR, RADIUS, SEMISPAN, SPAN, STAB_KEYS, WING_KEYS, buildAircraft, fuselageAt,
} from "../../src/scene/air/aircraft.ts";
import type { Mesh } from "../../src/scene/air/aircraft.ts";

type Tri = { a: number[]; e1: number[]; e2: number[]; min: number[]; max: number[]; c: number[] };

function triangles(mesh: Mesh, place: (p: number[]) => number[] = (p) => p): Tri[] {
  const list: Tri[] = [];
  const at = (k: number) => place([mesh.position[k * 3]!, mesh.position[k * 3 + 1]!, mesh.position[k * 3 + 2]!]);
  for (let k = 0; k < mesh.index.length; k += 3) {
    const a = at(mesh.index[k]!);
    const b = at(mesh.index[k + 1]!);
    const c = at(mesh.index[k + 2]!);
    const e1 = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
    const e2 = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
    const area = Math.hypot(e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!);
    if (area < 1e-10) continue;
    list.push({
      a, e1, e2,
      min: [Math.min(a[0]!, b[0]!, c[0]!), Math.min(a[1]!, b[1]!, c[1]!), Math.min(a[2]!, b[2]!, c[2]!)],
      max: [Math.max(a[0]!, b[0]!, c[0]!), Math.max(a[1]!, b[1]!, c[1]!), Math.max(a[2]!, b[2]!, c[2]!)],
      c: [(a[0]! + b[0]! + c[0]!) / 3, (a[1]! + b[1]! + c[1]!) / 3, (a[2]! + b[2]! + c[2]!) / 3],
    });
  }
  return list;
}

type Node = { min: number[]; max: number[]; left?: Node; right?: Node; tris?: Tri[] };

function build(tris: Tri[]): Node {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const t of tris) for (let k = 0; k < 3; k++) {
    min[k] = Math.min(min[k]!, t.min[k]!);
    max[k] = Math.max(max[k]!, t.max[k]!);
  }
  if (tris.length <= 6) return { min, max, tris };
  const axis = [0, 1, 2].sort((p, q) => (max[q]! - min[q]!) - (max[p]! - min[p]!))[0]!;
  const sorted = [...tris].sort((p, q) => p.c[axis]! - q.c[axis]!);
  const half = sorted.length >> 1;
  return { min, max, left: build(sorted.slice(0, half)), right: build(sorted.slice(half)) };
}

/** Jarak ke permukaan terdekat sepanjang sinar, atau Infinity. */
function cast(root: Node, o: number[], d: number[], limit: number): number {
  const inv = [1 / d[0]!, 1 / d[1]!, 1 / d[2]!];
  let best = limit;
  const stack: Node[] = [root];
  while (stack.length) {
    const node = stack.pop()!;
    let t0 = 0;
    let t1 = best;
    let miss = false;
    for (let k = 0; k < 3; k++) {
      let near = (node.min[k]! - o[k]!) * inv[k]!;
      let far = (node.max[k]! - o[k]!) * inv[k]!;
      if (near > far) [near, far] = [far, near];
      if (near > t0) t0 = near;
      if (far < t1) t1 = far;
      if (t0 > t1) { miss = true; break; }
    }
    if (miss) continue;
    if (node.tris) {
      for (const t of node.tris) {
        const px = d[1]! * t.e2[2]! - d[2]! * t.e2[1]!;
        const py = d[2]! * t.e2[0]! - d[0]! * t.e2[2]!;
        const pz = d[0]! * t.e2[1]! - d[1]! * t.e2[0]!;
        const det = t.e1[0]! * px + t.e1[1]! * py + t.e1[2]! * pz;
        if (Math.abs(det) < 1e-12) continue;
        const f = 1 / det;
        const sx = o[0]! - t.a[0]!;
        const sy = o[1]! - t.a[1]!;
        const sz = o[2]! - t.a[2]!;
        const u = f * (sx * px + sy * py + sz * pz);
        if (u < 0 || u > 1) continue;
        const qx = sy * t.e1[2]! - sz * t.e1[1]!;
        const qy = sz * t.e1[0]! - sx * t.e1[2]!;
        const qz = sx * t.e1[1]! - sy * t.e1[0]!;
        const v = f * (d[0]! * qx + d[1]! * qy + d[2]! * qz);
        if (v < 0 || u + v > 1) continue;
        const dist = f * (t.e2[0]! * qx + t.e2[1]! * qy + t.e2[2]! * qz);
        if (dist > 1e-4 && dist < best) best = dist;
      }
    } else {
      stack.push(node.left!, node.right!);
    }
  }
  return best;
}

const RAYS = 128;
const REACH = 16;
const samples: number[][] = [];
for (let k = 0; k < RAYS; k++) {
  // Arah acak berbobot kosinus, disebar merata dengan deret emas.
  const u = (k + 0.5) / RAYS;
  const phi = k * 2.399963;
  const r = Math.sqrt(u);
  samples.push([r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(1 - u)]);
}

function occlusion(mesh: Mesh, root: Node, place: (p: number[]) => number[] = (p) => p, turn: (n: number[]) => number[] = (n) => n): Float32Array {
  const count = mesh.position.length / 3;
  const out = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    const p = place([mesh.position[k * 3]!, mesh.position[k * 3 + 1]!, mesh.position[k * 3 + 2]!]);
    const n = turn([mesh.normal[k * 3]!, mesh.normal[k * 3 + 1]!, mesh.normal[k * 3 + 2]!]);
    const helper = Math.abs(n[1]!) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let t = [n[1]! * helper[2]! - n[2]! * helper[1]!, n[2]! * helper[0]! - n[0]! * helper[2]!, n[0]! * helper[1]! - n[1]! * helper[0]!];
    const tl = Math.hypot(t[0]!, t[1]!, t[2]!) || 1;
    t = [t[0]! / tl, t[1]! / tl, t[2]! / tl];
    const b = [n[1]! * t[2]! - n[2]! * t[1]!, n[2]! * t[0]! - n[0]! * t[2]!, n[0]! * t[1]! - n[1]! * t[0]!];
    const o = [p[0]! + n[0]! * 0.04, p[1]! + n[1]! * 0.04, p[2]! + n[2]! * 0.04];
    const spin = (k * 0.61803) % 1 * Math.PI * 2;
    const cs = Math.cos(spin);
    const sn = Math.sin(spin);
    let open = 0;
    for (const s of samples) {
      const x = s[0]! * cs - s[1]! * sn;
      const y = s[0]! * sn + s[1]! * cs;
      const d = [t[0]! * x + b[0]! * y + n[0]! * s[2]!, t[1]! * x + b[1]! * y + n[1]! * s[2]!, t[2]! * x + b[2]! * y + n[2]! * s[2]!];
      const hit = cast(root, o, d, REACH);
      // Penghalang yang jauh hanya meredam sedikit.
      open += hit >= REACH ? 1 : (hit / REACH) ** 1.5 * 0.85;
    }
    out[k] = open / RAYS;
  }
  return out;
}

/** Melunakkan hasil lewat titik bertetangga, lalu menyamakan titik yang berimpit di jahitan. */
function soften(mesh: Mesh, values: Float32Array): Float32Array {
  const count = values.length;
  let current = values;
  for (let pass = 0; pass < 2; pass++) {
    const sum = new Float32Array(count);
    const weight = new Float32Array(count);
    for (let k = 0; k < mesh.index.length; k += 3) {
      const ids = [mesh.index[k]!, mesh.index[k + 1]!, mesh.index[k + 2]!];
      for (const a of ids) for (const b of ids) {
        if (a === b) continue;
        sum[a]! += current[b]!;
        weight[a]! += 1;
      }
    }
    const next = new Float32Array(count);
    for (let k = 0; k < count; k++) next[k] = weight[k]! > 0 ? current[k]! * 0.5 + (sum[k]! / weight[k]!) * 0.5 : current[k]!;
    current = next;
  }
  const groups = new Map<string, number[]>();
  for (let k = 0; k < count; k++) {
    const key = `${Math.round(mesh.position[k * 3]! * 500)},${Math.round(mesh.position[k * 3 + 1]! * 500)},${Math.round(mesh.position[k * 3 + 2]! * 500)},${Math.round(mesh.normal[k * 3]! * 4)},${Math.round(mesh.normal[k * 3 + 1]! * 4)}`;
    const list = groups.get(key);
    if (list) list.push(k);
    else groups.set(key, [k]);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const mean = list.reduce((total, k) => total + current[k]!, 0) / list.length;
    for (const k of list) current[k] = mean;
  }
  return current;
}

const [, , target, layoutPath] = process.argv;
if (!target) throw new Error("beri nama berkas keluaran");
const craft = buildAircraft();
const shift = (by: number[]) => (p: number[]) => [p[0]! + by[0]!, p[1]! + by[1]!, p[2]! + by[2]!];
const nosePivot = [NOSE - NOSE_GEAR.s, NOSE_GEAR.pivotY, 0];
const mainPivot = [NOSE - MAIN_GEAR.s, MAIN_GEAR.pivotY, MAIN_GEAR.pivotZ];
const mirror = (p: number[]) => [p[0]! + mainPivot[0]!, p[1]! + mainPivot[1]!, -(p[2]! + mainPivot[2]!)];

const started = Date.now();
const solid = [...triangles(craft.body), ...craft.fans.flatMap((centre) => triangles(craft.fan, shift(centre)))];
const withGear = [...solid, ...triangles(craft.noseGear, shift(nosePivot)), ...triangles(craft.mainGear, shift(mainPivot)), ...triangles(craft.mainGear, mirror)];
const airframe = build(solid);
const standing = build(withGear);
const parts: [Mesh, Float32Array][] = [
  [craft.body, occlusion(craft.body, airframe)],
  [craft.fan, occlusion(craft.fan, airframe, shift(craft.fans[0]!))],
  [craft.noseGear, occlusion(craft.noseGear, standing, shift(nosePivot))],
  [craft.mainGear, occlusion(craft.mainGear, standing, shift(mainPivot))],
];
const bytes: number[] = [];
for (const [mesh, values] of parts) {
  const soft = soften(mesh, values);
  for (const value of soft) bytes.push(Math.round(Math.min(1, Math.max(0.06, value ** 0.9)) * 255));
}
writeFileSync(target, Uint8Array.from(bytes));
const counts = parts.map(([mesh]) => mesh.position.length / 3);
console.log(`oklusi: ${bytes.length} titik (${counts.join(" + ")}), ${solid.length} segitiga, ${((Date.now() - started) / 1000).toFixed(1)} dtk`);

if (layoutPath) {
  // Tata letak untuk pembuat tekstur: bentuk badan per jarak dari hidung dan pembagian tekstur.
  const profile: number[][] = [];
  for (let s = 0; s <= LENGTH + 1e-6; s += 0.05) {
    const box = fuselageAt(s);
    profile.push([Number(s.toFixed(2)), box.top, box.bottom, box.half, box.centre]);
  }
  writeFileSync(layoutPath, JSON.stringify({ LENGTH, RADIUS, NOSE, GROUND, SEMISPAN, ENGINE, ATLAS, SPAN, WING_KEYS, FIN_KEYS, STAB_KEYS, profile }));
  console.log(`tata letak: ${layoutPath}`);
}
