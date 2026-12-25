"use client";

import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { Aircraft } from "./air/aircraft";
import type { Box, Scene } from "./air/flightplan";
import type { SkyShot } from "./air/skyshot";
import type { Reel, ReelSources } from "./reel";
import { band, clamp01, compose, flightShots, visible, wanted } from "./timeline";

type Flightplan = typeof import("./air/flightplan");

export type FrameInfo = {
  /** Posisi scroll di dalam film, 0 sampai 1, sudah dilunakkan. */
  p: number;
  now: number;
  width: number;
  height: number;
  reduced: boolean;
  /** Benar selama yang tampil lapisan pesawat tiga dimensi, bukan foto penerbangannya. */
  air: boolean;
};

/** Bahan lapisan pesawat: tekstur badan (ukuran penuh dan versi ponsel), dan foto langit untuk layar lebar dan layar tegak. */
export type AirSources = {
  skin: string;
  atlas: string;
  small: { skin: string; atlas: string };
  occlusion: string;
  plates: { wide: Record<string, string>; tall: Record<string, string> };
};

type Options = {
  root: RefObject<HTMLElement | null>;
  canvas: RefObject<HTMLCanvasElement | null>;
  /** Potongan foto tiap adegan, untuk layar lebar dan layar tegak. */
  sources: ReelSources;
  /** Kanvas kedua untuk pesawat tiga dimensi di adegan terbang. Tanpa ini, film memakai foto saja. */
  air?: { canvas: RefObject<HTMLCanvasElement | null>; sources: AirSources };
  /** Dipanggil tiap frame setelah gambar diperbarui: tempat memperbarui angka dan label di layar. */
  frame?: (info: FrameInfo) => void;
};

/**
 * Menyusun rangka pesawat di utas lain, karena pekerjaan itu cukup berat untuk menahan halaman sesaat.
 * Kalau peramban tidak bisa, hasilnya null dan rangka disusun di utas utama seperti biasa.
 */
function buildElsewhere(): Promise<Aircraft | null> {
  return new Promise((resolve) => {
    let worker: Worker | null = null;
    let timer = 0;
    const finish = (craft: Aircraft | null) => {
      window.clearTimeout(timer);
      worker?.terminate();
      resolve(craft);
    };
    timer = window.setTimeout(() => finish(null), 8000);
    try {
      worker = new Worker(new URL("./air/rangka.worker.ts", import.meta.url));
      worker.onmessage = (event: MessageEvent<Aircraft>) => {
        const craft = event.data;
        const whole = [craft?.body, craft?.fan, craft?.noseGear, craft?.mainGear].every((mesh) => mesh?.position instanceof Float32Array && mesh.index instanceof Uint32Array);
        finish(whole ? craft : null);
      };
      worker.onerror = () => finish(null);
    } catch {
      finish(null);
    }
  });
}

/**
 * Menghubungkan posisi scroll dengan film perjalanan. Elemen dengan atribut
 * data-band="a,b,c,d" otomatis muncul dan hilang pada rentang scroll tersebut.
 */
export function useJourney({ root, canvas, sources, air, frame }: Options) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const sourcesRef = useRef(sources);
  const airRef = useRef(air);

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

    // Lapisan pesawat tiga dimensi. Selama belum siap, atau kalau perangkatnya tidak sanggup, yang
    // tampil tetap foto penerbangannya.
    const airSurface = airRef.current?.canvas.current ?? null;
    const airSources = airRef.current?.sources;
    let sky: SkyShot | null = null;
    let plan: Flightplan | null = null;
    let layout: { boxes: Record<Scene, Box>; sun: number } | null = null;
    let stale = true;
    let airBorn = 0;
    let airWant = "";
    let airKey = "";
    let airShown = -1;
    let presence = 0;
    let staged = false;
    let idle = 0;
    let slow = 0;
    let launching = false;
    const warm: HTMLImageElement[] = [];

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

    /** Mengukur panel penerbangan dan kartu keterangan, lalu mencari ruang kosong untuk pesawat. */
    const measure = () => {
      stale = false;
      const safe = host.querySelector<HTMLElement>(".film-safe");
      if (!plan || !airSurface || !safe) return;
      const width = airSurface.clientWidth;
      const height = airSurface.clientHeight;
      if (!width || !height) return;
      const rect = (node: HTMLElement | null): Box | null => {
        if (!node || !node.offsetWidth || !node.offsetHeight) return null;
        const left = safe.offsetLeft + node.offsetLeft;
        const top = safe.offsetTop + node.offsetTop;
        return { left: left / width, top: top / height, right: (left + node.offsetWidth) / width, bottom: (top + node.offsetHeight) / height };
      };
      const head = document.querySelector<HTMLElement>(".top");
      const rail = rect(host.querySelector<HTMLElement>(".film-rail"));
      const bounds: Box = {
        left: 0.03,
        right: 0.97,
        top: ((head?.offsetHeight ?? 0.1 * height) + 8) / height,
        bottom: (rail ? rail.top : (safe.offsetTop + safe.offsetHeight) / height - 0.1) - 0.015,
      };
      const notes: Partial<Record<Scene, Box | null>> = {};
      for (const scene of plan.scenes) notes[scene] = rect(host.querySelector<HTMLElement>(`[data-air="${scene}"]`));
      layout = plan.stageLayout(width / height, bounds, rect(host.querySelector<HTMLElement>('[data-air="panel"]')), notes);
      airKey = "";
    };

    /** Perkiraan memori perangkat dalam GB. Peramban yang tidak memberi tahu dianggap lega. */
    const memory = () => (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    const platesFor = (engine: SkyShot) => (engine.view < 1 ? airSources!.plates.tall : airSources!.plates.wide);

    const launch = async () => {
      if (!alive || !airSurface || !airSources || sky || launching) return;
      launching = true;
      let next: SkyShot | null = null;
      try {
        const [{ SkyShot: Engine }, script, craft] = await Promise.all([import("./air/skyshot"), import("./air/flightplan"), buildElsewhere()]);
        if (!alive) return;
        // Di ponsel pesawatnya kecil di layar, jadi tekstur dan peta bayangannya cukup setengah ukuran.
        const compact = airSurface.clientWidth < 760 || airSurface.clientHeight < 480;
        const skin = compact ? airSources.small : airSources;
        next = new Engine(airSurface, { skin: skin.skin, atlas: skin.atlas, occlusion: airSources.occlusion, plates: {} }, compact, craft);
        next.retarget(platesFor(next));
        // Di laptop dan tablet keempat foto langit disimpan terus; di ponsel cukup dua yang sedang dipakai.
        next.resident = !compact && memory() > 4;
        next.loaded = () => {
          airKey = "";
        };
        await next.prepare();
        if (!alive || next.lost) {
          next.dispose();
          return;
        }
        plan = script;
        sky = next;
        airBorn = performance.now();
        airWant = "";
        stale = true;
        // Foto langit disiapkan lebih dulu di belakang layar, supaya tidak ada jeda saat adegannya tiba.
        if (next.resident) void next.warm();
        else if (!warm.length) {
          for (const src of Object.values(platesFor(next))) {
            const image = new Image();
            image.decoding = "async";
            image.src = src;
            warm.push(image);
          }
        }
      } catch {
        // Tanpa WebGL2, atau kalau tekstur pesawat gagal dimuat, film berjalan dengan foto saja.
        if (next && next !== sky) next.dispose();
      } finally {
        launching = false;
      }
    };

    const onLost = (event: Event) => {
      // Konteks grafis bisa diambil sistem, misalnya saat ponsel kehabisan memori. Foto di bawahnya langsung tampil.
      event.preventDefault();
      sky = null;
      presence = 0;
      staged = false;
    };
    const onRestored = () => void launch();
    airSurface?.addEventListener("webglcontextlost", onLost);
    airSurface?.addEventListener("webglcontextrestored", onRestored);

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
        // Pesawat disiapkan saat peramban sedang senggang, selagi pengunjung masih membaca judul.
        if (airSurface && airSources && memory() > 2) {
          if ("requestIdleCallback" in window) idle = window.requestIdleCallback(() => void launch(), { timeout: 2500 });
          else setTimeout(() => void launch(), 900);
        }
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

      // Lapisan pesawat: digambar terus selama tampil, karena lampu dan badannya bergerak pelan walau scroll diam.
      let opacity = 0;
      if (!sky) staged = false;
      if (sky && plan && airSurface) {
        if (sky.lost) {
          sky = null;
          presence = 0;
          staged = false;
        } else {
          if (stale) measure();
          const need = plan.airPlates(target);
          const wantKey = need.join();
          if (wantKey !== airWant) {
            airWant = wantKey;
            void sky.want(need).catch(() => undefined);
          }
          const shot = layout ? plan.flightFrame(p, { view: sky.view, ...layout, time: reduced ? 0 : (now - airBorn) / 1000, upright: sky.view < 1 }) : null;
          let drawn = false;
          if (shot && sky.has(shot.needs)) {
            const key = reduced ? p.toFixed(5) : "";
            if (reduced && key === airKey) drawn = true;
            else if (sky.render(shot.frame)) {
              drawn = true;
              airKey = key;
            }
          }
          // Kalau frame terus-menerus lambat, ketajaman kanvas diturunkan sedikit demi sedikit sampai lancar lagi.
          if (drawn && !reduced && shot && shot.alpha > 0.5) {
            slow = dt > 34 ? slow + 1 : Math.max(0, slow - 1);
            if (slow > 40 && sky.quality > 0.5) {
              sky.quality *= 0.82;
              sky.resize();
              // Mengubah ukuran mengosongkan kanvas, jadi frame ini langsung digambar lagi.
              sky.render(shot.frame);
              slow = 0;
            }
          }
          if (shot) {
            presence = reduced ? (drawn ? 1 : 0) : presence + ((drawn ? 1 : 0) - presence) * (1 - Math.exp(-dt / 150));
            if (drawn && presence > 0.995) presence = 1;
            opacity = Math.round(shot.alpha * presence * 1000) / 1000;
            // Begitu pesawat menutup layar, foto penerbangan di bawahnya tidak dipakai dan tidak perlu dimuat.
            if (presence < 1) staged = false;
            else if (opacity >= 0.999) staged = true;
          } else {
            // Di luar adegan terbang: lapisan dianggap siap kalau foto langit untuk posisi ini sudah ada,
            // jadi saat adegannya tiba pesawat langsung tampil tanpa didahului foto penerbangan.
            presence = layout && sky.ready && sky.has(need) ? 1 : 0;
            staged = presence === 1;
          }
        }
      }
      if (airSurface && opacity !== airShown) {
        airShown = opacity;
        airSurface.style.opacity = String(opacity);
        airSurface.style.visibility = opacity < 0.004 ? "hidden" : "visible";
      }

      const info = { p, now, width: window.innerWidth, height: window.innerHeight, reduced, air: opacity > 0.5 };
      if (reel) {
        const need = staged ? wanted(target).filter((key) => !flightShots.includes(key)) : wanted(target);
        const wantKey = need.join();
        if (wantKey !== lastWant) {
          lastWant = wantKey;
          void reel.want(need).catch(() => undefined);
        }
        const intro = reduced || !born ? (born ? 1 : 0) : clamp01((now - born) / 5200);
        const key = `${p.toFixed(5)}|${intro.toFixed(3)}|${pointer.x.toFixed(3)}|${pointer.y.toFixed(3)}|${staged}`;
        // Selama pesawat menutup layar sepenuhnya, foto di bawahnya tidak perlu digambar ulang.
        if (key !== lastKey && opacity < 0.999) {
          reel.setPointer(reduced ? 0 : pointer.x, reduced ? 0 : pointer.y);
          // Kalau fotonya belum siap, frame ini dicoba lagi pada putaran berikutnya.
          const layers = compose(p, reel.view, 1 - (1 - intro) ** 3, staged);
          if (!layers.length || reel.render(layers)) lastKey = key;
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
      if (sky && airSources) {
        sky.resize();
        sky.retarget(platesFor(sky));
        if (sky.resident) void sky.warm();
        airWant = "";
      }
      stale = true;
    };
    // Kartu keterangan berubah tinggi saat bahasa diganti atau huruf selesai dimuat; ruang pesawat diukur ulang.
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => (stale = true));
    if (sizes && airSurface) host.querySelectorAll<HTMLElement>("[data-air], .film-rail").forEach((node) => sizes.observe(node));
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", onResize);
    raf = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      watcher.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      airSurface?.removeEventListener("webglcontextlost", onLost);
      airSurface?.removeEventListener("webglcontextrestored", onRestored);
      sizes?.disconnect();
      if (idle && "cancelIdleCallback" in window) window.cancelIdleCallback(idle);
      reel?.dispose();
      sky?.dispose();
    };
  }, [root, canvas]);

  return { ready, failed };
}
