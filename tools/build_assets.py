"""Mengolah foto sumber menjadi gambar film scroll dan foto pendukung halaman.

Pemakaian: python3 tools/build_assets.py <folder foto sumber> <folder font>
Hasilnya ditulis ke public/media. Tiap adegan film punya dua potongan: lebar untuk laptop,
tegak untuk ponsel. Tidak ada foto yang diperbesar atau dibengkokkan; fotonya hanya dipotong,
diperkecil, dan (khusus lepas landas) dibersihkan dari tanda maskapai.
"""
import io
import math
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageCms, ImageDraw, ImageFilter, ImageFont

SRC, FONTS = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "media")
os.makedirs(os.path.join(OUT, "film"), exist_ok=True)

INK = (6, 17, 13)
SRGB = ImageCms.createProfile("sRGB")


def save_webp(rgb: np.ndarray, name: str, quality: int = 82) -> None:
    Image.fromarray(rgb).save(os.path.join(OUT, name), "WEBP", quality=quality, method=6)
    print(name, rgb.shape[1], "x", rgb.shape[0], os.path.getsize(os.path.join(OUT, name)) // 1024, "KB")


def load(name: str) -> np.ndarray:
    image = Image.open(os.path.join(SRC, name))
    profile = image.info.get("icc_profile")
    image = image.convert("RGB")
    if profile:
        # Foto dengan profil warna lain (misalnya Display P3) disamakan ke sRGB sekali di sini.
        image = ImageCms.profileToProfile(image, ImageCms.ImageCmsProfile(io.BytesIO(profile)), SRGB, outputMode="RGB")
    return np.asarray(image)


def resize(rgb: np.ndarray, width: int) -> np.ndarray:
    h, w = rgb.shape[:2]
    return cv2.resize(rgb, (width, round(h * width / w)), interpolation=cv2.INTER_AREA)


def crop(rgb: np.ndarray, left: float, top: float, right: float, bottom: float) -> np.ndarray:
    """Potongan foto, batasnya dalam pecahan lebar dan tinggi."""
    h, w = rgb.shape[:2]
    return rgb[round(top * h):round(bottom * h), round(left * w):round(right * w)]


# ---------------------------------------------------------------- lambang
def star_points(cx: float, cy: float, r: float) -> list[tuple[float, float]]:
    inner = r * math.cos(math.pi / 4) / math.cos(math.pi / 8)
    pts = []
    for k in range(16):
        radius = r if k % 2 == 0 else inner
        a = -math.pi / 2 + k * math.pi / 8
        pts.append((cx + radius * math.cos(a), cy + radius * math.sin(a)))
    return pts


def octagon(cx: float, cy: float, r: float) -> list[tuple[float, float]]:
    return [(cx + r * math.cos(math.pi / 8 + k * math.pi / 4), cy + r * math.sin(math.pi / 8 + k * math.pi / 4)) for k in range(8)]


def wall_sign(rgb: np.ndarray) -> np.ndarray:
    """Papan nama perusahaan di dinding belakang meja: huruf logam dengan cahaya dari belakang."""
    h, w = rgb.shape[:2]
    s = 2
    layer = Image.new("L", (w * s, h * s), 0)
    d = ImageDraw.Draw(layer)
    cx, cy = 0.533 * w * s, 0.447 * h * s
    r = 0.058 * h * s
    stroke = max(3, round(0.0042 * h * s))
    star = star_points(cx, cy, r)
    d.line(star + [star[0]], fill=255, width=stroke, joint="curve")
    gem = octagon(cx, cy, r * 0.5)
    d.polygon(gem, fill=255)
    font = ImageFont.truetype(os.path.join(FONTS, "fraunces-500.ttf"), round(0.034 * h * s))
    text = "KAFILAH ZAMRUD"
    gap = 0.0105 * h * s
    widths = [d.textlength(ch, font=font) for ch in text]
    total = sum(widths) + gap * (len(text) - 1)
    x = cx - total / 2
    y = cy + r + 0.03 * h * s
    for ch, cw in zip(text, widths):
        d.text((x, y), ch, font=font, fill=255)
        x += cw + gap
    small = ImageFont.truetype(os.path.join(FONTS, "dmsans-500.ttf"), round(0.0125 * h * s))
    sub = "UMRAH  ·  HAJI KHUSUS"
    sgap = 0.0062 * h * s
    swidths = [d.textlength(ch, font=small) for ch in sub]
    stotal = sum(swidths) + sgap * (len(sub) - 1)
    x = cx - stotal / 2
    y2 = y + 0.05 * h * s
    for ch, cw in zip(sub, swidths):
        d.text((x, y2), ch, font=small, fill=255)
        x += cw + sgap
    mask = np.asarray(layer.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255.0

    # Bagian batu permata diberi warna zamrud dengan garis faset.
    gem_layer = Image.new("L", (w * s, h * s), 0)
    gd = ImageDraw.Draw(gem_layer)
    gd.polygon(gem, fill=255)
    gem_mask = np.asarray(gem_layer.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255.0
    facet_layer = Image.new("L", (w * s, h * s), 0)
    fd = ImageDraw.Draw(facet_layer)
    inner = octagon(cx, cy, r * 0.27)
    fd.line(inner + [inner[0]], fill=255, width=max(2, stroke // 2))
    for a, b in zip(gem, inner):
        fd.line([a, b], fill=255, width=max(2, stroke // 2))
    facet = np.asarray(facet_layer.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255.0

    out = rgb.astype(np.float32)
    # Cahaya hangat di belakang huruf.
    glow = cv2.GaussianBlur(mask, (0, 0), h * 0.012)
    out += glow[..., None] * np.array([70, 52, 22], np.float32)
    # Bayangan jatuh ke kanan bawah.
    shadow = cv2.GaussianBlur(np.roll(np.roll(mask, round(h * 0.0035), axis=0), round(h * 0.002), axis=1), (0, 0), h * 0.0028)
    out *= 1 - 0.55 * shadow[..., None]
    # Huruf perunggu tua dengan sedikit gradasi dari atas.
    yy = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    bronze = np.stack([np.full((h, w), 96.0), np.full((h, w), 70.0), np.full((h, w), 34.0)], -1)
    bronze = bronze * (1.18 - 0.32 * ((yy * h - (cy / s - r / s)) / (h * 0.2)).clip(0, 1))[..., None]
    out = out * (1 - mask[..., None]) + bronze * mask[..., None]
    emerald = np.array([18, 92, 68], np.float32)
    out = out * (1 - gem_mask[..., None]) + emerald * gem_mask[..., None]
    out = out * (1 - facet[..., None] * 0.9) + np.array([226, 190, 118], np.float32) * facet[..., None] * 0.9
    return np.clip(out, 0, 255).astype(np.uint8)


# ---------------------------------------------------------------- film scroll
def neutral_aircraft(rgb: np.ndarray) -> np.ndarray:
    """Menghapus tanda maskapai dari foto lepas landas: nama di badan, registrasi di sayap dan roda depan, logo di ekor."""
    im = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    h, w = im.shape[:2]
    assert (w, h) == (3600, 2400), "koordinat di bawah dibuat untuk foto lepas landas 3600 x 2400"
    res = im.copy()
    b, g, r = [im[:, :, i].astype(np.int16) for i in range(3)]
    lum = 0.114 * b + 0.587 * g + 0.299 * r
    yy, xx = np.mgrid[0:h, 0:w]

    def feather(mask: np.ndarray, sigma: float) -> np.ndarray:
        return cv2.GaussianBlur(mask.astype(np.float32), (0, 0), sigma)[..., None]

    # Nama maskapai di tepi atas badan pesawat.
    edge = 896 + 0.669 * (xx - 1672)
    band = (xx > 1664) & (xx < 1962) & (yy > edge - 6) & (yy < edge + 14)
    mask = cv2.dilate((band & (lum < 168)).astype(np.uint8) * 255, np.ones((5, 5), np.uint8))
    res = cv2.inpaint(res, mask, 5, cv2.INPAINT_TELEA)

    # Registrasi di bawah sayap: hurufnya diganti warna permukaan sayap di sekitarnya.
    x0, x1, y0, y1 = 2600, 2900, 900, 1100
    patch = res[y0:y1, x0:x1]
    around = cv2.medianBlur(patch, 41)
    pl = lum[y0:y1, x0:x1]
    around_l = cv2.medianBlur(np.clip(pl, 0, 255).astype(np.uint8), 41).astype(np.int16)
    px, py = xx[y0:y1, x0:x1], yy[y0:y1, x0:x1]
    band = (px > 2654) & (px < 2829) & (py > 1005.5 - 0.262 * (px - 2640)) & (py < 1024 - 0.2 * (px - 2659))
    glyph = (band & ((around_l - pl) > 9)).astype(np.uint8)
    glyph = cv2.dilate(glyph, np.ones((3, 3), np.uint8)) & band.astype(np.uint8)
    a = feather(glyph, 1.1)
    res[y0:y1, x0:x1] = (patch * (1 - a) + around * a).astype(np.uint8)

    # Angka registrasi di pintu roda depan.
    x0, x1, y0, y1 = 1516, 1536, 1050, 1074
    patch = res[y0:y1, x0:x1].astype(np.float32)
    door = np.median(patch.reshape(-1, 3), axis=0)
    digit = (patch.mean(axis=2) < door.mean() - 22).astype(np.uint8)
    a = feather(cv2.dilate(digit, np.ones((3, 3), np.uint8)), 0.9)
    res[y0:y1, x0:x1] = (patch * (1 - a) + door * a).astype(np.uint8)

    # Logo di ekor: tiap kolom diisi warna sirip tepat di bawah logo.
    x0, x1, y0, y1 = 2190, 2245, 1200, 1300
    pr, pg, pb = r[y0:y1, x0:x1], g[y0:y1, x0:x1], b[y0:y1, x0:x1]
    red = ((pr - pg > 22) & (pr - pb > 14)).astype(np.uint8)
    red = cv2.dilate(cv2.morphologyEx(red, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)), np.ones((3, 3), np.uint8))
    patch = res[y0:y1, x0:x1].astype(np.float32)
    fill = patch.copy()
    for cx in range(x1 - x0):
        rows = np.nonzero(red[:, cx])[0]
        if len(rows) == 0:
            continue
        low = rows.max()
        fill[rows.min():low + 1, cx] = patch[min(low + 3, y1 - y0 - 1):min(low + 8, y1 - y0), cx].mean(axis=0)
    fill = cv2.GaussianBlur(fill, (0, 0), 1.2)
    a = feather(red, 1.0)
    res[y0:y1, x0:x1] = (patch * (1 - a) + fill * a).astype(np.uint8)
    return cv2.cvtColor(res, cv2.COLOR_BGR2RGB)


def into_ink(rgb: np.ndarray, extra: float, fade: float) -> np.ndarray:
    """Menambah ruang gelap di bawah foto, dengan bagian bawah foto melebur ke sana. Tempat teks penutup."""
    h, w = rgb.shape[:2]
    out = np.empty((h + round(extra * h), w, 3), np.float32)
    out[:] = INK
    ramp = np.clip((np.arange(h, dtype=np.float32) - h * (1 - fade)) / (h * fade), 0, 1)
    ramp = (ramp * ramp * (3 - 2 * ramp))[:, None, None]
    out[:h] = rgb * (1 - ramp) + np.array(INK, np.float32) * ramp
    return out.astype(np.uint8)


office = wall_sign(load("office.jpg"))
save_webp(resize(office, 2880), "kantor.webp", 82)
save_webp(resize(office, 1280), "kantor-sm.webp", 78)
save_webp(resize(load("airport.jpg"), 2880), "bandara.webp", 82)

# Lebar 2880 px untuk layar laptop, tegak setinggi 2160 px untuk ponsel.
WIDE, TALL = 2880, 2160
# Foto malam penuh detail kecil, jadi berkasnya besar; lebarnya sedikit dikurangi.
NIGHT = 2560


def tall(rgb: np.ndarray, height: int = TALL) -> np.ndarray:
    h, w = rgb.shape[:2]
    return cv2.resize(rgb, (round(w * height / h), height), interpolation=cv2.INTER_AREA)


# Foto lepas landas dibalik kiri-kanan supaya pesawat berada di sisi kiri, jauh dari panel penerbangan.
save_webp(resize(np.ascontiguousarray(neutral_aircraft(load("takeoff.jpg"))[:, ::-1]), WIDE), "film/lepas-lebar.webp", 80)
save_webp(tall(load("takeoff-tall.jpg")), "film/lepas-tegak.webp", 80)
save_webp(resize(load("cloud.jpg"), WIDE), "film/awan-lebar.webp", 80)
save_webp(tall(load("cloud-tall.jpg")), "film/awan-tegak.webp", 80)
save_webp(resize(load("dusk.jpg"), WIDE), "film/senja-lebar.webp", 82)
save_webp(tall(load("dusk-tall.jpg")), "film/senja-tegak.webp", 80)
save_webp(resize(load("landing.jpg"), WIDE), "film/darat-lebar.webp", 80)
save_webp(tall(load("landing-tall.jpg")), "film/darat-tegak.webp", 80)

night = load("makkah-night.jpg")
save_webp(resize(crop(night, 0, 0.06, 1, 0.84), NIGHT), "film/makkah-lebar.webp", 76)
save_webp(tall(night), "film/makkah-tegak.webp", 76)

# Lengkung: di layar lebar kamera turun dari puncak lengkung ke Ka'bah, jadi potongannya tinggi.
gate = load("arch2.jpg")
save_webp(resize(crop(gate, 0, 0.155, 1, 0.92), NIGHT), "film/gerbang-lebar.webp", 80)
save_webp(tall(gate, 2560), "film/gerbang-tegak.webp", 80)

tawaf = load("haram-night.jpg")
# Foto penutup dibuka dari jarak dekat lalu mundur, jadi disimpan lebih besar supaya tetap tajam.
save_webp(resize(tawaf, 3200), "film/kabah-lebar.webp", 74)
save_webp(into_ink(tall(crop(tawaf, 0.31, 0, 0.675, 1)), 0.2, 0.3), "film/kabah-tegak.webp", 78)

# Foto pendukung untuk bagian halaman di bawah film.
save_webp(resize(load("nabawi.jpg"), 1200), "madinah.webp", 78)
save_webp(resize(tawaf, 1000), "malam.webp", 74)
save_webp(resize(load("haram-dusk.jpg"), 1000), "pelataran.webp", 74)
save_webp(resize(load("walk.jpg"), 800), "serambi.webp", 76)

arch = load("arch.jpg")
# Gambar pratinjau saat tautan dibagikan (1200 x 630): nama di kiri, gerbang dan Ka'bah di kanan.
og = Image.new("RGB", (1200, 630), (6, 17, 13))
view = Image.fromarray(resize(arch, 760)).crop((0, 190, 760, 820))
og.paste(view, (440, 0))
fade = Image.new("L", (1200, 630), 0)
ImageDraw.Draw(fade).rectangle((0, 0, 440, 630), fill=255)
fade = fade.filter(ImageFilter.GaussianBlur(46))
og = Image.composite(Image.new("RGB", og.size, (6, 17, 13)), og, fade)
draw = ImageDraw.Draw(og)
draw.polygon(star_points(104, 150, 44), outline=(217, 179, 106), width=3)
draw.polygon(octagon(104, 150, 17), fill=(31, 107, 82), outline=(240, 217, 160))
title = ImageFont.truetype(os.path.join(FONTS, "fraunces-500.ttf"), 68)
small = ImageFont.truetype(os.path.join(FONTS, "dmsans-500.ttf"), 27)
draw.text((60, 250), "Kafilah", font=title, fill=(248, 244, 234))
draw.text((60, 326), "Zamrud", font=title, fill=(240, 217, 160))
draw.text((62, 438), "Umrah & Haji Khusus", font=small, fill=(248, 244, 234))
draw.text((62, 480), "Dari niat di hati,", font=small, fill=(179, 184, 169))
draw.text((62, 516), "sampai ke Baitullah.", font=small, fill=(179, 184, 169))
og.save(os.path.join(os.path.dirname(OUT), "og.jpg"), "JPEG", quality=84)
print("og.jpg", os.path.getsize(os.path.join(os.path.dirname(OUT), "og.jpg")) // 1024, "KB")
