#!/usr/bin/env python3
"""生成托盘 / 应用图标，纯标准库，无第三方依赖。

图标是「月之少女」主题：深蓝紫月夜圆底 + 白色弯月 + 金色星芒 + 水珠。
运行：python3 scripts/make-icons.py
"""
import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets')
BASE = 64.0


def clamp(v, lo=0.0, hi=1.0):
    return max(lo, min(hi, v))


def smooth(edge0, edge1, x):
    t = clamp((x - edge0) / (edge1 - edge0))
    return t * t * (3 - 2 * t)


def blend(dst, color, alpha):
    a = clamp(alpha)
    return tuple(dst[i] * (1 - a) + color[i] * a for i in range(3)) + (clamp(dst[3] + a * 255, 0, 255),)


def ellipse(x, y, cx, cy, rx, ry, feather=1.0):
    d = math.hypot((x - cx) / rx, (y - cy) / ry)
    return 1.0 - smooth(1.0 - feather / min(rx, ry), 1.0, d)


def star(x, y, cx, cy, r, power=0.55):
    dx, dy = abs(x - cx), abs(y - cy)
    return 1.0 - smooth(0.72, 1.0, (dx / r) ** power + (dy / r) ** power)


def pixel(x, y, s):
    k = s / BASE
    x, y = x / k, y / k
    px = (0, 0, 0, 0)

    # 月夜圆形底
    d = math.hypot(x - 32, y - 32)
    ring = 1.0 - smooth(29.0, 31.0, d)
    if ring > 0:
        t = clamp((y - 6) / 54)
        bg = (108 - t * 58, 116 - t * 60, 182 - t * 74)
        px = (bg[0], bg[1], bg[2], 255 * ring)
        hi = (1.0 - smooth(0.0, 30.0, math.hypot(x - 22, y - 12))) * 0.16
        px = blend(px, (220, 226, 255), hi)

    # 白色弯月：一个大圆减去右上方偏移的圆
    moon_big = ellipse(x, y, 31, 34, 13.5, 13.5, 1.0)
    moon_cut = ellipse(x, y, 38, 28, 11.5, 11.5, 1.0)
    moon = clamp(moon_big - moon_cut * 1.05)
    px = blend(px, (248, 249, 255), moon * ring)
    px = blend(px, (206, 222, 255), moon * ring * (1.0 - smooth(0, 26, y)) * 0.35)

    # 金色四芒星与小星
    px = blend(px, (246, 218, 150), star(x, y, 48, 15, 7.2) * ring)
    px = blend(px, (255, 250, 226), star(x, y, 48, 15, 2.8) * ring * 0.8)
    px = blend(px, (226, 234, 255), star(x, y, 17, 20, 3.6) * ring * 0.9)

    # 月下水珠
    px = blend(px, (168, 208, 244), ellipse(x, y, 44, 49, 2.8, 4.0, 0.8) * ring * 0.9)
    px = blend(px, (255, 255, 255), ellipse(x, y, 43, 47.5, 0.9, 1.3, 0.5) * ring * 0.8)

    return tuple(int(round(v)) for v in px)


def write_png(size, filename):
    raw = bytearray()
    for y in range(size):
        raw.append(0)  # filter: none
        for x in range(size):
            raw.extend(pixel(x + 0.5, y + 0.5, size))

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b'')
    with open(filename, 'wb') as f:
        f.write(png)
    print('wrote', filename, size, 'x', size)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    write_png(64, os.path.join(OUT, 'icon.png'))
    write_png(32, os.path.join(OUT, 'tray.png'))
