# 🥁 키타런 드럼 스튜디오 — 드럼 샘플 출처·라이선스

이 폴더(`kitarun/drum/`)의 드럼 소리 9종(`samples/*.wav`)은 **실제 어쿠스틱 드럼을 녹음한 CC0(퍼블릭 도메인) 샘플**입니다.
합성음이 아니라 실드럼 샘플을 씁니다.

- **v1(2027-01-02 오전)**: 실드럼 샘플 8종 (`kick`·`snare`·`hhc`·`hho`·`crash`·`htom`·`ltom`·`rim`)
- **v2(2027-01-02 오후)**: 탑뷰 드럼 세트에 **라이드 심벌**을 추가하면서 같은 저장소에서 라이드 샘플 1종(`ride.wav`)만 더했습니다. 기존 8종은 한 바이트도 바꾸지 않았습니다.

## 원본

- **라이브러리**: Virtuosity Drums (KVR Developer Challenge 2021 출품작)
- **제작**: Versilian Studios · Karoryfer Samples / 드럼 연주 Austin McMahon
  (Virtuosity Musical Instruments, Boston, MA — 하우스 키트를 라이브 녹음 스타일로 녹음)
- **원본 저장소**: https://github.com/sfzinstruments/virtuosity_drums
- **라이선스**: **CC0 1.0 Universal (Public Domain Dedication)**
  - 저장소 루트의 `LICENSE` 파일이 CC0 1.0 전문이며(이 폴더 `LICENSE-CC0-1.0.txt`에 그대로 복사), GitHub 저장소 메타데이터의 라이선스 표기도 `CC0-1.0`입니다.
  - CC0는 저작권자가 모든 권리를 포기한 퍼블릭 도메인 헌납이므로, 출처 표기 없이도 복사·수정·배포·상업적 이용이 가능합니다. 아래 표기는 어떤 원본인지 남기는 기록입니다.
- **사용한 마이크**: `Samples/mid/` (mid 마이크 녹음) 중 9개 원본 파일

## 사용한 원본 파일과 가공 내용

모든 파일은 원본 FLAC(48 kHz · 스테레오)에서 **한쪽 채널만** 골라(좌우 위상 상쇄 없이 하이햇·심벌의 고음을 살리기 위해) 앞부분 2 ms 프리롤부터 잘라
앞 1.5 ms 페이드인 + 끝 구간 코사인 페이드아웃 → 피크 0.95로 정규화 → 44.1 kHz로 리샘플 → **16-bit PCM 모노 WAV**로 저장했습니다.
(라이드 1종은 원본이 7.77초로 길어 앞 1.50초만 쓰고 끝 0.45초를 코사인 페이드아웃했습니다. 다른 8종은 v1 그대로입니다.)

| 앱 트랙 | 배포 파일 | 원본 파일 (`Samples/mid/…`) | 고른 채널 | 길이 | 끝 페이드 | 처리 후 크기 |
|---|---|---|---|---|---:|---:|
| 킥 | `samples/kick.wav` | `kick/mid_kick_snon_vl4_rr1.flac` | R | 0.55 s | 0.14 s | 48,554 B |
| 스네어 | `samples/snare.wav` | `snare/mid_snare_center_vl30.flac` | R | 0.42 s | 0.12 s | 37,088 B |
| 림샷 | `samples/rim.wav` | `snare/mid_snare_rimshot_vl10.flac` | R | 0.36 s | 0.10 s | 31,796 B |
| 닫힘햇 | `samples/hhc.wav` | `hh/mid_hh_closed_vl4_rr1.flac` | R | 0.24 s | 0.07 s | 21,212 B |
| 열림햇 | `samples/hho.wav` | `hh/mid_hh_open_vl3_rr1.flac` | R | 1.25 s | 0.35 s | 110,294 B |
| 크래시 | `samples/crash.wav` | `crash/mid_crash_crash_vl3_rr1.flac` | L | 2.40 s | 0.70 s | 211,724 B |
| **라이드 (v2 신규)** | `samples/ride.wav` | `ride/mid_ride_ride_vl3_rr1.flac` | L | 1.50 s | 0.45 s | 132,344 B |
| 하이탐 | `samples/htom.wav` | `htom/mid_htom_center_vl14.flac` | R | 0.75 s | 0.22 s | 66,194 B |
| 로우탐 | `samples/ltom.wav` | `ltom/mid_ltom_center_vl13.flac` | L | 1.35 s | 0.40 s | 119,114 B |

- 원본 파일 주소 형식: `https://github.com/sfzinstruments/virtuosity_drums/blob/master/Samples/mid/<위 경로>`
- WAV 9개 합계 **778,320 B (760.1 KB)** — 1 MB 이하 (v1 8종 645,976 B + 라이드 132,344 B)
- 원본 FLAC은 이 저장소에 포함하지 않았습니다(필요할 때 위 주소에서 받을 수 있음).
- 미드탐·플로어탐 샘플은 따로 추가하지 않았습니다: 원본 저장소의 `htom`·`ltom` 두 탐 샘플을 하이탐·로우탐으로 쓰고, 로우탐은 하이탐보다 큰 지름·낮은 피치로 그렸습니다. (피치 변형 없이 원음 그대로 사용)

## 그 밖의 코드·동작

- `index.html` · `drum.css` · `drum.js`는 해피누리가 이 테스트 화면을 위해 새로 작성한 코드입니다(v2에서 탑뷰 SVG 드럼 세트·18종 프리셋·필인 등을 추가).
- 소리를 내는 경로는 **① 실드럼 샘플(AudioBuffer) 우선**이고, 샘플을 불러오지 못한 악기에만 ② Web Audio 합성 대체음(필터드 노이즈 + 피치 엔벨로프)이 쓰입니다. 정상 상태에서는 합성 대체음은 0회입니다.
- 닫힘햇을 치면 울리고 있던 열림햇을 짧게 끊는 하이햇 초크(choke)가 들어 있습니다.
- 기존 `kitarun/` 화면·파일은 이 작업에서 한 줄도 수정하지 않았습니다. 이 폴더는 검색 노출을 막은(`noindex, nofollow`) 테스트 전용 화면입니다.
