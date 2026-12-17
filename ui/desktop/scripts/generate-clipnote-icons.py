#!/usr/bin/env python3
"""Draws ClipNote's source icons (Clip-style slanted tile with the word 'clip', and its menu-bar glyph) with the standard library only.

  generate-clipnote-icons.py <out-dir>

Writes app-icon-1024.png and tray-glyph-176.png, the inputs of make-macos-icons.sh.
Colours come from src/theme/theme-tokens.ts (background-inverse and text-inverse).
"""
import math
import struct
import sys
import zlib
from pathlib import Path

ORANGE = (0xDF, 0x35, 0x02)
WHITE = (0xFF, 0xFF, 0xFF)
SAMPLES = 3
SHEAR = 0.3  # the shape rises 0.3px per px to the right, like the Clip logo
CX = CY = 512


def rounded_rect(x, y, x0, y0, x1, y1, r):
    if not (x0 <= x <= x1 and y0 <= y <= y1):
        return False
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def seg_dist(x, y, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(x - ax - t * dx, y - ay - t * dy)


def arc_dist(x, y, cx, cy, r, gap):
    """Distance to a circle of radius r missing the arc of +-gap radians on its right."""
    ang = math.atan2(y - cy, x - cx)
    if abs(ang) > gap:
        return abs(math.hypot(x - cx, y - cy) - r)
    ends = [(cx + r * math.cos(a), cy + r * math.sin(a)) for a in (gap, -gap)]
    return min(math.hypot(x - ex, y - ey) for ex, ey in ends)


def wordmark(x, y, hw):
    """True when (x, y), in 1024 units, is on the strokes of the word 'clip'."""
    if not (225 <= x <= 770 and 330 <= y <= 720):
        return False
    return (
        arc_dist(x, y, 320, 505, 75, 0.75) <= hw
        or seg_dist(x, y, 440, 350, 440, 580) <= hw
        or seg_dist(x, y, 510, 440, 510, 580) <= hw
        or math.hypot(x - 510, y - 372) <= hw * 1.15
        or seg_dist(x, y, 580, 440, 580, 700) <= hw
        or abs(math.hypot(x - 655, y - 505) - 75) <= hw
    )


def parallelogram(x, y):
    return rounded_rect(x, y + SHEAR * (x - CX), CX - 410, CY - 275, CX + 410, CY + 275, 150)


def app_pixel(x, y, s):
    x, y = x / s, y / s
    if not parallelogram(x, y):
        return None
    return WHITE if wordmark(x, y, 20) else ORANGE


def tray_pixel(x, y, s):
    x, y = x / s, y / s
    if not parallelogram(x, y) or wordmark(x, y, 34):
        return None
    return (0, 0, 0)


def render(size, pixel):
    s = size / 1024
    rows = bytearray()
    step = 1 / SAMPLES
    for py in range(size):
        rows.append(0)
        for px in range(size):
            r = g = b = hits = 0
            for sy in range(SAMPLES):
                for sx in range(SAMPLES):
                    c = pixel(px + (sx + 0.5) * step, py + (sy + 0.5) * step, s)
                    if c:
                        r += c[0]
                        g += c[1]
                        b += c[2]
                        hits += 1
            if hits:
                rows += bytes((r // hits, g // hits, b // hits, 255 * hits // SAMPLES**2))
            else:
                rows += b"\0\0\0\0"
    return bytes(rows)


def write_png(path, size, data):
    def chunk(tag, body):
        return struct.pack(">I", len(body)) + tag + body + struct.pack(">I", zlib.crc32(tag + body))

    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    path.write_bytes(
        b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(data, 9)) + chunk(b"IEND", b"")
    )


def main():
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    write_png(out / "app-icon-1024.png", 1024, render(1024, app_pixel))
    write_png(out / "tray-glyph-176.png", 176, render(176, tray_pixel))


main()
