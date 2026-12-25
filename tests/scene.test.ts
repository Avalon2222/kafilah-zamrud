import assert from "node:assert/strict";
import { test } from "node:test";
import { actAt, band, caption, compose, flight, flightAt, flightLog, flightShots, gate, keyed, order, shots, solo, visible, wanted, wipe } from "../src/scene/timeline.ts";

const steps = Array.from({ length: 401 }, (_, index) => index / 400);
const views = [1.6, 1.9, 0.46];

test("foto tersambung dari awal sampai akhir scroll", () => {
  assert.equal(shots.kantor[0], 0);
  assert.equal(shots.kabah[1], 1);
  for (let i = 1; i < order.length; i++) {
    const [from] = shots[order[i]!];
    const [, before] = shots[order[i - 1]!];
    assert.ok(from < before, `${order[i]} bertumpuk dengan foto sebelumnya selama perpindahan`);
    if (i > 1) assert.ok(from >= shots[order[i - 2]!][1], `${order[i]} tidak bertumpuk dengan dua foto sekaligus`);
  }
  assert.deepEqual([...wipe], [shots.bandara[0], shots.kantor[1]]);
  const acts = steps.map(actAt);
  assert.deepEqual(acts, [...acts].sort((a, b) => a - b));
  assert.deepEqual([...new Set(acts)], [0, 1, 2, 3, 4]);
});

test("setiap posisi scroll punya gambar yang menutup layar penuh", () => {
  for (const view of views) {
    for (const p of steps) {
      const layers = compose(p, view, 1);
      assert.ok(layers.length >= 1 && layers.length <= 2, `p=${p}`);
      for (const layer of layers) {
        for (const [key, value] of Object.entries(layer.state)) assert.ok(Number.isFinite(value), `p=${p} ${layer.key}.${key}`);
        // Foto tidak pernah mengecil di dalam layar dan tidak didekatkan berlebihan sampai pecah.
        assert.ok(layer.state.zoom >= 1 && layer.state.zoom <= 1.75, `p=${p} ${layer.key} zoom ${layer.state.zoom}`);
        assert.ok(layer.state.focusX >= 0 && layer.state.focusX <= 1 && layer.state.focusY >= 0 && layer.state.focusY <= 1, `p=${p} fokus`);
        assert.ok(layer.state.alpha >= 0 && layer.state.alpha <= 1 && layer.state.white >= 0 && layer.state.white < 0.9, `p=${p} lebur`);
        assert.ok(layer.state.dim > 0.1 && layer.state.dim <= 1, `p=${p} gelap`);
      }
      // Foto paling bawah selalu utuh; yang melebur hanya foto di atasnya.
      assert.equal(layers[0]!.state.alpha, 1, `p=${p} foto dasar`);
      assert.deepEqual(layers.map((layer) => layer.key), visible(p), `p=${p}`);
    }
  }
});

test("urutan foto: kantor, bandara, penerbangan, Makkah malam, lengkung, lalu Ka'bah", () => {
  const key = (p: number) => compose(p, 1.6, 1).map((layer) => layer.key);
  const middle = ([from, to]: readonly [number, number]) => (from + to) / 2;
  assert.deepEqual(key(0), ["kantor"]);
  assert.deepEqual(key(1), ["kabah"]);
  for (let i = 0; i < order.length; i++) {
    // Di tengah rentang sendirinya hanya ada satu foto; di antara dua rentang ada dua foto yang melebur.
    assert.deepEqual(key(middle(solo(order[i]!))), [order[i]], order[i]);
    if (i > 0) assert.deepEqual(key(middle([shots[order[i]!][0], shots[order[i - 1]!][1]])), [order[i - 1], order[i]]);
  }
});

test("keterangan tampil saat fotonya utuh dan hilang sebelum foto berikutnya menutupinya", () => {
  for (const key of order.slice(1, -2)) {
    const [a, b, c, d] = caption(key).split(",").map(Number) as [number, number, number, number];
    const [from, to] = solo(key);
    assert.ok(a > from && a < b && b < c && c < d, key);
    assert.ok(c < to && d - to < 0.006, `${key} hilang saat leburan baru mulai`);
    assert.ok(c - b > 0.025, `${key} cukup lama untuk dibaca`);
  }
  // Talbiyah tampil setelah lengkung hampir utuh dan hilang sebelum Ka'bah naik ke tengah layar.
  const [a, , , d] = gate.talbiyah;
  assert.ok(a > shots.gerbang[0] && d < gate.tilt[1] && d < shots.kabah[0]);
});

test("perpindahan halus: kamera dan leburan tidak pernah melompat", () => {
  for (const view of views) {
    let last = new Map<string, { focusX: number; focusY: number; zoom: number; alpha: number; white: number; dim: number }>();
    for (const p of steps) {
      const now = new Map(compose(p, view, 1).map((layer) => [layer.key as string, layer.state]));
      for (const [key, state] of now) {
        const before = last.get(key);
        if (!before) {
          // Foto baru masuk dalam keadaan belum terlihat, kecuali bandara yang dibawa sapuan kartu.
          if (p > 0 && key !== "bandara") assert.ok(state.alpha < 0.02, `p=${p} ${key} muncul tiba-tiba`);
          continue;
        }
        assert.ok(Math.abs(state.focusX - before.focusX) < 0.01 && Math.abs(state.focusY - before.focusY) < 0.035, `p=${p} ${key} geser`);
        // Gerak tercepat ada di penutup, saat kamera mundur dari Ka'bah ke seluruh pelataran.
        assert.ok(Math.abs(state.zoom - before.zoom) < 0.05, `p=${p} ${key} zoom`);
        assert.ok(Math.abs(state.alpha - before.alpha) < 0.12 && Math.abs(state.white - before.white) < 0.09, `p=${p} ${key} lebur`);
        assert.ok(Math.abs(state.dim - before.dim) < 0.09, `p=${p} ${key} gelap`);
      }
      // Foto yang pergi sudah tertutup penuh oleh foto berikutnya sebelum dilepas.
      for (const key of last.keys()) {
        if (now.has(key)) continue;
        const cover = [...now.values()].at(-1)!;
        assert.ok(cover.alpha > 0.98, `p=${p} ${key} hilang sebelum tertutup`);
      }
      last = now;
    }
  }
});

test("pembuka: foto kantor sedikit lebih dekat lalu mundur ke posisinya", () => {
  const first = compose(0, 1.6, 0)[0]!;
  const settled = compose(0, 1.6, 1)[0]!;
  assert.equal(first.key, "kantor");
  assert.ok(first.state.zoom > settled.state.zoom && settled.state.zoom === 1);
});

test("Ka'bah: kamera turun lewat lengkung, maju, lalu pandangan terbuka ke pelataran", () => {
  for (const view of views) {
    const arch = (p: number) => compose(p, view, 1).find((layer) => layer.key === "gerbang")!.state;
    const kabah = (p: number) => compose(p, view, 1).find((layer) => layer.key === "kabah")!.state;
    assert.ok(arch(gate.tilt[1]).focusY > arch(gate.tilt[0]).focusY, "kamera turun");
    assert.ok(arch(shots.gerbang[1] - 0.002).zoom >= arch(gate.through).zoom, "kamera tidak mundur di lengkung");
    // Ka'bah sempat diam di tengah lengkung sebelum pandangan berikutnya mulai masuk.
    assert.ok(shots.kabah[0] - gate.tilt[1] > 0.02);
    assert.ok(kabah(1).zoom < kabah(shots.kabah[0] + 0.01).zoom, "pandangan terbuka");
    assert.equal(kabah(1).zoom, 1);
  }
});

test("penerbangan berjalan dari lepas landas sampai mendarat", () => {
  assert.equal(flightAt(flight[0]), 0);
  assert.equal(flightAt(flight[1]), 1);
  const points = steps.map(flightAt);
  assert.deepEqual(points, [...points].sort((a, b) => a - b));
  assert.ok(flight[0] >= shots.lepas[0] && flight[1] <= shots.darat[1]);
  const altitude: [number, number][] = [[0, 0], [0.5, 38000], [1, 0]];
  assert.equal(keyed(-1, altitude), 0);
  assert.equal(keyed(0.5, altitude), 38000);
  assert.equal(keyed(0.25, altitude), 19000);
  assert.equal(keyed(2, altitude), 0);
});

test("panel penerbangan cocok dengan fotonya", () => {
  assert.deepEqual(flightLog(flight[0]), { flown: 0, altitude: 0, speed: 250 });
  assert.deepEqual(flightLog(flight[1]), { flown: 1, altitude: 0, speed: 240 });
  const flown = steps.map((p) => flightLog(p).flown);
  assert.deepEqual(flown, [...flown].sort((a, b) => a - b));
  const middle = (key: "lepas" | "awan" | "senja" | "darat") => flightLog((solo(key)[0] + solo(key)[1]) / 2);
  // Foto lepas landas: baru naik. Di atas awan: ketinggian jelajah, masih jauh dari Jeddah.
  assert.ok(middle("lepas").altitude < 10000 && middle("lepas").flown < 0.02);
  assert.equal(middle("awan").altitude, 38000);
  assert.ok(middle("awan").flown > 0.2 && middle("awan").flown < 0.6);
  // Keterangan miqat berbunyi "menjelang Jeddah", jadi sisa jaraknya tinggal beberapa ratus kilometer.
  assert.ok(middle("senja").flown > 0.93 && middle("senja").altitude < 34000);
  assert.ok(middle("darat").flown > 0.99 && middle("darat").altitude < 2400);
});

test("teks muncul dan hilang dengan halus, foto dilepas saat sudah jauh", () => {
  assert.equal(band(0.1, 0.2, 0.3, 0.5, 0.6), 0);
  assert.equal(band(0.4, 0.2, 0.3, 0.5, 0.6), 1);
  assert.equal(band(0.7, 0.2, 0.3, 0.5, 0.6), 0);
  assert.ok(band(0.25, 0.2, 0.3, 0.5, 0.6) > 0 && band(0.25, 0.2, 0.3, 0.5, 0.6) < 1);
  assert.deepEqual(wanted(0), ["kantor", "bandara"]);
  assert.deepEqual(wanted(0.46), ["lepas", "awan", "senja"]);
  assert.deepEqual(wanted(1), ["gerbang", "kabah"]);
  for (const p of steps) {
    const keep = wanted(p);
    assert.ok(keep.length <= 4, `p=${p}`);
    for (const key of visible(p)) assert.ok(keep.includes(key), `p=${p} ${key}`);
  }
});

test("selama pesawat tiga dimensi tampil, foto penerbangan tidak ikut digambar", () => {
  for (const view of views) {
    for (const p of steps) {
      const layers = compose(p, view, 1, true);
      const keys = layers.map((layer) => layer.key);
      assert.ok(keys.every((key) => !flightShots.includes(key)), `p=${p}`);
      assert.deepEqual(keys, visible(p).filter((key) => !flightShots.includes(key)), `p=${p}`);
      if (layers[0]) assert.equal(layers[0].state.alpha, 1, `p=${p} foto dasar utuh`);
    }
  }
  // Di awal adegan yang terlihat di bawah pesawat hanya bandara, di akhirnya hanya Makkah.
  assert.deepEqual(compose(0.29, 1.6, 1, true).map((layer) => layer.key), ["bandara"]);
  assert.deepEqual(compose(0.735, 1.6, 1, true).map((layer) => layer.key), ["makkah"]);
  assert.deepEqual(compose(0.5, 1.6, 1, true), []);
  // Tanpa lapisan itu, susunannya tidak berubah.
  assert.deepEqual(compose(0.29, 1.6, 1).map((layer) => layer.key), ["bandara", "lepas"]);
});
