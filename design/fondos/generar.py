import math
import os
import random

from PIL import Image, ImageDraw, ImageFont

S = 2
W, H = 1920 * S, 1080 * S
OUT = os.path.dirname(os.path.abspath(__file__))

BG = (26, 27, 38)
GRID = (36, 40, 58)
STRUCT = (59, 66, 97)
STRUCT2 = (65, 72, 104)
DIM = (86, 95, 137)
FG = (192, 202, 245)
BLUE = (122, 162, 247)
CYAN = (125, 207, 255)
MAGENTA = (187, 154, 247)

FONT_DIR = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Microsoft", "Windows", "Fonts")

def font(size, weight="Light"):
    return ImageFont.truetype(os.path.join(FONT_DIR, f"JetBrainsMono-{weight}.ttf"), size * S)

def canvas():
    img = Image.new("RGB", (W, H), BG)
    return img, ImageDraw.Draw(img)

def save(img, name):
    img.resize((W // S, H // S), Image.LANCZOS).save(os.path.join(OUT, name), optimize=True)

def label(d, x, y, text, size=11, fill=DIM, anchor="la", weight="Light", spacing=0):
    f = font(size, weight)
    if spacing:
        total = sum(f.getlength(ch) for ch in text) + spacing * S * (len(text) - 1)
        cx = x * S - (total if anchor[0] == "r" else 0)
        base_anchor = "l" + anchor[1]
        for ch in text:
            d.text((cx, y * S), ch, font=f, fill=fill, anchor=base_anchor)
            cx += f.getlength(ch) + spacing * S
    else:
        d.text((x * S, y * S), text, font=f, fill=fill, anchor=anchor)

def ticks(d):
    step = 40
    for x in range(40, 1920 - 39, step):
        major = (x - 40) % 200 == 0
        L = 10 if major else 5
        for y0, sgn in ((24, 1), (1056, -1)):
            d.line([(x * S, y0 * S), (x * S, (y0 + sgn * L) * S)], fill=STRUCT if major else GRID, width=S)
    for y in range(40, 1080 - 39, step):
        major = (y - 40) % 200 == 0
        L = 10 if major else 5
        for x0, sgn in ((24, 1), (1896, -1)):
            d.line([(x0 * S, y * S), ((x0 + sgn * L) * S, y * S)], fill=STRUCT if major else GRID, width=S)

def dot(d, x, y, r, fill=None, outline=None, width=1):
    d.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=fill, outline=outline, width=width * S)

def halo(img, x, y, r, color, strength=0.22):
    layer = Image.new("RGB", (W, H), (0, 0, 0))
    ld = ImageDraw.Draw(layer)
    steps = 14
    for i in range(steps, 0, -1):
        k = i / steps
        a = strength * (1 - k) ** 1.6
        c = tuple(int(BG[j] + (color[j] - BG[j]) * a) for j in range(3))
        rr = r * k
        ld.ellipse([(x - rr) * S, (y - rr) * S, (x + rr) * S, (y + rr) * S], fill=tuple(c[j] - BG[j] for j in range(3)))
    from PIL import ImageChops
    return ImageChops.add(img, layer)

def constelacion():
    img, d = canvas()
    for gx in range(80, 1880, 32):
        for gy in range(64, 1032, 32):
            dx = (gx - 1500) / 900
            dy = (gy - 780) / 560
            dist = math.hypot(dx, dy)
            if dist < 1.0:
                c = tuple(int(BG[j] + (GRID[j] - BG[j]) * (1 - dist) * 1.6) for j in range(3))
                c = tuple(min(v, STRUCT[j]) for j, v in enumerate(c))
                dot(d, gx, gy, 1.1, fill=c)
    ticks(d)

    top = (1515, 610)
    ceo = (1515, 688)
    xs = [1295, 1405, 1515, 1625, 1735]
    dir_y = 778
    sub_counts = [4, 3, 4, 3, 4]
    sub_y0 = 858
    lit = {(0, 1), (2, 0), (2, 2), (4, 3), (1, 2)}

    def elbow(a, b, color, w=1):
        mid = (a[1] + b[1]) / 2
        pts = [a, (a[0], mid), (b[0], mid), b]
        d.line([(p[0] * S, p[1] * S) for p in pts], fill=color, width=w * S, joint="curve")

    elbow(top, ceo, STRUCT2)
    nodes_lit = []
    for i, x in enumerate(xs):
        elbow(ceo, (x, dir_y), STRUCT2)
        for k in range(sub_counts[i]):
            y = sub_y0 + k * 34
            prev = (x, dir_y) if k == 0 else (x, sub_y0 + (k - 1) * 34)
            d.line([(prev[0] * S, (prev[1] + 6) * S), (x * S, (y - 6) * S)], fill=STRUCT, width=S)
            if (i, k) in lit:
                nodes_lit.append((x, y, CYAN))
            else:
                dot(d, x, y, 3.2, outline=DIM, width=1)
        dot(d, x, dir_y, 4.2, fill=BLUE if i in (0, 2, 4) else None, outline=BLUE, width=1)
    for (x, y, c) in nodes_lit:
        img = halo(img, x, y, 26, c)
    d = ImageDraw.Draw(img)
    for (x, y, c) in nodes_lit:
        dot(d, x, y, 3.6, fill=c)
    img = halo(img, top[0], top[1], 34, MAGENTA, 0.26)
    d = ImageDraw.Draw(img)
    dot(d, top[0], top[1], 5.2, fill=MAGENTA)
    dot(d, top[0], top[1], 9.5, outline=MAGENTA, width=1)
    dot(d, ceo[0], ceo[1], 4.6, fill=FG)

    label(d, 1840, 1008, "FIG. 01", 11, DIM, "rs", spacing=2)
    label(d, 1840, 1024, "organización agéntica · 1 · 1 · 5 · 18", 10, STRUCT2, "rs")
    d.line([(1700 * S, 996 * S), (1840 * S, 996 * S)], fill=STRUCT, width=S)
    save(img, "fondo-constelacion.png")

def ventanas():
    img, d = canvas()
    rnd = random.Random(1726)
    ticks(d)
    base = 1032
    d.line([(64 * S, base * S), (1856 * S, base * S)], fill=STRUCT, width=S)
    x = 72
    lit_cells = []
    while x < 1840:
        cols = rnd.choice([3, 4, 5, 6, 7])
        rows = rnd.choice([4, 6, 8, 10, 12, 15, 18])
        if x < 400 or x > 1440:
            rows = int(rows * 1.25) + 2
        else:
            rows = max(3, rows // 2)
        cw, ch, gap = 6, 8, 4
        bw = cols * (cw + gap) + gap
        if x + bw > 1848:
            break
        bh = rows * (ch + gap) + gap
        y0 = base - bh
        d.rectangle([x * S, y0 * S, (x + bw) * S, base * S], outline=STRUCT, width=S)
        for r in range(rows):
            for c in range(cols):
                cx = x + gap + c * (cw + gap)
                cy = y0 + gap + r * (ch + gap)
                p = rnd.random()
                if p < 0.045:
                    lit_cells.append((cx, cy, cw, ch, rnd.choice([BLUE, CYAN, CYAN, MAGENTA])))
                else:
                    d.rectangle([cx * S, cy * S, (cx + cw) * S, (cy + ch) * S], fill=GRID)
        x += bw + rnd.choice([10, 14, 18, 24])
    for (cx, cy, cw, ch, col) in lit_cells:
        img = halo(img, cx + cw / 2, cy + ch / 2, 18, col, 0.18)
    d = ImageDraw.Draw(img)
    for (cx, cy, cw, ch, col) in lit_cells:
        d.rectangle([cx * S, cy * S, (cx + cw) * S, (cy + ch) * S], fill=col)
    save(img, "fondo-ventanas.png")

def corrientes():
    img, d = canvas()
    ticks(d)

    def contour(cx, cy, r, a0, a1, phase, amp, color, w=1):
        pts = []
        n = 420
        for i in range(n + 1):
            t = a0 + (a1 - a0) * i / n
            rr = r + amp * (math.sin(3 * t + phase) * 0.6 + math.sin(7 * t + phase * 1.7) * 0.25 + math.sin(13 * t + phase * 0.6) * 0.15)
            pts.append(((cx + rr * math.cos(t)) * S, (cy + rr * math.sin(t)) * S))
        d.line(pts, fill=color, width=w * S, joint="curve")

    for k in range(1, 23):
        r = 40 + k * 26
        col = BLUE if k % 6 == 0 else (STRUCT2 if k % 2 == 0 else STRUCT)
        contour(-40, 1120, r, -math.pi / 2 - 0.05, 0.05, k * 0.45, 4 + k * 0.9, col)
    for k in range(1, 19):
        r = 40 + k * 26
        col = MAGENTA if k % 6 == 0 else (STRUCT2 if k % 2 == 0 else STRUCT)
        contour(1960, -40, r, math.pi / 2 - 0.05, math.pi + 0.05, k * 0.6 + 2, 4 + k * 0.8, col)
    for (x, y, c) in ((430, 905, CYAN), (1590, 210, CYAN)):
        img = halo(img, x, y, 30, c, 0.24)
        d = ImageDraw.Draw(img)
        dot(d, x, y, 3.8, fill=c)
        dot(d, x, y, 8.5, outline=c, width=1)
    label(d, 1840, 1024, "curvas de traspaso · eq. 26 px", 10, STRUCT2, "rs")
    label(d, 80, 72, "FIG. 03", 11, DIM, "la", spacing=2)
    save(img, "fondo-corrientes.png")

if __name__ == "__main__":
    constelacion()
    ventanas()
    corrientes()
    print("listo")
