import * as THREE from "three";
import { FlightShot } from "./flight";
import { PhotoShot } from "./photo";
import type { PhotoSource } from "./photo";
import type { Layer, PhotoKey } from "./timeline";

export type JourneySources = { photos: Record<PhotoKey, PhotoSource>; noise: string };

/**
 * Satu kanvas untuk seluruh perjalanan. Tiap babak adalah adegan sendiri; yang digambar
 * dan kapan berganti ditentukan oleh susunan lapisan dari timeline.
 */
export class Journey {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private photos = new Map<PhotoKey, PhotoShot>();
  private flight?: FlightShot;
  private pointer = { x: 0, y: 0 };
  private width = 1;
  private height = 1;
  private anisotropy: number;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, private sources: JourneySources) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setClearColor(0x050f0b, 1);
    this.renderer.autoClear = false;
    this.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.resize();
  }

  /** Memuat yang diperlukan dan melepas yang sudah jauh, supaya memori ponsel tidak penuh. */
  want(photos: PhotoKey[], flight: boolean): Promise<void> {
    for (const [key, shot] of this.photos) {
      if (!photos.includes(key)) {
        shot.dispose();
        this.photos.delete(key);
      }
    }
    const jobs: Promise<void>[] = [];
    for (const key of photos) {
      let shot = this.photos.get(key);
      if (!shot) {
        shot = new PhotoShot(this.sources.photos[key]);
        shot.resize(this.width / this.height);
        this.photos.set(key, shot);
      }
      jobs.push(shot.load(this.anisotropy));
    }
    if (flight && !this.flight) {
      this.flight = new FlightShot(this.sources.noise);
      this.flight.resize(this.width / this.height);
    }
    if (flight && this.flight) jobs.push(this.flight.load());
    return Promise.all(jobs).then(() => undefined);
  }

  isReady(layers: Layer[]): boolean {
    return layers.every((layer) => (layer.kind === "flight" ? Boolean(this.flight?.ready) : Boolean(this.photos.get(layer.key)?.ready)));
  }

  setPointer(x: number, y: number) {
    this.pointer.x = x;
    this.pointer.y = y;
  }

  resize() {
    const box = this.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(box.width));
    const height = Math.max(1, Math.round(box.height));
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 760 ? 2 : 1.75));
    this.renderer.setSize(width, height, false);
    for (const shot of this.photos.values()) shot.resize(width / height);
    this.flight?.resize(width / height);
  }

  get view(): number {
    return this.width / this.height;
  }

  render(layers: Layer[], time: number) {
    if (this.disposed) return;
    const { renderer } = this;
    renderer.setScissorTest(false);
    renderer.clear();
    for (const layer of layers) {
      if (layer.kind === "flight") {
        this.flight?.render(renderer, layer.state, this.pointer, time);
        continue;
      }
      const shot = this.photos.get(layer.key);
      if (!shot?.ready) continue;
      if (layer.clip) {
        const from = Math.round(layer.clip[0] * this.width);
        const to = Math.round(layer.clip[1] * this.width);
        if (to <= from) continue;
        renderer.setScissorTest(true);
        renderer.setScissor(from, 0, to - from, this.height);
      }
      shot.render(renderer, layer.state, this.pointer, time);
      if (layer.clip) renderer.setScissorTest(false);
    }
  }

  dispose() {
    this.disposed = true;
    for (const shot of this.photos.values()) shot.dispose();
    this.photos.clear();
    this.flight?.dispose();
    this.renderer.dispose();
  }
}
