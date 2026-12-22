"use client";

import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { Journey, JourneySources } from "./journey";
import { band, clamp01, compose, wanted } from "./timeline";

export type FrameInfo = {
  /** Posisi scroll di dalam film, 0 sampai 1, sudah dilunakkan. */
  p: number;
  now: number;
  width: number;
  height: number;
  reduced: boolean;
};

type Options = {
  root: RefObject<HTMLElement | null>;
  canvas: RefObject<HTMLCanvasElement | null>;
  /** Dipanggil sekali di peramban, saat film mulai dimuat. */
  sources: () => JourneySources;
  /** Dipanggil tiap frame setelah gambar diperbarui: tempat memperbarui angka dan label di layar. */
  frame?: (info: FrameInfo) => void;
};

/**
 * Menghubungkan posisi scroll dengan film perjalanan. Elemen dengan atribut
 * data-band="a,b,c,d" otomatis muncul dan hilang pada rentang scroll tersebut.
 */
export function useJourney({ root, canvas, sources, frame }: Options) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const sourcesRef = useRef(sources);

  useEffect(() => {
    const host = root.current;
    const surface = canvas.current;
    if (!host || !surface) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let journey: Journey | null = null;
    let raf = 0;
    let alive = true;
    let onScreen = false;
    let started = false;
    let current = -1;
    let born = 0;
    let lastKey = "";
    let lastTime = 0;
    let lastWant = "";
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

    const layers = Array.from(host.querySelectorAll<HTMLElement>("[data-band]")).map((node) => ({
      node,
      range: node.dataset.band!.split(",").map(Number) as [number, number, number, number],
      shown: -1,
    }));

    const start = async () => {
      try {
        const { Journey: Engine } = await import("./journey");
        if (!alive) return;
        const next = new Engine(surface, sourcesRef.current());
        journey = next;
        const box = host.getBoundingClientRect();
        const p = clamp01(-box.top / Math.max(1, box.height - window.innerHeight));
        const need = wanted(p);
        lastWant = JSON.stringify(need);
        await next.want(need.photos, need.flight);
        if (!alive) return;
        born = performance.now();
        setReady(true);
      } catch {
        setFailed(true);
      }
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!onScreen) return;
      const box = host.getBoundingClientRect();
      const target = clamp01(-box.top / Math.max(1, box.height - window.innerHeight));
      // Pelunakan berbasis waktu, jadi rasanya sama di layar 60 Hz maupun 120 Hz.
      const dt = Math.min(120, now - (lastTime || now));
      lastTime = now;
      if (current < 0 || reduced) current = target;
      current += (target - current) * (1 - Math.exp(-dt / 130));
      if (Math.abs(target - current) < 0.00008) current = target;
      const p = current;
      const follow = 1 - Math.exp(-dt / 260);
      pointer.x += (pointer.tx - pointer.x) * follow;
      pointer.y += (pointer.ty - pointer.y) * follow;

      for (const layer of layers) {
        const [a, b, c, d] = layer.range;
        const value = Math.round(band(p, a, b, c, d) * 1000) / 1000;
        if (value !== layer.shown) {
          layer.shown = value;
          layer.node.style.opacity = String(value);
          layer.node.style.translate = `0 ${((1 - value) * 18).toFixed(1)}px`;
          layer.node.style.visibility = value < 0.004 ? "hidden" : "visible";
        }
      }

      const info = { p, now, width: window.innerWidth, height: window.innerHeight, reduced };
      if (journey) {
        const need = wanted(target);
        const wantKey = JSON.stringify(need);
        if (wantKey !== lastWant) {
          lastWant = wantKey;
          void journey.want(need.photos, need.flight).then(() => {
            lastKey = "";
          });
        }
        const intro = reduced || !born ? (born ? 1 : 0) : clamp01((now - born) / 2600);
        const scene = compose(p, journey.view, intro);
        const moving = scene.some((layer) => layer.kind === "flight");
        const key = moving ? "" : `${p.toFixed(5)}|${intro.toFixed(3)}|${pointer.x.toFixed(3)}|${pointer.y.toFixed(3)}`;
        if (moving || key !== lastKey) {
          lastKey = key;
          journey.setPointer(reduced ? 0 : pointer.x, reduced ? 0 : pointer.y);
          journey.render(scene, reduced && moving ? 0 : now / 1000);
        }
      }
      frameRef.current?.(info);
    };

    // Film baru dimuat saat hampir terlihat, supaya halaman awal tetap ringan.
    const watcher = new IntersectionObserver(
      ([entry]) => {
        onScreen = Boolean(entry?.isIntersecting);
        if (onScreen && !started) {
          started = true;
          void start();
        }
      },
      { rootMargin: "40% 0px" },
    );
    watcher.observe(host);
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      pointer.tx = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (event.clientY / window.innerHeight) * 2 - 1;
    };
    const onResize = () => {
      journey?.resize();
      lastKey = "";
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", onResize);
    raf = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      watcher.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      journey?.dispose();
    };
  }, [root, canvas]);

  return { ready, failed };
}
