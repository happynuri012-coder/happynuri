"""내레이션 음성 합성.

- edge: Microsoft Edge 온라인 TTS (무료, API 키 불필요, 자연스러운 한국어 음성)
- espeak: 오프라인 espeak-ng (품질은 낮지만 인터넷 없이 테스트용)
"""

from __future__ import annotations

import asyncio
import shutil
import subprocess
from pathlib import Path

VOICES = {
    "female": "ko-KR-SunHiNeural",
    "male": "ko-KR-InJoonNeural",
    "multi": "ko-KR-HyunsuMultilingualNeural",
}


def audio_duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True, text=True, check=True,
    )
    return float(out.stdout.strip())


async def _edge_save(text: str, voice: str, rate: str, out: Path) -> None:
    import edge_tts

    await edge_tts.Communicate(text, voice, rate=rate).save(str(out))


def synthesize(text: str, out_base: Path, *, engine: str = "edge", voice: str = "female", rate: str = "+10%") -> Path:
    """text를 음성 파일로 만들고 경로를 돌려준다."""
    voice_id = VOICES.get(voice, voice)

    if engine == "edge":
        out = out_base.with_suffix(".mp3")
        asyncio.run(_edge_save(text, voice_id, rate, out))
    elif engine == "espeak":
        exe = shutil.which("espeak-ng") or shutil.which("espeak")
        if not exe:
            raise RuntimeError("espeak-ng가 설치되어 있지 않습니다.")
        out = out_base.with_suffix(".wav")
        try:
            pct = int(rate.rstrip("%"))
        except ValueError:
            pct = 0
        speed = int(175 * (1 + pct / 100))
        subprocess.run([exe, "-v", "ko", "-s", str(speed), "-w", str(out), text], check=True)
    else:
        raise ValueError(f"알 수 없는 TTS 엔진: {engine}")

    if not out.exists() or out.stat().st_size == 0:
        raise RuntimeError(f"음성 합성 실패: {out}")
    return out
