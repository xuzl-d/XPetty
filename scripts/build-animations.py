#!/usr/bin/env python3
"""把生成视频抠成透明逐帧精灵图，并输出 PixiJS spritesheet JSON。"""
from pathlib import Path
import json
import subprocess
import tempfile
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets" / "animations"
OUT = ROOT / "src" / "renderer" / "animations"
OUT.mkdir(parents=True, exist_ok=True)
FPS = 15
# 直接用源视频原生分辨率，避免把 768x1184 砍到 384x591 后再被高分屏放大导致发糊。
FRAME_W, FRAME_H = 768, 1184
COLS = 6

VIDEOS = {
    "motion": SRC / "Use_the_provided_character_ima_2026-12-05T08-15-27.mp4",
    "squat": SRC / "Use_the_provided_character_ima_2026-12-05T08-18-19.mp4",
    "rest": SRC / "A_single_full_body_anime_girl__2026-12-05T09-54-59.mp4",
    "work": SRC / "A_single_full_body_anime_girl__2026-12-05T09-58-59.mp4",
}
# 时间区间使用秒；结束区间不含。skip 丢掉视频启动时的黑底帧。
# rest/work 由鼠标闲置 / 疯狂打字自动触发，循环播放直到用户重新交互。
SEGMENTS = [
    ("wave", "motion", 0.0, 2.55, 1),
    ("shake", "motion", 2.55, 4.55, 0),
    ("peek", "motion", 7.55, 10.10, 0),
    ("squat", "squat", 0.0, 5.10, 1),
    ("rest", "rest", 0.0, 5.10, 0),
    ("work", "work", 0.0, 5.10, 0),
]


def chroma_key(im: Image.Image, clear_head_arc: bool = False) -> Image.Image:
    """向量化绿幕抠图：四倍像素下逐像素 Python 循环会慢到不可用。

    clear_head_arc 用于 rest/work：这两段视频生成时在头顶两片羽翼之间
    误生成了一层灰白薄雾拱形（本该是绿幕），把羽毛连成一片。该拱形不是
    绿色，抠绿算法会完整保留。头位稳定时用固定椭圆遮罩整块清除（边界
    羽化），只作用于羽翼内缘以内、头发上缘以上，不碰羽翼本身。
    motion 段头位随姿态大幅移动，不能用固定遮罩，故不启用。
    """
    arr = np.array(im.convert("RGB"), dtype=np.int16)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    green = np.maximum(0, g - np.maximum(r, b))
    alpha = np.clip(255 - green * 3.2, 0, 255).astype(np.float32)
    # 绿色去溢，避免白裙边缘发绿
    g = np.minimum(g, np.maximum(r, b) + 8)
    # 生成服务在左上角的固定水印；该区域始终是纯绿背景
    alpha[:min(116, im.height), :min(172, im.width)] = 0

    if clear_head_arc:
        h, w = alpha.shape
        yy, xx = np.mgrid[0:h, 0:w]
        # 主拱形椭圆：中心(384,102) rx=92 ry=54，y<104 上半；0.86~1.0 羽化边界
        cx, cy, rx, ry = 384, 102, 92, 54
        d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
        fade = np.clip((d - 0.86) / 0.14, 0, 1)
        mask = np.where(yy < 104, fade, 1)
        # 拱形中央凸起的小尖：中心(384,52) 小椭圆
        d2 = np.sqrt(((xx - 384) / 26) ** 2 + ((yy - 52) / 18) ** 2)
        fade2 = np.clip((d2 - 0.7) / 0.3, 0, 1)
        mask = mask * np.where(yy < 70, fade2, 1)
        alpha = alpha * mask

    out = np.dstack([
        arr[..., 0].astype(np.uint8),
        g.astype(np.uint8),
        arr[..., 2].astype(np.uint8),
        alpha.astype(np.uint8),
    ])
    return Image.fromarray(out, "RGBA")


def extract(video: Path, temp: Path):
    subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-i", str(video), "-vf", f"fps={FPS},scale={FRAME_W}:{FRAME_H}:flags=lanczos",
        str(temp / "%04d.png")
    ], check=True)
    return sorted(temp.glob("*.png"))


def build_atlas(name: str, frames: list[Image.Image]):
    rows = (len(frames) + COLS - 1) // COLS
    atlas = Image.new("RGBA", (COLS * FRAME_W, rows * FRAME_H), (0, 0, 0, 0))
    data = {"frames": {}, "animations": {name: []}, "meta": {
        "app": "XPetty animation pipeline", "version": "1.0",
        "image": f"{name}.webp", "format": "RGBA8888",
        "size": {"w": atlas.width, "h": atlas.height}, "scale": "1"
    }}
    for i, frame in enumerate(frames):
        x, y = (i % COLS) * FRAME_W, (i // COLS) * FRAME_H
        atlas.alpha_composite(frame, (x, y))
        key = f"{name}_{i:03d}"
        data["frames"][key] = {
            "frame": {"x": x, "y": y, "w": FRAME_W, "h": FRAME_H},
            "rotated": False, "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": FRAME_W, "h": FRAME_H},
            "sourceSize": {"w": FRAME_W, "h": FRAME_H},
            "duration": round(1000 / FPS)
        }
        data["animations"][name].append(key)
    # WebP q95 在 768x1184 帧上体积约为 PNG 的 1/4，解码快、内存占用低；
    # 同时保留 PNG 作为不支持 WebP 时的兜底。
    atlas.save(OUT / f"{name}.png", optimize=True)
    atlas.save(OUT / f"{name}.webp", "WEBP", quality=95, method=6)
    payload = json.dumps(data, ensure_ascii=False)
    (OUT / f"{name}.json").write_text(payload, encoding="utf-8")
    # 浏览器 file:// 直开时 fetch JSON 会被 CORS 拦截；用 script 标签可加载的 JS 版本兜底
    (OUT / f"{name}.data.js").write_text(
        f'window.__XPETTY_ANIM__=window.__XPETTY_ANIM__||{{}};window.__XPETTY_ANIM__["{name}"]={payload};\n',
        encoding="utf-8")
    print(f"{name}: {len(frames)} frames, atlas {atlas.width}x{atlas.height}")


def main():
    import sys
    # 支持只重建指定动作，避免新增动作时覆盖已有的同品质图集：
    #   python3 scripts/build-animations.py rest work
    only = set(sys.argv[1:])
    segments = [s for s in SEGMENTS if not only or s[0] in only]
    if not segments:
        print("no matching segments:", ", ".join(sorted(only)))
        return
    needed = {s[1] for s in segments}
    all_frames = {}
    with tempfile.TemporaryDirectory(prefix="xpetty-frames-") as td:
        temp = Path(td)
        for key, video in VIDEOS.items():
            if key not in needed:
                continue
            folder = temp / key
            folder.mkdir()
            all_frames[key] = extract(video, folder)
        for name, video_key, start, end, skip in segments:
            source = all_frames[video_key]
            first = max(0, round(start * FPS) + skip)
            last = min(len(source), round(end * FPS))
            # rest/work 头位稳定，清除头顶羽翼间误生成的灰白薄雾；其余段不动。
            clear_arc = video_key in ("rest", "work")
            frames = [chroma_key(Image.open(p), clear_head_arc=clear_arc) for p in source[first:last]]
            if frames:
                build_atlas(name, frames)


if __name__ == "__main__":
    main()
