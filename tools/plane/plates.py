"""Menyiapkan foto langit yang menjadi latar adegan pesawat.

Pemakaian: python3 tools/plane/plates.py <folder foto sumber>
Hasilnya ditulis ke public/media/film. Fotonya hanya dipotong dan diperkecil; foto padang untuk adegan
lepas landas juga dikaburkan sedikit, seperti latar yang berada di luar fokus lensa panjang.
Tiap foto punya potongan lebar untuk laptop dan potongan persegi untuk ponsel.
"""
import io
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageCms

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), "..", "..", "public", "media", "film")
SRGB = ImageCms.createProfile("sRGB")


def load(name: str) -> np.ndarray:
    image = Image.open(os.path.join(SRC, name))
    profile = image.info.get("icc_profile")
    image = image.convert("RGB")
    if profile:
        image = ImageCms.profileToProfile(image, ImageCms.ImageCmsProfile(io.BytesIO(profile)), SRGB, outputMode="RGB")
    return np.asarray(image)


def save(rgb: np.ndarray, name: str, quality: int) -> None:
    path = os.path.join(OUT, name)
    Image.fromarray(rgb).save(path, "WEBP", quality=quality, method=6)
    print(name, rgb.shape[1], "x", rgb.shape[0], os.path.getsize(path) // 1024, "KB")


def fit(rgb: np.ndarray, width: int) -> np.ndarray:
    h, w = rgb.shape[:2]
    if w <= width:
        return rgb
    return cv2.resize(rgb, (width, round(h * width / w)), interpolation=cv2.INTER_AREA)


def square(rgb: np.ndarray, centre: float, side: int) -> np.ndarray:
    """Potongan persegi setinggi foto, dengan titik tengah mendatar di `centre` (0..1)."""
    h, w = rgb.shape[:2]
    left = min(max(round(centre * w - h / 2), 0), w - h)
    return cv2.resize(rgb[:, left:left + h], (side, side), interpolation=cv2.INTER_AREA)


def horizon(rgb: np.ndarray, low: float, high: float) -> float:
    """Letak garis cakrawala (0 = tepi atas): baris dengan perubahan terang paling tajam di rentang yang diberikan."""
    grey = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32).mean(axis=1)
    grey = cv2.GaussianBlur(grey.reshape(-1, 1), (1, 31), 0).ravel()
    a, b = round(low * len(grey)), round(high * len(grey))
    step = np.abs(np.gradient(grey))[a:b]
    return (a + int(step.argmax())) / len(grey)


# Padang rumput dan langit siang: latar lepas landas. Tepi bawah yang penuh semak dibuang, sisanya dikaburkan sedikit.
field = load("sky-field.jpg")
field = field[: round(field.shape[0] * 0.78)]
field = cv2.GaussianBlur(fit(field, 2880), (0, 0), 2.2)
print("padang cakrawala", round(horizon(field, 0.5, 0.8), 4))
save(field, "langit-padang.webp", 78)

# Lautan awan siang hari: latar saat pesawat menjelajah.
clouds = load("sky-clouds.jpg")
print("lautan cakrawala", round(horizon(clouds, 0.2, 0.45), 4))
save(fit(clouds, 2880), "langit-lautan-lebar.webp", 80)
save(square(clouds, 0.5, 1920), "langit-lautan-tegak.webp", 80)

# Matahari senja di atas lautan awan.
gold = load("sky-gold.jpg")
print("emas cakrawala", round(horizon(gold, 0.42, 0.62), 4))
save(fit(gold, 2880), "langit-emas-lebar.webp", 80)
save(square(gold, 0.5, 1920), "langit-emas-tegak.webp", 80)

# Langit magrib di atas dataran: latar pendaratan.
dusk = load("sky-dusk.jpg")
print("magrib cakrawala", round(horizon(dusk, 0.9, 0.995), 4))
save(fit(dusk, 2880), "langit-magrib-lebar.webp", 82)
save(square(dusk, 0.42, 1920), "langit-magrib-tegak.webp", 82)
