import assert from "node:assert/strict";
import { test } from "node:test";
import { actAt, acts, band, compose, flightAt, wanted } from "../src/scene/timeline.ts";

const steps = Array.from({ length: 201 }, (_, index) => index / 200);

test("babak tersambung dari awal sampai akhir scroll", () => {
  assert.equal(acts.kantor[0], 0);
  assert.equal(acts.haram[1], 1);
  assert.ok(acts.bandara[0] < acts.kantor[1], "kantor dan bandara bertumpuk saat boarding pass menyapu layar");
  assert.ok(acts.terbang[0] < acts.bandara[1]);
  assert.equal(acts.gerbang[0], acts.terbang[1]);
  assert.equal(acts.haram[0], acts.gerbang[1]);
  const order = steps.map(actAt);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.deepEqual([...new Set(order)], [0, 1, 2, 3, 4]);
});

test("setiap posisi scroll punya gambar, dan semua angkanya terhingga", () => {
  for (const view of [1.6, 0.46]) {
    for (const p of steps) {
      const layers = compose(p, view, 1);
      assert.ok(layers.length >= 1 && layers.length <= 2, `p=${p}`);
      for (const layer of layers) {
        for (const [key, value] of Object.entries(layer.state)) assert.ok(Number.isFinite(value), `p=${p} ${layer.kind}.${key}`);
        if (layer.kind === "photo") {
          // Foto gerbang berdiri, jadi di layar lebar awalnya tampil lebih kecil dari layar.
          assert.ok(layer.state.zoom > 0.3 && layer.state.zoom < 2, `p=${p} zoom`);
          assert.ok(layer.state.reveal >= 0 && layer.state.reveal <= 1, `p=${p} reveal`);
        }
      }
    }
  }
});

test("urutan gambar: kantor, bandara, pesawat, gerbang, lalu Masjidil Haram", () => {
  const key = (p: number) => compose(p, 1.6, 1).map((layer) => (layer.kind === "photo" ? layer.key : "pesawat"));
  assert.deepEqual(key(0), ["kantor"]);
  assert.deepEqual(key(0.25), ["bandara"]);
  assert.deepEqual(key(0.5), ["pesawat"]);
  assert.deepEqual(key(0.85), ["gerbang"]);
  assert.deepEqual(key(1), ["haram"]);
  assert.deepEqual(key(0.17), ["kantor", "bandara"]);
});

test("garis emas menjadi foto: pembuka masih sketsa, lalu terungkap penuh", () => {
  const first = compose(0, 1.6, 0)[0]!;
  assert.ok(first.kind === "photo" && first.state.reveal === 0 && first.state.sketch === 0);
  const later = compose(0.12, 1.6, 1)[0]!;
  assert.ok(later.kind === "photo" && later.state.reveal === 1);
});

test("penerbangan berjalan dari lepas landas sampai mendarat", () => {
  assert.equal(flightAt(acts.terbang[0]), 0);
  assert.equal(flightAt(acts.terbang[1]), 1);
  const points = steps.map(flightAt);
  assert.deepEqual(points, [...points].sort((a, b) => a - b));
});

test("teks muncul dan hilang dengan halus, aset dilepas saat tidak dipakai", () => {
  assert.equal(band(0.1, 0.2, 0.3, 0.5, 0.6), 0);
  assert.equal(band(0.4, 0.2, 0.3, 0.5, 0.6), 1);
  assert.equal(band(0.7, 0.2, 0.3, 0.5, 0.6), 0);
  assert.ok(band(0.25, 0.2, 0.3, 0.5, 0.6) > 0 && band(0.25, 0.2, 0.3, 0.5, 0.6) < 1);
  assert.deepEqual(wanted(0), { photos: ["kantor", "bandara"], flight: false });
  assert.deepEqual(wanted(0.5), { photos: [], flight: true });
  assert.deepEqual(wanted(1), { photos: ["gerbang", "haram"], flight: false });
});
