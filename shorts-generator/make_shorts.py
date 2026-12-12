#!/usr/bin/env python3
"""쇼츠 자동 생성기

사용 예:
  python make_shorts.py "블랙홀" "초등학생도 이해하는 과학 상식, 신기하고 빠른 템포"
  python make_shorts.py "아침 루틴" "동기부여, 차분한 말투" --seconds 30 --voice male
  python make_shorts.py --scenario-only "커피의 역사" "다큐멘터리 톤"   # 시나리오만 만들고 멈춤
  python make_shorts.py --from-scenario output/커피의-역사/scenario.json  # 수정한 시나리오로 영상 생성
"""

from __future__ import annotations

import argparse
import re
import shutil
import sys
import time
from pathlib import Path

from shorts.render import assemble, find_font, render_scene, write_srt
from shorts.scenario import Scenario, generate_scenario
from shorts.tts import VOICES, synthesize


def slugify(text: str) -> str:
    s = re.sub(r"[^\w가-힣]+", "-", text).strip("-")
    return s[:40] or "shorts"


def build_video(sc: Scenario, out_dir: Path, args) -> Path:
    font = find_font()
    work = out_dir / "work"
    work.mkdir(parents=True, exist_ok=True)

    clips, timed, offset = [], [], 0.0
    for i, scene in enumerate(sc.scenes):
        text = " ".join(scene.lines) or scene.heading
        print(f"  [{i+1}/{len(sc.scenes)}] 음성 합성 + 장면 렌더링: {scene.heading}")
        audio = synthesize(text, work / f"scene{i:02d}_voice", engine=args.tts, voice=args.voice, rate=args.rate)
        clip, cues, dur = render_scene(work, sc, i, audio, font)
        clips.append(clip)
        timed.append((offset, cues))
        offset += dur

    video = out_dir / "shorts.mp4"
    assemble(work, clips, video, bgm=Path(args.bgm) if args.bgm else None, bgm_volume=args.bgm_volume)
    write_srt(out_dir / "subtitles.srt", timed)
    if not args.keep_work:
        shutil.rmtree(work, ignore_errors=True)
    print(f"  총 길이: {offset:.1f}초")
    return video


def main() -> int:
    p = argparse.ArgumentParser(description="주제와 컨셉으로 음성이 붙은 쇼츠 영상을 자동 생성합니다.")
    p.add_argument("topic", nargs="?", help="영상 주제")
    p.add_argument("concept", nargs="?", help="컨셉/톤 (예: 유머러스, 다큐, 동기부여)")
    p.add_argument("--seconds", type=int, default=45, help="목표 길이(초), 기본 45")
    p.add_argument("--extra", default="", help="시나리오에 대한 추가 요청")
    p.add_argument("--voice", default="female", help=f"음성: {', '.join(VOICES)} 또는 edge-tts 음성 ID")
    p.add_argument("--rate", default="+10%", help="말하기 속도 (예: +0%%, +20%%)")
    p.add_argument("--tts", default="edge", choices=["edge", "espeak"], help="TTS 엔진 (기본 edge)")
    p.add_argument("--bgm", help="배경음악 파일 경로 (선택)")
    p.add_argument("--bgm-volume", type=float, default=0.12)
    p.add_argument("--out", default="output", help="출력 폴더")
    p.add_argument("--scenario-only", action="store_true", help="시나리오만 생성하고 종료")
    p.add_argument("--from-scenario", help="기존 scenario.json으로 영상만 생성")
    p.add_argument("--keep-work", action="store_true", help="중간 파일(이미지/음성) 보존")
    args = p.parse_args()

    if args.from_scenario:
        src = Path(args.from_scenario)
        sc = Scenario.load(src)
        out_dir = src.parent
    else:
        if not args.topic:
            args.topic = input("주제를 입력하세요: ").strip()
        if not args.concept:
            args.concept = input("컨셉/톤을 입력하세요: ").strip()
        if not args.topic:
            p.error("주제가 필요합니다.")
        print(f"1) 시나리오 생성 중... (주제: {args.topic} / 컨셉: {args.concept})")
        t = time.time()
        try:
            sc = generate_scenario(args.topic, args.concept, seconds=args.seconds, extra=args.extra)
        except TypeError as e:
            if "authentication" not in str(e):
                raise
            print("오류: Claude API 인증 정보가 없습니다. `ant auth login` 을 실행하거나 "
                  "ANTHROPIC_API_KEY 환경변수를 설정하세요.", file=sys.stderr)
            return 1
        out_dir = Path(args.out) / slugify(sc.title or args.topic)
        out_dir.mkdir(parents=True, exist_ok=True)
        sc.save(out_dir / "scenario.json")
        print(f"   완료 ({time.time()-t:.0f}초) → {out_dir / 'scenario.json'}")

    print(f"\n제목: {sc.title}")
    for i, s in enumerate(sc.scenes, 1):
        print(f"  #{i} [{s.heading}] {' '.join(s.lines)}")
    print(f"  {' '.join(sc.hashtags)}\n")

    if args.scenario_only:
        print("시나리오만 생성했습니다. 수정 후 --from-scenario 로 영상을 만드세요.")
        return 0

    print("2) 음성 + 영상 생성 중...")
    try:
        video = build_video(sc, out_dir, args)
    except Exception as e:
        if args.tts == "edge" and "aiohttp" in type(e).__module__ + repr(e.__cause__ or ""):
            print("오류: 음성 서버(edge-tts)에 접속하지 못했습니다. 인터넷 연결을 확인하거나 "
                  "--tts espeak 으로 오프라인 음성을 써 보세요.", file=sys.stderr)
            return 1
        raise
    (out_dir / "upload.txt").write_text(
        f"{sc.title}\n\n{sc.description}\n\n{' '.join(sc.hashtags)}\n", encoding="utf-8"
    )
    print(f"\n완성! {video}")
    print(f"  자막: {out_dir / 'subtitles.srt'}  /  업로드 문구: {out_dir / 'upload.txt'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
