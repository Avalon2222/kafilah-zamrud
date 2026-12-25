import { buildAircraft } from "./aircraft.ts";

// Rangka pesawat disusun di utas ini, supaya halaman tidak tertahan selagi pesawat disiapkan.
const scope = self as unknown as { postMessage: (message: unknown, transfer: Transferable[]) => void };
const craft = buildAircraft();
const meshes = [craft.body, craft.fan, craft.noseGear, craft.mainGear];
scope.postMessage(
  craft,
  meshes.flatMap((mesh) => [mesh.position.buffer, mesh.normal.buffer, mesh.uv.buffer, mesh.extra.buffer, mesh.index.buffer]),
);
