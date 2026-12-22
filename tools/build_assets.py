"""Mengolah foto sumber menjadi bahan adegan: warna, gambar garis, dan peta kedalaman.

Pemakaian: python3 tools/build_assets.py <folder foto sumber> <berkas model kedalaman .onnx> <folder font>
Hasilnya ditulis ke public/media.
"""
import math
import os
import sys

import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SRC, MODEL, FONTS = sys.argv[1], sys.argv[2], sys.argv[3]
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "media")
os.makedirs(OUT, exist_ok=True)

session = ort.InferenceSession(MODEL, providers=["CPUExecutionProvider"])


def depth_of(rgb: np.ndarray, long_side: int = 770) -> np.ndarray:
    """Kedalaman relatif, 1 = paling dekat."""
    h, w = rgb.shape[:2]
    scale = long_side / max(h, w)
    tw, th = max(14, int(w * scale) // 14 * 14), max(14, int(h * scale) // 14 * 14)
    x = cv2.resize(rgb, (tw, th), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
    x = (x - np.array([0.485, 0.456, 0.406], np.float32)) / np.array([0.229, 0.224, 0.225], np.float32)
    out = session.run(None, {"pixel_values": x.transpose(2, 0, 1)[None]})[0][0]
    lo, hi = np.percentile(out, 0.5), np.percentile(out, 99.5)
    return np.clip((out - lo) / (hi - lo + 1e-6), 0, 1)


def ink_of(rgb: np.ndarray, width: int, min_len: float = 9.0) -> np.ndarray:
    """Gambar garis dari ruas lurus pada foto, seperti sketsa perjalanan."""
    h, w = rgb.shape[:2]
    th = round(h * width / w)
    small = cv2.resize(rgb, (width, th), interpolation=cv2.INTER_AREA)
    gray = cv2.cvtColor(small, cv2.COLOR_RGB2GRAY)
    gray = cv2.createCLAHE(clipLimit=2.2, tileGridSize=(8, 8)).apply(gray)
    gray = cv2.bilateralFilter(gray, 7, 40, 7)
    detector = cv2.createLineSegmentDetector(cv2.LSD_REFINE_STD)
    lines = detector.detect(gray)[0]
    canvas = np.zeros((th * 2, width * 2), np.uint8)
    if lines is not None:
        for x0, y0, x1, y1 in lines.reshape(-1, 4):
            length = math.hypot(x1 - x0, y1 - y0)
            if length < min_len:
                continue
            tone = int(min(255, 120 + length * 2.2))
            cv2.line(canvas, (round(x0 * 2), round(y0 * 2)), (round(x1 * 2), round(y1 * 2)), tone, 2, cv2.LINE_AA)
    canvas = cv2.resize(canvas, (width, th), interpolation=cv2.INTER_AREA).astype(np.float32)
    # Bidang yang garisnya terlalu rapat (kisi kayu, kerumunan) diredam supaya tidak menjadi blok putih.
    crowd = cv2.GaussianBlur(canvas, (0, 0), width / 90) / 255.0
    canvas *= 1.4 * (1 - 0.78 * np.clip((crowd - 0.16) / 0.3, 0, 1))
    return np.clip(canvas, 0, 255).astype(np.uint8)


def save_webp(rgb: np.ndarray, name: str, quality: int = 82) -> None:
    Image.fromarray(rgb).save(os.path.join(OUT, name), "WEBP", quality=quality, method=6)
    print(name, rgb.shape[1], "x", rgb.shape[0], os.path.getsize(os.path.join(OUT, name)) // 1024, "KB")


def save_gray(gray: np.ndarray, name: str, quality: int = 72) -> None:
    Image.fromarray(gray, "L").save(os.path.join(OUT, name), "WEBP", quality=quality, method=6)
    print(name, gray.shape[1], "x", gray.shape[0], os.path.getsize(os.path.join(OUT, name)) // 1024, "KB")


def save_depth(depth: np.ndarray, name: str, width: int, soft: float = 4.0) -> None:
    # Kedalaman dihaluskan supaya garis lurus pada foto tidak ikut melengkung saat kamera maju.
    h, w = depth.shape
    d = cv2.resize(depth, (width, round(h * width / w)), interpolation=cv2.INTER_AREA)
    d = cv2.GaussianBlur(d, (0, 0), soft)
    Image.fromarray((d * 255).astype(np.uint8), "L").save(os.path.join(OUT, name), "PNG")
    print(name, d.shape[1], "x", d.shape[0], os.path.getsize(os.path.join(OUT, name)) // 1024, "KB")


def load(name: str) -> np.ndarray:
    return np.asarray(Image.open(os.path.join(SRC, name)).convert("RGB"))


def resize(rgb: np.ndarray, width: int) -> np.ndarray:
    h, w = rgb.shape[:2]
    return cv2.resize(rgb, (width, round(h * width / w)), interpolation=cv2.INTER_AREA)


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


# ---------------------------------------------------------------- adegan foto
def photo_shot(key: str, rgb: np.ndarray, width: int, ink_width: int, depth_width: int, quality: int = 82) -> None:
    color = resize(rgb, width)
    save_webp(color, f"{key}.webp", quality)
    save_gray(ink_of(rgb, ink_width), f"{key}-ink.webp")
    save_depth(depth_of(rgb), f"{key}-depth.png", depth_width)


office = wall_sign(load("office.jpg"))
photo_shot("kantor", office, 2880, 1600, 512)
save_webp(resize(office, 1280), "kantor-sm.webp", 78)

photo_shot("bandara", load("airport.jpg"), 2880, 1600, 512)

# Gerbang: lengkung dan pagar di depan dianggap dekat, lalu kedalaman turun perlahan ke arah
# tengah bukaan. Tanpa lompatan di tepi lengkung, pemandangan tidak sobek saat kamera maju.
arch = load("arch.jpg")
arch_depth = depth_of(arch)
save_webp(resize(arch, 2400), "gerbang.webp", 82)
save_gray(ink_of(arch, 1400), "gerbang-ink.webp")
save_webp(resize(arch, 3000), "gerbang-xl.webp", 80)
dh, dw = arch_depth.shape
near = (arch_depth > 0.42).astype(np.uint8)
near = cv2.morphologyEx(near, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
near_big = cv2.resize(near, (1200, 1500), interpolation=cv2.INTER_NEAREST)
small = resize(arch, 1200)
grab = np.where(near_big > 0, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
sure_fg = cv2.erode(near_big, np.ones((31, 31), np.uint8))
sure_bg = cv2.erode(1 - near_big, np.ones((31, 31), np.uint8))
grab[sure_fg > 0] = cv2.GC_FGD
grab[sure_bg > 0] = cv2.GC_BGD
bgd, fgd = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
cv2.grabCut(cv2.cvtColor(small, cv2.COLOR_RGB2BGR), grab, None, bgd, fgd, 4, cv2.GC_INIT_WITH_MASK)
hard = np.where((grab == cv2.GC_FGD) | (grab == cv2.GC_PR_FGD), 1, 0).astype(np.uint8)
hard = cv2.morphologyEx(hard, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
count, labels, stats, _ = cv2.connectedComponentsWithStats(hard)
for index in range(1, count):
    if stats[index, cv2.CC_STAT_AREA] < 0.01 * hard.size:
        hard[labels == index] = 0
# Hiasan pagar yang menjorok ke depan Ka'bah tidak dihitung dekat, supaya Ka'bah tidak ikut tertarik.
hard = cv2.morphologyEx(hard, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (97, 97)))
inward = cv2.distanceTransform(1 - hard, cv2.DIST_L2, 5)
# Tepi lengkung dan sedikit langit di dalamnya ikut bergerak utuh, jadi lengkungnya tetap kaku.
inward = np.maximum(inward - 0.012 * hard.shape[1], 0.0)
gate_depth = (1.0 - np.clip(inward / (0.22 * hard.shape[1]), 0.0, 1.0)) ** 2
save_depth(gate_depth.astype(np.float32), "gerbang-depth.png", 640, soft=2.2)

haram = load("haram-tall.jpg")
save_webp(resize(haram, 2000), "haram.webp", 80)
save_depth(depth_of(haram), "haram-depth.png", 384)

# Tekstur awan yang bisa diulang tanpa sambungan: derau dengan spektrum 1/f.
rng = np.random.default_rng(7)
size = 512
fy = np.fft.fftfreq(size)[:, None]
fx = np.fft.fftfreq(size)[None, :]
freq = np.sqrt(fx * fx + fy * fy)
freq[0, 0] = 1
channels = []
for beta in (3.1, 2.2, 1.5):
    spectrum = np.fft.fft2(rng.standard_normal((size, size))) / freq ** (beta / 2)
    spectrum[0, 0] = 0
    field = np.real(np.fft.ifft2(spectrum))
    lo, hi = np.percentile(field, 1), np.percentile(field, 99)
    channels.append(np.clip((field - lo) / (hi - lo), 0, 1))
noise = (np.stack(channels, -1) * 255).astype(np.uint8)
save_webp(noise, "awan.webp", 78)

# Foto pendukung untuk bagian halaman di bawah adegan.
save_webp(resize(load("nabawi.jpg"), 1200), "madinah.webp", 78)
save_webp(resize(load("haram-night.jpg"), 1000), "malam.webp", 74)
save_webp(resize(load("haram-dusk.jpg"), 1000), "pelataran.webp", 74)
save_webp(resize(load("walk.jpg"), 800), "serambi.webp", 76)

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
