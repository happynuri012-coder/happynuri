# 쇼츠 자동 생성기

**주제**와 **컨셉**만 넣으면 시나리오 작성 → 음성 녹음 → 자막이 들어간 세로 영상(1080×1920 MP4)까지 자동으로 만듭니다.

```
주제 + 컨셉 ──▶ ① Claude가 시나리오 작성 (scenario.json)
             ──▶ ② 장면별 내레이션 음성 합성 (edge-tts, 한국어 신경망 음성)
             ──▶ ③ 장면별 화면 렌더링 + 자막 타이밍 + 줌 연출 (Pillow + ffmpeg)
             ──▶ shorts.mp4 + subtitles.srt + upload.txt(제목/설명/해시태그)
```

## 설치

1. **Python 3.10+** 와 **ffmpeg** 설치
   - macOS: `brew install ffmpeg`
   - Windows: `winget install ffmpeg`
   - Ubuntu: `sudo apt install ffmpeg fonts-nanum`
2. 패키지 설치
   ```bash
   cd shorts-generator
   pip install -r requirements.txt
   ```
3. Claude API 인증 (시나리오 생성용, 둘 중 하나)
   ```bash
   ant auth login                 # 브라우저 로그인 (Claude Console 계정)
   # 또는
   export ANTHROPIC_API_KEY=sk-ant-...
   ```
   > Claude Code를 쓰는 중이라면: Claude Code가 자체 `/login` 만료 경고를 띄우면 먼저 `/login`을 다시 하세요. 그렇지 않으면 Claude Code가 위 Console 로그인으로 전환되어 대화 비용이 Console 조직으로 청구될 수 있습니다.

음성(edge-tts)은 API 키가 필요 없고 무료지만 인터넷 연결이 필요합니다.

## 사용법

```bash
# 기본: 약 45초짜리 쇼츠
python make_shorts.py "블랙홀" "초등학생도 이해하는 과학 상식, 빠른 템포"

# 인자 없이 실행하면 주제/컨셉을 물어봅니다
python make_shorts.py

# 길이, 목소리, 속도, 배경음악 지정
python make_shorts.py "아침 루틴" "차분한 동기부여" --seconds 30 --voice male --rate +5% --bgm music.mp3
```

### 시나리오를 먼저 확인/수정하고 싶을 때

```bash
python make_shorts.py --scenario-only "커피의 역사" "다큐멘터리 톤"
# output/<제목>/scenario.json 을 열어 문장, 색상 등을 수정한 뒤
python make_shorts.py --from-scenario output/<제목>/scenario.json
```

`examples/sample_scenario.json` 으로 API 키 없이 영상 렌더링만 바로 시험해 볼 수 있습니다.

### 결과물 (`output/<제목>/`)

| 파일 | 내용 |
|---|---|
| `shorts.mp4` | 완성 영상 (1080×1920, 30fps, H.264/AAC) |
| `scenario.json` | 생성된 시나리오 (수정 후 재사용 가능) |
| `subtitles.srt` | 자막 파일 (유튜브 자막 업로드용) |
| `upload.txt` | 제목, 설명, 해시태그 |

### 옵션

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `--seconds` | 45 | 목표 길이(초) |
| `--extra` | | 시나리오 추가 요청 (예: "마지막에 반전") |
| `--voice` | female | `female`(선희), `male`(인준), `multi`(현수) 또는 edge-tts 음성 ID |
| `--rate` | +10% | 말하기 속도 |
| `--tts` | edge | `espeak` = 오프라인 테스트용 저품질 음성 |
| `--bgm` / `--bgm-volume` | 없음 / 0.12 | 배경음악 파일과 볼륨 |
| `--keep-work` | | 중간 이미지·음성 파일 보존 |

한글 폰트는 나눔/애플 SD 고딕/맑은 고딕을 자동으로 찾습니다. 다른 폰트를 쓰려면 `SHORTS_FONT=/경로/폰트.ttf` 를 지정하세요.

## 구조

```
make_shorts.py        CLI (전체 파이프라인)
shorts/scenario.py    Claude 구조화 출력으로 시나리오 생성 (claude-opus-5-5)
shorts/tts.py         edge-tts / espeak 음성 합성
shorts/render.py      배경·제목·헤딩·자막·진행바 렌더링, 장면 클립, 최종 합치기
```

## 참고

- 시나리오 생성에는 Claude API 요금이 듭니다 (1편당 수천 토큰 수준). 안전 분류기가 요청을 거절할 경우 서버 측 자동 대체 모델(`fallbacks`)로 재시도하도록 설정되어 있습니다.
- 배경은 컨셉 색상의 그라데이션 + 줌 연출입니다. 시나리오의 `visual` 항목에 장면별 화면 연출 제안이 들어 있으니, 실제 영상 소스로 교체할 때 참고하세요.
