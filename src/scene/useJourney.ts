"use client";

import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { Reel, ReelSources } from "./reel";
import { band, clamp01, compose, visible, wanted } from "./timeline";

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
  /** Potongan foto tiap adegan, untuk layar lebar dan layar tegak. */
  sources: ReelSources;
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
    let reel: Reel | null = null;
    let raf = 0;
    let alive = true;
    let onScreen = false;
    let started = false;
    let current = -1;
    let born = 0;
    let lastKey = "";
    let lastTime = 0;
    let lastWant = "";
    let holdAt = -1;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

    const asked = new URLSearchParams(window.location.search).get("adegan");
    if (asked !== null && asked !== "" && Number.isFinite(Number(asked))) holdAt = clamp01(Number(asked));

    const layers = Array.from(host.querySelectorAll<HTMLElement>("[data-band]")).map((node) => ({
      node,
      range: node.dataset.band!.split(",").map(Number) as [number, number, number, number],
      shown: -1,
    }));

    const position = () => {
      // ?adegan=0.5 menahan film di satu posisi, untuk memeriksa atau memotret satu adegan.
      if (holdAt >= 0) return holdAt;
      const box = host.getBoundingClientRect();
      return clamp01(-box.top / Math.max(1, box.height - window.innerHeight));
    };

    const start = async () => {
      try {
        const { Reel: Engine } = await import("./reel");
        if (!alive) return;
        const next = new Engine(surface, sourcesRef.current);
        reel = next;
        next.restored = () => {
          lastWant = "";
          lastKey = "";
        };
        next.loaded = () => {
          lastKey = "";
        };
        const p = position();
        lastWant = wanted(p).join();
        // Yang ditunggu hanya foto yang langsung tampil; tetangganya menyusul di belakang layar.
        await next.want(wanted(p), visible(p));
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
      const target = position();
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
      if (reel) {
        const need = wanted(target);
        const wantKey = need.join();
        if (wantKey !== lastWant) {
          lastWant = wantKey;
          void reel.want(need).catch(() => undefined);
        }
        const intro = reduced || !born ? (born ? 1 : 0) : clamp01((now - born) / 5200);
        const key = `${p.toFixed(5)}|${intro.toFixed(3)}|${pointer.x.toFixed(3)}|${pointer.y.toFixed(3)}`;
        if (key !== lastKey) {
          reel.setPointer(reduced ? 0 : pointer.x, reduced ? 0 : pointer.y);
          // Kalau fotonya belum siap, frame ini dicoba lagi pada putaran berikutnya.
          if (reel.render(compose(p, reel.view, 1 - (1 - intro) ** 3))) lastKey = key;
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
      // Saat layar diputar, potongan foto berganti antara lebar dan tegak.
      if (reel?.resize()) lastWant = "";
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
      reel?.dispose();
    };
  }, [root, canvas]);

  return { ready, failed };
}
