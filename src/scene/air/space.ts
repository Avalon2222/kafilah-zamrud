/** Hitungan ruang tiga dimensi seperlunya: vektor dan matriks 4x4 (urutan kolom, seperti WebGL). */

export type Vec3 = [number, number, number];
export type Mat4 = Float32Array;

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: Vec3): Vec3 => {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function identity(): Mat4 {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r]! * b[c * 4]! + a[4 + r]! * b[c * 4 + 1]! + a[8 + r]! * b[c * 4 + 2]! + a[12 + r]! * b[c * 4 + 3]!;
    }
  }
  return out;
}

export function translation(v: Vec3): Mat4 {
  const m = identity();
  m[12] = v[0];
  m[13] = v[1];
  m[14] = v[2];
  return m;
}

/** Putaran terhadap sumbu x, y, atau z, sudut dalam radian, arah mengikuti kaidah tangan kanan. */
export function rotation(axis: "x" | "y" | "z", angle: number): Mat4 {
  const m = identity();
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  if (axis === "x") {
    m[5] = c;
    m[6] = s;
    m[9] = -s;
    m[10] = c;
  } else if (axis === "y") {
    m[0] = c;
    m[2] = -s;
    m[8] = s;
    m[10] = c;
  } else {
    m[0] = c;
    m[1] = s;
    m[4] = -s;
    m[5] = c;
  }
  return m;
}

export function compose(...parts: Mat4[]): Mat4 {
  return parts.reduce((a, b) => multiply(a, b));
}

export function transformPoint(m: Mat4, v: Vec3): Vec3 {
  return [
    m[0]! * v[0] + m[4]! * v[1] + m[8]! * v[2] + m[12]!,
    m[1]! * v[0] + m[5]! * v[1] + m[9]! * v[2] + m[13]!,
    m[2]! * v[0] + m[6]! * v[1] + m[10]! * v[2] + m[14]!,
  ];
}

export type Camera = {
  eye: Vec3;
  /** Arah pandang, sumbu kanan, dan sumbu atas kamera (saling tegak lurus, panjang 1). */
  forward: Vec3;
  right: Vec3;
  up: Vec3;
  /** Tangen setengah sudut pandang tegak. */
  tan: number;
  aspect: number;
  /** Geseran lensa: titik yang dibidik tampil di (shiftX, shiftY) dalam satuan setengah layar, bukan di tengah. */
  shiftX: number;
  shiftY: number;
  near: number;
  far: number;
};

/** Kamera yang membidik `target`; `roll` memiringkan cakrawala (radian). */
export function aim(eye: Vec3, target: Vec3, fovY: number, aspect: number, roll = 0, shiftX = 0, shiftY = 0, near = 2, far = 60000): Camera {
  const forward = normalize(sub(target, eye));
  let right = normalize(cross(forward, [0, 1, 0]));
  let up = cross(right, forward);
  if (roll !== 0) {
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    const r: Vec3 = add(scale(right, c), scale(up, s));
    up = sub(scale(up, c), scale(right, s));
    right = r;
  }
  return { eye, forward, right, up, tan: Math.tan(fovY / 2), aspect, shiftX, shiftY, near, far };
}

/** Matriks pandang-proyeksi. Titik bidik jatuh di (shiftX, shiftY) pada layar (-1..1). */
export function viewProjection(camera: Camera): Mat4 {
  const { eye, forward: f, right: r, up: u, tan, aspect, near, far } = camera;
  const view = new Float32Array(16);
  view[0] = r[0];
  view[4] = r[1];
  view[8] = r[2];
  view[12] = -dot(r, eye);
  view[1] = u[0];
  view[5] = u[1];
  view[9] = u[2];
  view[13] = -dot(u, eye);
  view[2] = -f[0];
  view[6] = -f[1];
  view[10] = -f[2];
  view[14] = dot(f, eye);
  view[15] = 1;
  const proj = new Float32Array(16);
  proj[0] = 1 / (tan * aspect);
  proj[5] = 1 / tan;
  proj[8] = -camera.shiftX;
  proj[9] = -camera.shiftY;
  proj[10] = -(far + near) / (far - near);
  proj[11] = -1;
  proj[14] = (-2 * far * near) / (far - near);
  return multiply(proj, view);
}

/** Letak sebuah titik dunia di layar: x dan y dari -1 sampai 1 (y ke atas), dan jaraknya di depan kamera. */
export function project(camera: Camera, point: Vec3): { x: number; y: number; depth: number } {
  const d = sub(point, camera.eye);
  const depth = dot(d, camera.forward);
  return {
    x: dot(d, camera.right) / (depth * camera.tan * camera.aspect) + camera.shiftX,
    y: dot(d, camera.up) / (depth * camera.tan) + camera.shiftY,
    depth,
  };
}

/** Proyeksi sejajar untuk peta bayangan: memandang dari arah matahari ke bola berjari-jari `radius` di `center`. */
export function sunMatrix(center: Vec3, toSun: Vec3, radius: number): Mat4 {
  const f = scale(normalize(toSun), -1);
  const helper: Vec3 = Math.abs(f[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0];
  const r = normalize(cross(f, helper));
  const u = cross(r, f);
  const eye = sub(center, scale(f, radius * 2));
  const view = new Float32Array(16);
  view[0] = r[0];
  view[4] = r[1];
  view[8] = r[2];
  view[12] = -dot(r, eye);
  view[1] = u[0];
  view[5] = u[1];
  view[9] = u[2];
  view[13] = -dot(u, eye);
  view[2] = -f[0];
  view[6] = -f[1];
  view[10] = -f[2];
  view[14] = dot(f, eye);
  view[15] = 1;
  const proj = new Float32Array(16);
  const near = radius;
  // Jauh ke arah datangnya cahaya, supaya bayangan pesawat masih tertangkap di tanah saat baru lepas landas.
  const far = radius * 4.5;
  proj[0] = 1 / radius;
  proj[5] = 1 / radius;
  proj[10] = -2 / (far - near);
  proj[14] = -(far + near) / (far - near);
  proj[15] = 1;
  return multiply(proj, view);
}
