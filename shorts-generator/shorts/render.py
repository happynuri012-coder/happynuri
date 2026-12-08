"""시나리오 + 음성 → 1080x1920 세로 영상 렌더링 (Pillow + ffmpeg)."""

from __future__ import annotations

import os
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from .scenario import Scenario
from .tts import audio_duration

W, H = 1080, 1920
FPS = 30
SCENE_GAP = 0.3  # 장면 사이 숨 고르기(초)

FONT_CANDIDATES = [
    # Linux (fonts-nanum, Noto CJK)
    "/usr/share/fonts/truetype/nanum/NanumSquareRoundB.ttf",
    "/usr/share/fonts/truetype/nanum/NanumSquareB.ttf",
    "/usr/share/fonts/truetype/nanum/NanumGothicBold.ttf",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    # macOS
    "/System/Library/Fonts/AppleSDGothicNeo.ttc",
    "/Library/Fonts/NanumSquareRoundB.ttf",
    # Windows
    "C:/Windows/Fonts/malgunbd.ttf",
    "C:/Windows/Fonts/malgun.ttf",
]


def find_font() -> str:
    env = os.environ.get("SHORTS_FONT")
    if env and Path(env).exists():
        return env
    for c in FONT_CANDIDATES:
        if Path(c).exists():
            return c
    raise RuntimeError(
        "한글 폰트를 찾지 못했습니다. SHORTS_FONT 환경변수에 .ttf/.ttc 경로를 지정하세요."
    )


def _hex(c: str, default: tuple[int, int, int]) -> tuple[int, int, int]:
    m = re.fullmatch(r"#?([0-9a-fA-F]{6})", c.strip()) if c else None
    if not m:
        return default
    v = m.group(1)
    return tuple(int(v[i : i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]


def _wrap(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_w: int) -> list[str]:
    """단어 단위로 줄바꿈하고, 한 단어가 너무 길면 글자 단위로 자른다."""
    lines: list[str] = []
    cur = ""
    for word in text.split():
        trial = f"{cur} {word}".strip()
        if draw.textlength(trial, font=font) <= max_w:
            cur = trial
            continue
        if cur:
            lines.append(cur)
        cur = ""
        for ch in word:
            if draw.textlength(cur + ch, font=font) > max_w and cur:
                lines.append(cur)
                cur = ""
            cur += ch
    if cur:
        lines.append(cur)
    return lines


def _draw_block(draw, text, font, center_y, *, fill, stroke=0, stroke_fill=(0, 0, 0), max_w=W - 160, spacing=1.25):
    rows = _wrap(draw, text, font, max_w)
    lh = int(font.size * spacing)
    top = center_y - lh * len(rows) // 2
    boxes = []
    for i, row in enumerate(rows):
        y = top + i * lh
        draw.text((W // 2, y), row, font=font, fill=fill, anchor="mt", stroke_width=stroke, stroke_fill=stroke_fill)
        boxes.append(draw.textbbox((W // 2, y), row, font=font, anchor="mt", stroke_width=stroke))
    return boxes


def render_background(path: Path, colors: list[str], seed: int) -> None:
    c1 = _hex(colors[0] if colors else "", (30, 30, 60))
    c2 = _hex(colors[1] if len(colors) > 1 else "", (120, 40, 90))
    # 확대(zoom) 연출을 위해 약간 크게 만든다.
    bw, bh = int(W * 1.15), int(H * 1.15)
    grad = Image.new("RGB", (1, 256))
    for y in range(256):
        t = y / 255
        grad.putpixel((0, y), tuple(int(c1[i] * (1 - t) + c2[i] * t) for i in range(3)))
    img = grad.resize((bw, bh), Image.BICUBIC)

    # 부드러운 빛 망울 장식
    glow = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    import random

    rnd = random.Random(seed)
    for _ in range(6):
        r = rnd.randint(180, 420)
        x, y = rnd.randint(0, bw), rnd.randint(0, bh)
        g.ellipse((x - r, y - r, x + r, y + r), fill=(255, 255, 255, rnd.randint(18, 40)))
    glow = glow.filter(ImageFilter.GaussianBlur(60))
    img = Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB")
    img.save(path)


def render_scene_overlay(path: Path, sc: Scenario, idx: int, font_path: str) -> None:
    """제목, 장면 헤딩, 진행바 (장면 내내 고정되는 레이어)."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    title_font = ImageFont.truetype(font_path, 54)
    head_font = ImageFont.truetype(font_path, 112)

    # 상단 제목 띠
    d.rounded_rectangle((60, 150, W - 60, 290), radius=36, fill=(0, 0, 0, 120))
    _draw_block(d, sc.title, title_font, 220, fill=(255, 255, 255), max_w=W - 200)

    # 장면 헤딩 (노란 강조)
    _draw_block(d, sc.scenes[idx].heading, head_font, 640, fill=(255, 226, 74), stroke=8, max_w=W - 140, spacing=1.2)

    # 하단 진행바
    n = len(sc.scenes)
    seg_w = (W - 120 - (n - 1) * 12) / n
    for i in range(n):
        x0 = 60 + i * (seg_w + 12)
        color = (255, 255, 255, 230) if i <= idx else (255, 255, 255, 70)
        d.rounded_rectangle((x0, H - 140, x0 + seg_w, H - 128), radius=6, fill=color)
    img.save(path)


def render_subtitle(path: Path, text: str, font_path: str) -> None:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    font = ImageFont.truetype(font_path, 84)
    # 먼저 위치를 계산하고 반투명 박스를 깐 다음 글자를 올린다.
    probe = ImageDraw.Draw(Image.new("RGBA", (W, H)))
    boxes = _draw_block(probe, text, font, 1260, fill=(255, 255, 255), stroke=6, max_w=W - 180)
    x0 = min(b[0] for b in boxes) - 40
    y0 = min(b[1] for b in boxes) - 30
    x1 = max(b[2] for b in boxes) + 40
    y1 = max(b[3] for b in boxes) + 34
    d.rounded_rectangle((x0, y0, x1, y1), radius=30, fill=(0, 0, 0, 150))
    _draw_block(d, text, font, 1260, fill=(255, 255, 255), stroke=6, max_w=W - 180)
    img.save(path)


@dataclass
class Cue:
    start: float
    end: float
    text: str


def time_lines(lines: list[str], duration: float) -> list[Cue]:
    """자막 줄에 글자 수 비례로 시간을 배분한다."""
    weights = [len(re.sub(r"\s", "", l)) + 2 for l in lines] or [1]
    total = sum(weights)
    cues, t = [], 0.0
    for line, w in zip(lines, weights):
        dt = duration * w / total
        cues.append(Cue(t, t + dt, line))
        t += dt
    return cues


def _run(cmd: list[str]) -> None:
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError("ffmpeg 실패:\n" + " ".join(cmd) + "\n" + res.stderr[-2000:])


def render_scene(work: Path, sc: Scenario, idx: int, audio: Path, font_path: str) -> tuple[Path, list[Cue], float]:
    scene = sc.scenes[idx]
    speech = audio_duration(audio)
    dur = speech + SCENE_GAP
    frames = int(round(dur * FPS))

    bg = work / f"scene{idx:02d}_bg.png"
    ov = work / f"scene{idx:02d}_overlay.png"
    render_background(bg, scene.colors, seed=idx * 7919 + len(scene.heading))
    render_scene_overlay(ov, sc, idx, font_path)

    lines = scene.lines or [scene.heading]
    cues = time_lines(lines, speech)
    subs = []
    for j, cue in enumerate(cues):
        p = work / f"scene{idx:02d}_sub{j:02d}.png"
        render_subtitle(p, cue.text, font_path)
        subs.append(p)

    # 짝수/홀수 장면에 따라 확대 방향을 바꿔 단조로움을 줄인다.
    zoom = "min(zoom+0.0007,1.15)" if idx % 2 == 0 else "if(eq(on,0),1.15,max(zoom-0.0007,1.0))"
    inputs = ["-i", str(bg), "-loop", "1", "-i", str(ov)]
    for p in subs:
        inputs += ["-loop", "1", "-i", str(p)]
    inputs += ["-i", str(audio)]

    filt = [
        f"[0:v]scale={int(W*1.15)}:{int(H*1.15)},zoompan=z='{zoom}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
        f":d={frames}:s={W}x{H}:fps={FPS},format=yuv420p[bg]",
        "[bg][1:v]overlay=0:0:shortest=1[v0]",
    ]
    last = "v0"
    for j, cue in enumerate(cues):
        end = cue.end if j < len(cues) - 1 else dur + 1
        filt.append(f"[{j+2}:v]format=rgba,fade=in:st={cue.start:.3f}:d=0.12:alpha=1[s{j}]")
        filt.append(
            f"[{last}][s{j}]overlay=0:0:shortest=1:enable='between(t,{cue.start:.3f},{end:.3f})'[v{j+1}]"
        )
        last = f"v{j+1}"
    a_idx = len(subs) + 2
    filt.append(f"[{a_idx}:a]aresample=44100,apad=pad_dur={SCENE_GAP}[a]")

    out = work / f"scene{idx:02d}.mp4"
    _run([
        "ffmpeg", "-y", "-loglevel", "error", *inputs,
        "-filter_complex", ";".join(filt),
        "-map", f"[{last}]", "-map", "[a]",
        "-t", f"{dur:.3f}", "-r", str(FPS),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-ac", "2",
        str(out),
    ])
    return out, cues, dur


def _srt_time(t: float) -> str:
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def assemble(work: Path, clips: list[Path], out: Path, bgm: Path | None = None, bgm_volume: float = 0.12) -> None:
    listfile = work / "concat.txt"
    listfile.write_text("".join(f"file '{c.resolve().as_posix()}'\n" for c in clips), encoding="utf-8")
    if bgm is None:
        _run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listfile),
              "-c", "copy", "-movflags", "+faststart", str(out)])
        return
    _run([
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "concat", "-safe", "0", "-i", str(listfile),
        "-stream_loop", "-1", "-i", str(bgm),
        "-filter_complex",
        f"[1:a]volume={bgm_volume},afade=in:d=1[b];[0:a][b]amix=inputs=2:duration=first:normalize=0[a]",
        "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
        "-movflags", "+faststart", str(out),
    ])


def write_srt(path: Path, timed: list[tuple[float, list[Cue]]]) -> None:
    rows, n = [], 1
    for offset, cues in timed:
        for c in cues:
            rows.append(f"{n}\n{_srt_time(offset + c.start)} --> {_srt_time(offset + c.end)}\n{c.text}\n")
            n += 1
    path.write_text("\n".join(rows), encoding="utf-8")
