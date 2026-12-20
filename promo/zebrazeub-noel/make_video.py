#!/usr/bin/env python3
"""Vidéo promo 20 s : le Père Noël arrive chez Zebrazeub.

Tout est généré par le code (dessins Pillow + son synthétisé numpy),
puis assemblé avec ffmpeg. Format vertical 1080x1920, 30 fps.

Usage :
    python3 make_video.py                 # génère zebrazeub-pere-noel.mp4
    python3 make_video.py --stills 1 5 9  # exporte quelques images PNG de contrôle
"""
import math
import os
import random
import subprocess
import sys
import wave
from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_MP4 = os.path.join(HERE, "zebrazeub-pere-noel.mp4")
OUT_WAV = os.path.join(HERE, "_audio.wav")

W, H = 1080, 1920
FPS = 30
DURATION = 20.0
NFRAMES = int(FPS * DURATION)

FONT_DIR = "/usr/share/fonts/opentype/inter"
F_BLACK = os.path.join(FONT_DIR, "Inter-Black.otf")
F_XBOLD = os.path.join(FONT_DIR, "Inter-ExtraBold.otf")
F_BOLD = os.path.join(FONT_DIR, "Inter-Bold.otf")

RED = (214, 40, 40)
DARK_RED = (157, 2, 8)
GOLD = (255, 209, 102)
WHITE = (255, 255, 255)
INK = (29, 29, 35)

STORE_NAME = "ZEBRAZEUB"


# ---------------------------------------------------------------- utilitaires
def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def ease_out_cubic(x):
    x = clamp(x)
    return 1 - (1 - x) ** 3


def ease_out_back(x):
    x = clamp(x)
    c1 = 1.70158
    c3 = c1 + 1
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2


def pop(t, t0, dur=0.55):
    """(scale, alpha) d'un élément qui apparaît à t0 avec un rebond."""
    if t < t0:
        return 0.0, 0.0
    return ease_out_back((t - t0) / dur), clamp((t - t0) / 0.18)


def fade_out(t, t1, dur=0.4):
    return 1.0 - clamp((t - t1) / dur)


@lru_cache(maxsize=None)
def font(path, size):
    return ImageFont.truetype(path, size)


@lru_cache(maxsize=None)
def text_layer(text, size, fill=WHITE, path=F_BLACK, stroke=0, stroke_fill=INK, shadow=True):
    """Texte rendu une fois en RGBA (avec ombre portée douce)."""
    f = font(path, size)
    l, t_, r, b = f.getbbox(text, stroke_width=stroke)
    pad = 30
    w, h = r - l + 2 * pad, b - t_ + 2 * pad
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    if shadow:
        sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ImageDraw.Draw(sh).text((pad - l + 5, pad - t_ + 8), text, font=f,
                                fill=(0, 0, 0, 150), stroke_width=stroke,
                                stroke_fill=(0, 0, 0, 150))
        img = Image.alpha_composite(img, sh.filter(ImageFilter.GaussianBlur(6)))
    ImageDraw.Draw(img).text((pad - l, pad - t_), text, font=f, fill=fill,
                             stroke_width=stroke, stroke_fill=stroke_fill)
    return img


def paste_layer(frame, layer, cx, cy, scale=1.0, alpha=1.0, angle=0.0):
    """Colle un calque RGBA centré en (cx, cy) avec échelle / opacité / rotation."""
    if isinstance(scale, tuple):
        sx, sy = scale
    else:
        sx = sy = scale
    if alpha <= 0.01 or sx <= 0.01 or sy <= 0.01:
        return
    lay = layer
    if sx != 1.0 or sy != 1.0:
        lay = lay.resize((max(1, int(lay.width * sx)), max(1, int(lay.height * sy))),
                         Image.BILINEAR)
    if angle:
        lay = lay.rotate(angle, resample=Image.BICUBIC, expand=True)
    if alpha < 0.99:
        lay = lay.copy()
        lay.putalpha(lay.getchannel("A").point(lambda v: int(v * alpha)))
    frame.paste(lay, (int(cx - lay.width / 2), int(cy - lay.height / 2)), lay)


def supersampled(size, draw_fn, ss=2):
    """Dessine en 2x puis réduit (anticrénelage)."""
    w, h = size
    big = Image.new("RGBA", (w * ss, h * ss), (0, 0, 0, 0))
    draw_fn(big, ss)
    return big.resize((w, h), Image.LANCZOS)


# ---------------------------------------------------------------- décor fixe
def build_background():
    top = np.array([8, 18, 48], dtype=np.float32)
    bot = np.array([70, 34, 98], dtype=np.float32)
    g = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    grad = top * (1 - g) + bot * g
    arr = np.repeat(grad[:, None, :], W, axis=1).astype(np.uint8)
    bg = Image.fromarray(arr, "RGB").convert("RGBA")

    # Lune + halo
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    mx, my = 800, 330
    for r, a in ((260, 25), (200, 40), (160, 60)):
        gd.ellipse((mx - r, my - r, mx + r, my + r), fill=(255, 244, 214, a))
    glow = glow.filter(ImageFilter.GaussianBlur(30))
    bg = Image.alpha_composite(bg, glow)
    d = ImageDraw.Draw(bg)
    d.ellipse((mx - 120, my - 120, mx + 120, my + 120), fill=(255, 246, 220))
    for cx, cy, r in ((-40, -30, 26), (35, 40, 18), (50, -50, 12)):
        d.ellipse((mx + cx - r, my + cy - r, mx + cx + r, my + cy + r), fill=(240, 228, 196))

    # Collines lointaines
    d.ellipse((-400, 1560, 700, 2300), fill=(150, 170, 215))
    d.ellipse((450, 1520, 1600, 2300), fill=(140, 160, 210))

    # Le magasin Zebrazeub
    sx0, sy0, sx1, sy1 = 300, 1560, 780, 1780
    d.rectangle((sx0, sy0, sx1, sy1), fill=(43, 45, 66))
    d.polygon([(sx0 - 20, sy0), (sx1 + 20, sy0), (sx1 - 20, sy0 - 40), (sx0 + 20, sy0 - 40)],
              fill=(30, 32, 50))
    d.rounded_rectangle((sx0 + 50, sy0 - 95, sx1 - 50, sy0 - 25), radius=14, fill=RED,
                        outline=WHITE, width=4)
    f = font(F_BLACK, 50)
    tw = d.textlength(STORE_NAME, font=f)
    d.text(((sx0 + sx1) / 2 - tw / 2, sy0 - 88), STORE_NAME, font=f, fill=WHITE)
    for i in range(4):
        x = sx0 + 30 + i * 112
        d.rectangle((x, sy0 + 40, x + 80, sy0 + 120), fill=(255, 214, 130))
    d.rectangle((490, sy0 + 110, 590, sy1), fill=(255, 196, 100))
    # guirlande lumineuse
    for i in range(14):
        x = sx0 + 10 + i * 35
        col = (RED, GOLD, (80, 200, 120))[i % 3]
        d.ellipse((x - 7, sy0 + 8, x + 7, sy0 + 22), fill=col)

    # Sapins
    for x, y, s in ((120, 1640, 1.0), (210, 1680, 0.7), (930, 1630, 1.1), (850, 1690, 0.7)):
        for k in range(3):
            w = (110 - k * 25) * s
            top_y = y - (170 - k * 45) * s
            base_y = y - k * 45 * s
            d.polygon([(x - w, base_y), (x + w, base_y), (x, top_y)], fill=(20, 80, 60))
        d.polygon([(x, y - 185 * s), (x - 12, y - 160 * s), (x + 12, y - 160 * s)], fill=GOLD)

    # Neige au sol
    d.ellipse((-300, 1700, 800, 2400), fill=(228, 236, 255))
    d.ellipse((300, 1730, 1500, 2400), fill=(214, 226, 250))
    return bg.convert("RGB")


rng = random.Random(23)
STARS = [(rng.uniform(0, W), rng.uniform(0, 1450), rng.uniform(1.5, 4.0),
          rng.uniform(1.5, 4.0), rng.uniform(0, 6.28)) for _ in range(130)]
FLAKES = [(rng.uniform(0, W), rng.uniform(0, H), rng.uniform(60, 190), rng.uniform(2, 7),
           rng.uniform(0, 6.28), rng.uniform(0.5, 1.8)) for _ in range(230)]


def draw_sky_fx(frame, t):
    d = ImageDraw.Draw(frame, "RGBA")
    for x, y, r, w, ph in STARS:
        a = int(110 + 145 * (0.5 + 0.5 * math.sin(t * w + ph)))
        d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 255, 230, a))


def draw_snow(frame, t):
    d = ImageDraw.Draw(frame, "RGBA")
    for x0, y0, speed, size, ph, sway in FLAKES:
        y = (y0 + speed * t) % (H + 20) - 10
        x = (x0 + 30 * math.sin(t * sway + ph)) % W
        a = int(120 + 120 * (size / 7))
        d.ellipse((x - size, y - size, x + size, y + size), fill=(255, 255, 255, a))


# ---------------------------------------------------------------- traîneau
def build_sleigh():
    def draw(img, s):
        d = ImageDraw.Draw(img)
        c = GOLD

        def reindeer(ox, oy):
            d.ellipse(((ox) * s, (oy + 30) * s, (ox + 130) * s, (oy + 80) * s), fill=c)  # corps
            d.polygon([((ox + 105) * s, (oy + 45) * s), ((ox + 140) * s, (oy - 5) * s),
                       ((ox + 158) * s, (oy + 5) * s), ((ox + 125) * s, (oy + 55) * s)], fill=c)  # cou
            d.ellipse(((ox + 135) * s, (oy - 20) * s, (ox + 185) * s, (oy + 12) * s), fill=c)  # tête
            for (x1, y1, x2, y2) in ((150, -15, 140, -55), (140, -40, 125, -55), (160, -15, 175, -58),
                                     (172, -45, 190, -55)):
                d.line(((ox + x1) * s, (oy + y1) * s, (ox + x2) * s, (oy + y2) * s), fill=c,
                       width=6 * s)  # bois
            for (x1, x2) in ((15, -15), (35, 10), (95, 125), (115, 150)):
                d.line(((ox + x1) * s, (oy + 70) * s, (ox + x2) * s, (oy + 120) * s), fill=c,
                       width=9 * s)  # pattes en course

        reindeer(470, 50)
        reindeer(270, 70)
        # rênes
        d.line((620 * s, 70 * s, 200 * s, 150 * s), fill=c, width=3 * s)
        # traîneau
        d.polygon([(30 * s, 110 * s), (210 * s, 110 * s), (240 * s, 150 * s), (200 * s, 205 * s),
                   (40 * s, 205 * s)], fill=c)
        d.arc((0, 170 * s, 280 * s, 240 * s), 10, 170, fill=c, width=8 * s)
        d.line((20 * s, 220 * s, 250 * s, 220 * s), fill=c, width=8 * s)
        # le Père Noël en silhouette
        d.ellipse((90 * s, 40 * s, 150 * s, 100 * s), fill=c)
        d.polygon([(85 * s, 60 * s), (155 * s, 60 * s), (110 * s, 0)], fill=c)
        d.ellipse((60 * s, 80 * s, 180 * s, 150 * s), fill=c)
        # sac de cadeaux
        d.ellipse((10 * s, 50 * s, 90 * s, 130 * s), fill=c)

    return supersampled((700, 250), draw)


# ---------------------------------------------------------------- logo
def build_logo(target_w=840):
    f0 = font(F_BLACK, 200)
    tw = f0.getlength(STORE_NAME)
    size = int(200 * (target_w - 120) / tw)
    f = font(F_BLACK, size)
    l, t_, r, b = f.getbbox(STORE_NAME, stroke_width=8)
    pw, ph = (r - l) + 120, (b - t_) + 90
    pad = 40
    img = Image.new("RGBA", (pw + 2 * pad, ph + 2 * pad), (0, 0, 0, 0))

    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((pad + 8, pad + 14, pad + pw + 8, pad + ph + 14),
                                         radius=44, fill=(0, 0, 0, 140))
    img = Image.alpha_composite(img, sh.filter(ImageFilter.GaussianBlur(12)))
    # cadre extérieur rayé façon zèbre
    frame_mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(frame_mask).rounded_rectangle((pad, pad, pad + pw, pad + ph), radius=44, fill=255)
    yy, xx = np.mgrid[0:img.height, 0:img.width].astype(np.float32)
    stripes = np.sin((xx * 0.9 + yy * 0.4) / 9.0 + 1.8 * np.sin(yy / 30.0 + xx / 90.0)) > 0
    zebra = np.zeros((img.height, img.width, 4), np.uint8)
    zebra[..., :3] = np.where(stripes[..., None], 255, 20)
    zebra[..., 3] = 255
    img.paste(Image.fromarray(zebra, "RGBA"), (0, 0), frame_mask)
    d = ImageDraw.Draw(img)
    b_ = 18
    d.rounded_rectangle((pad + b_, pad + b_, pad + pw - b_, pad + ph - b_), radius=32, fill=RED,
                        outline=WHITE, width=5)
    tx, ty = pad + 60 - l, pad + 45 - t_
    d.text((tx + 4, ty + 6), STORE_NAME, font=f, fill=DARK_RED, stroke_width=8, stroke_fill=DARK_RED)
    d.text((tx, ty), STORE_NAME, font=f, fill=WHITE, stroke_width=8, stroke_fill=INK)

    sub = font(F_BOLD, 34)
    label = "SUPERMARCHÉ"
    sw = d.textlength(label, font=sub)
    d.rounded_rectangle((img.width / 2 - sw / 2 - 22, pad - 26, img.width / 2 + sw / 2 + 22, pad + 26),
                        radius=26, fill=GOLD)
    d.text((img.width / 2 - sw / 2, pad - 21), label, font=sub, fill=INK)
    return img


# ---------------------------------------------------------------- Père Noël
SANTA_SIZE = (800, 1000)
SANTA_PIVOT = (590, 545)


def build_santa():
    skin = (249, 208, 176)
    black = (25, 25, 30)

    def base(img, s):
        def S(*v):
            return tuple(int(x * s) for x in v)

        # corps (robe) avec ceinture et fourrure, découpés par la silhouette
        body = Image.new("RGBA", img.size, (0, 0, 0, 0))
        bd = ImageDraw.Draw(body)
        bd.ellipse(S(160, 430, 640, 1090), fill=RED)
        bd.rectangle(S(372, 470, 428, 1000), fill=WHITE)
        bd.rectangle(S(150, 770, 650, 845), fill=black)
        bd.rounded_rectangle(S(350, 760, 450, 855), radius=10 * s, outline=GOLD, width=14 * s)
        mask = Image.new("L", img.size, 0)
        ImageDraw.Draw(mask).ellipse(S(160, 430, 640, 1090), fill=255)
        body.putalpha(mask)
        img.alpha_composite(body)

        d = ImageDraw.Draw(img)
        # bras gauche le long du corps
        d.ellipse(S(105, 480, 255, 830), fill=RED)
        d.ellipse(S(105, 765, 255, 835), fill=WHITE)
        d.ellipse(S(120, 800, 240, 905), fill=black)
        # visage
        d.ellipse(S(260, 170, 540, 450), fill=skin)
        # barbe
        d.ellipse(S(215, 300, 585, 640), fill=WHITE)
        for i in range(9):
            ang = math.pi * (0.1 + 0.8 * i / 8)
            cx = 400 - 175 * math.cos(ang)
            cy = 480 + 150 * math.sin(ang)
            d.ellipse(S(cx - 48, cy - 48, cx + 48, cy + 48), fill=WHITE)
        d.ellipse(S(270, 300, 530, 380), fill=skin)  # bas du visage au-dessus de la barbe
        # bouche
        d.chord(S(365, 370, 435, 440), 0, 180, fill=(141, 8, 1))
        # moustache
        d.ellipse(S(292, 335, 404, 395), fill=WHITE)
        d.ellipse(S(396, 335, 508, 395), fill=WHITE)
        # nez, joues, yeux
        d.ellipse(S(372, 300, 428, 352), fill=(229, 115, 122))
        d.ellipse(S(285, 305, 340, 345), fill=(244, 151, 142))
        d.ellipse(S(460, 305, 515, 345), fill=(244, 151, 142))
        for ex in (338, 462):
            d.ellipse(S(ex - 16, 255, ex + 16, 297), fill=black)
            d.ellipse(S(ex - 6, 263, ex + 4, 275), fill=WHITE)
        d.ellipse(S(300, 228, 372, 254), fill=WHITE)
        d.ellipse(S(428, 228, 500, 254), fill=WHITE)
        # bonnet
        d.polygon([S(255, 180), S(390, 35), S(560, 25), S(700, 170), S(640, 185), S(545, 180)], fill=RED)
        d.ellipse(S(650, 135, 750, 235), fill=WHITE)
        d.rounded_rectangle(S(235, 150, 565, 230), radius=40 * s, fill=WHITE)

    def arm(img, s):
        def S(*v):
            return tuple(int(x * s) for x in v)

        d = ImageDraw.Draw(img)
        d.ellipse(S(545, 280, 665, 590), fill=RED)
        d.ellipse(S(538, 260, 672, 325), fill=WHITE)
        d.ellipse(S(548, 160, 668, 275), fill=black)
        d.ellipse(S(530, 205, 572, 255), fill=black)  # pouce

    return supersampled(SANTA_SIZE, base), supersampled(SANTA_SIZE, arm)


def santa_frame(t, santa_base, santa_arm):
    angle = 18 * math.sin(t * 7.5)
    img = santa_arm.rotate(angle, resample=Image.BICUBIC, center=SANTA_PIVOT)
    img.alpha_composite(santa_base)
    return img


def build_polaroid_card():
    w, h = 860, 1100
    pad = 30
    img = Image.new("RGBA", (w + 2 * pad, h + 2 * pad), (0, 0, 0, 0))
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rectangle((pad + 10, pad + 16, pad + w + 10, pad + h + 16), fill=(0, 0, 0, 150))
    img = Image.alpha_composite(img, sh.filter(ImageFilter.GaussianBlur(14)))
    d = ImageDraw.Draw(img)
    d.rectangle((pad, pad, pad + w, pad + h), fill=(252, 250, 244))
    # zone photo : fond bleu clair dégradé
    px0, py0, px1, py1 = pad + 40, pad + 40, pad + w - 40, pad + 920
    for i in range(py1 - py0):
        g = i / (py1 - py0)
        col = (int(170 + 50 * g), int(205 + 30 * g), int(245 - 10 * g))
        d.line((px0, py0 + i, px1, py0 + i), fill=col)
    f = font(F_BOLD, 46)
    cap = "Souvenir avec le Père Noël"
    tw = d.textlength(cap, font=f)
    d.text((pad + w / 2 - tw / 2, py1 + 55), cap, font=f, fill=(60, 60, 70))
    return img, (px0, py0, px1, py1)


# ---------------------------------------------------------------- calendrier
def build_calendar():
    cw, chh = 700, 700
    pad = 60
    img = Image.new("RGBA", (cw + 2 * pad, chh + 2 * pad), (0, 0, 0, 0))
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((pad + 8, pad + 16, pad + cw + 8, pad + chh + 16), radius=50,
                                         fill=(0, 0, 0, 150))
    img = Image.alpha_composite(img, sh.filter(ImageFilter.GaussianBlur(14)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((pad, pad, pad + cw, pad + chh), radius=50, fill=RED)
    d.rounded_rectangle((pad, pad + 170, pad + cw, pad + chh), radius=50, fill=WHITE)
    d.rectangle((pad, pad + 170, pad + cw, pad + 230), fill=WHITE)
    for rx in (pad + 170, pad + cw - 170):
        d.rounded_rectangle((rx - 18, pad - 45, rx + 18, pad + 45), radius=18, fill=(70, 70, 80))

    def center_text(txt, f, cy, fill):
        l, t_, r, b = f.getbbox(txt)
        d.text((img.width / 2 - (r + l) / 2, cy - (b + t_) / 2), txt, font=f, fill=fill)

    center_text("MERCREDI", font(F_BLACK, 86), pad + 90, WHITE)
    center_text("23", font(F_BLACK, 330), pad + 410, INK)
    center_text("DÉCEMBRE", font(F_BLACK, 84), pad + 625, RED)
    return img


def build_pill(text, size=110):
    f = font(F_BLACK, size)
    l, t_, r, b = f.getbbox(text)
    pw, ph = r - l + 120, b - t_ + 70
    pad = 30
    img = Image.new("RGBA", (pw + 2 * pad, ph + 2 * pad), (0, 0, 0, 0))
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((pad + 6, pad + 12, pad + pw + 6, pad + ph + 12), radius=ph // 2,
                                         fill=(0, 0, 0, 140))
    img = Image.alpha_composite(img, sh.filter(ImageFilter.GaussianBlur(10)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((pad, pad, pad + pw, pad + ph), radius=ph // 2, fill=GOLD, outline=WHITE, width=6)
    d.text((pad + 60 - l, pad + 35 - t_), text, font=f, fill=INK)
    return img


# ---------------------------------------------------------------- badge
def build_starburst(r_out=310, r_in=262, n=22):
    def draw(img, s):
        d = ImageDraw.Draw(img)
        c = img.width / 2
        pts = []
        for i in range(2 * n):
            r = (r_out if i % 2 == 0 else r_in) * s
            a = math.pi * i / n
            pts.append((c + r * math.cos(a), c + r * math.sin(a)))
        d.polygon(pts, fill=GOLD)
        ri = (r_in - 22) * s
        d.ellipse((c - ri, c - ri, c + ri, c + ri), outline=WHITE, width=6 * s)
    size = 2 * r_out + 20
    return supersampled((size, size), draw)


# ---------------------------------------------------------------- scènes
def render_frame(t, A):
    frame = A["bg"].copy()
    draw_sky_fx(frame, t)

    # Scène 1 — traîneau + « Ho ! Ho ! Ho ! »  (0 – 3 s)
    if t < 3.6:
        p = t / 3.4
        sx = -420 + p * 1900
        sy = 430 - 90 * math.sin(math.pi * clamp(p)) + 12 * math.sin(t * 9)
        d = ImageDraw.Draw(frame, "RGBA")
        for k in range(1, 30):
            tk = t - k * 0.035
            pk = tk / 3.4
            x = -420 + pk * 1900 - 330 + random.Random(k).uniform(-20, 20)
            y = 430 - 90 * math.sin(math.pi * clamp(pk)) + 12 * math.sin(tk * 9) + 90 + \
                random.Random(k * 7).uniform(-25, 25)
            r = 7 * (1 - k / 30) + 2
            a = int(230 * (1 - k / 30))
            d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 230, 150, a))
        paste_layer(frame, A["sleigh"], sx, sy, 1.0, 1.0, angle=-6)

        fo = fade_out(t, 2.7, 0.4)
        for i, t0 in enumerate((0.4, 0.85, 1.3)):
            sc, al = pop(t, t0, 0.5)
            bounce = 18 * math.sin((t - t0) * 6) * math.exp(-(t - t0) * 1.5) if t > t0 else 0
            paste_layer(frame, A["ho"], (330, 560, 760)[i], 800 + i * 230 - bounce, sc, al * fo,
                        angle=(-8, 5, -4)[i])

    # Scène 2 — Grande nouvelle + logo  (3 – 7 s)
    if 3.0 <= t < 7.1:
        fo = fade_out(t, 6.6, 0.4)
        sc, al = pop(t, 3.1)
        paste_layer(frame, A["news"], W / 2, 620, sc, al * fo, angle=-4)
        sc, al = pop(t, 3.6)
        paste_layer(frame, A["arrive1"], W / 2, 830, sc, al * fo)
        sc, al = pop(t, 3.9)
        paste_layer(frame, A["arrive2"], W / 2, 930, sc, al * fo)
        sc, al = pop(t, 4.3, 0.7)
        wob = 1 + 0.03 * math.sin((t - 4.3) * 5) if t > 5 else 1
        paste_layer(frame, A["logo"], W / 2, 1200, sc * wob, al * fo)

    # Scène 3 — Père Noël + photo  (7 – 12 s)
    if 7.0 <= t < 12.1:
        fo = fade_out(t, 11.6, 0.4)
        sc, al = pop(t, 7.1)
        paste_layer(frame, A["photo1"], W / 2, 330, sc, al * fo)
        sc, al = pop(t, 7.4)
        paste_layer(frame, A["photo2"], W / 2, 440, sc, al * fo)

        santa = santa_frame(t, A["santa_base"], A["santa_arm"])
        flash_t = 9.3
        bob = 10 * math.sin(t * 3)
        if t < flash_t:
            rise = ease_out_cubic((t - 7.2) / 0.8)
            y = 1120 + (1 - rise) * 900 + bob
            paste_layer(frame, santa, W / 2, y, 0.8, fo)
        else:
            card, (px0, py0, px1, py1) = A["polaroid"]
            card = card.copy()
            photo = Image.new("RGBA", (px1 - px0, py1 - py0), (0, 0, 0, 0))
            sp = santa.resize((int(santa.width * 0.92), int(santa.height * 0.92)), Image.BILINEAR)
            photo.alpha_composite(sp, (int(photo.width / 2 - sp.width / 2), int(photo.height - sp.height + 40 + bob)))
            card.alpha_composite(photo, (px0, py0))
            snap = 1.15 - 0.15 * ease_out_back((t - flash_t) / 0.5)
            paste_layer(frame, card, W / 2, 1090, 0.86 * snap, fo, angle=-4)
            sc, al = pop(t, flash_t + 0.3, 0.4)
            paste_layer(frame, A["clic"], 860, 650, sc, al * fo, angle=14)

    # Scène 4 — date  (12 – 16 s)
    if 12.0 <= t < 16.1:
        fo = fade_out(t, 15.6, 0.4)
        sc, al = pop(t, 12.05)
        paste_layer(frame, A["rdv"], W / 2, 400, sc, al * fo)
        if t >= 12.3:
            sy_ = ease_out_back((t - 12.3) / 0.6)
            paste_layer(frame, A["calendar"], W / 2, 880, (1.0, max(0.02, sy_)), clamp((t - 12.3) / 0.15) * fo)
        if t >= 13.1:
            x = -500 + (W / 2 + 500) * ease_out_back((t - 13.1) / 0.6)
            pulse = 1 + 0.03 * math.sin((t - 13.1) * 6)
            paste_layer(frame, A["hours"], x, 1350, pulse, fo)

    # Scène 5 — photo offerte + fin  (16 – 20 s)
    if t >= 16.0:
        sc, al = pop(t, 16.1, 0.6)
        paste_layer(frame, A["star"], W / 2, 540, sc, al, angle=-(t - 16) * 25)
        pulse = 1 + 0.04 * math.sin((t - 16) * 6)
        paste_layer(frame, A["offerte1"], W / 2, 485, sc * pulse, al, angle=-6)
        paste_layer(frame, A["offerte2"], W / 2, 605, sc * pulse, al, angle=-6)
        sc, al = pop(t, 16.9, 0.6)
        paste_layer(frame, A["logo"], W / 2, 990, sc * 0.78, al)
        sc, al = pop(t, 17.4)
        paste_layer(frame, A["attend1"], W / 2, 1170, sc, al)
        sc, al = pop(t, 17.7)
        paste_layer(frame, A["attend2"], W / 2, 1275, sc, al, angle=-3)
        sc, al = pop(t, 18.1)
        paste_layer(frame, A["info"], W / 2, 1400, sc, al)

    draw_snow(frame, t)

    # flash de l'appareil photo
    if 9.3 <= t < 9.8:
        frame = Image.blend(frame, A["white"], 1 - (t - 9.3) / 0.5)
    # fondu au noir final
    if t > 19.4:
        frame = Image.blend(frame, A["black"], clamp((t - 19.4) / 0.6))
    return frame


def build_assets():
    A = {"bg": build_background(), "sleigh": build_sleigh(), "logo": build_logo()}
    A["santa_base"], A["santa_arm"] = build_santa()
    A["polaroid"] = build_polaroid_card()
    A["calendar"] = build_calendar()
    A["hours"] = build_pill("14h – 18h")
    A["star"] = build_starburst()
    A["white"] = Image.new("RGB", (W, H), WHITE)
    A["black"] = Image.new("RGB", (W, H), (0, 0, 0))
    A["ho"] = text_layer("Ho !", 210, WHITE, F_BLACK, 10, RED)
    A["news"] = text_layer("Grande nouvelle !", 110, GOLD, F_BLACK, 6, DARK_RED)
    A["arrive1"] = text_layer("Le Père Noël", 100, WHITE, F_BLACK)
    A["arrive2"] = text_layer("arrive chez", 80, WHITE, F_XBOLD)
    A["photo1"] = text_layer("Viens faire ta photo", 90, WHITE, F_BLACK, 5, INK)
    A["photo2"] = text_layer("avec le Père Noël !", 90, GOLD, F_BLACK, 5, DARK_RED)
    A["clic"] = text_layer("Clic !", 100, WHITE, F_BLACK, 7, RED)
    A["rdv"] = text_layer("Rendez-vous", 110, GOLD, F_BLACK, 6, DARK_RED)
    A["offerte1"] = text_layer("PHOTO", 130, RED, F_BLACK, shadow=False)
    A["offerte2"] = text_layer("OFFERTE !", 105, RED, F_BLACK, shadow=False)
    A["attend1"] = text_layer("On vous attend,", 90, WHITE, F_BLACK)
    A["attend2"] = text_layer("les minots !", 110, GOLD, F_BLACK, 6, DARK_RED)
    A["info"] = text_layer("Mercredi 23 déc. · 14h – 18h", 62, WHITE, F_BOLD, 4, INK)
    return A


# ---------------------------------------------------------------- audio
SR = 44100
NOTE = {"C3": 130.81, "D3": 146.83, "E3": 164.81, "F3": 174.61, "G3": 196.00, "A3": 220.00,
        "B2": 123.47, "C5": 523.25, "D5": 587.33, "E5": 659.25, "F5": 698.46, "G5": 783.99}


def synth_audio(path):
    n = int(SR * DURATION)
    mix = np.zeros(n, np.float32)
    beat = 0.4          # 150 bpm
    start = 0.35

    def add(sig, t0, gain=1.0):
        i0 = int(t0 * SR)
        if i0 >= n:
            return
        sig = sig[: n - i0]
        mix[i0:i0 + len(sig)] += gain * sig

    def tone(freq, dur, decay=3.0, harm=(1, 0.45, 0.2, 0.08)):
        tt = np.arange(int((dur + 0.6) * SR)) / SR
        s = sum(a * np.sin(2 * np.pi * freq * (k + 1) * tt) for k, a in enumerate(harm))
        env = np.minimum(1, tt / 0.006) * np.exp(-tt * decay)
        env *= np.clip(1 - (tt - dur) / 0.25, 0, 1)
        return (s * env).astype(np.float32)

    # Jingle Bells (domaine public) : mesures 1-8 puis 13-16
    q, h, wh, dq, e = 1, 2, 4, 1.5, 0.5
    melody = [
        ("E5", q), ("E5", q), ("E5", h), ("E5", q), ("E5", q), ("E5", h),
        ("E5", q), ("G5", q), ("C5", dq), ("D5", e), ("E5", wh),
        ("F5", q), ("F5", q), ("F5", dq), ("F5", e), ("F5", q), ("E5", q), ("E5", q), ("E5", e), ("E5", e),
        ("E5", q), ("D5", q), ("D5", q), ("E5", q), ("D5", h), ("G5", h),
        ("F5", q), ("F5", q), ("F5", dq), ("F5", e), ("F5", q), ("E5", q), ("E5", q), ("E5", e), ("E5", e),
        ("G5", q), ("G5", q), ("F5", q), ("D5", q), ("C5", wh),
    ]
    tcur = start
    for name, dur in melody:
        add(tone(NOTE[name], dur * beat * 0.95, decay=2.2), tcur, 0.33)
        add(tone(NOTE[name] * 2, dur * beat * 0.6, decay=6, harm=(1, 0.3)), tcur, 0.07)  # brillance
        tcur += dur * beat
    end_melody = tcur

    # basse : une note par demi-mesure (racine / quinte)
    chords = ["C", "C", "C", "C", "F", "C", "G", "G", "F", "C", "G", "C"]
    roots = {"C": ("C3", "G3"), "F": ("F3", "C3"), "G": ("G3", "D3")}
    for bar, ch in enumerate(chords):
        t_bar = start + bar * 4 * beat
        for k in range(2):
            add(tone(NOTE[roots[ch][k]], 2 * beat * 0.9, decay=2.5, harm=(1, 0.5, 0.25)), t_bar + k * 2 * beat, 0.22)

    # grelots : bruit filtré aigu sur chaque croche
    rs = np.random.RandomState(5)

    def jingle(length=0.12, decay=35.0):
        m = int(length * SR)
        noise = rs.randn(m).astype(np.float32)
        hp = np.diff(np.diff(noise, prepend=0), prepend=0)
        tt = np.arange(m) / SR
        ring = sum(np.sin(2 * np.pi * f * tt) for f in (5200, 6900, 8300)) * 0.25
        return ((hp * 0.35 + ring) * np.exp(-tt * decay)).astype(np.float32)

    tb = start
    i = 0
    while tb < end_melody:
        add(jingle(), tb, 0.12 if i % 2 == 0 else 0.06)
        tb += beat / 2
        i += 1

    # intro : cascade de clochettes
    for k in range(8):
        add(tone(1567.98 * (1 + k * 0.06), 0.3, decay=7, harm=(1, 0.3)), 0.02 + k * 0.04, 0.05)

    # « clic » + ding au flash (9,3 s)
    click = rs.randn(int(0.04 * SR)).astype(np.float32) * np.exp(-np.arange(int(0.04 * SR)) / SR * 90)
    add(click, 9.28, 0.5)
    add(tone(2093.0, 0.6, decay=4, harm=(1, 0.2)), 9.3, 0.18)
    add(tone(2637.0, 0.6, decay=4, harm=(1, 0.2)), 9.38, 0.14)

    # étincelle finale sur « PHOTO OFFERTE »
    for k, f in enumerate((1046.5, 1318.5, 1568.0, 2093.0)):
        add(tone(f, 0.5, decay=4, harm=(1, 0.25)), 16.1 + k * 0.07, 0.1)

    peak = np.max(np.abs(mix)) or 1
    mix = mix / peak * 0.88
    tt = np.arange(n) / SR
    mix *= np.clip((DURATION - tt) / 0.8, 0, 1)
    mix *= np.clip(tt / 0.03, 0, 1)

    pcm = (mix * 32767).astype(np.int16)
    stereo = np.stack([pcm, pcm], axis=1)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(stereo.tobytes())


# ---------------------------------------------------------------- main
def main():
    A = build_assets()
    if "--stills" in sys.argv:
        times = [float(x) for x in sys.argv[sys.argv.index("--stills") + 1:]]
        outdir = os.environ.get("STILLS_DIR", HERE)
        for t in times:
            p = os.path.join(outdir, f"still_{t:05.2f}.png")
            render_frame(t, A).save(p)
            print(p)
        return

    synth_audio(OUT_WAV)
    cmd = ["ffmpeg", "-y", "-loglevel", "error",
           "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
           "-i", OUT_WAV,
           "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", OUT_MP4]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(NFRAMES):
        proc.stdin.write(render_frame(i / FPS, A).tobytes())
        if i % 60 == 0:
            print(f"image {i}/{NFRAMES}", flush=True)
    proc.stdin.close()
    proc.wait()
    os.remove(OUT_WAV)
    print("OK ->", OUT_MP4)


if __name__ == "__main__":
    main()
