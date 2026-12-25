import type { Layer, ShotKey } from "./timeline";

/** Satu potongan foto: alamat berkas dan perbandingan lebar dibagi tinggi. */
export type Still = { src: string; aspect: number };
/** Tiap adegan punya potongan untuk layar lebar dan untuk layar tegak. */
export type ReelSources = Record<ShotKey, { wide: Still; tall: Still }>;

const vertex = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const fragment = `
precision highp float;
uniform sampler2D uImage;
uniform vec4 uRect;
uniform float uAlpha;
uniform float uWhite;
uniform float uDim;
varying vec2 vUv;

const vec3 INK = vec3(0.024, 0.067, 0.051);
const vec3 LIGHT = vec3(1.0, 0.975, 0.93);

void main() {
  vec2 uv = uRect.xy + vec2(vUv.x, 1.0 - vUv.y) * uRect.zw;
  vec3 color = texture2D(uImage, uv).rgb;
  vec2 v = vUv - 0.5;
  color *= 1.0 - dot(v, v) * 0.3;
  color = mix(color, LIGHT, uWhite);
  color = mix(INK, color, uDim);
  gl_FragColor = vec4(color, uAlpha);
}`;

type Slot = { texture: WebGLTexture | null; aspect: number; ready: boolean; loading?: Promise<void>; src: string };

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`gagal memuat ${src}`));
    image.src = src;
  });
}

/**
 * Film scroll dari foto asli. Tiap foto digambar apa adanya memenuhi layar: hanya digeser,
 * didekatkan, dan dileburkan ke foto berikutnya. Tidak ada bagian foto yang dibengkokkan.
 */
export class Reel {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | WebGL2RenderingContext;
  private mipmaps: boolean;
  private maxSize = 4096;
  private anisotropy: { ext: EXT_texture_filter_anisotropic; level: number } | null = null;
  private program!: WebGLProgram;
  private uniforms!: Record<"uImage" | "uRect" | "uAlpha" | "uWhite" | "uDim", WebGLUniformLocation | null>;
  private slots = new Map<string, Slot>();
  private pointer = { x: 0, y: 0 };
  private width = 1;
  private height = 1;
  private pixels = 1;
  private disposed = false;
  private onLost = (event: Event) => event.preventDefault();
  private onRestored = () => {
    this.slots.clear();
    this.setup();
    this.restored?.();
  };
  /** Dipanggil setelah kartu grafis pulih, supaya foto dimuat ulang. */
  restored?: () => void;
  /** Dipanggil tiap kali satu foto selesai dimuat, supaya layar digambar ulang. */
  loaded?: () => void;

  constructor(canvas: HTMLCanvasElement, private sources: ReelSources) {
    this.canvas = canvas;
    const options: WebGLContextAttributes = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" };
    const modern = canvas.getContext("webgl2", options);
    const gl = modern ?? canvas.getContext("webgl", options);
    if (!gl) throw new Error("WebGL tidak tersedia");
    this.gl = gl;
    // Foto diperkecil dengan mipmap supaya detail kecil (kerumunan, lampu) tidak berkedip saat bergerak.
    this.mipmaps = Boolean(modern);
    canvas.addEventListener("webglcontextlost", this.onLost);
    canvas.addEventListener("webglcontextrestored", this.onRestored);
    this.setup();
    this.resize();
  }

  private setup() {
    const { gl } = this;
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader gagal");
      return shader;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "program gagal");
    gl.useProgram(program);
    this.program = program;
    this.uniforms = {
      uImage: gl.getUniformLocation(program, "uImage"),
      uRect: gl.getUniformLocation(program, "uRect"),
      uAlpha: gl.getUniformLocation(program, "uAlpha"),
      uWhite: gl.getUniformLocation(program, "uWhite"),
      uDim: gl.getUniformLocation(program, "uDim"),
    };
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(this.uniforms.uImage, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0.024, 0.067, 0.051, 1);
    this.maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    const ext = gl.getExtension("EXT_texture_filter_anisotropic");
    this.anisotropy = ext ? { ext, level: Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number) } : null;
  }

  private get tall(): boolean {
    return this.width / this.height < 0.8;
  }

  private name(key: ShotKey): string {
    return `${key}:${this.tall ? "tall" : "wide"}`;
  }

  private still(key: ShotKey): Still {
    return this.tall ? this.sources[key].tall : this.sources[key].wide;
  }

  private load(key: ShotKey): Promise<void> {
    const name = this.name(key);
    let slot = this.slots.get(name);
    if (!slot) {
      const still = this.still(key);
      slot = { texture: null, aspect: still.aspect, ready: false, src: still.src };
      this.slots.set(name, slot);
    }
    const target = slot;
    target.loading ??= loadImage(target.src).then((image) => {
      // Fotonya bisa selesai dimuat setelah adegannya sudah jauh dan dilepas.
      if (this.disposed || this.slots.get(name) !== target) return;
      const { gl } = this;
      let source: TexImageSource = image;
      const longest = Math.max(image.naturalWidth, image.naturalHeight);
      if (longest > this.maxSize) {
        const scale = this.maxSize / longest;
        const small = document.createElement("canvas");
        small.width = Math.floor(image.naturalWidth * scale);
        small.height = Math.floor(image.naturalHeight * scale);
        small.getContext("2d")?.drawImage(image, 0, 0, small.width, small.height);
        source = small;
      }
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (this.mipmaps) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        if (this.anisotropy) gl.texParameterf(gl.TEXTURE_2D, this.anisotropy.ext.TEXTURE_MAX_ANISOTROPY_EXT, this.anisotropy.level);
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      }
      target.texture = texture;
      target.aspect = image.naturalWidth / image.naturalHeight;
      target.ready = true;
      this.loaded?.();
    });
    return target.loading;
  }

  /** Memuat foto yang diperlukan dan melepas yang sudah jauh. Selesai saat foto di `first` siap tampil. */
  want(keys: ShotKey[], first: ShotKey[] = keys): Promise<void> {
    const keep = new Set(keys.map((key) => this.name(key)));
    for (const [name, slot] of this.slots) {
      if (keep.has(name)) continue;
      if (slot.texture) this.gl.deleteTexture(slot.texture);
      this.slots.delete(name);
    }
    const jobs = new Map(keys.map((key) => [key, this.load(key)]));
    for (const job of jobs.values()) job.catch(() => undefined);
    return Promise.all(first.map((key) => jobs.get(key) ?? this.load(key))).then(() => undefined);
  }

  isReady(layers: Layer[]): boolean {
    return layers.every((layer) => Boolean(this.slots.get(this.name(layer.key))?.ready));
  }

  setPointer(x: number, y: number) {
    this.pointer.x = x;
    this.pointer.y = y;
  }

  /** Mengembalikan true kalau bentuk layar berpindah antara lebar dan tegak, jadi potongan fotonya berganti. */
  resize(): boolean {
    const was = this.tall;
    const box = this.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(box.width));
    const height = Math.max(1, Math.round(box.height));
    const first = this.width === 1 && this.height === 1;
    this.width = width;
    this.height = height;
    this.pixels = Math.min(window.devicePixelRatio || 1, width < 760 ? 2 : 1.75);
    const w = Math.round(width * this.pixels);
    const h = Math.round(height * this.pixels);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
    return !first && was !== this.tall;
  }

  get view(): number {
    return this.width / this.height;
  }

  /** Menggambar satu frame. Kalau foto dasarnya belum siap, frame sebelumnya dibiarkan tampil. */
  render(layers: Layer[]): boolean {
    if (this.disposed || this.gl.isContextLost()) return false;
    const { gl } = this;
    const base = layers[0];
    if (!base || !this.slots.get(this.name(base.key))?.ready) return false;
    gl.disable(gl.SCISSOR_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const view = this.width / this.height;

    layers.forEach((layer, index) => {
      const slot = this.slots.get(this.name(layer.key));
      if (!slot?.ready || !slot.texture) return;
      const { state } = layer;
      // Bagian foto yang terlihat, dalam pecahan lebar dan tinggi foto.
      const zoom = Math.max(1, state.zoom);
      const spanX = (view > slot.aspect ? 1 : view / slot.aspect) / zoom;
      const spanY = (view > slot.aspect ? slot.aspect / view : 1) / zoom;
      // Titik fokus dijaga supaya layar tidak pernah keluar dari foto.
      const hold = (focus: number, size: number) => Math.min(1 - size / 2, Math.max(size / 2, focus));
      const slack = Math.min(0.006, (1 - spanX) / 2, (1 - spanY) / 2);
      const focusX = hold(state.focusX - this.pointer.x * slack, spanX);
      const focusY = hold(state.focusY - this.pointer.y * slack * 0.7, spanY);
      if (layer.clip) {
        const from = Math.round(layer.clip[0] * this.canvas.width);
        const to = Math.round(layer.clip[1] * this.canvas.width);
        if (to <= from) return;
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(from, 0, to - from, this.canvas.height);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, slot.texture);
      gl.uniform4f(this.uniforms.uRect, focusX - spanX / 2, focusY - spanY / 2, spanX, spanY);
      gl.uniform1f(this.uniforms.uAlpha, index === 0 ? 1 : state.alpha);
      gl.uniform1f(this.uniforms.uWhite, state.white);
      gl.uniform1f(this.uniforms.uDim, state.dim);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (layer.clip) gl.disable(gl.SCISSOR_TEST);
    });
    return true;
  }

  dispose() {
    this.disposed = true;
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    for (const slot of this.slots.values()) if (slot.texture) this.gl.deleteTexture(slot.texture);
    this.slots.clear();
    this.gl.deleteProgram(this.program);
  }
}
