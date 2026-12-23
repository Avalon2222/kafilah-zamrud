import * as THREE from "three";

export type PhotoSource = {
  color: string;
  ink?: string;
  depth: string;
  /** Lebar dibagi tinggi foto. */
  aspect: number;
};

export type PhotoState = {
  /** Titik foto yang berada di tengah layar (u dari kiri, v dari atas). */
  focusX: number;
  focusY: number;
  /** 1 = foto pas menutup layar. Di bawah 1 foto mengecil dan dikelilingi kertas gelap. */
  zoom: number;
  /** Kamera maju: benda dekat membesar lebih cepat daripada yang jauh. */
  push: number;
  /** 0..1, garis emas tergambar. */
  sketch: number;
  /** 0..1, garis berubah menjadi foto. */
  reveal: number;
  /** Titik awal foto muncul (u, v). */
  originX: number;
  originY: number;
  /** 0..1, layar memutih keemasan. */
  flash: number;
  /** 1 = terang penuh, 0 = gelap. */
  dim: number;
  /** Bagian tinggi layar yang boleh kosong di bawah foto, supaya teks penutup punya tempat. */
  bleed: number;
};

export const photoDefaults: PhotoState = {
  focusX: 0.5,
  focusY: 0.5,
  zoom: 1,
  push: 0,
  sketch: 1,
  reveal: 1,
  originX: 0.5,
  originY: 0.5,
  flash: 0,
  dim: 1,
  bleed: 0,
};

const vertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const fragment = /* glsl */ `
precision highp float;
uniform sampler2D uColor;
uniform sampler2D uInk;
uniform sampler2D uDepth;
uniform float uHasInk;
uniform float uFeather;
uniform float uFloor;
uniform vec2 uSpan;
uniform vec2 uFocus;
uniform float uPush;
uniform vec2 uPointer;
uniform float uSketch;
uniform float uReveal;
uniform vec2 uOrigin;
uniform float uFlash;
uniform float uDim;
uniform float uAspect;
uniform float uTime;
varying vec2 vUv;

const vec3 PAPER = vec3(0.020, 0.058, 0.044);
const vec3 GOLD = vec3(0.925, 0.760, 0.440);
const vec3 GLOW = vec3(1.0, 0.86, 0.60);

float gridLine(vec2 cell, float width) {
  vec2 g = abs(fract(cell - 0.5) - 0.5) / (fwidth(cell) * width);
  return 1.0 - min(min(g.x, g.y), 1.0);
}

/** Kisi bintang delapan: dua kisi persegi yang saling diputar 45 derajat. */
float lattice(vec2 p) {
  vec2 a = p * 9.0;
  vec2 b = vec2(a.x + a.y, a.x - a.y) * 0.70710678;
  return gridLine(a, 1.0) * 0.55 + gridLine(b, 1.0) * 0.55;
}

/**
 * 1 di dalam foto. Saat foto tidak menutup layar, tepinya melebur ke kertas.
 * Tepi bawah punya kelembutan sendiri untuk adegan yang berhenti di atas teks penutup.
 */
float inside(vec2 uv) {
  vec2 soft = vec2(uFeather, uFeather * uAspect);
  vec2 near = smoothstep(vec2(0.0), soft, uv);
  vec2 far = smoothstep(vec2(0.0), vec2(soft.x, max(soft.y, uFloor * uAspect)), 1.0 - uv);
  return near.x * near.y * far.x * far.y;
}

vec2 dolly(vec2 q, float amount) {
  // Kedalaman dibaca di titik tujuan, lalu diperbaiki beberapa kali supaya tepi benda tidak bergeser.
  vec2 uv = uFocus + q;
  for (int i = 0; i < 4; i++) {
    float d = texture2D(uDepth, clamp(uv, 0.0, 1.0)).r;
    uv = uFocus + q / (1.0 + amount * d) + (d - 0.35) * uPointer;
  }
  return uv;
}

void main() {
  vec2 q = (vUv - 0.5) * uSpan;
  q.y = -q.y;
  vec2 uv;
  vec3 photo;
  float cover;

  uv = dolly(q, uPush);
  photo = texture2D(uColor, clamp(uv, 0.001, 0.999)).rgb;
  cover = inside(uv);

  vec2 p = uv * vec2(uAspect, 1.0);
  vec2 screen = (vUv - 0.5) * vec2(uSpan.x * uAspect, uSpan.y);

  // Kertas gelap dengan kisi geometris tipis.
  vec3 paper = PAPER * (1.0 - dot(vUv - 0.5, vUv - 0.5) * 0.9);
  paper += GOLD * lattice(screen) * 0.035;

  // Garis emas menjalar dari titik awal.
  float ink = uHasInk > 0.5 ? texture2D(uInk, clamp(uv, 0.0, 1.0)).r * cover : 0.0;
  float reach = distance(p, uOrigin * vec2(uAspect, 1.0));
  float far2 = uAspect * 0.62 + 0.72;
  float drawn = smoothstep(reach - 0.16, reach + 0.02, uSketch * far2 - 0.12);
  vec3 sketch = paper + GOLD * clamp(ink * drawn, 0.0, 1.0) * 0.95;

  // Foto muncul melingkar, tepinya berpendar keemasan.
  float front = uReveal * (far2 + 0.3) - 0.14;
  float shown = (1.0 - smoothstep(front - 0.11, front + 0.02, reach)) * cover;
  float live = step(0.002, uReveal) * step(uReveal, 0.998);
  vec3 color = mix(sketch, photo, shown);
  color += GLOW * exp(-abs(reach - front) * 26.0) * 0.55 * live * cover;
  color += GOLD * ink * shown * (1.0 - uReveal) * 0.5;

  // Vinyet lembut, lalu kilau dan gelap untuk perpindahan adegan.
  vec2 v = vUv - 0.5;
  color *= 1.0 - dot(v, v) * 0.42;
  color = mix(color, vec3(1.0, 0.955, 0.86), uFlash);
  gl_FragColor = vec4(color * uDim, 1.0);
}`;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`gagal memuat ${src}`));
    image.src = src;
  });
}

export function photoTexture(image: HTMLImageElement, smooth = true): THREE.Texture {
  const tex = new THREE.Texture(image);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = smooth;
  tex.minFilter = smooth ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

const blank = () => {
  const tex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  tex.needsUpdate = true;
  return tex;
};

/**
 * Satu foto yang ditampilkan memenuhi layar. Garis emas tergambar lebih dulu, lalu berubah
 * menjadi foto. Kedalaman foto dipakai supaya gerak maju kamera terasa berlapis.
 */
export class PhotoShot {
  readonly source: PhotoSource;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private material: THREE.ShaderMaterial;
  private textures: THREE.Texture[] = [];
  private view = 1;
  ready = false;
  private loading?: Promise<void>;

  constructor(source: PhotoSource) {
    this.source = source;
    const empty = blank();
    this.textures.push(empty);
    this.material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uColor: { value: empty },
        uInk: { value: empty },
        uDepth: { value: empty },
        uHasInk: { value: 0 },
        uFeather: { value: 0.004 },
        uFloor: { value: 0 },
        uSpan: { value: new THREE.Vector2(1, 1) },
        uFocus: { value: new THREE.Vector2(0.5, 0.5) },
        uPush: { value: 0 },
        uPointer: { value: new THREE.Vector2() },
        uSketch: { value: 1 },
        uReveal: { value: 1 },
        uOrigin: { value: new THREE.Vector2(0.5, 0.5) },
        uFlash: { value: 0 },
        uDim: { value: 1 },
        uAspect: { value: source.aspect },
        uTime: { value: 0 },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  load(anisotropy: number): Promise<void> {
    if (this.loading) return this.loading;
    const { source } = this;
    this.loading = Promise.all([
      loadImage(source.color),
      source.ink ? loadImage(source.ink) : Promise.resolve(null),
      loadImage(source.depth),
    ]).then(([color, ink, depth]) => {
      const u = this.material.uniforms;
      const colorTex = photoTexture(color);
      colorTex.anisotropy = anisotropy;
      this.textures.push(colorTex);
      u.uColor!.value = colorTex;
      const depthTex = photoTexture(depth, false);
      this.textures.push(depthTex);
      u.uDepth!.value = depthTex;
      if (ink) {
        const inkTex = photoTexture(ink);
        this.textures.push(inkTex);
        u.uInk!.value = inkTex;
        u.uHasInk!.value = 1;
      }
      this.ready = true;
    });
    return this.loading;
  }

  resize(view: number) {
    this.view = view;
  }

  /** Bagian foto yang terlihat pada zoom tertentu, dalam pecahan lebar dan tinggi foto. */
  span(zoom: number): { x: number; y: number } {
    const { aspect } = this.source;
    const x = this.view > aspect ? 1 : this.view / aspect;
    const y = this.view > aspect ? aspect / this.view : 1;
    return { x: x / zoom, y: y / zoom };
  }

  render(renderer: THREE.WebGLRenderer, state: PhotoState, pointer: { x: number; y: number }, time: number) {
    if (!this.ready) return;
    const u = this.material.uniforms;
    const span = this.span(state.zoom);
    // Titik fokus dijaga supaya layar tidak keluar dari foto selama fotonya masih menutup layar.
    const hold = (focus: number, size: number, extra = 0) => (size >= 1 ? 0.5 : Math.min(1 - size / 2 + extra * size, Math.max(size / 2, focus)));
    (u.uSpan!.value as THREE.Vector2).set(span.x, span.y);
    (u.uFocus!.value as THREE.Vector2).set(hold(state.focusX, span.x), hold(state.focusY, span.y, state.bleed));
    u.uPush!.value = state.push;
    u.uFeather!.value = span.x > 1.001 || span.y > 1.001 ? 0.07 : 0.004;
    u.uFloor!.value = state.bleed > 0 ? 0.07 : 0;
    (u.uPointer!.value as THREE.Vector2).set(-pointer.x * 0.012 * span.x, pointer.y * 0.008 * span.y);
    u.uSketch!.value = state.sketch;
    u.uReveal!.value = state.reveal;
    (u.uOrigin!.value as THREE.Vector2).set(state.originX, state.originY);
    u.uFlash!.value = state.flash;
    u.uDim!.value = state.dim;
    u.uTime!.value = time;
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    for (const tex of this.textures) tex.dispose();
    this.material.dispose();
    this.scene.traverse((item) => (item as THREE.Mesh).geometry?.dispose?.());
  }
}
