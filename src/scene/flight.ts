import * as THREE from "three";
import { buildAircraft } from "./plane";
import type { Aircraft } from "./plane";

export type FlightState = {
  /** 0..1 sepanjang penerbangan: lepas landas, menjelajah, turun, mendarat. */
  u: number;
  /** 0..1, layar memutih keemasan (perpindahan dari adegan bandara). */
  flash: number;
  /** 1 = terang penuh, 0 = gelap. */
  dim: number;
};

type Keys = [number, number][];

/** Nilai di antara titik kunci, dengan peralihan yang dilunakkan. */
export function keyed(u: number, keys: Keys): number {
  if (u <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [u1, v1] = keys[i]!;
    if (u <= u1) {
      const [u0, v0] = keys[i - 1]!;
      const t = (u - u0) / (u1 - u0 || 1);
      return v0 + (v1 - v0) * t * t * (3 - 2 * t);
    }
  }
  return keys[keys.length - 1]![1];
}

/** Jalannya penerbangan. Dipakai adegan tiga dimensi dan juga panel angka di layar. */
export const flightPlan = {
  pitch: [[0, 0], [0.075, 0], [0.125, 11], [0.24, 9], [0.32, 2.5], [0.62, 2.5], [0.68, -2.6], [0.86, -2.6], [0.93, 4.6], [0.955, 4.6], [0.985, 0], [1, 0]] as Keys,
  /** Meter di atas landasan. */
  height: [[0, 0], [0.085, 0], [0.14, 75], [0.2, 430], [0.26, 1500], [0.3, 3000], [0.7, 3000], [0.76, 900], [0.86, 260], [0.93, 20], [0.955, 0], [1, 0]] as Keys,
  /** Posisi lapisan awan terhadap pesawat, dalam meter. Negatif berarti awan di bawah. */
  deck: [[0, 1500], [0.18, 900], [0.245, 0], [0.31, -430], [0.62, -430], [0.7, 0], [0.76, 800], [1, 1500]] as Keys,
  /** 0 = pagi, 0.5 = tengah hari, 1 = senja. */
  day: [[0, 0.1], [0.3, 0.28], [0.62, 0.66], [0.72, 0.88], [0.86, 0.96], [1, 1]] as Keys,
  /** Jarak pesawat dari ambang landasan, searah terbang. */
  along: [[0, 160], [0.085, 1500], [0.14, 2600], [0.2, 4300], [0.3, 9000], [0.7, -9000], [0.76, -5200], [0.86, -1700], [0.93, 60], [0.955, 420], [1, 1250]] as Keys,
  azimuth: [[0, 152], [0.07, 132], [0.13, 104], [0.2, 72], [0.3, 52], [0.46, 40], [0.62, 24], [0.7, 2], [0.8, -16], [0.9, -12], [0.955, -30], [1, -42]] as Keys,
  elevation: [[0, 1.4], [0.07, 1.6], [0.13, 2.4], [0.2, -5], [0.27, 3], [0.34, 7.5], [0.62, 8.5], [0.7, 8], [0.8, 11], [0.9, 9], [0.955, 3.2], [1, 2.6]] as Keys,
  distance: [[0, 105], [0.07, 100], [0.13, 116], [0.2, 124], [0.3, 138], [0.5, 146], [0.62, 142], [0.7, 132], [0.8, 120], [0.9, 104], [0.955, 92], [1, 98]] as Keys,
  gear: [[0, 1], [0.15, 1], [0.2, 0], [0.74, 0], [0.8, 1], [1, 1]] as Keys,
};

const tone = (hex: number) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);
const WHEELS = 5.85;

const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const skyFragment = /* glsl */ `
precision highp float;
uniform vec3 uSun;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uMid;
uniform vec3 uGlow;
uniform vec3 uDisc;
uniform float uStars;
uniform float uRidge;
varying vec3 vDir;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

/** Punggung bukit di kejauhan: jumlah beberapa gelombang mengikuti arah pandang. */
float ridge(float around, float seed) {
  return sin(around * 7.0 + seed) * 0.5 + sin(around * 17.0 + seed * 2.3) * 0.28 + sin(around * 41.0 + seed * 4.1) * 0.13 + sin(around * 97.0 + seed) * 0.05;
}

void main() {
  vec3 dir = normalize(vDir);
  float up = max(dir.y, 0.0);
  // Tiga lapis warna: cakrawala, sabuk di atasnya, lalu puncak langit.
  vec3 color = mix(uHorizon, uMid, smoothstep(0.0, 0.16, up));
  color = mix(color, uZenith, smoothstep(0.08, 0.62, up));
  float toward = clamp(dot(dir, uSun), -1.0, 1.0);
  float angle = acos(toward);
  float flat2 = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
  // Cahaya matahari menyebar di dekat cakrawala, lalu lingkar cahaya dan cakramnya.
  color += uGlow * pow(flat2, 6.0) * exp(-up * 7.0) * 0.42;
  color += uGlow * (exp(-angle * 5.0) * 0.36 + exp(-angle * 16.0) * 0.6);
  color += uDisc * (exp(-angle * 60.0) * 0.9 + (1.0 - smoothstep(0.0115, 0.0150, angle)) * 2.6);
  // Bintang pertama saat senja.
  vec2 cell = floor(dir.xz / max(dir.y, 0.05) * 26.0);
  float star = step(0.992, hash(cell)) * smoothstep(0.25, 0.7, dir.y);
  color += vec3(1.0, 0.97, 0.9) * star * uStars * 0.55;
  // Warna yang terlalu terang diturunkan tanpa mengubah ronanya, cakram matahari memutih.
  float peak = max(color.r, max(color.g, color.b));
  if (peak > 1.0) color = mix(color / peak, vec3(1.0), clamp((peak - 1.0) * 0.55, 0.0, 1.0));
  // Bukit berlapis di kaki langit, tertutup kabut.
  float around = atan(dir.z, dir.x);
  float farHill = 0.018 + 0.012 * ridge(around, 1.7);
  float nearHill = 0.007 + 0.008 * ridge(around * 1.6, 5.2);
  vec3 haze = mix(uHorizon, uMid, 0.25);
  color = mix(color, haze * 0.86, uRidge * 0.55 * (1.0 - smoothstep(farHill - 0.0015, farHill + 0.0015, dir.y)));
  color = mix(color, haze * 0.74, uRidge * 0.7 * (1.0 - smoothstep(nearHill - 0.0012, nearHill + 0.0012, dir.y)));
  // Di bawah cakrawala: kabut jauh.
  color = mix(color, uHorizon * 0.92, smoothstep(0.0, -0.05, dir.y));
  gl_FragColor = vec4(color, 1.0);
}`;

const worldVertex = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const deckFragment = /* glsl */ `
precision highp float;
uniform sampler2D uNoise;
uniform vec3 uSun;
uniform vec3 uLit;
uniform vec3 uShadow;
uniform vec3 uHorizon;
uniform float uTravel;
uniform float uAlpha;
varying vec3 vWorld;

float field(vec2 uv) {
  return texture2D(uNoise, uv).r * 0.60 + texture2D(uNoise, uv * 3.1 + 0.37).g * 0.28 + texture2D(uNoise, uv * 8.7 + 0.11).b * 0.12;
}

void main() {
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  vec3 view = toEye / dist;
  vec2 uv = (vWorld.xz + vec2(0.0, uTravel)) / 5600.0;
  // Gumpalan awan diberi tinggi semu: makin landai sudut pandang, makin jauh gesernya.
  float lift = field(uv);
  uv -= view.xz / max(view.y, 0.16) * (lift - 0.5) * 0.02;
  float h = field(uv);
  vec2 sunward = normalize(uSun.xz + vec2(0.0001)) * 0.011;
  float lit = clamp((h - field(uv + sunward)) * 8.0 + 0.52, 0.0, 1.0);
  vec3 color = mix(uShadow, uLit, lit) * (0.66 + 0.5 * h);
  // Lembah di antara gumpalan lebih gelap.
  color *= 0.78 + 0.22 * smoothstep(0.25, 0.6, h);
  float haze = 1.0 - exp(-dist / 9000.0);
  color = mix(color, uHorizon, clamp(haze, 0.0, 1.0));
  gl_FragColor = vec4(color, uAlpha);
}`;

const groundFragment = /* glsl */ `
precision highp float;
uniform sampler2D uNoise;
uniform vec3 uSoil;
uniform vec3 uSoil2;
uniform vec3 uHorizon;
uniform vec3 uLight;
uniform float uAlong;
uniform float uNight;
uniform float uHeight;
uniform float uTime;
uniform float uFields;
varying vec3 vWorld;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float box(float v, float a, float b, float soft) {
  return smoothstep(a - soft, a + soft, v) * (1.0 - smoothstep(b - soft, b + soft, v));
}

/** Titik lampu yang tetap terlihat dari jauh: ukurannya ikut jarak. */
float lamp(vec2 offset, float size) {
  return exp(-dot(offset, offset) / (size * size));
}

void main() {
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  float x = vWorld.x;
  float s = uAlong - vWorld.z;
  float soft = clamp(dist * 0.0016, 0.05, 6.0);

  // Tanah: dua warna yang bercampur mengikuti derau, dengan petak-petak halus.
  vec2 uv = vec2(x, s) / 2600.0;
  float patches = texture2D(uNoise, uv).r * 0.6 + texture2D(uNoise, uv * 4.3).g * 0.4;
  vec3 color = mix(uSoil, uSoil2, smoothstep(0.3, 0.7, patches));
  color *= 0.86 + 0.28 * texture2D(uNoise, uv * 19.0).b;

  // Petak sawah dan kebun di sekitar bandara keberangkatan, memudar di kejauhan.
  vec2 plot = vec2(x, s) / vec2(310.0, 230.0) + (texture2D(uNoise, uv * 0.7).rg - 0.5) * 0.9;
  vec2 cellId = floor(plot);
  vec2 inCell = fract(plot);
  float tint = hash(cellId);
  vec3 crop = mix(vec3(0.74, 0.92, 0.62), vec3(1.16, 1.08, 0.78), tint);
  float hedge = 1.0 - smoothstep(0.0, 0.035, min(min(inCell.x, 1.0 - inCell.x), min(inCell.y, 1.0 - inCell.y)));
  float plots = uFields * (1.0 - smoothstep(2600.0, 9000.0, dist)) * step(120.0, abs(x + 60.0));
  color = mix(color, color * crop * (1.0 - 0.3 * hedge), plots);

  // Landasan 3.600 m, lebar 60 m, dengan bahu dan marka.
  float onLength = box(s, -60.0, 3660.0, soft);
  float shoulder = box(x, -42.0, 42.0, soft) * onLength;
  color = mix(color, uSoil * 0.72 + 0.04, shoulder * 0.8);
  float asphalt = box(x, -30.0, 30.0, soft) * box(s, 0.0, 3600.0, soft);
  vec3 tarmac = vec3(0.165, 0.172, 0.185) * (0.9 + 0.2 * texture2D(uNoise, vec2(x, s) / 140.0).b);
  // Bekas ban di zona sentuh.
  tarmac *= 1.0 - 0.3 * box(abs(x), 3.0, 9.0, 2.0) * box(s, 250.0, 900.0, 80.0);
  color = mix(color, tarmac, asphalt);
  // Landas hubung sejajar di sisi terminal, dengan beberapa penghubung.
  float link = box(mod(s + 600.0, 1200.0), 588.0, 612.0, soft) * box(x, -200.0, -30.0, soft);
  float taxi = max(box(x, -212.0, -188.0, soft), link) * box(s, -20.0, 3620.0, soft) * (1.0 - asphalt);
  color = mix(color, tarmac * 1.12, taxi);
  float guide = box(x, -200.5, -199.5, soft * 0.4) * box(s, -20.0, 3620.0, soft);
  color = mix(color, vec3(0.80, 0.66, 0.22), guide * (1.0 - smoothstep(600.0, 1800.0, dist)) * 0.9);

  float fade = 1.0 - smoothstep(900.0, 2600.0, dist);
  float mark = 0.0;
  mark += box(abs(x), 28.0, 28.9, soft * 0.5);
  mark += box(abs(x), 0.0, 0.45, soft * 0.4) * step(fract(s / 60.0), 0.5) * box(s, 60.0, 3540.0, 1.0);
  float keys = step(fract((x + 28.8) / 3.6), 0.5) * box(abs(x), 0.0, 27.0, soft * 0.5);
  mark += keys * (box(s, 6.0, 36.0, soft) + box(s, 3564.0, 3594.0, soft));
  mark += box(abs(x), 9.0, 18.0, soft * 0.5) * (box(s, 400.0, 445.0, soft) + box(s, 3155.0, 3200.0, soft));
  float bars = step(fract((abs(x) - 6.0) / 3.0), 0.55) * box(abs(x), 6.0, 15.0, soft * 0.5);
  mark += bars * (box(s, 150.0, 172.0, soft) + box(s, 300.0, 322.0, soft) + box(s, 600.0, 622.0, soft) + box(s, 750.0, 772.0, soft));
  color = mix(color, vec3(0.86, 0.87, 0.84), clamp(mark, 0.0, 1.0) * asphalt * (0.35 + 0.65 * fade));

  // Bayangan pesawat, makin samar saat makin tinggi.
  float spread = 1.0 + uHeight * 0.03;
  vec2 q = vec2(x, vWorld.z);
  float shade = max(exp(-(q.x * q.x / (900.0 * spread) + (q.y - 2.0) * (q.y - 2.0) / (20.0 * spread))), exp(-(q.x * q.x / (9.0 * spread) + q.y * q.y / (980.0 * spread))));
  color *= 1.0 - 0.5 * shade * (1.0 - smoothstep(0.0, 140.0, uHeight)) * (1.0 - uNight * 0.7);

  color *= uLight;

  // Lampu-lampu, menyala saat senja.
  float size = 0.7 + dist * 0.0042;
  vec3 lights = vec3(0.0);
  float edge = lamp(vec2(abs(x) - 31.0, mod(s, 60.0) - 30.0), size) * box(s, 0.0, 3600.0, 1.0);
  lights += vec3(1.0, 0.93, 0.78) * edge * 1.5;
  float centre = lamp(vec2(x, mod(s, 30.0) - 15.0), size * 0.6) * box(s, 0.0, 3600.0, 1.0);
  lights += vec3(1.0, 0.96, 0.86) * centre * 0.6;
  // Lampu pendekatan sebelum ambang, dengan kilat yang berlari ke arah landasan.
  float cell = floor(s / 30.0);
  float bar = lamp(vec2(mod(abs(x), 2.7) - 1.35, mod(s, 30.0) - 15.0), size * 0.55) * box(abs(x), 0.0, 6.0, 0.5) * box(s, -900.0, -8.0, 1.0);
  float run = step(0.86, fract(uTime * 1.6 + cell * 0.034));
  lights += vec3(1.0, 0.97, 0.9) * bar * (0.9 + 2.2 * run);
  float cross1 = lamp(vec2(mod(abs(x), 2.7) - 1.35, s + 300.0), size * 0.6) * box(abs(x), 0.0, 21.0, 0.5);
  lights += vec3(1.0, 0.97, 0.9) * cross1;
  float greens = lamp(vec2(mod(abs(x), 3.0) - 1.5, s + 3.0), size * 0.6) * box(abs(x), 0.0, 30.0, 0.5);
  lights += vec3(0.25, 1.0, 0.5) * greens * 1.3;
  float reds = lamp(vec2(mod(abs(x), 3.0) - 1.5, s - 3603.0), size * 0.6) * box(abs(x), 0.0, 30.0, 0.5);
  lights += vec3(1.0, 0.2, 0.15) * reds * 1.3;
  // PAPI: dua putih dua merah, tanda sudut turun yang benar.
  for (int i = 0; i < 4; i++) {
    float px = -41.0 - float(i) * 9.0;
    vec3 tint = i < 2 ? vec3(1.0, 0.18, 0.12) : vec3(1.0, 0.98, 0.92);
    lights += tint * lamp(vec2(x - px, s - 420.0), size * 0.8) * 1.6;
  }
  // Lampu kota di kejauhan.
  vec2 block = floor(vec2(x, s) / 95.0);
  float town = smoothstep(0.5, 0.74, texture2D(uNoise, block / 96.0 + 0.21).r) * step(330.0, abs(x));
  vec2 spot = (fract(vec2(x, s) / 95.0) - 0.5) * 95.0 - (vec2(hash(block), hash(block + 7.3)) - 0.5) * 60.0;
  float lit = lamp(spot, size * 0.42) * step(0.38, hash(block + 3.1)) * town;
  lights += mix(vec3(1.0, 0.70, 0.38), vec3(0.92, 0.94, 1.0), step(0.86, hash(block + 1.7))) * lit * 1.05;

  color += lights * uNight * (1.0 - smoothstep(9000.0, 22000.0, dist));

  float haze = 1.0 - exp(-dist / mix(15000.0, 9000.0, uNight));
  color = mix(color, uHorizon * mix(1.0, 0.78, uNight), clamp(haze, 0.0, 1.0));
  gl_FragColor = vec4(color, 1.0);
}`;

const veilVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const veilFragment = /* glsl */ `
precision highp float;
uniform sampler2D uNoise;
uniform vec3 uCloud;
uniform float uFog;
uniform float uFlash;
uniform float uDim;
uniform float uTime;
varying vec2 vUv;
void main() {
  // Menembus awan: kabut bergumpal yang mengalir ke belakang.
  float n = texture2D(uNoise, vUv * vec2(0.5, 0.9) + vec2(uTime * 0.05, uTime * 0.16)).r;
  float fog = clamp(uFog * (0.7 + 0.75 * n), 0.0, 1.0);
  fog = fog * fog * (3.0 - 2.0 * fog);
  vec3 flash = vec3(1.0, 0.955, 0.86);
  float alpha = 1.0 - (1.0 - fog) * (1.0 - uFlash) * uDim;
  vec3 colour = (uCloud * fog * (1.0 - uFlash) + flash * uFlash) * uDim;
  gl_FragColor = vec4(colour, alpha);
}`;

function loadTexture(src: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      const tex = new THREE.Texture(image);
      tex.colorSpace = THREE.NoColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      resolve(tex);
    };
    image.onerror = () => reject(new Error(`gagal memuat ${src}`));
    image.src = src;
  });
}

function puffTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d")!;
  // Gumpalan lembut dari beberapa lingkaran yang bertumpuk.
  for (let i = 0; i < 26; i++) {
    const angle = i * 2.399;
    const reach = 26 * Math.sqrt((i + 1) / 26);
    const x = 64 + Math.cos(angle) * reach;
    const y = 64 + Math.sin(angle) * reach * 0.62;
    const r = 30 - (i / 26) * 12;
    const fill = g.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, "rgba(255,255,255,0.20)");
    fill.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = fill;
    g.fillRect(0, 0, 128, 128);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

const mixColor = (a: THREE.Color, b: THREE.Color, t: number, out: THREE.Color) => out.copy(a).lerp(b, Math.min(1, Math.max(0, t)));
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/**
 * Penerbangan dalam tiga dimensi: pesawat lepas landas, menembus awan, menjelajah di atas
 * lautan awan sampai senja, lalu turun dan mendarat di landasan yang lampunya sudah menyala.
 */
export class FlightShot {
  private scene = new THREE.Scene();
  private overlay = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 3, 90000);
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private aircraft: Aircraft;
  private rig = new THREE.Group();
  private sky: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private deck: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private ground: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private veil: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private sun = new THREE.DirectionalLight(0xffffff, 2.4);
  private bounce = new THREE.DirectionalLight(0xffffff, 0.5);
  private ambient = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private wisps: { sprite: THREE.Sprite; x: number; y: number; seed: number; size: number }[] = [];
  private smoke: THREE.Sprite[] = [];
  private noise?: THREE.Texture;
  private puff = puffTexture();
  private view = 1;
  private loading?: Promise<void>;
  ready = false;

  constructor(private noiseSrc: string) {
    this.aircraft = buildAircraft();
    this.rig.add(this.aircraft.group);
    this.scene.add(this.rig);
    this.scene.add(this.sun, this.bounce, this.ambient);
    this.bounce.position.set(0, -1, 0.2);

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 20),
      new THREE.ShaderMaterial({
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uSun: { value: new THREE.Vector3(0, 1, 0) },
          uZenith: { value: new THREE.Color() },
          uHorizon: { value: new THREE.Color() },
          uMid: { value: new THREE.Color() },
          uGlow: { value: new THREE.Color() },
          uDisc: { value: new THREE.Color() },
          uStars: { value: 0 },
          uRidge: { value: 0 },
        },
      }),
    );
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);

    const sheet = new THREE.PlaneGeometry(1, 1);
    sheet.rotateX(-Math.PI / 2);
    this.deck = new THREE.Mesh(
      sheet,
      new THREE.ShaderMaterial({
        vertexShader: worldVertex,
        fragmentShader: deckFragment,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uNoise: { value: null },
          uSun: { value: new THREE.Vector3(0, 1, 0) },
          uLit: { value: new THREE.Color() },
          uShadow: { value: new THREE.Color() },
          uHorizon: { value: new THREE.Color() },
          uTravel: { value: 0 },
          uAlpha: { value: 1 },
        },
      }),
    );
    this.deck.scale.set(90000, 1, 90000);
    this.deck.frustumCulled = false;
    this.deck.renderOrder = -5;
    this.scene.add(this.deck);

    this.ground = new THREE.Mesh(
      sheet,
      new THREE.ShaderMaterial({
        vertexShader: worldVertex,
        fragmentShader: groundFragment,
        uniforms: {
          uNoise: { value: null },
          uSoil: { value: new THREE.Color() },
          uSoil2: { value: new THREE.Color() },
          uHorizon: { value: new THREE.Color() },
          uLight: { value: new THREE.Color() },
          uAlong: { value: 0 },
          uNight: { value: 0 },
          uHeight: { value: 0 },
          uTime: { value: 0 },
          uFields: { value: 0 },
        },
      }),
    );
    this.ground.scale.set(90000, 1, 90000);
    this.ground.frustumCulled = false;
    this.ground.renderOrder = -6;
    this.scene.add(this.ground);

    for (let i = 0; i < 12; i++) {
      const material = new THREE.SpriteMaterial({ map: this.puff, transparent: true, depthWrite: false, opacity: 0 });
      const sprite = new THREE.Sprite(material);
      const side = i % 2 === 0 ? -1 : 1;
      this.wisps.push({ sprite, x: side * (42 + ((i * 37) % 90)), y: -34 + ((i * 53) % 70), seed: (i * 0.618) % 1, size: 90 + ((i * 29) % 110) });
      this.scene.add(sprite);
    }
    for (let i = 0; i < 2; i++) {
      const material = new THREE.SpriteMaterial({ map: this.puff, transparent: true, depthWrite: false, opacity: 0, color: tone(0xd9d4c8) });
      const sprite = new THREE.Sprite(material);
      this.smoke.push(sprite);
      this.scene.add(sprite);
    }

    this.veil = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: veilVertex,
        fragmentShader: veilFragment,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: {
          uNoise: { value: null },
          uCloud: { value: new THREE.Color() },
          uFog: { value: 0 },
          uFlash: { value: 0 },
          uDim: { value: 1 },
          uTime: { value: 0 },
        },
      }),
    );
    this.veil.frustumCulled = false;
    this.overlay.add(this.veil);
  }

  load(): Promise<void> {
    if (this.loading) return this.loading;
    this.loading = loadTexture(this.noiseSrc).then((noise) => {
      this.noise = noise;
      this.deck.material.uniforms.uNoise!.value = noise;
      this.ground.material.uniforms.uNoise!.value = noise;
      this.veil.material.uniforms.uNoise!.value = noise;
      this.ready = true;
    });
    return this.loading;
  }

  resize(view: number) {
    this.view = view;
    this.camera.aspect = view;
    this.camera.updateProjectionMatrix();
  }

  private palette = {
    zenith: [tone(0x3f7fd8), tone(0x2a66cf), tone(0x1b2350)],
    mid: [tone(0x9cc3ee), tone(0x7fb0ea), tone(0xb0607a)],
    horizon: [tone(0xdbe7f3), tone(0xc6dcf2), tone(0xf2a45c)],
    glow: [tone(0xffe9c4), tone(0xfff8ea), tone(0xff8a3c)],
    lit: [tone(0xfff6e6), tone(0xffffff), tone(0xffc890)],
    shadow: [tone(0x9db4d2), tone(0xa9bcd8), tone(0x5d4f7c)],
    sun: [tone(0xfff0d8), tone(0xffffff), tone(0xffa860)],
    disc: [tone(0xfff6e0), tone(0xffffff), tone(0xffd9a0)],
  };
  private scratch = { a: new THREE.Color(), b: new THREE.Color(), c: new THREE.Color(), d: new THREE.Color(), e: new THREE.Color(), f: new THREE.Color(), g: new THREE.Color(), h: new THREE.Color() };

  /** Tiga warna (pagi, siang, senja) dicampur mengikuti waktu. */
  private shade(set: THREE.Color[], day: number, out: THREE.Color): THREE.Color {
    return day < 0.5 ? mixColor(set[0]!, set[1]!, day * 2, out) : mixColor(set[1]!, set[2]!, (day - 0.5) * 2, out);
  }

  render(renderer: THREE.WebGLRenderer, state: FlightState, pointer: { x: number; y: number }, time: number) {
    if (!this.ready) return;
    const u = clamp01(state.u);
    const plan = flightPlan;
    const day = keyed(u, plan.day);
    const height = keyed(u, plan.height);
    const deck = keyed(u, plan.deck);
    const airborne = clamp01(height / 40);

    // Matahari: di belakang saat berangkat, di depan dan rendah saat tiba.
    const angle = THREE.MathUtils.degToRad(30 + day * 147.3);
    const sun = new THREE.Vector3(0.4, Math.sin(angle), Math.cos(angle)).normalize();
    const s = this.scratch;
    const zenith = this.shade(this.palette.zenith, day, s.a);
    const horizon = this.shade(this.palette.horizon, day, s.b);
    const glow = this.shade(this.palette.glow, day, s.c);
    const sunTone = this.shade(this.palette.sun, day, s.d);
    const night = clamp01((day - 0.8) / 0.2);

    const sky = this.sky.material.uniforms;
    (sky.uSun!.value as THREE.Vector3).copy(sun);
    (sky.uZenith!.value as THREE.Color).copy(zenith);
    (sky.uHorizon!.value as THREE.Color).copy(horizon);
    (sky.uMid!.value as THREE.Color).copy(this.shade(this.palette.mid, day, s.g));
    (sky.uGlow!.value as THREE.Color).copy(glow);
    (sky.uDisc!.value as THREE.Color).copy(this.shade(this.palette.disc, day, s.h));
    sky.uStars!.value = night;
    // Bukit hanya terlihat dari bawah lapisan awan.
    sky.uRidge!.value = clamp01(deck / 500);

    this.sun.position.copy(sun);
    this.sun.color.copy(sunTone);
    this.sun.intensity = 2.5 - 0.9 * night;
    this.ambient.color.copy(zenith).lerp(tone(0xffffff), 0.55);
    this.ambient.groundColor.copy(horizon).multiplyScalar(0.75);
    this.ambient.intensity = 1.25 - 0.3 * night;
    this.bounce.color.copy(horizon);
    this.bounce.intensity = 0.55 - 0.25 * night;

    // Sikap pesawat.
    const pitch = THREE.MathUtils.degToRad(keyed(u, plan.pitch));
    const sway = Math.sin(time * 0.37) * 0.021 * airborne + Math.sin((u - 0.3) * 9) * 0.05 * clamp01((u - 0.3) * 10) * clamp01((0.68 - u) * 10);
    const tremble = (1 - airborne) * Math.sin(time * 31) * 0.035 * clamp01(1 - Math.abs(u - 0.05) * 14);
    this.rig.rotation.set(pitch, 0, sway, "YXZ");
    this.rig.position.set(0, Math.sin(time * 0.6) * 0.5 * airborne + tremble, 0);
    this.aircraft.setGear(keyed(u, plan.gear));
    this.aircraft.setLights(time, night, clamp01((0.2 - u) * 12) + clamp01((u - 0.72) * 12));

    // Awan di bawah, hanya terlihat setelah pesawat berada di atasnya.
    const travel = time * 90 + u * 52000;
    const d = this.deck.material.uniforms;
    this.deck.position.y = deck;
    this.deck.visible = deck < -30;
    d.uAlpha!.value = clamp01((-deck - 30) / 120);
    d.uTravel!.value = travel;
    (d.uSun!.value as THREE.Vector3).copy(sun);
    (d.uLit!.value as THREE.Color).copy(this.shade(this.palette.lit, day, s.e));
    (d.uShadow!.value as THREE.Color).copy(this.shade(this.palette.shadow, day, s.f));
    (d.uHorizon!.value as THREE.Color).copy(horizon);

    // Daratan: hijau Jakarta saat berangkat, gurun Jeddah saat tiba.
    const g = this.ground.material.uniforms;
    const arriving = u > 0.5;
    this.ground.visible = height < 2600;
    this.ground.position.y = -WHEELS - height;
    (g.uSoil!.value as THREE.Color).copy(arriving ? tone(0x4a3a2c) : tone(0x5f7350));
    (g.uSoil2!.value as THREE.Color).copy(arriving ? tone(0x6b543c) : tone(0x8a9468));
    (g.uHorizon!.value as THREE.Color).copy(horizon);
    (g.uLight!.value as THREE.Color).copy(sunTone).multiplyScalar(1.02 - 0.62 * night);
    g.uAlong!.value = keyed(u, plan.along);
    g.uNight!.value = night;
    g.uHeight!.value = height;
    g.uTime!.value = time;
    g.uFields!.value = arriving ? 0 : 1;

    // Serpihan awan yang melintas memberi rasa laju.
    const fog = clamp01(1 - Math.abs(deck) / 240);
    const drift = clamp01(1 - Math.abs(deck) / 900) * 0.6 + 0.1 * airborne * clamp01((u - 0.28) * 20) * clamp01((0.7 - u) * 20);
    for (const wisp of this.wisps) {
      const cycle = (wisp.seed + time * 0.22 + u * 28) % 1;
      wisp.sprite.position.set(wisp.x, wisp.y, -520 + cycle * 760);
      wisp.sprite.scale.set(wisp.size * 1.9, wisp.size, 1);
      wisp.sprite.material.opacity = drift * Math.sin(cycle * Math.PI) * 0.8;
      wisp.sprite.material.color.copy(s.e);
    }
    // Asap ban saat roda menyentuh landasan.
    const touch = clamp01((u - 0.955) / 0.04);
    this.smoke.forEach((sprite, i) => {
      const live = touch > 0 && touch < 1 ? Math.sin(touch * Math.PI) : 0;
      sprite.position.set(i === 0 ? -5.4 : 5.4, -WHEELS + 1.2 + touch * 3, 5 + touch * 26);
      sprite.scale.setScalar(5 + touch * 16);
      sprite.material.opacity = live * 0.2;
    });

    // Kamera mengitari pesawat. Di layar tegak kamera mundur supaya sayap tetap muat.
    const reach = keyed(u, plan.distance) * Math.max(1, 1.02 / this.view);
    const az = THREE.MathUtils.degToRad(keyed(u, plan.azimuth) - pointer.x * 3);
    const lowest = Math.atan2(4.2 - WHEELS - height, reach);
    const el = Math.max(THREE.MathUtils.degToRad(keyed(u, plan.elevation) - pointer.y * 1.6), height < 60 ? lowest + 0.045 : -1);
    const target = new THREE.Vector3(0, 1.5, -6);
    this.camera.position.set(target.x + reach * Math.sin(az) * Math.cos(el), target.y + reach * Math.sin(el), target.z + reach * Math.cos(az) * Math.cos(el));
    this.camera.lookAt(target);
    // Di layar lebar kartu teks berada di bawah, jadi pesawat ditaruh sedikit di atas tengah.
    this.camera.rotateX(-THREE.MathUtils.degToRad(this.view > 1 ? 3.4 : 1.2));
    this.sky.position.copy(this.camera.position);

    const veil = this.veil.material.uniforms;
    (veil.uCloud!.value as THREE.Color).copy(s.e).lerp(s.f, 0.35);
    veil.uFog!.value = fog;
    veil.uFlash!.value = state.flash;
    veil.uDim!.value = state.dim;
    veil.uTime!.value = time;

    renderer.render(this.scene, this.camera);
    renderer.render(this.overlay, this.flat);
  }

  dispose() {
    this.aircraft.dispose();
    this.noise?.dispose();
    this.puff.dispose();
    for (const mesh of [this.sky, this.deck, this.ground, this.veil]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const item of [...this.wisps.map((wisp) => wisp.sprite), ...this.smoke]) item.material.dispose();
  }
}
