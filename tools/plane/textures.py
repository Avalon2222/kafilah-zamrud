"""Tekstur pesawat: badan (jendela, pintu, kokpit, livery) dan lembar gabungan untuk sayap, ekor, dan mesin.

Pakai: python3 tools/plane/textures.py <tata letak json dari bake.ts> <folder keluaran> <folder fon>
"""
import json
import math
import random
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

layout = json.load(open(sys.argv[1]))
OUT = sys.argv[2]
FONTS = sys.argv[3]
L = layout["LENGTH"]
PROFILE = np.array(layout["profile"])

WHITE = (241, 241, 237)
BELLY = (206, 209, 212)
EMERALD = (15, 74, 57)
EMERALD_LIGHT = (26, 98, 75)
GOLD = (199, 160, 86)
GLASS = (16, 22, 28)
LINE = (150, 156, 162)

K = 2  # digambar dua kali lebih besar lalu diperkecil supaya tepinya halus


def save(image, name):
    """Menyimpan tekstur ukuran penuh dan versi setengah ukuran untuk ponsel.

    Kanal alfa berisi data (kaca dan lapisan cat), bukan transparansi, jadi warna dan alfa diperkecil terpisah.
    """
    image.save(f"{OUT}/{name}.webp", "WEBP", quality=92, method=6)
    half = (image.width // 2, image.height // 2)
    small = image.convert("RGB").resize(half, Image.LANCZOS)
    small.putalpha(image.getchannel("A").resize(half, Image.LANCZOS))
    small.save(f"{OUT}/{name}-kecil.webp", "WEBP", quality=90, method=6)
W, H = 4096, 1024


def shape(s):
    row = PROFILE[min(len(PROFILE) - 1, max(0, int(round(s / 0.05))))]
    return row[1], row[2], row[3], row[4]


def X(s):
    return s / L * W * K


def Y(s, y):
    """Tinggi y (meter dari garis tengah badan) menjadi baris piksel, dihitung menyusuri kulit dari punggung."""
    top, bottom, _half, centre = shape(s)
    if y >= centre:
        phi = math.asin(max(-1, min(1, (y - centre) / max(1e-6, top - centre))))
    else:
        phi = -math.asin(max(-1, min(1, (centre - y) / max(1e-6, centre - bottom))))
    return (math.pi / 2 - phi) / math.pi * H * K


def YA(angle):
    """Sudut dari punggung (derajat) menjadi baris piksel."""
    return angle / 180 * H * K


def side(port):
    """Satu sisi badan dilihat dari luar dengan hidung di kiri. Sisi kanan dibalik saat ditempel."""
    w, h = W * K, H * K
    ys = (np.arange(h) + 0.5) / h * 180.0
    xs = (np.arange(w) + 0.5) / w * L
    theta = np.repeat(ys[:, None], w, axis=1)
    s = np.repeat(xs[None, :], h, axis=0)
    img = np.zeros((h, w, 3), np.float32)
    img[:] = WHITE
    belly = np.clip((theta - 118) / 50, 0, 1)[..., None]
    img = img * (1 - belly) + np.array(BELLY, np.float32) * belly

    # Ekor zamrud: batasnya melengkung dari perut naik ke punggung, didahului dua garis emas.
    t = np.clip(theta / 180, 0, 1)
    edge = 52.2 - 9.2 * (t * t * (3 - 2 * t)) ** 0.85
    d = s - edge
    grad = np.clip((s - 44) / 19, 0, 1)[..., None]
    green = np.array(EMERALD, np.float32) * (1 - grad) + np.array(EMERALD_LIGHT, np.float32) * grad
    aa = 0.03
    def cover(lo, hi):
        return (np.clip((d - lo) / aa, 0, 1) * np.clip((hi - d) / aa, 0, 1))[..., None]
    m = np.clip(d / aa, 0, 1)[..., None]
    img = img * (1 - m) + green * m
    for lo, hi in ((-0.62, -0.2), (-0.98, -0.86)):
        m = cover(lo, hi)
        img = img * (1 - m) + np.array(GOLD, np.float32) * m

    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    glass = Image.new("L", (w, h), 255)
    g = ImageDraw.Draw(im)
    gm = ImageDraw.Draw(glass)

    # Garis sambungan panel: tipis sekali, hanya terasa saat pesawat dekat.
    for sx in np.arange(4.0, 60.0, 2.44):
        g.line([(X(sx), YA(4)), (X(sx), YA(176))], fill=(226, 227, 225) if sx < 44 else (20, 82, 64), width=2)
    for ang in (38, 104, 150):
        g.line([(X(3), YA(ang)), (X(49), YA(ang))], fill=(228, 229, 227), width=2)

    doors = [7.7, 21.6, 40.6, 53.9]
    # Jendela kabin.
    random.seed(7 if port else 11)
    sx = 9.25
    while sx < 56.2:
        if all(abs(sx - door) > 0.95 for door in doors):
            x0, x1 = X(sx - 0.135), X(sx + 0.135)
            y0, y1 = Y(sx, 0.9), Y(sx, 0.43)
            r = (x1 - x0) * 0.46
            g.rounded_rectangle([x0 - 3, y0 - 3, x1 + 3, y1 + 3], radius=r + 3, fill=(196, 200, 204))
            shut = random.random() < 0.07
            g.rounded_rectangle([x0, y0, x1, y1], radius=r, fill=(214, 216, 216) if shut else GLASS)
            if not shut:
                gm.rounded_rectangle([x0, y0, x1, y1], radius=r, fill=0)
        sx += 0.533

    # Pintu: garis luar, jendela kecil, dan gagang.
    for door in doors:
        x0, x1 = X(door - 0.54), X(door + 0.54)
        y0, y1 = Y(door, 1.42), Y(door, -0.52)
        tone = (150, 156, 162) if door < 46 else (12, 58, 45)
        g.rounded_rectangle([x0, y0, x1, y1], radius=20, outline=tone, width=5)
        wx0, wx1 = X(door - 0.1), X(door + 0.1)
        wy0, wy1 = Y(door, 0.92), Y(door, 0.6)
        g.rounded_rectangle([wx0, wy0, wx1, wy1], radius=10, fill=GLASS)
        gm.rounded_rectangle([wx0, wy0, wx1, wy1], radius=10, fill=0)
        g.rectangle([X(door + 0.28), Y(door, 0.3), X(door + 0.44), Y(door, 0.2)], fill=tone)
    if not port:
        for a, b in ((12.4, 15.2), (42.6, 45.2)):
            g.rounded_rectangle([X(a), Y(a, -1.05), X(b), Y(b, -2.55)], radius=16, outline=(170, 175, 180), width=4)

    # Kaca kokpit: dua kaca besar tiap sisi, dalam (jarak dari hidung, sudut dari punggung).
    for pane in (
        [(1.62, 7), (2.72, 9), (3.18, 47), (2.1, 52)],
        [(2.9, 12), (3.95, 22), (4.28, 60), (3.36, 53)],
    ):
        points = [(X(a), YA(b)) for a, b in pane]
        g.polygon(points, fill=GLASS)
        gm.polygon(points, fill=0)
        g.line(points + [points[0]], fill=(40, 46, 52), width=7, joint="curve")
        gm.line(points + [points[0]], fill=255, width=7, joint="curve")
    # Topeng gelap tipis di bawah kaca, seperti kebanyakan pesawat baru.
    g.line([(X(1.5), YA(9)), (X(2.05), YA(56)), (X(3.3), YA(58)), (X(4.36), YA(64))], fill=(52, 58, 64), width=5, joint="curve")

    # Nama maskapai di atas deretan jendela.
    font = ImageFont.truetype(f"{FONTS}/fraunces-500.ttf", 300)
    text = "KAFILAH ZAMRUD"
    spacing = 34
    widths = [font.getlength(ch) for ch in text]
    tw = int(sum(widths) + spacing * (len(text) - 1)) + 20
    label = Image.new("L", (tw, 380), 0)
    ld = ImageDraw.Draw(label)
    cursor = 10
    for ch, cw in zip(text, widths):
        ld.text((cursor, 20), ch, font=font, fill=255)
        cursor += cw + spacing
    box = label.getbbox()
    label = label.crop(box)
    cap_m = 1.18  # tinggi huruf dalam meter
    px_per_m_y = abs(Y(15, 1.2) - Y(15, 2.38)) / 1.18
    target_h = int(cap_m * px_per_m_y)
    target_w = int(label.width / label.height * cap_m * (W * K / L))
    label = label.resize((target_w, target_h), Image.LANCZOS)
    if not port:
        label = label.transpose(Image.FLIP_LEFT_RIGHT)
    at = (int(X(10.3)), int(Y(15, 2.42)))
    im.paste(Image.new("RGB", label.size, EMERALD), at, label)

    # Lambang kecil di dekat pintu depan.
    return im, glass


def star(draw, cx, cy, rx, ry, gold, green):
    """Bintang delapan penjuru dari dua bujur sangkar, dengan segi delapan zamrud di tengah."""
    for turn in (0, 45):
        pts = []
        for k in range(4):
            a = math.radians(turn + 45 + k * 90)
            pts.append((cx + rx * math.cos(a), cy + ry * math.sin(a)))
        draw.polygon(pts, fill=gold)
    def octagon(scale, fill):
        pts = []
        for k in range(8):
            a = math.radians(22.5 + k * 45)
            pts.append((cx + rx * scale * math.cos(a), cy + ry * scale * math.sin(a)))
        draw.polygon(pts, fill=fill)
    octagon(0.6, green)
    octagon(0.4, gold)
    octagon(0.3, green)


def fuselage():
    port, port_glass = side(True)
    star_, star_glass = side(False)
    full = Image.new("RGB", (W * K, 2 * H * K))
    mask = Image.new("L", (W * K, 2 * H * K), 255)
    full.paste(star_.transpose(Image.FLIP_TOP_BOTTOM), (0, 0))
    mask.paste(star_glass.transpose(Image.FLIP_TOP_BOTTOM), (0, 0))
    full.paste(port, (0, H * K))
    mask.paste(port_glass, (0, H * K))
    full = full.resize((W, 2 * H), Image.LANCZOS)
    mask = mask.resize((W, 2 * H), Image.LANCZOS)
    # Sedikit noda halus supaya catnya tidak tampak terlalu bersih.
    rng = np.random.default_rng(3)
    noise = rng.normal(0, 1, (2 * H // 8, W // 32)).astype(np.float32)
    noise = np.asarray(Image.fromarray(noise).resize((W, 2 * H), Image.BICUBIC))
    arr = np.asarray(full).astype(np.float32) * (1 + noise[..., None] * 0.006)
    full = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    full.putalpha(mask)
    save(full, "pesawat-badan")
    print("badan", full.size)


def atlas():
    A = 2048
    S = A * K
    im = Image.new("RGB", (S, S), (236, 236, 233))
    coat = Image.new("L", (S, S), 255)
    g = ImageDraw.Draw(im)
    gc = ImageDraw.Draw(coat)
    at = layout["ATLAS"]
    span = layout["SPAN"]
    keys = layout["WING_KEYS"]

    def station(z):
        for a, b in zip(keys, keys[1:]):
            if z <= b["span"]:
                t = (z - a["span"]) / (b["span"] - a["span"])
                return a["le"] + (b["le"] - a["le"]) * t, a["chord"] + (b["chord"] - a["chord"]) * t
        return keys[-1]["le"], keys[-1]["chord"]

    def wing(region, top):
        ox, oy = region["u"] * S, region["v"] * S
        rw, rh = region["w"] * S, region["h"] * S
        def P(z, frac):
            le, chord = station(z)
            return (ox + (z - span["wing"]["z"][0]) / (span["wing"]["z"][1] - span["wing"]["z"][0]) * rw,
                    oy + (le + chord * frac - span["wing"]["s"][0]) / (span["wing"]["s"][1] - span["wing"]["s"][0]) * rh)
        base = (205, 208, 211) if top else (188, 191, 195)
        g.rectangle([ox, oy, ox + rw, oy + rh], fill=base)
        zs = np.linspace(0, 30.05, 160)
        # Tepi depan dari logam polos.
        g.polygon([P(z, -0.02) for z in zs] + [P(z, 0.055) for z in zs[::-1]], fill=(226, 228, 231))
        # Ujung sayap zamrud dengan garis emas.
        if top:
            tip = [z for z in zs if z >= 27.4]
            g.polygon([P(z, -0.05) for z in tip] + [P(z, 1.08) for z in tip[::-1]], fill=EMERALD)
            g.line([P(27.25, -0.05), P(27.25, 1.08)], fill=GOLD, width=8)
            # Bidang pengereman udara: sedikit lebih gelap, terbagi beberapa panel.
            for a, b in ((4.4, 9.0), (10.7, 19.6)):
                seg = [z for z in zs if a <= z <= b]
                g.polygon([P(z, 0.6) for z in seg] + [P(z, 0.72) for z in seg[::-1]], fill=(191, 194, 198))
                for z in np.arange(a, b + 0.01, (b - a) / max(1, round((b - a) / 2.3))):
                    g.line([P(z, 0.6), P(z, 0.72)], fill=(160, 164, 168), width=3)
        tone = (160, 164, 168) if top else (150, 154, 158)
        # Garis sirip sayap, sirip kemudi, dan bilah tepi depan.
        for a, b, frac in ((3.2, 9.4, 0.73), (10.2, 20.6, 0.73), (21.0, 26.6, 0.76), (3.6, 27.0, 0.13)):
            seg = [z for z in zs if a <= z <= b]
            g.line([P(z, frac) for z in seg], fill=tone, width=4, joint="curve")
            for z in (a, b):
                g.line([P(z, frac), P(z, 1.02 if frac > 0.5 else -0.02)], fill=tone, width=4)
        if top:
            for z in np.arange(7.0, 27.0, 3.4):
                g.line([P(z, -0.02), P(z, 0.13)], fill=tone, width=3)
            g.line([P(3.3, 0.2), P(3.3, 0.58), P(4.3, 0.58)], fill=(70, 74, 78), width=4)

    wing(at["wingTop"], True)
    wing(at["wingBottom"], False)

    # Sirip tegak: zamrud dengan lambang emas.
    fin = at["fin"]
    fx, fy, fw, fh = fin["u"] * S, fin["v"] * S, fin["w"] * S, fin["h"] * S
    def F(s, y):
        return (fx + (s - span["fin"]["s"][0]) / (span["fin"]["s"][1] - span["fin"]["s"][0]) * fw,
                fy + (1 - (y - span["fin"]["y"][0]) / (span["fin"]["y"][1] - span["fin"]["y"][0])) * fh)
    rows = np.linspace(0, 1, int(fh))[:, None, None]
    grad = np.array(EMERALD, np.float32) * rows + np.array(EMERALD_LIGHT, np.float32) * (1 - rows)
    block = np.repeat(grad, int(fw), axis=1).astype(np.uint8)
    im.paste(Image.fromarray(block), (int(fx), int(fy)))
    fk = layout["FIN_KEYS"]
    le = [F(k["le"] - 0.05, k["span"]) for k in fk]
    le_in = [F(k["le"] + 0.32, k["span"]) for k in fk]
    g.polygon(le + le_in[::-1], fill=(214, 217, 220))
    hinge = [F(k["le"] + k["chord"] * 0.68, k["span"]) for k in fk]
    g.line(hinge, fill=(9, 52, 40), width=5)
    cx, cy = F(56.15, 7.15)
    rx = 2.25 / (span["fin"]["s"][1] - span["fin"]["s"][0]) * fw
    ry = 2.25 / (span["fin"]["y"][1] - span["fin"]["y"][0]) * fh
    star(g, cx, cy, rx, ry, GOLD, EMERALD)

    # Sirip datar.
    st = at["stabilizer"]
    sx, sy, sw, sh = st["u"] * S, st["v"] * S, st["w"] * S, st["h"] * S
    g.rectangle([sx, sy, sx + sw, sy + sh], fill=(226, 227, 228))
    sk = layout["STAB_KEYS"]
    def T(z, s):
        return (sx + (z - span["stabilizer"]["z"][0]) / (span["stabilizer"]["z"][1] - span["stabilizer"]["z"][0]) * sw,
                sy + (s - span["stabilizer"]["s"][0]) / (span["stabilizer"]["s"][1] - span["stabilizer"]["s"][0]) * sh)
    g.polygon([T(k["span"], k["le"] - 0.05) for k in sk] + [T(k["span"], k["le"] + 0.26) for k in sk[::-1]], fill=(214, 217, 220))
    g.line([T(k["span"], k["le"] + k["chord"] * 0.7) for k in sk], fill=(160, 164, 168), width=4)

    # Selubung mesin: putih, cincin emas tipis, dan lambang di kedua sisi.
    cw = at["cowl"]
    cx0, cy0, cww, chh = cw["u"] * S, cw["v"] * S, cw["w"] * S, cw["h"] * S
    g.rectangle([cx0, cy0, cx0 + cww, cy0 + chh], fill=(240, 240, 236))
    def C(turn, x):
        return (cx0 + turn * cww, cy0 + x / 4.6 * chh)
    g.rectangle([C(0, 0.5)[0], C(0, 0.5)[1], C(1, 0.58)[0], C(1, 0.58)[1]], fill=GOLD)
    for x in (1.55, 2.95):
        g.line([C(0, x), C(1, x)], fill=(196, 199, 203), width=3)
    for turn in (0.0, 0.5, 1.0):
        ex, ey = C(turn, 2.2)
        star(g, ex, ey, 0.5 / 11.0 * cww, 0.5 / 4.6 * chh, GOLD, EMERALD)

    # Kipas mesin: bilah lebar dari titanium gelap dan kerucut tengah dengan tanda putih.
    fn = at["fan"]
    fx0, fy0, fnw, fnh = fn["u"] * S, fn["v"] * S, fn["w"] * S, fn["h"] * S
    size = int(fnw)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    px = (xx - size / 2) / (size / 2)
    py = (yy - size / 2) / (size / 2)
    rad = np.sqrt(px * px + py * py)
    ang = np.arctan2(py, px)
    blade = (np.sin((ang + rad * 1.5) * 18) * 0.5 + 0.5) ** 0.7
    tone = 30 + blade * 62 + (1 - rad) * 14
    tone = np.where(rad < 0.27, 96 - rad * 60, tone)
    swirl = (np.abs(((ang + rad * 9.0) % (2 * math.pi)) - math.pi) < 0.33) & (rad < 0.25) & (rad > 0.05)
    tone = np.where(swirl, 232, tone)
    fan = Image.fromarray(np.clip(tone, 0, 255).astype(np.uint8)).convert("RGB")
    # Kipas berputar: bilahnya melebur menjadi cakram, tinggal sisa garis halus.
    blur = None
    for k in range(-9, 10):
        turned = fan.rotate(k * 1.6, resample=Image.BICUBIC)
        blur = turned if blur is None else Image.blend(blur, turned, 1 / (k + 10))
    fan = Image.blend(fan, blur, 0.82).resize((int(fnw), int(fnh)), Image.LANCZOS)
    im.paste(fan, (int(fx0), int(fy0)))
    gc.rectangle([fx0, fy0, fx0 + fnw, fy0 + fnh], fill=90)

    # Warna polos untuk tiang mesin, perut, dan rumah rel sirip.
    g.rectangle([0.58 * S, 0.75 * S, 0.70 * S, 0.875 * S], fill=(238, 238, 235))
    g.rectangle([0.70 * S, 0.75 * S, 0.82 * S, 0.875 * S], fill=(196, 199, 203))

    im = im.resize((A, A), Image.LANCZOS)
    coat = coat.resize((A, A), Image.LANCZOS)
    im.putalpha(coat)
    save(im, "pesawat-lembar")
    print("lembar", im.size)


fuselage()
atlas()
