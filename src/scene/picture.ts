/** Foto yang siap dikirim ke kartu grafis sebagai tekstur. */
export type Loaded = { source: TexImageSource; width: number; height: number; decoded: boolean; release: () => void };

/**
 * Cara membuka foto:
 * - "bitmap": dibuka di luar utas utama, untuk foto tanpa bagian tembus pandang.
 * - "straight": sama, untuk tekstur yang saluran alfanya berisi data. Pakai hanya kalau `straightAlpha` lolos.
 * - "element": elemen gambar biasa.
 */
export type How = "bitmap" | "straight" | "element";

function viaImage(src: string): Promise<Loaded> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve({ source: image, width: image.naturalWidth, height: image.naturalHeight, decoded: false, release: () => undefined });
    image.onerror = () => reject(new Error(`gagal memuat ${src}`));
    image.src = src;
  });
}

/**
 * Memuat foto untuk tekstur. Bila peramban sanggup, fotonya dibuka di luar utas utama, jadi saat
 * dikirim ke kartu grafis scroll tidak tersendat. Kalau tidak, dipakai elemen gambar biasa.
 */
export async function loadPicture(src: string, how: How = "bitmap"): Promise<Loaded> {
  if (how !== "element" && typeof createImageBitmap === "function") {
    try {
      const response = await fetch(src);
      if (response.ok) {
        const blob = await response.blob();
        const bitmap = how === "straight" ? await createImageBitmap(blob, { premultiplyAlpha: "none" }) : await createImageBitmap(blob);
        return { source: bitmap, width: bitmap.width, height: bitmap.height, decoded: true, release: () => bitmap.close() };
      }
    } catch {
      // Lanjut ke cara biasa di bawah.
    }
  }
  return viaImage(src);
}

// Gambar uji 2×2 piksel, WebP tanpa susut, tiap piksel berwarna (200, 100, 50) dengan alfa 64.
const PROBE = "UklGRh4AAABXRUJQVlA4TBEAAAAvAUAAEAdQsiJXpkCBiOh/AAA=";
let straight: Promise<boolean> | null = null;

/**
 * Memeriksa sekali apakah foto yang dibuka di luar utas utama sampai di kartu grafis dengan warna
 * yang belum dikalikan alfanya. Tidak semua peramban menuruti permintaan itu, jadi diuji langsung
 * dengan satu gambar kecil yang nilainya sudah diketahui.
 */
export function straightAlpha(gl: WebGL2RenderingContext): Promise<boolean> {
  straight ??= (async () => {
    if (typeof createImageBitmap !== "function") return false;
    try {
      const bytes = Uint8Array.from(atob(PROBE), (letter) => letter.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/webp" }), { premultiplyAlpha: "none" });
      if (gl.isContextLost()) return false;
      const texture = gl.createTexture();
      const frame = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      const pixel = new Uint8Array(4);
      const whole = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      if (whole) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.deleteFramebuffer(frame);
      gl.deleteTexture(texture);
      bitmap.close();
      const near = (value: number, wanted: number) => Math.abs(value - wanted) <= 3;
      return whole && near(pixel[0]!, 200) && near(pixel[1]!, 100) && near(pixel[2]!, 50) && near(pixel[3]!, 64);
    } catch {
      return false;
    }
  })();
  return straight;
}
