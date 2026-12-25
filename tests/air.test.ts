import assert from "node:assert/strict";
import { test } from "node:test";
import { GROUND, MAIN_GEAR, NOSE } from "../src/scene/air/aircraft.ts";
import { air, airPlates, cloud, curve, flightFrame, freeBox, liftoff, planeBox, plates, scenes, shapes, stageLayout, touchdown } from "../src/scene/air/flightplan.ts";
import type { Box, Scene, Stage } from "../src/scene/air/flightplan.ts";
import { transformPoint } from "../src/scene/air/space.ts";
import { flightLog } from "../src/scene/timeline.ts";

/** Tata letak tiruan dalam piksel: panel penerbangan dan kartu keterangan seperti di halaman aslinya. */
function layout(width: number, height: number, noteHeight = 208) {
  const px = (left: number, top: number, right: number, bottom: number): Box => ({ left: left / width, top: top / height, right: right / width, bottom: bottom / height });
  const clamp = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));
  const view = width / height;
  if (width > 860) {
    const gutter = clamp(20, width * 0.04, 64);
    const safe = Math.min(width - gutter * 2, 1320);
    const left = (width - safe) / 2;
    const right = left + safe;
    const top = clamp(96, height * 0.14, 150);
    const bottom = height <= 640 ? 96 : clamp(150, height * 0.23, 230);
    const panel = px(right - 360, top, right, top + (height <= 800 ? 136 : 208));
    const noteRight = px(right - 420, height - bottom - noteHeight, right, height - bottom);
    const noteLeft = px(left, height - bottom - noteHeight, left + 480, height - bottom);
    const bounds: Box = { left: 0.03, right: 0.97, top: 110 / height, bottom: (height - 90) / height };
    return { view, panel, notes: { lepas: noteRight, awan: noteRight, senja: noteLeft, darat: noteLeft }, bounds };
  }
  const short = height < 480;
  const panel = short ? null : px(20, 110, width - 20, 110 + (height <= 640 ? 62 : 128));
  const note = short ? px(20, height - 84 - 150, 20 + Math.min(360, (width - 40) * 0.58), height - 84) : px(20, height - 104 - noteHeight, width - 20, height - 104);
  const bounds: Box = { left: 0.03, right: 0.97, top: 98 / height, bottom: (height - 70) / height };
  return { view, panel, notes: { lepas: note, awan: note, senja: note, darat: note }, bounds };
}

const screens: [number, number][] = [
  [1920, 1080],
  [1440, 900],
  [1440, 756],
  [1280, 650],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [360, 740],
  [320, 568],
  [844, 390],
];

const stageFor = (width: number, height: number, time = 0): Stage & { blocks: Record<Scene, Box[]> } => {
  const { view, panel, notes, bounds } = layout(width, height);
  const blocks = {} as Record<Scene, Box[]>;
  for (const scene of scenes) blocks[scene] = [panel, notes[scene]].filter((box): box is Box => box !== null);
  return { view, ...stageLayout(view, bounds, panel, notes), time, upright: view < 1, blocks };
};

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const steps = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step);
const sceneAt = (p: number): Scene => (p < cloud[0] ? "lepas" : p < 0.52 ? "awan" : p < cloud[1] ? "senja" : "darat");

test("kurva kamera melewati titik kuncinya tanpa melompat", () => {
  const keys = [[0.2, 10], [0.3, 40], [0.35, 45], [0.5, 120]] as const;
  for (const [x, y] of keys) assert.ok(Math.abs(curve(x, keys) - y) < 1e-9);
  assert.equal(curve(0, keys), 10);
  assert.equal(curve(1, keys), 120);
  let before = curve(0.2, keys);
  for (const p of steps(0.2, 0.5, 0.001)) {
    const value = curve(p, keys);
    assert.ok(Math.abs(value - before) < 1.2 && value > 9 && value < 121, `p=${p}`);
    before = value;
  }
  // Garis lurus tetap lurus.
  for (const p of steps(0, 1, 0.05)) assert.ok(Math.abs(curve(p, [[0, 0], [0.5, 5], [1, 10]]) - p * 10) < 1e-9);
});

test("ruang pesawat tidak menyentuh panel dan kartu di semua ukuran layar", () => {
  for (const [width, height] of screens) {
    // Kartu yang sangat panjang hanya diuji di layar yang cukup tinggi untuk memuatnya bersama panel.
    for (const tall of height >= 700 ? [150, 208, 300] : [150, 208]) {
      const { view, panel, notes, bounds } = layout(width, height, tall);
      const { boxes, sun } = stageLayout(view, bounds, panel, notes);
      for (const scene of scenes) {
        const box = boxes[scene];
        const name = `${width}x${height} ${scene}`;
        assert.ok(box.left >= bounds.left - 1e-9 && box.right <= bounds.right + 1e-9 && box.top >= bounds.top - 1e-9 && box.bottom <= bounds.bottom + 1e-9, `${name} di dalam layar`);
        for (const block of [panel, notes[scene]]) if (block) assert.equal(overlap(box, block), 0, `${name} bebas`);
        // Pesawat harus tetap cukup besar untuk dilihat: paling sedikit sepertiga lebar layar atau seperlima tingginya.
        const fitted = Math.min(box.bottom - box.top, ((box.right - box.left) * view) / shapes[scene]);
        assert.ok(fitted * shapes[scene] / view > 0.3 || fitted > 0.2, `${name} cukup lega (${fitted.toFixed(3)})`);
      }
      // Matahari senja berada di atas pesawat dan tidak di balik panel yang menutupi tempatnya.
      assert.ok(sun >= 0.16 && sun < (boxes.senja.top + boxes.senja.bottom) / 2, `${width}x${height} matahari`);
      if (panel && panel.left < 0.43 && panel.right > 0.27) assert.ok(sun > panel.bottom, `${width}x${height} matahari di bawah panel`);
    }
  }
  // Tanpa penghalang, seluruh ruang dipakai.
  assert.deepEqual(freeBox([], { left: 0.1, top: 0.2, right: 0.9, bottom: 0.8 }, 1.6, 3), { left: 0.1, top: 0.2, right: 0.9, bottom: 0.8 });
});

test("adegan terbang hanya tampil di rentangnya dan muncul serta hilang dengan halus", () => {
  const stage = stageFor(1440, 756);
  assert.equal(flightFrame(air[0], stage), null);
  assert.equal(flightFrame(air[1], stage), null);
  assert.equal(flightFrame(0.1, stage), null);
  assert.equal(flightFrame(0.9, stage), null);
  assert.ok(flightFrame(air[0] + 0.0005, stage)!.alpha < 0.01);
  assert.ok(flightFrame(air[1] - 0.0005, stage)!.alpha < 0.01);
  for (const p of steps(0.3, 0.727, 0.001)) assert.equal(flightFrame(p, stage)!.alpha, 1, `p=${p}`);
  let before = 0;
  for (const p of steps(air[0] + 0.0005, air[1] - 0.0005, 0.0005)) {
    const alpha = flightFrame(p, stage)!.alpha;
    assert.ok(Math.abs(alpha - before) < 0.09, `p=${p}`);
    before = alpha;
  }
});

test("pesawat selalu di ruang kosongnya: tidak pernah di balik panel, kartu, atau tepi layar", () => {
  for (const [width, height] of screens) {
    for (const time of [0, 7.3]) {
      const stage = stageFor(width, height, time);
      for (const p of steps(air[0] + 0.001, air[1] - 0.001, 0.001)) {
        const { frame } = flightFrame(p, stage)!;
        const name = `${width}x${height} p=${p.toFixed(3)} t=${time}`;
        const { camera } = frame;
        for (const value of [...camera.eye, ...camera.forward, camera.shiftX, camera.shiftY, frame.mist, frame.dim, ...frame.light.sun]) assert.ok(Number.isFinite(value), name);
        assert.ok(frame.mist >= 0 && frame.mist <= 1 && frame.dim > 0.1 && frame.dim <= 1, name);
        assert.ok(frame.sprites.length <= 720, `${name} jumlah lampu ${frame.sprites.length}`);
        if (frame.ground) assert.ok(camera.eye[1] >= frame.ground.level + 1.6, `${name} kamera di atas tanah`);

        const plane = planeBox(camera, frame.plane.matrix, frame.plane.gear, frame.plane.flex);
        assert.ok(plane.left > 0 && plane.right < 1 && plane.top > 0 && plane.bottom < 1, `${name} di dalam layar`);
        // Selagi kamera berpindah dari sisi siang ke sisi senja (0,497 sampai 0,548) layar disapu cahaya; di luar itu pesawat tidak boleh menyentuh panel atau kartu.
        if (p > 0.497 && p < 0.548) continue;
        const scene = sceneAt(p);
        const box = stage.boxes[scene];
        const slack = 0.012;
        assert.ok(plane.left >= box.left - slack && plane.right <= box.right + slack && plane.top >= box.top - slack && plane.bottom <= box.bottom + slack, `${name} di dalam ruangnya`);
        for (const block of stage.blocks[scene]) assert.ok(overlap(plane, block) < 1e-4, `${name} tertutup`);
      }
    }
  }
});

test("gerak pesawat di layar mengalir, dan pergantian dunia tersembunyi di balik awan", () => {
  for (const [width, height] of [[1440, 756], [390, 844]] as const) {
    const stage = stageFor(width, height);
    let before: Box | null = null;
    let last = 0;
    for (const p of steps(air[0] + 0.001, air[1] - 0.001, 0.0005)) {
      const { frame } = flightFrame(p, stage)!;
      const plane = planeBox(frame.camera, frame.plane.matrix, frame.plane.gear, frame.plane.flex);
      const sameWorld = (last < cloud[0]) === (p < cloud[0]) && (last < cloud[1]) === (p < cloud[1]);
      if (before && sameWorld) {
        const moved = Math.hypot((plane.left + plane.right - before.left - before.right) / 2, (plane.top + plane.bottom - before.top - before.bottom) / 2);
        const grew = (plane.right - plane.left) / (before.right - before.left);
        assert.ok(moved < 0.012, `${width}x${height} p=${p.toFixed(4)} bergeser ${moved.toFixed(4)}`);
        assert.ok(grew > 0.96 && grew < 1.04, `${width}x${height} p=${p.toFixed(4)} ukuran ${grew.toFixed(3)}`);
      }
      before = plane;
      last = p;
    }
    for (const edge of cloud) {
      assert.ok(flightFrame(edge - 0.0004, stage)!.frame.mist > 0.98, `sebelum ${edge}`);
      assert.ok(flightFrame(edge + 0.0004, stage)!.frame.mist > 0.98, `sesudah ${edge}`);
    }
  }
});

test("roda menapak landasan sampai lepas landas dan sejak mendarat, dan terlipat di udara", () => {
  const stage = stageFor(1440, 756);
  const wheels = (p: number) => {
    const { frame } = flightFrame(p, stage)!;
    return { height: transformPoint(frame.plane.matrix, [NOSE - MAIN_GEAR.s, GROUND, 0])[1] - GROUND, gear: frame.plane.gear, frame };
  };
  for (const p of steps(air[0] + 0.001, liftoff, 0.002)) assert.ok(Math.abs(wheels(p).height) < 1e-6, `p=${p}`);
  for (const p of steps(touchdown, air[1] - 0.001, 0.002)) assert.ok(Math.abs(wheels(p).height) < 1e-6, `p=${p}`);
  let before = 0;
  for (const p of steps(liftoff, cloud[0] - 0.001, 0.002)) {
    const { height } = wheels(p);
    assert.ok(height >= before, `naik terus p=${p}`);
    before = height;
  }
  before = Infinity;
  for (const p of steps(cloud[1] + 0.001, touchdown, 0.002)) {
    const { height, gear } = wheels(p);
    assert.ok(height <= before + 1e-9, `turun terus p=${p}`);
    assert.equal(gear, 1, `roda sudah turun p=${p}`);
    before = height;
  }
  assert.equal(wheels(0.34).gear, 1);
  assert.equal(wheels(0.39).gear, 0);
  assert.equal(wheels(0.5).gear, 0);
  // Bayangan pesawat hanya digambar selagi dekat tanah di siang hari; saat mendarat hari sudah gelap.
  assert.equal(wheels(0.33).frame.ground!.shadow, 1);
  assert.equal(wheels(0.7).frame.ground!.shadow, 0);
  assert.equal(wheels(0.5).frame.ground, undefined);
});

test("foto langit yang dipakai selalu sudah diminta, dan paling banyak dua di memori", () => {
  const stage = stageFor(1440, 756);
  for (const p of steps(0, 1, 0.001)) {
    const kept = airPlates(p);
    assert.ok(kept.length <= 2, `p=${p}`);
    const shot = flightFrame(p, stage);
    if (!shot) continue;
    for (const key of shot.needs) assert.ok(kept.includes(key), `p=${p} ${key}`);
    assert.deepEqual(shot.frame.plates.map((plate) => plate.key).sort(), [...shot.needs].sort(), `p=${p}`);
    for (const plate of shot.frame.plates) {
      const info = plates[plate.key as keyof typeof plates];
      assert.ok(plate.alpha >= 0 && plate.alpha <= 1 && Number.isFinite(plate.turn) && plate.horizon === info.horizon, `p=${p} ${plate.key}`);
    }
    assert.equal(shot.frame.plates[0]!.alpha, 1, `p=${p} foto dasar utuh`);
  }
  // Foto untuk babak berikutnya sudah diminta sebelum babaknya tiba, ke dua arah scroll.
  assert.ok(airPlates(air[0] - 0.05).includes("padang"));
  assert.ok(airPlates(cloud[0] - 0.03).includes("lautan"));
  assert.ok(airPlates(0.497 - 0.03).includes("emas") && airPlates(0.548 + 0.03).includes("lautan"));
  assert.ok(airPlates(cloud[1] - 0.03).includes("magrib") && airPlates(cloud[1] + 0.015).includes("emas"));
  assert.deepEqual(airPlates(0.1), []);
  assert.deepEqual(airPlates(0.9), []);
});

test("angka panel mengikuti pesawat tiga dimensi: nol di landasan, 38.000 kaki saat menjelajah", () => {
  let flown = -1;
  for (const p of steps(0.28, 0.76, 0.001)) {
    const log = flightLog(p, true);
    assert.ok(log.flown >= flown && log.flown >= 0 && log.flown <= 1, `p=${p}`);
    flown = log.flown;
    assert.ok(log.altitude >= 0 && log.altitude <= 38000 && log.speed > 0 && log.speed <= 890, `p=${p}`);
    if (p <= liftoff || p >= touchdown) assert.equal(log.altitude, 0, `p=${p} masih di landasan`);
    else assert.ok(log.altitude > 0, `p=${p} sudah di udara`);
  }
  assert.equal(flightLog(0.47, true).altitude, 38000);
  assert.equal(flightLog(0.47, true).speed, 890);
  assert.equal(flightLog(0.75, true).flown, 1);
  // Tanpa pesawat tiga dimensi, angkanya tetap mengikuti foto.
  assert.ok(flightLog(0.33).altitude > 1000);
});
