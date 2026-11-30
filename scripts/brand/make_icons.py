"""Ledgerly logo: voice-wave bars that rise like a ledger chart, on an ocean tile."""
import sys
from PIL import Image, ImageDraw

SS = 4  # supersampling
TOP, BOTTOM = (0x2D, 0x6F, 0xB8), (0x2F, 0xAF, 0xC0)   # ocean600 -> aqua500 (diagonal)
DEEP = (0x0E, 0x2A, 0x44)

# Bars: (center x, height) as fractions of the mark box; centered vertically
BARS = [(0.20, 0.30), (0.40, 0.58), (0.60, 0.86), (0.80, 0.46)]
BAR_W = 0.13

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def gradient(size, c1, c2):
    img = Image.new('RGB', (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            px[x, y] = lerp(c1, c2, (x + y) / (2 * (size - 1)))
    return img

def bars(draw, box, color, scale=1.0):
    x0, y0, w = box
    cy = y0 + w / 2
    bw = BAR_W * w
    for cx, h in BARS:
        hh = h * w * scale
        X = x0 + cx * w
        draw.rounded_rectangle([X - bw / 2, cy - hh / 2, X + bw / 2, cy + hh / 2], radius=bw / 2, fill=color)

def tile(size, mark=0.56, rounded=0.0, transparent_bg=False):
    S = size * SS
    g = gradient(S // 8, TOP, BOTTOM).resize((S, S), Image.BICUBIC)
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    if rounded:
        mask = Image.new('L', (S, S), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=rounded * S, fill=255)
        img.paste(g, (0, 0), mask)
    else:
        img.paste(g, (0, 0))
    d = ImageDraw.Draw(img)
    w = mark * S
    bars(d, ((S - w) / 2, (S - w) / 2, w), (255, 255, 255, 255))
    return img.resize((size, size), Image.LANCZOS)

def mark_only(size, mark, color=(255, 255, 255, 255)):
    S = size * SS
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    w = mark * S
    bars(ImageDraw.Draw(img), ((S - w) / 2, (S - w) / 2, w), color)
    return img.resize((size, size), Image.LANCZOS)

def bg(size):
    return gradient(size // 8, TOP, BOTTOM).resize((size, size), Image.BICUBIC)

def draw_mic(dr, S, scale):
    """White mic (lucide-style) centred in an S×S canvas; scale = fraction of S per 24 units."""
    u = S / 24 * scale
    ox, oy = S / 2 - 12 * u, S / 2 - 12 * u
    lw = int(2.2 * u)
    dr.rounded_rectangle([ox + 9 * u, oy + 2 * u, ox + 15 * u, oy + 15 * u], radius=3 * u, fill='white')
    dr.arc([ox + 5 * u, oy + 5 * u, ox + 19 * u, oy + 19 * u], 0, 180, fill='white', width=lw)
    for x in (5, 19):
        dr.line([ox + x * u, oy + 10 * u, ox + x * u, oy + 12 * u], fill='white', width=lw)
        dr.ellipse([ox + x * u - lw / 2, oy + 10 * u - lw / 2, ox + x * u + lw / 2, oy + 10 * u + lw / 2], fill='white')
    dr.line([ox + 12 * u, oy + 19 * u, ox + 12 * u, oy + 22 * u], fill='white', width=lw)
    dr.ellipse([ox + 12 * u - lw / 2, oy + 22 * u - lw / 2, ox + 12 * u + lw / 2, oy + 22 * u + lw / 2], fill='white')

def shortcut_adaptive(size=432):
    """Pinned "Jarvis" shortcut: full-bleed adaptive-icon bitmap (launcher masks it), mic in the safe zone."""
    S = size * SS
    img = gradient(S // 8, TOP, BOTTOM).resize((S, S), Image.BICUBIC).convert('RGBA')
    draw_mic(ImageDraw.Draw(img), S, 0.4)
    return img.resize((size, size), Image.LANCZOS)

def mic_circle(size, d=0.92):
    """Widget: a gradient circle with a white mic, transparent around it."""
    S = size * SS
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    g = gradient(S // 8, TOP, BOTTOM).resize((S, S), Image.BICUBIC)
    mask = Image.new('L', (S, S), 0)
    r = d * S / 2
    ImageDraw.Draw(mask).ellipse([S / 2 - r, S / 2 - r, S / 2 + r, S / 2 + r], fill=255)
    img.paste(g, (0, 0), mask)
    draw_mic(ImageDraw.Draw(img), S, 0.5)
    return img.resize((size, size), Image.LANCZOS)

if __name__ == '__main__':
    out = sys.argv[1]
    if out == 'preview':
        p = sys.argv[2]
        canvas = Image.new('RGBA', (1100, 400), (0x0B, 0x0F, 0x19, 255))
        canvas.alpha_composite(tile(300, rounded=0.225), (40, 50))
        light = Image.new('RGBA', (320, 320), (0xF8, 0xFA, 0xFC, 255)); light.alpha_composite(tile(220, rounded=0.225), (50, 50))
        canvas.alpha_composite(light, (380, 40))
        canvas.alpha_composite(mic_circle(220), (760, 90))
        canvas.save(p)
    else:
        import os
        A = out
        tile(1024).convert('RGB').save(os.path.join(A, 'icon.png'))                       # iOS masks corners itself
        mark_only(1024, 0.40).save(os.path.join(A, 'adaptive-icon.png'))                  # Android foreground (safe zone)
        bg(1024).save(os.path.join(A, 'adaptive-icon-background.png'))
        tile(512, mark=0.56, rounded=0.225).save(os.path.join(A, 'splash-icon.png'))
        tile(48, mark=0.62, rounded=0.225).save(os.path.join(A, 'favicon.png'))
        mark_only(96, 0.70).save(os.path.join(A, 'notification-icon.png'))               # Android: white silhouette
        mic_circle(220).save(os.path.join(A, 'widget-preview.png'))
        shortcut_adaptive(432).save(os.path.join(A, 'shortcut-jarvis.png'))
