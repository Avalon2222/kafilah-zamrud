import assert from "node:assert/strict";
import { test } from "node:test";
import { findDeparture } from "../src/data/departures.ts";
import { packages } from "../src/data/packages.ts";
import { MAX_PILGRIMS, cleanInput, inputFromQuery, queryFromInput, quote, savingsPlan, withinBudget } from "../src/lib/price.ts";

test("biaya dihitung per orang lalu dikali jumlah jemaah", () => {
  const result = quote({ packageId: "reguler", pilgrims: 2, room: "double" });
  assert.equal(result.perPerson, 31_900_000 + 5_200_000);
  assert.equal(result.total, 74_200_000);
  assert.equal(result.deposit, 15_000_000);
  assert.equal(result.remaining, 59_200_000);
  assert.deepEqual(result.lines.map((line) => line.id), ["paket", "kamar"]);
});

test("kamar berempat adalah harga dasar, layanan tambahan dihitung per orang", () => {
  const base = quote({ packageId: "thaif", pilgrims: 4 });
  assert.equal(base.total, 36_500_000 * 4);
  const extra = quote({ packageId: "reguler", pilgrims: 3, addons: ["kursiRoda", "asuransi"] });
  assert.equal(extra.perPerson, 31_900_000 + 1_500_000 + 400_000);
  assert.equal(extra.total, extra.perPerson * 3);
});

test("layanan yang sudah termasuk di paket tidak dihitung dua kali", () => {
  const result = quote({ packageId: "zamrud", pilgrims: 1, addons: ["kereta", "asuransi"] });
  assert.deepEqual(result.input.addons, ["asuransi"]);
  assert.equal(result.perPerson, 41_500_000 + 400_000);
});

test("masukan yang aneh dirapikan", () => {
  assert.deepEqual(cleanInput({ packageId: "tidak-ada", pilgrims: 99, room: "suite" as never, addons: ["jet" as never] }), { packageId: "reguler", pilgrims: MAX_PILGRIMS, room: "quad", addons: [] });
  assert.equal(cleanInput({ pilgrims: 0 }).pilgrims, 1);
  assert.equal(cleanInput({ pilgrims: 2.6 }).pilgrims, 3);
  assert.equal(cleanInput({ pilgrims: Number.NaN }).pilgrims, 1);
});

test("setiap paket bisa dihitung untuk semua pilihan kamar", () => {
  for (const pack of packages) {
    const quad = quote({ packageId: pack.id, pilgrims: 2, room: "quad" }).total;
    const triple = quote({ packageId: pack.id, pilgrims: 2, room: "triple" }).total;
    const double = quote({ packageId: pack.id, pilgrims: 2, room: "double" }).total;
    assert.ok(quad < triple && triple < double, pack.id);
  }
});

test("rencana cicilan: sisa biaya dibagi sampai batas pelunasan, dibulatkan ke 50 ribu", () => {
  const result = quote({ packageId: "zamrud", pilgrims: 3, room: "double", addons: ["kursiRoda"] });
  const plan = savingsPlan(result, findDeparture("KZ-0327"), "2026-12-23");
  assert.deepEqual(plan, { months: 2, monthly: 64_950_000 });
  assert.ok(plan.monthly * plan.months >= result.remaining);
  assert.equal(plan.monthly % 50_000, 0);
  // Kurang dari sebulan menuju batas pelunasan: dilunasi sekaligus.
  assert.equal(savingsPlan(result, findDeparture("KZ-0130"), "2026-12-23"), null);
  assert.equal(savingsPlan(result, undefined, "2026-12-23"), null);
});

test("paket yang masuk anggaran diurutkan dari yang paling mendekati", () => {
  assert.deepEqual(withinBudget(37_000_000).map((pack) => pack.id), ["thaif", "reguler"]);
  assert.deepEqual(withinBudget(20_000_000), []);
});

test("hitungan bisa dibagikan lewat tautan", () => {
  const input = cleanInput({ packageId: "ramadhan-akhir", pilgrims: 2, room: "double", addons: ["asuransi", "kursiRoda"] });
  const query = queryFromInput(input);
  assert.equal(query, "paket=ramadhan-akhir&jemaah=2&kamar=double&tambah=kursiRoda%2Casuransi");
  assert.deepEqual(cleanInput(inputFromQuery(new URLSearchParams(query))!), input);
  assert.equal(inputFromQuery(new URLSearchParams("lang=en")), null);
  assert.deepEqual(cleanInput(inputFromQuery(new URLSearchParams("paket=zamrud"))!), { packageId: "zamrud", pilgrims: 1, room: "quad", addons: [] });
});
