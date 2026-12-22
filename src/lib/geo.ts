/** Jarak lingkaran besar antara dua titik di bumi, dalam kilometer. */
export function greatCircleKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const places = {
  /** Kantor rekaan di Jakarta Selatan. */
  kantor: { lat: -6.2441, lon: 106.8006 },
  cgk: { lat: -6.1256, lon: 106.6559 },
  jed: { lat: 21.6796, lon: 39.1565 },
  kabah: { lat: 21.4225, lon: 39.8262 },
  madinah: { lat: 24.4672, lon: 39.6111 },
} as const;

export const distances = {
  kantorKeKabah: Math.round(greatCircleKm(places.kantor, places.kabah)),
  kantorKeBandara: Math.round(greatCircleKm(places.kantor, places.cgk)),
  terbang: Math.round(greatCircleKm(places.cgk, places.jed)),
  jeddahKeMakkah: Math.round(greatCircleKm(places.jed, places.kabah)),
};
