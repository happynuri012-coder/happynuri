/* 🥁 키타런 드럼 스튜디오 (드럼 랩 v4.0 통합본) — kitarun/drum/drum.js
   키타런 본체(kitarun/index.html) 🎸 연주 탭 안 #krDrumView 전용으로 마운트된다.
   · 드럼 스위치(🥁 드럼) 첫 클릭 시 지연 로딩되고, 모든 요소 id는 krd_ 접두어(kitarun 본체 id와 충돌 방지).
   · body 클래스(mode-game/has-thumbs/sub-*)는 전부 #krDrumView 래퍼 클래스로만 토글한다.
   · 외부 제어 API: window.KRDrum.stopAll() · refreshChrome() · isVisible() · isPlaying()
   · 샘플 경로: drum/samples/*.wav (kitarun/drum/samples)
   · (v4.0) 🎮 리듬 게임 3탭 서브바: 🥁 탑뷰 따라 치기 · ⚡ 노트 레인 · 👂 비트 퀴즈
     · ⚡ 노트 레인: 2줄(쉬움)/4줄(보통) · 위→아래 떨어지는 노트 · 금빛 판정선 · 큰 터치 패드
       · 32종 비트 공유 · 4/8마디 · 속도(0.75/1.0/1.25× · 60~160 BPM) · 메트로놈 · 싱크 보정
       · localStorage kitarun_drum_v4_lane_records
     · 👂 비트 퀴즈: 쉬움(대표 10종)/전체(32종) · 1세트 10문제 · 2마디 자동 재생 · 다시 듣기 · 0.75× 느리게
       · 4지선다 · 정답/오답·리듬 포인트·기타 주법 해설 · localStorage kitarun_drum_v4_quiz_best
   · (v2 그대로) 탑뷰(Top-down) SVG 드럼 세트 + 패드 보기 전환
   · (v3.4) 카테고리 5개 · 드럼 비트 32종(샤프트 포함) · 1클릭 필인 · 실드럼 샘플 9종 · 16/12스텝 리듬판
   · (v3) 🎮 리듬 게임(탑뷰 따라 치기): 32종 비트 자동 채보 · 난이도 3단계(입문/초급/풀세트)
     · 4/8마디 · 4·3·2·1 카운트인 · 예고 링 수축 · PERFECT/GOOD/MISS · 콤보/점수/정확도/등급
     · localStorage 최고 기록(32비트×3난이도)·싱크 보정(-150~+150ms)
   · (v3.3) 양엄지 버튼(입문 왼스네어/오른킥 · 초급 스네어/하이햇/킥 · 탑뷰 동시 점등·예고 링) ·
     난이도별 판정 완화(입문 ±150/280ms · 초급 ±120/220ms · 풀세트 ±85/170ms) · 메트로놈 클릭 ON/OFF
   · 샘플을 못 불러오면 같은 이름의 합성 드럼으로 대체 재생 */
(function () {
  'use strict';

  // ───────────────────────── 악기 정의 (트랙 순서 = 시퀀서 행 순서 = 패드 순서) ─────────────────────────
  var INSTRUMENTS = [
    { id: 'kick',  ko: '킥',     en: 'KICK',     file: 'drum/samples/kick.wav',  gain: 0.85 },
    { id: 'snare', ko: '스네어', en: 'SNARE',    file: 'drum/samples/snare.wav', gain: 1.00 },
    { id: 'rim',   ko: '림샷',   en: 'RIM SHOT', file: 'drum/samples/rim.wav',   gain: 0.80 },
    { id: 'hhc',   ko: '닫힘햇', en: 'HI-HAT',   file: 'drum/samples/hhc.wav',   gain: 0.44 },
    { id: 'hho',   ko: '열림햇', en: 'OPEN HAT', file: 'drum/samples/hho.wav',   gain: 0.52 },
    { id: 'crash', ko: '크래시', en: 'CRASH',    file: 'drum/samples/crash.wav', gain: 0.46 },
    { id: 'ride',  ko: '라이드', en: 'RIDE',     file: 'drum/samples/ride.wav',  gain: 0.72 },
    { id: 'htom',  ko: '하이탐', en: 'HIGH TOM', file: 'drum/samples/htom.wav',  gain: 0.80 },
    { id: 'ltom',  ko: '로우탐', en: 'LOW TOM',  file: 'drum/samples/ltom.wav',  gain: 0.80 }
  ];
  var TRACKS = INSTRUMENTS.map(function (i) { return i.id; });
  var BY_ID = {};
  INSTRUMENTS.forEach(function (i) { BY_ID[i.id] = i; });
  var MAX_STEPS = 16;

  // ───────────────────────── 카테고리 5개 ─────────────────────────
  var CATS = [
    { id: 'folk',   name: '기본·포크' },
    { id: 'ballad', name: '가요·발라드' },
    { id: 'rock',   name: '록·팝' },
    { id: 'groove', name: '그루브·샤프트' },
    { id: 'latin',  name: '라틴·월드' }
  ];

  // ───────────────────────── 드럼 비트 32종 ─────────────────────────
  // 기본·포크 7 / 가요·발라드 6 / 록·팝 7 / 그루브·샤프트 7 / 라틴·월드 5 = 32종 (v3.4)
  // steps: 0부터 시작하는 스텝 번호. beats × perBeat = 한 마디 스텝 수.
  //   기본 4/4 = 4박 × 4스텝(16분음표) = 16스텝
  //   왈츠 3/4 = 3박 × 4스텝 = 12스텝
  //   슬로우록 12/8 = 4박 × 3스텝(8분 셋잇단) = 12스텝
  // swing: 한 박 안의 뒷 8분음표(스텝 2·3)를 swing*스텝만큼 늦춰 셔플·스윙 굴림을 만든다.
  var PRESETS = [
    // ── 기본·포크 (7) ──
    {
      id: 'eight', cat: 'folk', name: '8비트 기본', bpm: 84, beats: 4, perBeat: 4, swing: 0,
      point: '1·3박 킥, 2·4박 스네어! 통기타 스트럼의 기본 뼈대예요.',
      guitar: '고고 8비트 (4/4)',
      steps: { kick: [0, 8], snare: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12], hho: [14] }
    },
    {
      id: 'gogo', cat: 'folk', name: '8비트 변형(고고)', bpm: 112, beats: 4, perBeat: 4, swing: 0,
      point: "3박 앤드에 킥을 한 번 더! '쿵-짝-쿵따-짝' 경쾌한 고고 리듬이에요.",
      guitar: '고고 커팅 (4/4)',
      steps: { kick: [0, 8, 10], snare: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12], hho: [14] }
    },
    {
      id: 'sixteen', cat: 'folk', name: '16비트 기본', bpm: 100, beats: 4, perBeat: 4, swing: 0,
      point: '하이햇이 16분음표로 쉬지 않고 달려요! 촘촘한 16비트 스트럼에 딱이에요.',
      guitar: '소울 16비트풍 (4/4)',
      steps: { kick: [0, 8], snare: [4, 12], hhc: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15], hho: [14] }
    },
    {
      id: 'calypso', cat: 'folk', name: '칼립소', bpm: 104, beats: 4, perBeat: 4, swing: 0,
      point: "2박 앤드(2&)에 킥이 살짝 끼는 당김음! '다운-다운업-업다운업' 칼립소 스트럼과 찰떡이에요.",
      guitar: '칼립소 (4/4)',
      steps: { kick: [0, 6, 8], rim: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'campfire', cat: 'folk', name: '7080 캠프파이어', bpm: 108, beats: 4, perBeat: 4, swing: 0,
      point: "1·3박 킥에 4박 앤드 킥, 2박 앤드에 열린 하이햇이 '챙'! 캠프파이어에서 통기타와 노래가 신나는 8비트예요.",
      guitar: '포크 스트럼 (4/4)',
      steps: { kick: [0, 8, 14], snare: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12], hho: [6, 14] }
    },
    {
      id: 'countrygogo', cat: 'folk', name: '컨트리 고고', bpm: 118, beats: 4, perBeat: 4, swing: 0,
      point: "1·3박 킥, 2·4박은 스네어와 림샷을 함께 '짝'! 경쾌한 통기타 스트럼을 받쳐 주는 컨트리 고고예요.",
      guitar: '컨트리 고고 (4/4)',
      steps: { kick: [0, 8], snare: [4, 12], rim: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'waltz', cat: 'folk', name: '왈츠 (3/4 · 12스텝)', bpm: 96, beats: 3, perBeat: 4, swing: 0,
      point: "3박자 '쿵-짝-짝'! 1박 킥, 2·3박 림샷, 하이햇은 8분음표로 셋을 세요.",
      guitar: '왈츠 (3/4)',
      steps: { kick: [0], rim: [4, 8], hhc: [0, 2, 4, 6, 8, 10] }
    },

    // ── 가요·발라드 (6) ──
    {
      id: 'ballad', cat: 'ballad', name: '발라드 기본', bpm: 70, beats: 4, perBeat: 4, swing: 0,
      point: '1박과 3박 앤드에 킥, 2·4박은 가벼운 림샷! 잔잔하게 부르는 발라드 반주예요.',
      guitar: '슬로우고고 (4/4)',
      steps: { kick: [0, 10], rim: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12], hho: [14] }
    },
    {
      id: 'slowballad', cat: 'ballad', name: '슬로우 발라드', bpm: 62, beats: 4, perBeat: 4, swing: 0,
      point: '스네어(림샷)가 3박에 한 번 떨어지는 하프타임! 한 박씩 길게 늘어지는 슬로우 발라드예요.',
      guitar: '발라드 서정 아르 (아르페지오)',
      steps: { kick: [0, 8, 11], rim: [8], hhc: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'mediumpop', cat: 'ballad', name: '미디엄 팝', bpm: 104, beats: 4, perBeat: 4, swing: 0,
      point: '라이드 심벌로 8분음표를 타고 가는 밝은 팝 비트! 4박 앤드 킥이 통통 튀어요.',
      guitar: '포크 스트럼 (4/4)',
      steps: { kick: [0, 8, 14], snare: [4, 12], ride: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'rimballad', cat: 'ballad', name: '림샷 발라드', bpm: 72, beats: 4, perBeat: 4, swing: 0,
      point: "스네어 대신 림샷으로 '톡·톡', 3박 앞에 살짝 넣는 림샷 고스트 노트! 감성적인 어쿠스틱 발라드예요.",
      guitar: '발라드 아르페지오 (4/4)',
      steps: { kick: [0, 8], rim: [4, 7, 12], hhc: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'slowgogo', cat: 'ballad', name: '슬로우 고고', bpm: 92, beats: 4, perBeat: 4, swing: 0,
      point: "하이햇을 8분음표로 끝까지 또박또박, 3박 앤드 킥에 림샷 '짝짝'! 7080·성인가요 애창곡을 받쳐 주는 안정된 슬로우 고고예요.",
      guitar: '슬로우고고 (4/4)',
      steps: { kick: [0, 8, 10], rim: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'powerballad', cat: 'ballad', name: '파워 발라드', bpm: 76, beats: 4, perBeat: 4, swing: 0,
      point: "1박 크래시와 함께 2·4박 스네어가 '쿵짝', 3박 앤드 킥이 감성을 밀어 올려요! 후렴이 터지는 파워 발라드예요.",
      guitar: '록 발라드 스트럼 (4/4)',
      steps: { kick: [0, 8, 11], snare: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12, 14], crash: [0] }
    },

    // ── 록·팝 (7) ──
    {
      id: 'slowrock', cat: 'rock', name: '슬로우록 (12/8)', bpm: 66, beats: 4, perBeat: 3, swing: 0,
      point: "한 박을 셋으로 쪼개는 12/8 셋잇단 흔들림! '쿵…딱…쿵쿵' 킥이 굴러가요.",
      guitar: '슬로우록 (6/8)',
      steps: { kick: [0, 5, 6], snare: [3, 9], hhc: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }
    },
    {
      id: 'hardrock', cat: 'rock', name: '하드록', bpm: 132, beats: 4, perBeat: 4, swing: 0,
      point: '쉬지 않고 달리는 8비트 하이햇에 1박·2&·3박·3& 킥! 묵직하게 밀어붙여요.',
      guitar: '고고 커팅 (4/4)',
      steps: { kick: [0, 3, 8, 10], snare: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'disco', cat: 'rock', name: '디스코 (4온더플로어)', bpm: 118, beats: 4, perBeat: 4, swing: 0,
      point: "킥을 네 박 모두 '쿵쿵쿵쿵'(4온더플로어)! 2·4박 스네어와 박 사이 열린 하이햇이 디스코예요.",
      guitar: '고고 커팅 (4/4)',
      steps: { kick: [0, 4, 8, 12], snare: [4, 12], hhc: [0, 4, 8, 12], hho: [2, 6, 10, 14] }
    },
    {
      id: 'funk', cat: 'rock', name: '펑크 (Funk)', bpm: 104, beats: 4, perBeat: 4, swing: 0,
      point: '16분음표 하이햇과 당김음 킥! 스네어는 2·4박에 딱, 어깨가 들썩이는 펑크예요.',
      guitar: '소울 16비트풍 (4/4)',
      steps: { kick: [0, 3, 6, 10], snare: [4, 12], hhc: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15], hho: [14] }
    },
    {
      id: 'reggae', cat: 'rock', name: '레게', bpm: 76, beats: 4, perBeat: 4, swing: 0.2,
      point: "1박은 비우고 3박에 킥+림샷이 '툭'! 하이햇이 살짝 늘어지는 원드롭 레게예요.",
      guitar: '레게 오프비트',
      steps: { kick: [8], rim: [8], hhc: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'trainbeat', cat: 'rock', name: '트레인 비트', bpm: 128, beats: 4, perBeat: 4, swing: 0,
      point: "스네어가 8분음표로 '다다다다' 달리고 2·4박에는 림샷이 '찰칵'! 기차가 질주하는 컨트리·로커빌리 트레인 비트예요.",
      guitar: '로커빌리 스트럼 (4/4)',
      steps: { kick: [0, 4, 8, 12], snare: [0, 2, 4, 6, 8, 10, 12, 14], rim: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'punkrock', cat: 'rock', name: '펑크 록(Punk)', bpm: 152, beats: 4, perBeat: 4, swing: 0,
      point: "쉴 틈 없이 달리는 8분 하이햇과 1박 크래시, 2·4박 스네어 '쿵짝'! 152 BPM 고속 펑크 록이에요.",
      guitar: '펑크 록 파워코드 (4/4)',
      steps: { kick: [0, 2, 4, 8, 10, 12], snare: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12, 14], crash: [0] }
    },

    // ── 그루브·샤프트 (7) ──
    {
      id: 'shuffle', cat: 'groove', name: '셔플', bpm: 88, beats: 4, perBeat: 4, swing: 0.667,
      point: "하이햇이 '쿵-다-짝-다' 3연음으로 굴러가요! 블루스·어쿠스틱 셔플의 맛이에요.",
      guitar: '셔플/바운스 (4/4)',
      steps: { kick: [0, 8], snare: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'swingjazz', cat: 'groove', name: '스윙 재즈', bpm: 120, beats: 4, perBeat: 4, swing: 0.667,
      point: "라이드 '딩-딩가딩' 패턴에 2·4박 풋 하이햇! 스윙 재즈 특유의 '딩가딩가' 리듬이에요.",
      guitar: '스윙 컴핑 (4분음표)',
      steps: { kick: [0, 4, 8, 12], hhc: [4, 12], ride: [0, 4, 6, 8, 12, 14] }
    },
    {
      id: 'trot', cat: 'groove', name: '트로트 (세미)', bpm: 112, beats: 4, perBeat: 4, swing: 0,
      point: "킥 네 박 '쿵쿵쿵쿵' + 박 사이 '&'마다 스네어 '짝짝짝짝'! 어머나 같은 세미 트로트예요.",
      guitar: '트로트 (2/4·4/4)',
      steps: { kick: [0, 4, 8, 12], snare: [2, 6, 10, 14], hhc: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'ppongjjak', cat: 'groove', name: '뽕짝 (정통)', bpm: 96, beats: 4, perBeat: 4, swing: 0,
      point: "1·3박 '쿵', 2박 '짝', 3박 앤드 '쿵따', 4박 앤드 '짝'! 정통 뽕짝의 흥을 돋우는 리듬이에요.",
      guitar: '트로트 (2/4·4/4)',
      steps: { kick: [0, 8, 10], snare: [4, 12, 14], rim: [11], hhc: [0, 2, 4, 6, 8, 12], hho: [10] }
    },
    {
      id: 'shaft', cat: 'groove', name: '샤프트(16비트 펑키)', bpm: 108, beats: 4, perBeat: 4, swing: 0,
      point: "16분 하이햇이 '치카치카' 쉬지 않고 달리고, 박 사이 '&'마다 열린 하이햇이 '촥촥'! 당김음 킥과 2·4박 스네어가 쫀득한 Theme from Shaft 스타일 펑키 비트예요.",
      guitar: '펑키 커팅 (4/4)',
      steps: { kick: [0, 3, 6, 8, 11, 14], snare: [4, 12], hhc: [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15], hho: [2, 6, 10, 14] }
    },
    {
      id: 'halfshuffle', cat: 'groove', name: '하프타임 셔플', bpm: 102, beats: 4, perBeat: 4, swing: 0.667,
      point: "2·4박 대신 3박에 스네어가 '쿵' 떨어지는 하프타임! 스윙 하이햇이 눌러앉은 묵직한 그루브예요.",
      guitar: '하프타임 셔플 (4/4)',
      steps: { kick: [0, 8, 11], snare: [8], rim: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'motown', cat: 'groove', name: '모타운(4박 스네어)', bpm: 114, beats: 4, perBeat: 4, swing: 0,
      point: "킥과 스네어가 네 박자 모두 '쿵-짝' 함께 울리고, 하이햇은 박 사이 '&'에! 모타운 특유의 흥겨운 소울 그루브예요.",
      guitar: '모타운 소울 커팅 (4/4)',
      steps: { kick: [0, 4, 8, 12], snare: [0, 4, 8, 12], hhc: [2, 6, 10, 14] }
    },

    // ── 라틴·월드 (5) ──
    {
      id: 'bossa', cat: 'latin', name: '보사노바', bpm: 96, beats: 4, perBeat: 4, swing: 0,
      point: "하이햇 8분음표 위에 킥 '쿵·쿵쿵·쿵', 크로스 스틱(림샷) 클라베! 이파네마 같은 보사노바예요.",
      guitar: '보사노바 스트럼',
      steps: { kick: [0, 6, 8, 14], rim: [0, 6, 12], hhc: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'samba', cat: 'latin', name: '삼바', bpm: 104, beats: 4, perBeat: 4, swing: 0,
      point: "스네어 없이 림샷이 '톡톡' 싱코페이션, 킥은 '쿵-쿵쿵', 하이햇은 16분음표로 달려요! 경쾌한 브라질 삼바 리듬이에요.",
      guitar: '삼바 스트럼 (4/4)',
      steps: { kick: [0, 3, 6, 8, 11, 14], rim: [2, 4, 7, 10, 12, 15], hhc: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] }
    },
    {
      id: 'chacha', cat: 'latin', name: '차차차', bpm: 116, beats: 4, perBeat: 4, swing: 0,
      point: "4온더플로어 킥 위에 4박 '차·차·차' 스네어 셋잇단과 하이탐 포인트! 흥겨운 차차차 리듬이에요.",
      guitar: '차차차 스트럼 (4/4)',
      steps: { kick: [0, 4, 8, 12], snare: [4, 12, 13, 14], htom: [14], hhc: [0, 2, 4, 6, 8, 10], hho: [14] }
    },
    {
      id: 'rumba', cat: 'latin', name: '룸바', bpm: 100, beats: 4, perBeat: 4, swing: 0,
      point: "1박·2박 앤드·4박에 킥과 림샷이 나란히 '톡', 하이햇은 8분음표로 부드럽게! 정통 라틴 룸바예요.",
      guitar: '룸바 스트럼 (4/4)',
      steps: { kick: [0, 6, 12], rim: [0, 6, 12], hhc: [0, 2, 4, 6, 8, 10, 12], hho: [14] }
    },
    {
      id: 'tango', cat: 'latin', name: '탱고', bpm: 112, beats: 4, perBeat: 4, swing: 0,
      point: "킥과 림샷이 네 박자 모두 '탓·탓·탓·탓' 스타카토! 마디 끝 탐 두 방으로 강렬하게 마무리하는 탱고예요.",
      guitar: '탱고 스타카토 (4/4)',
      steps: { kick: [0, 4, 8, 12], rim: [0, 4, 8, 12], hhc: [0, 2, 4, 6, 8, 10, 12], htom: [14], ltom: [15] }
    }
  ];

  // 필인: 마디의 마지막 박(perBeat 스텝)에 탐→탐→로우탐→스네어, 다음 마디 1박에 크래시
  var FILL_NOTES = { 4: ['htom', 'htom', 'ltom', 'snare'], 3: ['htom', 'ltom', 'snare'] };

  // ───────────────────────── DOM ─────────────────────────
  var rootEl = document.getElementById('krDrumView');
  var $ = function (id) { return document.getElementById('krd_' + id); };
  // 드럼 화면(#krDrumView)이 지금 보이고 있는지 — 숨김 상태에서는 키보드·오디오 컨텍스트 터치 훅이 동작하지 않게 한다
  function isVisible() {
    if (!rootEl || rootEl.hidden) return false;
    var r = rootEl.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  // 게임 모드 한 화면 맞춤: 키타런 상단바·탭·스위치가 차지하는 높이(--krd-top)만큼 드럼 카드 높이를 줄인다
  function syncChromeOffset() {
    if (!rootEl) return;
    var top = 0;
    if (isVisible()) {
      var r = rootEl.getBoundingClientRect();
      top = Math.max(0, Math.round(r.top + (window.pageYOffset || 0)));
    }
    rootEl.style.setProperty('--krd-top', top + 'px');
  }
  var playBtn, stopBtn, fillBtn, bpmSlider, bpmValue, bpmDown, bpmUp, tapBtn, clearBtn;
  var presetChips, catTabs, rhythmPoint, pointText, pointBpm, pointGuitar, applyBpmBtn, autoBpmChk;
  var seqGrid, seqTitle, padGrid, soundStatus, toastEl;
  var viewTopBtn, viewPadBtn, topPane, padPane, drumTitle, drumHint, kitSvg;
  var modeFreeBtn, modeGameBtn, gameHud, gameSettings, kitHint, kitHintOrig = '';
  var hudScore, hudCombo, hudBars, hudAcc, gameStartBtn, gameStopBtn;
  var diffIntroBtn, diffBasicBtn, diffFullBtn, diffNote, bars4Btn, bars8Btn, syncSlider, syncVal;
  var countInEl, judgeFlash, gameRings, resultOverlay, resGrade, resSub, resScore, resPerfect, resGood, resMiss, resCombo, resBest, retryBtn, nextBeatBtn, resCloseBtn;
  var diffBadge, gameHelpBtn, helpOverlay, helpCard, helpCloseBtn, helpOkBtn, helpNeverChk;
  var hudSpeedBtn, hudSpeedVal, hudSpeedMul, gameSpeedBlock, gameBpmVal, gameSpeedMult, gameBpmSlider, gameBpmDown, gameBpmUp, gameSpeedNote;
  var speedSlowBtn, speedNormBtn, speedFastBtn;
  var thumbPad, thumbNote, thumbToggle, metroToggle, helpJudges;
  var lastHelpFocus = null;
  // v4.0 DOM
  var gameSubBar, gameSubTop, gameSubLane, gameSubQuiz;
  var lanePane, laneHint, laneBeatInfo, laneBest, laneScore, laneCombo, laneBars, laneAcc;
  var laneStage, laneCanvas, laneCount, laneJudge, laneIdle, lanePads, lane2Btn, lane4Btn, laneMetroToggle, laneStartBtn, laneStopBtn, diffRow;
  var laneCtx = null;
  var quizPane, qzEasyBtn, qzAllBtn, qzScore, qzStreak, qzProg, qzBarFill, qzAsk, qzPlayState, qzReplayBtn, qzSlowBtn, qzChoices, qzFeed, qzVerdict, qzPoint, qzGuitar, qzNextBtn;
  var quizResultOverlay, qzResGrade, qzResSub, qzResCorrect, qzResStreak, qzResWrong, qzResRate, qzResBest, qzRetryBtn, qzCloseBtn;
  var resultTitle; // #resultTitle (탑뷰/노트 레인 결과 제목 전환용)
  var LANE_PADS = [];
  var hcellEls = [], cellEls = [], rowEls = [], padEls = {}, chipEls = {}, pieceEls = {};

  // ───────────────────────── 상태 ─────────────────────────
  var state = {
    bpm: 84,
    swing: 0,
    preset: null,
    category: 'folk',
    pattern: emptyPattern(),
    beats: 4,
    perBeat: 4,
    len: 16,
    playing: false,
    currentStep: -1,
    ready: false,
    loaded: [],
    failed: [],
    view: 'top',
    mode: 'free',
    subview: 'top',
    autoBpm: true,
    thumb: true,
    metro: true,
    fillArmed: false,
    fillBar: -1,
    fillCrashBar: -1,
    fillRequests: 0,
    fillEvents: []
  };

  function emptyPattern() {
    var p = [];
    for (var r = 0; r < TRACKS.length; r++) {
      var row = [];
      for (var s = 0; s < MAX_STEPS; s++) row.push(false);
      p.push(row);
    }
    return p;
  }
  function patternFromSteps(map, len) {
    var p = emptyPattern();
    Object.keys(map).forEach(function (id) {
      var r = TRACKS.indexOf(id);
      if (r < 0) return;
      map[id].forEach(function (s) { if (s >= 0 && s < len) p[r][s] = true; });
    });
    return p;
  }
  function getPreset(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return null;
  }
  function meterLabel(p) {
    if (p.beats === 3) return '3/4';
    if (p.perBeat === 3) return '12/8';
    return '4/4';
  }
  function signatureOf(p) {
    var len = p.beats * p.perBeat;
    var pat = patternFromSteps(p.steps, len);
    return pat.map(function (row) {
      return row.slice(0, len).map(function (v) { return v ? '1' : '0'; }).join('');
    });
  }

  // ───────────────────────── 오디오 엔진 ─────────────────────────
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, comp = null, noiseBuf = null;
  var rawBuffers = {};   // id -> ArrayBuffer (fetch 완료)
  var buffers = {};      // id -> AudioBuffer (decode 완료)
  var voices = [];       // 재생 중 음원 { id, src, gain, when, choked }
  var triggerCounts = {}; TRACKS.forEach(function (id) { triggerCounts[id] = 0; });
  var synthCount = 0;

  function ensureCtx() {
    if (!ctx) {
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain();
      master.gain.value = 0.9;
      if (ctx.createDynamicsCompressor) {
        try {
          comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -14;
          comp.knee.value = 14;
          comp.ratio.value = 5;
          comp.attack.value = 0.003;
          comp.release.value = 0.16;
          master.connect(comp);
          comp.connect(ctx.destination);
        } catch (e) { comp = null; master.connect(ctx.destination); }
      } else {
        master.connect(ctx.destination);
      }
      // 합성 대체용 노이즈 버퍼 1개
      var len = Math.floor(ctx.sampleRate * 1.2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }

  function decodeIfPossible(id) {
    var ab = rawBuffers[id];
    if (!ab) return Promise.resolve(false);
    var c = ensureCtx();
    if (!c) return Promise.resolve(false);
    return new Promise(function (resolve) {
      var p;
      try { p = c.decodeAudioData(ab.slice(0)); } catch (e) { resolve(false); return; }
      if (p && typeof p.then === 'function') {
        p.then(function (buf) { buffers[id] = buf; resolve(true); }, function () { resolve(false); });
      } else {
        resolve(false);
      }
    });
  }

  function loadSamples() {
    var jobs = INSTRUMENTS.map(function (inst) {
      return fetch(inst.file, { cache: 'force-cache' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then(function (ab) { rawBuffers[inst.id] = ab; return decodeIfPossible(inst.id); })
        .then(function (ok) { if (ok) state.loaded.push(inst.id); else state.failed.push(inst.id); })
        .catch(function () { if (state.failed.indexOf(inst.id) < 0) state.failed.push(inst.id); });
    });
    return Promise.all(jobs).then(updateSoundStatus);
  }

  function updateSoundStatus() {
    if (!soundStatus) return;
    var n = state.loaded.length, total = INSTRUMENTS.length;
    state.ready = (n === total);
    if (n === total) {
      soundStatus.dataset.state = 'ready';
      soundStatus.textContent = '소리 준비 완료 · CC0 실드럼 샘플 ' + total + '종';
    } else if (n > 0) {
      soundStatus.dataset.state = 'partial';
      soundStatus.textContent = '샘플 ' + n + '/' + total + ' 로드 · 나머지는 합성음으로 재생돼요';
    } else {
      soundStatus.dataset.state = 'error';
      soundStatus.textContent = '샘플을 못 불러와 합성음으로 재생돼요';
    }
  }

  function removeVoice(v) {
    var i = voices.indexOf(v);
    if (i >= 0) voices.splice(i, 1);
  }

  // 닫힘햇을 치면 울리고 있던 열림햇을 짧게 끊는다 (하이햇 초크)
  function choke(targetId, when) {
    if (!ctx) return;
    for (var i = voices.length - 1; i >= 0; i--) {
      var v = voices[i];
      if (v.id !== targetId || v.choked) continue;
      if (v.when <= when + 0.001) {
        v.choked = true;
        var t = Math.max(ctx.currentTime, when);
        try {
          v.gain.gain.cancelScheduledValues(t);
          v.gain.gain.setValueAtTime(v.gain.gain.value, t);
          v.gain.gain.linearRampToValueAtTime(0.0001, t + 0.03);
          v.src.stop(t + 0.045);
        } catch (e) {}
      }
    }
  }

  // 소리 한 번 울리기 (샘플 우선, 없으면 합성)
  function trigger(id, when, vel) {
    var inst = BY_ID[id];
    if (!inst) return;
    var c = ensureCtx();
    if (!c) return;
    when = (typeof when === 'number') ? when : c.currentTime;
    vel = (vel == null) ? 1 : vel;
    triggerCounts[id] = (triggerCounts[id] || 0) + 1;
    if (id === 'hhc') choke('hho', when);
    var buf = buffers[id];
    if (buf) {
      var src = c.createBufferSource();
      src.buffer = buf;
      var g = c.createGain();
      g.gain.value = inst.gain * vel * (0.94 + Math.random() * 0.06);
      src.connect(g);
      g.connect(master);
      try { src.start(when); } catch (e) { return; }
      var voice = { id: id, src: src, gain: g, when: when, choked: false };
      voices.push(voice);
      src.onended = function () { removeVoice(voice); };
    } else {
      synth(id, when, vel);
      synthCount++;
    }
  }

  // 샘플을 못 불러왔을 때의 Web Audio 합성 대체음 (필터드 노이즈 + 피치 엔벨로프)
  function synth(id, t, vel) {
    var c = ctx;
    if (!c) return;
    var out = c.createGain();
    out.connect(master);
    function env(g, peak, attack, decay) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    }
    function noise(dur, type, freq, q, peak) {
      var src = c.createBufferSource();
      src.buffer = noiseBuf; src.loop = true;
      var f = c.createBiquadFilter();
      f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
      var g = c.createGain();
      src.connect(f); f.connect(g); g.connect(out);
      env(g, peak * vel, 0.002, dur);
      src.start(t); src.stop(t + dur + 0.08);
    }
    function tone(f0, f1, dur, peak) {
      var o = c.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur * 0.8);
      var g = c.createGain();
      o.connect(g); g.connect(out);
      env(g, peak * vel, 0.002, dur);
      o.start(t); o.stop(t + dur + 0.08);
    }
    switch (id) {
      case 'kick': tone(150, 46, 0.24, 0.9); noise(0.02, 'lowpass', 1200, 0.7, 0.25); break;
      case 'snare': tone(190, 140, 0.10, 0.35); noise(0.20, 'highpass', 1400, 0.7, 0.6); break;
      case 'hhc': noise(0.05, 'highpass', 7000, 0.9, 0.35); break;
      case 'hho': noise(0.32, 'highpass', 6000, 0.9, 0.32); break;
      case 'crash': noise(1.1, 'highpass', 4500, 0.6, 0.5); noise(1.1, 'bandpass', 7500, 0.4, 0.3); break;
      case 'ride': noise(0.9, 'highpass', 5200, 1.1, 0.36); noise(0.45, 'bandpass', 3600, 2.2, 0.24); tone(5200, 5000, 0.04, 0.14); break;
      case 'htom': tone(200, 125, 0.30, 0.75); break;
      case 'ltom': tone(130, 78, 0.42, 0.8); break;
      case 'rim': noise(0.03, 'bandpass', 1900, 6, 0.5); tone(900, 600, 0.04, 0.3); break;
    }
  }

  // ───────────────────────── 시퀀서 스케줄러 ─────────────────────────
  var TIMER = null, raf = null;
  var LOOKAHEAD = 0.12;       // 앞으로 0.12초까지 미리 예약
  var nextStep = 0, nextTime = 0, nextBar = 0;
  var queue = [];             // { step, time, hits } 화면 점등용

  function stepDur() { return 60 / state.bpm / state.perBeat; }
  function swingOffset(n) {
    if (state.swing > 0 && state.perBeat === 4 && (n % 4) >= 2) return state.swing;
    return 0;
  }

  function scheduler() {
    if (!state.playing || !ctx) return;
    var guard = 0;
    while (nextTime < ctx.currentTime + LOOKAHEAD && guard++ < 64) {
      var step = nextStep, t = nextTime, bar = nextBar;
      var len = state.len, per = state.perBeat;
      var hits = [];
      var fillStart = len - per;

      // ① 필인 마디의 마지막 박: 패턴 대신 탐→탐→로우탐→스네어
      if (state.fillBar === bar && step >= fillStart) {
        var notes = FILL_NOTES[per] || FILL_NOTES[4];
        var idx = Math.max(0, Math.min(notes.length - 1, step - fillStart));
        var fid = notes[idx];
        trigger(fid, t, 1);
        hits.push(fid);
        state.fillEvents.push({ bar: bar, step: step, inst: fid, kind: 'fill' });
        if (step === len - 1) {
          state.fillBar = -1;
          state.fillCrashBar = bar + 1;
        }
      } else {
        for (var i = 0; i < TRACKS.length; i++) {
          if (state.pattern[i][step]) { trigger(TRACKS[i], t, 1); hits.push(TRACKS[i]); }
        }
      }

      // ② 필인 다음 마디 1박: 크래시 한 번 착지 + 원래 비트 복귀
      if (step === 0 && state.fillCrashBar === bar) {
        trigger('crash', t, 1);
        hits.push('crash');
        state.fillEvents.push({ bar: bar, step: 0, inst: 'crash', kind: 'crash' });
        state.fillCrashBar = -1;
        state.fillArmed = false;
        updateTransportUI();
      }

      queue.push({ step: step, time: t, hits: hits });

      var d = stepDur();
      var curOff = swingOffset(step);
      var nxt = (step + 1) % len;
      var nxtOff = swingOffset(nxt);
      nextTime = t + d * (1 + nxtOff - curOff);
      if (step === len - 1) { nextBar = bar + 1; nextStep = 0; }
      else { nextStep = step + 1; }
    }
  }

  function uiLoop() {
    raf = null;
    if (!state.playing || !ctx) return;
    var now = ctx.currentTime;
    while (queue.length && queue[0].time <= now + 0.001) {
      var q = queue.shift();
      paintStep(q.step);
      for (var k = 0; k < q.hits.length; k++) flashInstrument(q.hits[k], 140);
    }
    raf = requestAnimationFrame(uiLoop);
  }

  function play() {
    var c = ensureCtx();
    if (!c) return;
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    if (state.playing) return;
    state.playing = true;
    nextStep = 0;
    nextBar = 0;
    nextTime = c.currentTime + 0.06;
    queue.length = 0;
    cancelFill(true);
    if (TIMER) clearInterval(TIMER);
    TIMER = setInterval(scheduler, 25);
    scheduler();
    if (!raf) raf = requestAnimationFrame(uiLoop);
    updateTransportUI();
  }

  function stop() {
    state.playing = false;
    if (TIMER) { clearInterval(TIMER); TIMER = null; }
    queue.length = 0;
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    killVoices();
    clearStepHighlight();
    cancelFill(true);
    updateTransportUI();
  }

  function cancelFill(silent) {
    state.fillArmed = false;
    state.fillBar = -1;
    state.fillCrashBar = -1;
    if (!silent) updateFillUI();
  }

  function killVoices() {
    if (!ctx) { voices = []; return; }
    var now = ctx.currentTime;
    voices.slice().forEach(function (v) {
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setValueAtTime(v.gain.gain.value, now);
        v.gain.gain.linearRampToValueAtTime(0.0001, now + 0.03);
        v.src.stop(now + 0.045);
      } catch (e) {}
    });
  }

  function updateTransportUI() {
    playBtn.setAttribute('aria-pressed', state.playing ? 'true' : 'false');
    stopBtn.disabled = !state.playing;
    fillBtn.disabled = !state.playing;
    fillBtn.classList.toggle('armed', !!state.fillArmed);
    fillBtn.dataset.armed = state.fillArmed ? 'true' : 'false';
    fillBtn.setAttribute('aria-label', state.fillArmed
      ? '필인 예약됨 — 다음 마디 끝에 필인이 들어가요'
      : '필인 — 재생 중에 누르면 다음 마디 끝에 탐·스네어·크래시 필인이 한 번 들어가요');
  }
  function updateFillUI() { updateTransportUI(); }

  // ───────────────────────── 화면 그리기 ─────────────────────────
  function buildSeq() {
    seqGrid.innerHTML = '';
    seqGrid.style.setProperty('--beats', String(state.beats));
    seqGrid.style.setProperty('--perBeat', String(state.perBeat));
    hcellEls = []; cellEls = []; rowEls = [];

    var len = state.len, beats = state.beats, per = state.perBeat;
    var head = document.createElement('div');
    head.className = 'seq-headline';
    var hl = document.createElement('div');
    hl.className = 'seq-label';
    hl.textContent = '박자';
    head.appendChild(hl);
    var hb = document.createElement('div');
    hb.className = 'beats';
    for (var b = 0; b < beats; b++) {
      var beat = document.createElement('div');
      beat.className = 'beat';
      for (var k = 0; k < per; k++) {
        var s = b * per + k;
        var hc = document.createElement('span');
        hc.className = 'hcell' + (k === 0 ? ' num' : ' dot');
        hc.dataset.step = String(s);
        hc.dataset.num = (k === 0) ? String(b + 1) : '·';
        hc.dataset.dot = (k === 0) ? '0' : '1';
        hc.textContent = hc.dataset.num;
        beat.appendChild(hc);
        hcellEls[s] = hc;
      }
      hb.appendChild(beat);
    }
    head.appendChild(hb);
    seqGrid.appendChild(head);

    var SUB = (per === 3) ? ['', ' 둘째', ' 셋째'] : ['', ' e', ' &', ' a'];
    for (var r = 0; r < TRACKS.length; r++) {
      var inst = INSTRUMENTS[r];
      var row = document.createElement('div');
      row.className = 'seq-row';
      row.dataset.track = inst.id;
      var lab = document.createElement('div');
      lab.className = 'seq-label';
      lab.textContent = inst.ko;
      row.appendChild(lab);
      var beatsEl = document.createElement('div');
      beatsEl.className = 'beats';
      cellEls[r] = [];
      for (var b2 = 0; b2 < beats; b2++) {
        var bt = document.createElement('div');
        bt.className = 'beat';
        for (var k2 = 0; k2 < per; k2++) {
          var s2 = b2 * per + k2;
          var c = document.createElement('button');
          c.type = 'button';
          c.className = 'cell';
          c.dataset.track = inst.id;
          c.dataset.step = String(s2);
          c.setAttribute('aria-label', inst.ko + ' ' + (b2 + 1) + '박' + (SUB[k2] || '') + ' 칸');
          c.setAttribute('aria-pressed', 'false');
          bt.appendChild(c);
          cellEls[r][s2] = c;
        }
        beatsEl.appendChild(bt);
      }
      row.appendChild(beatsEl);
      seqGrid.appendChild(row);
      rowEls[r] = row;
    }
    paintPattern();
  }

  function buildPads() {
    padGrid.innerHTML = '';
    padEls = {};
    INSTRUMENTS.forEach(function (inst) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pad';
      b.dataset.inst = inst.id;
      b.setAttribute('aria-label', inst.ko + ' 패드 — 누르면 소리가 나요');
      var dot = document.createElement('span'); dot.className = 'dot';
      var nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = inst.ko;
      var en = document.createElement('span'); en.className = 'en'; en.textContent = inst.en;
      b.appendChild(dot); b.appendChild(nm); b.appendChild(en);
      padGrid.appendChild(b);
      padEls[inst.id] = b;
    });
  }

  function buildCats() {
    catTabs.innerHTML = '';
    CATS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cat-tab';
      b.dataset.cat = c.id;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', 'false');
      b.textContent = c.name;
      catTabs.appendChild(b);
    });
    paintCats();
  }

  function paintCats() {
    var tabs = catTabs.querySelectorAll('.cat-tab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].dataset.cat === state.category;
      tabs[i].classList.toggle('active', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }

  function buildChips() {
    presetChips.innerHTML = '';
    chipEls = {};
    var list = PRESETS.filter(function (p) { return p.cat === state.category; });
    list.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.preset = p.id;
      b.setAttribute('aria-pressed', 'false');
      var nm = document.createElement('span');
      nm.className = 'cname';
      nm.textContent = p.name;
      var metaRow = document.createElement('span');
      metaRow.className = 'chip-meta';
      var mt = document.createElement('span');
      mt.className = 'cmeta';
      mt.textContent = p.bpm + ' BPM · ' + meterLabel(p);
      var gr = document.createElement('span');
      gr.className = 'cgrade';
      gr.hidden = true;
      metaRow.appendChild(mt); metaRow.appendChild(gr);
      b.appendChild(nm); b.appendChild(metaRow);
      presetChips.appendChild(b);
      chipEls[p.id] = b;
    });
    paintGrades();
  }

  function paintChips() {
    Object.keys(chipEls).forEach(function (id) {
      var active = (state.preset === id);
      chipEls[id].classList.toggle('active', active);
      chipEls[id].setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    paintGrades();
  }

  function paintPattern() {
    var len = state.len;
    for (var r = 0; r < TRACKS.length; r++) {
      var any = false;
      var row = cellEls[r] || [];
      for (var s = 0; s < len; s++) {
        var on = !!state.pattern[r][s];
        var el = row[s];
        if (!el) continue;
        el.classList.toggle('on', on);
        el.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (on) any = true;
      }
      if (rowEls[r]) rowEls[r].classList.toggle('is-on', any);
    }
  }

  function paintStep(step) {
    var len = state.len;
    for (var s = 0; s < len; s++) {
      var h = hcellEls[s];
      if (!h) continue;
      if (s === step) {
        h.classList.add('now');
        h.textContent = (h.dataset.dot === '1') ? '●' : h.dataset.num;
      } else {
        h.classList.remove('now');
        h.textContent = h.dataset.num;
      }
    }
    for (var r = 0; r < TRACKS.length; r++) {
      var row = cellEls[r] || [];
      for (var c2 = 0; c2 < len; c2++) {
        if (row[c2]) row[c2].classList.toggle('now', c2 === step);
      }
    }
    state.currentStep = step;
  }

  function clearStepHighlight() {
    var len = state.len;
    for (var s = 0; s < len; s++) {
      var h = hcellEls[s];
      if (!h) continue;
      h.classList.remove('now');
      h.textContent = h.dataset.num;
    }
    for (var r = 0; r < TRACKS.length; r++) {
      var row = cellEls[r] || [];
      for (var c2 = 0; c2 < len; c2++) {
        if (row[c2]) row[c2].classList.remove('now');
      }
    }
    state.currentStep = -1;
  }

  var hitTimers = {};
  function flashInstrument(id, ms, padCls) {
    var el = pieceEls[id];
    if (el) {
      el.classList.remove('hit');
      void el.getBoundingClientRect();   // 같은 피스를 연달아 쳐도 애니메이션이 다시 시작되게
      el.classList.add('hit');
      clearTimeout(hitTimers['p:' + id]);
      hitTimers['p:' + id] = setTimeout(function () { el.classList.remove('hit'); }, ms);
    }
    var pad = padEls[id];
    if (pad) {
      var cls = padCls || 'hit';
      pad.classList.add(cls);
      clearTimeout(hitTimers['d:' + id]);
      hitTimers['d:' + id] = setTimeout(function () { pad.classList.remove(cls); }, ms);
    }
  }

  // ───────────────────────── 탑뷰 SVG 장식 ─────────────────────────
  var SVG_NS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }
  function decorateKit() {
    var lathes = document.querySelectorAll('#krd_kitSvg .lathe');
    for (var i = 0; i < lathes.length; i++) {
      var g = lathes[i];
      var cx = +g.dataset.cx, cy = +g.dataset.cy, r0 = +g.dataset.r0, r1 = +g.dataset.r1;
      var n = +g.dataset.n || 36;
      for (var k = 0; k < n; k++) {
        var a = (Math.PI * 2 * k) / n;
        g.appendChild(svgEl('line', {
          x1: (cx + Math.cos(a) * r0).toFixed(1), y1: (cy + Math.sin(a) * r0).toFixed(1),
          x2: (cx + Math.cos(a) * r1).toFixed(1), y2: (cy + Math.sin(a) * r1).toFixed(1)
        }));
      }
      [0.35, 0.62, 0.86].forEach(function (f) {
        g.appendChild(svgEl('circle', { cx: cx, cy: cy, r: (r0 + (r1 - r0) * f).toFixed(1) }));
      });
    }
    var lugs = document.querySelectorAll('#krd_kitSvg .lugs');
    for (var j = 0; j < lugs.length; j++) {
      var lg = lugs[j];
      var lcx = +lg.dataset.cx, lcy = +lg.dataset.cy, lr = +lg.dataset.r;
      var ln = +lg.dataset.n || 6, ls = +lg.dataset.size || 2;
      for (var m = 0; m < ln; m++) {
        var la = (Math.PI * 2 * m) / ln + Math.PI / 6;
        lg.appendChild(svgEl('circle', {
          cx: (lcx + Math.cos(la) * lr).toFixed(1), cy: (lcy + Math.sin(la) * lr).toFixed(1), r: ls
        }));
      }
    }
  }

  // ───────────────────────── 프리셋·카테고리 ─────────────────────────
  function updateSeqTitle() {
    if (state.len === 16) seqTitle.textContent = '16스텝 리듬판';
    else if (state.beats === 3) seqTitle.textContent = '3/4 왈츠 · 12스텝 리듬판';
    else if (state.perBeat === 3) seqTitle.textContent = '12/8 셋잇단 · 12스텝 리듬판';
    else seqTitle.textContent = state.len + '스텝 리듬판';
  }

  function selectPreset(id) {
    var p = getPreset(id);
    if (!p) return;
    // 게임 모드에서 진행 중에 다른 비트를 고르면 지금 판은 정리한다
    if (state.mode === 'game' && (G.phase === 'countin' || G.phase === 'play')) stopGame(true);
    if (state.mode === 'game' && state.subview === 'lane' && (L.phase === 'countin' || L.phase === 'play')) stopLane(true);
    var prevLen = state.len, prevBeats = state.beats, prevPer = state.perBeat;
    state.preset = p.id;
    if (state.category !== p.cat) { state.category = p.cat; buildChips(); }
    state.swing = p.swing || 0;
    state.beats = p.beats || 4;
    state.perBeat = p.perBeat || 4;
    state.len = state.beats * state.perBeat;
    var geomChanged = (prevLen !== state.len || prevBeats !== state.beats || prevPer !== state.perBeat);
    state.pattern = patternFromSteps(p.steps, state.len);
    if (geomChanged) {
      buildSeq();
      cancelFill(true);
      if (state.playing) {
        nextStep = 0; nextBar = 0; queue.length = 0;
        if (ctx) nextTime = Math.max(nextTime, ctx.currentTime + 0.05);
      }
    }
    if (state.mode === 'game') setBpm(G.mult ? speedTargetFor(p, G.mult) : p.bpm);   // v3.2: 배속 선택을 새 비트에도 유지
    else if (state.autoBpm) setBpm(p.bpm);
    paintPattern();
    paintChips();
    paintCats();
    updateGameInfo();
    pointText.textContent = p.point;
    rhythmPoint.dataset.preset = p.id;
    pointBpm.textContent = '권장 BPM ' + p.bpm;
    pointBpm.hidden = false;
    pointGuitar.textContent = '🎸 기타 주법: ' + p.guitar;
    pointGuitar.hidden = false;
    updateApplyBtn();
    updateSeqTitle();
    paintLaneMeta();
    if (state.subview === 'lane') drawLane();
  }

  function selectCategory(catId) {
    if (state.category === catId) { paintCats(); return; }
    state.category = catId;
    buildChips();
    paintCats();
    var list = PRESETS.filter(function (p) { return p.cat === catId; });
    if (list.length) selectPreset(list[0].id);
  }

  function markCustom() {
    state.preset = null;
    paintChips();
    rhythmPoint.dataset.preset = 'custom';
    pointText.textContent = '직접 만든 리듬이에요! 칸을 다시 누르면 고치고, 드럼 세트를 두드려도 돼요.';
    pointBpm.hidden = true;
    pointGuitar.hidden = true;
    applyBpmBtn.hidden = true;
  }

  function clearPattern() {
    state.pattern = emptyPattern();
    state.preset = null;
    state.swing = 0;
    cancelFill(true);
    paintPattern();
    paintChips();
    rhythmPoint.dataset.preset = 'none';
    pointText.textContent = '패턴을 비웠어요. 칸을 찍거나 드럼 세트를 두드려 나만의 리듬을 만들어 보세요.';
    pointBpm.hidden = true;
    pointGuitar.hidden = true;
    applyBpmBtn.hidden = true;
  }

  // ───────────────────────── BPM · TAP · 권장 BPM ─────────────────────────
  function setBpm(v) {
    if (gameLocked()) return;               // v3.2: 게임 플레이 중에는 속도를 바꿀 수 없어요
    v = Math.round(Number(v));
    if (!isFinite(v)) return;
    v = Math.max(60, Math.min(160, v));
    state.bpm = v;
    bpmSlider.value = String(v);
    bpmValue.textContent = String(v);
    var pct = ((v - 60) / (160 - 60)) * 100;
    bpmSlider.style.setProperty('--pct', pct.toFixed(1) + '%');
    paintSpeedUI();
    updateApplyBtn();
  }

  // ── v3.2: 🎮 리듬 게임 속도 조절 (원터치 배속 칩 · BPM 슬라이더 · HUD 속도 배지) ──
  function gameLocked() {
    if (state.mode !== 'game') return false;
    if (state.subview === 'lane') return (L.phase === 'countin' || L.phase === 'play');
    if (state.subview === 'quiz') return false;
    return (G.phase === 'countin' || G.phase === 'play');
  }
  function clampBpm(v) {
    v = Math.round(Number(v));
    if (!isFinite(v)) v = 84;
    return Math.max(60, Math.min(160, v));
  }
  function speedTargetFor(p, mult) {
    return clampBpm((p ? p.bpm : state.bpm) * mult);
  }
  function multLabel(r) { return '×' + (Math.round(r * 100) / 100).toFixed(2); }
  function multForBpm(p, bpm) {
    if (!p) return null;
    var ms = [0.75, 1, 1.25];
    for (var i = 0; i < ms.length; i++) if (speedTargetFor(p, ms[i]) === bpm) return ms[i];
    return null;
  }
  function paintSpeedUI() {
    if (!gameBpmVal) return;
    var p = getPreset(state.preset);
    var locked = gameLocked();
    var base = p ? p.bpm : state.bpm;
    var pct = ((state.bpm - 60) / (160 - 60)) * 100;
    gameBpmSlider.value = String(state.bpm);
    gameBpmSlider.style.setProperty('--pct', pct.toFixed(1) + '%');
    gameBpmVal.textContent = String(state.bpm);
    var ratio = base ? (state.bpm / base) : 1;
    if (gameSpeedMult) {
      gameSpeedMult.textContent = multLabel(ratio);
      gameSpeedMult.classList.toggle('on', !!(p && Math.abs(ratio - 1) > 0.004));
    }
    [[speedSlowBtn, 0.75], [speedNormBtn, 1], [speedFastBtn, 1.25]].forEach(function (pair) {
      var btn = pair[0]; if (!btn) return;
      var on = !!(p && state.bpm === speedTargetFor(p, pair[1]));
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.disabled = locked || !p;
    });
    gameBpmSlider.disabled = locked;
    if (gameBpmDown) gameBpmDown.disabled = locked;
    if (gameBpmUp) gameBpmUp.disabled = locked;
    if (gameSpeedBlock) gameSpeedBlock.classList.toggle('locked', locked);
    if (gameSpeedNote) {
      if (locked) gameSpeedNote.textContent = '🔒 게임 중에는 속도를 바꿀 수 없어요 — ⏹ 그만하기 후 조절';
      else if (p) gameSpeedNote.textContent = '권장 ' + p.bpm + ' BPM 기준 · 🐢 ' + speedTargetFor(p, 0.75) + ' · ● ' + speedTargetFor(p, 1) + ' · 🐇 ' + speedTargetFor(p, 1.25);
      else gameSpeedNote.textContent = '드럼 비트를 고르면 권장 BPM 기준 배속이 바로 적용돼요';
    }
    if (hudSpeedVal) hudSpeedVal.textContent = state.bpm + ' BPM';
    if (hudSpeedMul) hudSpeedMul.textContent = multLabel(ratio);
    if (hudSpeedBtn) {
      hudSpeedBtn.disabled = locked;
      hudSpeedBtn.classList.toggle('locked', locked);
      hudSpeedBtn.setAttribute('aria-label', locked
        ? '게임 중에는 속도를 바꿀 수 없어요 (' + state.bpm + ' BPM)'
        : '게임 속도 ' + state.bpm + ' BPM — 눌러서 조절');
    }
    paintLaneMeta();     // v4.0: 노트 레인 정보줄의 BPM 표시도 같이 갱신
  }
  function applySpeedMult(mult) {
    if (gameLocked()) { toast('게임 중에는 속도를 바꿀 수 없어요'); return; }
    var p = getPreset(state.preset);
    if (!p) { toast('먼저 드럼 비트를 골라 주세요'); return; }
    G.mult = mult;
    setBpm(speedTargetFor(p, mult));
    var label = mult === 0.75 ? '🐢 느리게 0.75×' : (mult === 1.25 ? '🐇 빠르게 1.25×' : '보통 1.0×');
    toast('속도 ' + label + ' · ' + state.bpm + ' BPM');
  }
  function setGameBpm(v) {
    if (gameLocked()) { toast('게임 중에는 속도를 바꿀 수 없어요'); return; }
    setBpm(v);
    G.mult = multForBpm(getPreset(state.preset), state.bpm);
    paintSpeedUI();
  }
  function jumpToSpeed() {
    if (gameLocked()) return;
    if (gameSpeedBlock) {
      try { gameSpeedBlock.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { gameSpeedBlock.scrollIntoView(); }
      gameSpeedBlock.classList.remove('pulse');
      void gameSpeedBlock.offsetWidth;
      gameSpeedBlock.classList.add('pulse');
      setTimeout(function () { gameSpeedBlock.classList.remove('pulse'); }, 1600);
    }
    setTimeout(function () {
      if (gameBpmSlider && !gameBpmSlider.disabled) { try { gameBpmSlider.focus({ preventScroll: true }); } catch (e) {} }
    }, 450);
    toast('속도 조절 — 🐢 느리게 · 보통 · 🐇 빠르게 또는 슬라이더로 바꿔요');
  }

  function updateApplyBtn() {
    var p = getPreset(state.preset);
    if (!p) { applyBpmBtn.hidden = true; return; }
    applyBpmBtn.hidden = false;
    if (state.bpm === p.bpm) {
      applyBpmBtn.disabled = true;
      applyBpmBtn.textContent = '권장 BPM 적용됨';
    } else {
      applyBpmBtn.disabled = false;
      applyBpmBtn.textContent = '권장 ' + p.bpm + ' BPM 적용';
    }
  }

  var taps = [];
  function tapTempo() {
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    if (taps.length && (now - taps[taps.length - 1]) > 2000) taps = [];
    taps.push(now);
    if (taps.length > 6) taps.shift();
    if (taps.length >= 2) {
      var sum = 0;
      for (var i = 1; i < taps.length; i++) sum += (taps[i] - taps[i - 1]);
      var avg = sum / (taps.length - 1);
      var b = Math.round(60000 / avg);
      setBpm(Math.max(60, Math.min(160, b)));
    }
    tapBtn.classList.add('pulse');
    setTimeout(function () { tapBtn.classList.remove('pulse'); }, 110);
  }

  // ───────────────────────── 드럼 두드리기 ─────────────────────────
  function hitInstrument(id) {
    if (!BY_ID[id]) return;
    ensureCtx();
    trigger(id, undefined, 1);
    flashInstrument(id, 300);
    if (state.mode === 'game') gameTap(id);
    if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) {} }
  }

  // ───────────────────────── 필인 ─────────────────────────
  function requestFill() {
    if (!state.playing || !ctx) return;
    if (state.fillArmed) {
      toast('이미 필인이 예약되어 있어요! 이어서 들어갑니다 🔥');
      return;
    }
    var len = state.len, per = state.perBeat;
    var bar = nextBar;
    // 지금 마디의 필인 자리(마지막 박)가 이미 예약됐으면 다음 마디에 필인
    if (nextStep >= len - per) bar = nextBar + 1;
    state.fillBar = bar;
    state.fillArmed = true;
    state.fillRequests++;
    updateTransportUI();
    toast('🔥 다음 마디 끝에 필인이 들어가요!');
  }

  // ───────────────────────── 보기 전환 (탑뷰 / 패드) ─────────────────────────
  function setView(v) {
    state.view = (v === 'pad') ? 'pad' : 'top';
    var top = state.view === 'top';
    topPane.hidden = !top;
    padPane.hidden = top;
    viewTopBtn.classList.toggle('active', top);
    viewPadBtn.classList.toggle('active', !top);
    viewTopBtn.setAttribute('aria-pressed', top ? 'true' : 'false');
    viewPadBtn.setAttribute('aria-pressed', top ? 'false' : 'true');
    if (drumTitle) drumTitle.innerHTML = top ? '🥁 드럼 세트 <span class="t">탑뷰</span>' : '🔊 드럼 패드 <span class="t">9칸</span>';
    if (drumHint) drumHint.textContent = top ? '두드리면 바로 소리!' : '패드를 두드리면 바로 소리!';
  }

  // ═════════════════════ v3 · 🎮 리듬 게임 (탑뷰 따라 치기) ═════════════════════
  var DIFFS = [
    { id: 'intro', name: '입문',   tracks: ['kick', 'snare', 'rim'],                     badge: '입문: 킥 · 스네어 2개만 치면 돼요!', note: '입문 — 킥 + 스네어(림샷)만 내가 치고, 나머지는 반주로 들려요. 아래 양엄지 버튼으로도 칠 수 있어요! · 판정 PERFECT ±150ms · GOOD ±280ms' },
    { id: 'basic', name: '초급',   tracks: ['kick', 'snare', 'rim', 'hhc', 'hho'],        badge: '초급: 킥 · 스네어 · 하이햇', note: '초급 — 킥 + 스네어(림샷) + 닫힘/열림 하이햇까지 내가 쳐요. · 판정 PERFECT ±120ms · GOOD ±220ms' },
    { id: 'full',  name: '풀세트', tracks: TRACKS.slice(),                               badge: '풀세트: 모든 북·심벌', note: '풀세트 — 선택한 비트의 모든 트랙(심벌·탐 포함)을 내가 쳐요. 위 탑뷰 드럼 세트를 직접 두드려요! · 판정 PERFECT ±85ms · GOOD ±170ms' }
  ];
  // v3.3: 난이도별 초보 친화 판정 — 입문 ±150/280ms · 초급 ±120/220ms · 풀세트 ±85/170ms
  var DIFF_JUDGE = {
    intro: { perfect: 0.150, good: 0.280 },
    basic: { perfect: 0.120, good: 0.220 },
    full:  { perfect: 0.085, good: 0.170 }
  };
  function judgeWin() { return DIFF_JUDGE[G.diff] || DIFF_JUDGE.full; }
  var G_P_SCORE = 100;
  var G_G_SCORE = 60;
  var LS_RECORDS = 'kitarun_drum_v3_records';
  var LS_SYNC = 'kitarun_drum_v3_sync';
  var LS_HELP = 'kitarun_drum_v3_help_seen';
  var LS_THUMB = 'kitarun_drum_v3_thumb_mode';
  var LS_METRO = 'kitarun_drum_v3_metro';
  // v3.3: 양엄지 버튼 정의 — 버튼 하나가 여러 트랙(스네어+림샷 / 닫힘+열림 하이햇)을 함께 판정한다
  var THUMB_BTNS = [
    { id: 'thSnare', group: 'snare', inst: 'snare', insts: ['snare', 'rim'], el: null, ring: null, active: false, wasDue: false, scale: 0, remMs: null },
    { id: 'thHihat', group: 'hh',    inst: 'hhc',   insts: ['hhc', 'hho'],   el: null, ring: null, active: false, wasDue: false, scale: 0, remMs: null },
    { id: 'thKick',  group: 'kick',  inst: 'kick',  insts: ['kick'],         el: null, ring: null, active: false, wasDue: false, scale: 0, remMs: null }
  ];
  var THUMB_DEFS = { intro: ['snare', 'kick'], basic: ['snare', 'hh', 'kick'], full: [] };
  // 반주(자동) 피스에 붙는 [자동] 태그 위치 (탑뷰 SVG viewBox 400×530 · 태그 중심 좌표)
  var AUTO_TAG_POS = {
    crash: [82, 137], ride: [308, 150], htom: [146, 202], ltom: [254, 211],
    hho: [70, 370], hhc: [70, 313]
  };

  // 예고 링의 목표 테두리 (탑뷰 SVG viewBox 400×530 좌표)
  var TARGET_GEOM = {
    crash: { type: 'c', cx: 82,  cy: 92,  r: 62 },
    ride:  { type: 'c', cx: 308, cy: 98,  r: 74 },
    htom:  { type: 'c', cx: 146, cy: 220, r: 48 },
    ltom:  { type: 'c', cx: 254, cy: 228, r: 54 },
    hho:   { type: 'c', cx: 70,  cy: 330, r: 56 },
    hhc:   { type: 'c', cx: 70,  cy: 330, r: 28 },
    snare: { type: 'c', cx: 200, cy: 348, r: 47 },
    rim:   { type: 'c', cx: 200, cy: 348, r: 64 },
    kick:  { type: 'r', cx: 200, cy: 471, x: 92, y: 428, w: 216, h: 86, rx: 24 }
  };

  var G = {
    phase: 'idle', diff: 'intro', bars: 4, syncMs: 0, syncSec: 0,
    tStart: 0, t0: 0, tEnd: 0, beatDur: 0, stepDur: 0, barDur: 0,
    notes: [], back: [], backPtr: 0,
    total: 0, judged: 0, perfect: 0, good: 0, miss: 0, score: 0, combo: 0, maxCombo: 0,
    curBar: 0, countNum: -1, lastJudge: null, result: null,
    records: {}, metroScheduled: 0
  };
  var gRaf = null;
  var metroVoices = [];

  function getDiff(id) {
    for (var i = 0; i < DIFFS.length; i++) if (DIFFS[i].id === id) return DIFFS[i];
    return DIFFS[0];
  }
  function gradeOf(acc) { return acc >= 90 ? 'S' : acc >= 80 ? 'A' : acc >= 65 ? 'B' : 'C'; }
  function gradeRank(g) { return ({ C: 1, B: 2, A: 3, S: 4 })[g] || 0; }
  function accuracyNow() {
    if (!G.judged) return 100;
    return (G.perfect * 100 + G.good * G_G_SCORE) / G.judged;
  }

  // localStorage (기록·싱크 보정·게임 방법 자동 열기 1회)
  function helpSeen() {
    try { return localStorage.getItem(LS_HELP) === '1'; } catch (e) { return true; }
  }
  function saveHelpSeen(on) {
    try {
      if (on) localStorage.setItem(LS_HELP, '1');
      else localStorage.removeItem(LS_HELP);
    } catch (e) {}
  }
  function loadRecords() {
    try {
      var raw = localStorage.getItem(LS_RECORDS);
      var o = raw ? JSON.parse(raw) : {};
      G.records = (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { G.records = {}; }
  }
  function saveRecords() {
    try { localStorage.setItem(LS_RECORDS, JSON.stringify(G.records)); } catch (e) {}
  }
  function loadSync() {
    try {
      var v = parseInt(localStorage.getItem(LS_SYNC), 10);
      if (isFinite(v)) G.syncMs = Math.max(-150, Math.min(150, v));
    } catch (e) {}
    G.syncSec = G.syncMs / 1000;
  }
  function saveSync() {
    try { localStorage.setItem(LS_SYNC, String(G.syncMs)); } catch (e) {}
  }
  // v3.3: 양엄지 버튼 · 메트로놈 환경설정 (둘 다 기본 ON)
  function loadPrefs() {
    try {
      var t = localStorage.getItem(LS_THUMB);
      state.thumb = (t === null || t === undefined) ? true : (t === '1');
      var m = localStorage.getItem(LS_METRO);
      state.metro = (m === null || m === undefined) ? true : (m === '1');
    } catch (e) { state.thumb = true; state.metro = true; }
  }
  function savePrefs() {
    try {
      localStorage.setItem(LS_THUMB, state.thumb ? '1' : '0');
      localStorage.setItem(LS_METRO, state.metro ? '1' : '0');
    } catch (e) {}
  }
  function paintSync() {
    if (!syncSlider || !syncVal) return;
    syncSlider.value = String(G.syncMs);
    syncVal.textContent = (G.syncMs > 0 ? '+' : '') + G.syncMs + 'ms';
  }
  function recordBetter(a, b) {
    if (!b) return true;
    if (gradeRank(a.grade) !== gradeRank(b.grade)) return gradeRank(a.grade) > gradeRank(b.grade);
    if (a.acc !== b.acc) return a.acc > b.acc;
    return a.score > b.score;
  }

  // ── v3.1: 칠 북만 밝게 (현재 난이도에서 내가 치는 피스 외에는 [자동] 태그 + 은은하게) ──
  function paintActivePieces() {
    var game = state.mode === 'game';
    var active = game ? getDiff(G.diff).tracks : null;
    TRACKS.forEach(function (id) {
      var el = pieceEls[id];
      if (!el) return;
      el.classList.toggle('dim', !!(game && active.indexOf(id) < 0));
    });
  }
  function paintDiffBadge() {
    if (diffBadge) diffBadge.textContent = getDiff(G.diff).badge;
    paintActivePieces();
  }

  // 프리셋 칩 옆 최고 등급 배지 (현재 난이도 기준 · 32종 × 3난이도)
  function paintGrades() {
    Object.keys(chipEls).forEach(function (id) {
      var chip = chipEls[id];
      var el = chip.querySelector ? chip.querySelector('.cgrade') : null;
      if (!el) return;
      var rec = G.records[id + '|' + G.diff];
      if (rec && rec.grade) {
        el.hidden = false;
        el.textContent = rec.grade;
        el.className = 'cgrade g-' + rec.grade;
        el.setAttribute('title', '최고 기록 ' + rec.grade + ' · ' + rec.score + '점 (정확도 ' + rec.acc + '%)');
        el.setAttribute('aria-label', '최고 등급 ' + rec.grade);
      } else {
        el.hidden = true;
        el.textContent = '';
        el.className = 'cgrade';
        el.removeAttribute('title');
      }
    });
  }

  // 32종 비트 자동 채보: 패턴의 스텝 → 절대 시각(sec). 스윙은 스케줄러와 같은 방식으로 누적.
  function chartFor(p, diffId, bpm, bars) {
    var per = p.perBeat || 4;
    var len = (p.beats || 4) * per;
    var d = 60 / bpm / per;
    var swing = p.swing || 0;
    function off(n) { return (swing > 0 && per === 4 && (n % 4) >= 2) ? swing : 0; }
    var st = [0];
    for (var n = 1; n < len; n++) st[n] = st[n - 1] + d * (1 + off(n) - off(n - 1));
    var barDur = len * d;
    var mine = getDiff(diffId).tracks;
    var notes = [], back = [];
    for (var b = 0; b < bars; b++) {
      for (var s = 0; s < len; s++) {
        var t = b * barDur + st[s];
        for (var r = 0; r < TRACKS.length; r++) {
          var id = TRACKS[r];
          if (!(p.steps[id] && p.steps[id].indexOf(s) >= 0)) continue;
          if (mine.indexOf(id) >= 0) notes.push({ inst: id, bar: b, step: s, t: t });
          else back.push({ inst: id, bar: b, step: s, t: t });
        }
      }
    }
    back.sort(function (a, b2) { return a.t - b2.t; });
    return { notes: notes, back: back, barDur: barDur, beatDur: 60 / bpm, stepDur: d, len: len };
  }

  // ── 예고 링 ──
  function clearRings() {
    if (gameRings) gameRings.innerHTML = '';
  }
  function buildRings(notes) {
    clearRings();
    notes.forEach(function (n) {
      var geo = TARGET_GEOM[n.inst];
      if (!geo || !gameRings) return;
      var grp = svgEl('g', { 'class': 'note-ring', 'data-inst': n.inst });
      var tgt, shr;
      if (geo.type === 'r') {
        tgt = svgEl('rect', { 'class': 'ring-target', x: geo.x, y: geo.y, width: geo.w, height: geo.h, rx: geo.rx });
        shr = svgEl('rect', { 'class': 'ring-shrink', x: geo.x, y: geo.y, width: geo.w, height: geo.h, rx: geo.rx });
      } else {
        tgt = svgEl('circle', { 'class': 'ring-target', cx: geo.cx, cy: geo.cy, r: geo.r });
        shr = svgEl('circle', { 'class': 'ring-shrink', cx: geo.cx, cy: geo.cy, r: geo.r });
      }
      grp.appendChild(tgt); grp.appendChild(shr);
      gameRings.appendChild(grp);
      n.el = grp; n.shrink = shr; n.geo = geo; n.shown = false; n.snapped = false; n.lastScale = 0;
    });
  }
  function hideRing(n, flashClass) {
    if (!n.el) return;
    n.el.classList.remove('show', 'snap');
    n.shown = false;
    if (flashClass) {
      n.el.classList.add(flashClass);
      (function (el, cls) { setTimeout(function () { el.classList.remove(cls); }, 190); })(n.el, flashClass);
    }
  }
  function updateRings(now) {
    var ahead = G.beatDur;
    var win = judgeWin();
    for (var i = 0; i < G.notes.length; i++) {
      var n = G.notes[i];
      if (!n.el || n.judged) continue;
      var dt = n.at - now;
      if (dt <= ahead && dt >= -win.good) {
        if (!n.shown) { n.shown = true; n.el.classList.add('show'); }
        var frac = Math.max(0, Math.min(1, dt / ahead));
        var s = 1 + 0.55 * frac;          // 1박 전 1.55배 → 겹치는 순간 1.0배
        n.lastScale = Math.round(s * 1000) / 1000;
        n.shrink.setAttribute('transform',
          'translate(' + n.geo.cx + ' ' + n.geo.cy + ') scale(' + s.toFixed(3) + ') translate(' + (-n.geo.cx) + ' ' + (-n.geo.cy) + ')');
        if (!n.snapped && dt <= 0.022) { n.snapped = true; n.el.classList.add('snap'); }
        if (n.snapped && dt > 0.06) { n.snapped = false; n.el.classList.remove('snap'); }
      } else if (n.shown) {
        n.shown = false; n.el.classList.remove('show', 'snap');
      }
    }
  }

  // ── 판정 · HUD ──
  function flashJudge(res) {
    if (!judgeFlash) return;
    judgeFlash.textContent = res;
    judgeFlash.className = 'judge-flash ' + res.toLowerCase();
    void judgeFlash.offsetWidth;
    judgeFlash.classList.add('show');
  }
  function bumpStat(el) {
    if (!el || !el.parentNode) return;
    var p = el.parentNode;
    p.classList.remove('bump');
    void p.offsetWidth;
    p.classList.add('bump');
  }
  function updateHud(bump) {
    if (!hudScore) return;
    hudScore.textContent = String(G.score);
    hudCombo.textContent = String(G.combo);
    hudBars.textContent = (G.curBar < 0 ? 0 : G.curBar) + '/' + G.bars;
    hudAcc.textContent = (G.judged ? Math.round(accuracyNow()) : 100) + '%';
    if (bump) { bumpStat(hudScore); bumpStat(hudCombo); }
  }
  function updateGameButtons() {
    if (!gameStartBtn) return;
    var playing = (G.phase === 'countin' || G.phase === 'play');
    gameStartBtn.disabled = playing;
    gameStopBtn.disabled = !playing;
    gameStartBtn.textContent = (G.phase === 'result') ? '▶ 다시 시작' : '▶ 시작';
  }
  function updateGameInfo() {
    if (!diffNote) return;
    if (state.mode === 'game' && state.subview === 'lane') { diffNote.textContent = laneInfoText(); return; }
    var d = getDiff(G.diff);
    var txt = d.note;
    if (state.mode === 'game') {
      var p = getPreset(state.preset);
      if (p) {
        var ch = chartFor(p, G.diff, state.bpm, G.bars);
        txt += ' · 이 비트 노트 ' + ch.notes.length + '개';
      }
    }
    diffNote.textContent = txt;
  }

  function judge(n, res, now) {
    if (n.judged) return;
    n.judged = true;
    n.result = res;
    if (res === 'PERFECT') { G.perfect++; G.score += G_P_SCORE; G.combo++; }
    else if (res === 'GOOD') { G.good++; G.score += G_G_SCORE; G.combo++; }
    else { G.miss++; G.combo = 0; }
    if (G.combo > G.maxCombo) G.maxCombo = G.combo;
    G.judged++;
    G.lastJudge = {
      inst: n.inst, res: res, bar: n.bar, step: n.step,
      rawMs: Math.round((now - n.time) * 1000),
      adjMs: Math.round((now - n.at) * 1000),
      syncMs: G.syncMs
    };
    if (res === 'MISS') hideRing(n, 'miss');
    else hideRing(n, 'hit');
    flashJudge(res);
    updateHud(true);
  }
  function processMisses(now) {
    var win = judgeWin();
    for (var i = 0; i < G.notes.length; i++) {
      var n = G.notes[i];
      if (n.judged) continue;
      if (now > n.at + win.good) judge(n, 'MISS', now);
    }
  }
  // 탑뷰 피스 터치·양엄지 버튼 → 그 순간 가장 가까운 내 노트를 판정 (벌점 없는 빈 터치는 그냥 소리만)
  function gameTapGroup(insts, hitInst) {
    if (G.phase !== 'play' || !ctx) return;
    var win = judgeWin();
    var now = ctx.currentTime;
    var best = null, bestAbs = 1e9;
    for (var i = 0; i < G.notes.length; i++) {
      var n = G.notes[i];
      if (n.judged || insts.indexOf(n.inst) < 0) continue;
      if (n.at - now > win.good) continue;
      var ab = Math.abs(now - n.at);
      if (ab <= win.good && ab < bestAbs) { best = n; bestAbs = ab; }
    }
    if (!best) return;
    judge(best, bestAbs <= win.perfect ? 'PERFECT' : 'GOOD', now);
    if (hitInst && best.inst !== hitInst) flashInstrument(best.inst, 300);
  }
  function gameTap(id) { gameTapGroup([id], id); }

  // ── v3.3: 양엄지 버튼 ──
  function thumbVisible() {
    return state.mode === 'game' && state.subview === 'top' && state.thumb && G.diff !== 'full';
  }
  function resetThumbRings() {
    THUMB_BTNS.forEach(function (b) {
      b.active = false; b.wasDue = false; b.scale = 0; b.remMs = null;
      if (!b.el) return;
      b.el.classList.remove('due', 'snap', 'down');
      if (b.ring) b.ring.style.transform = '';
    });
  }
  function paintThumbPad() {
    var game = state.mode === 'game';
    var show = thumbVisible();
    var group = THUMB_DEFS[G.diff] || [];
    if (thumbPad) {
      thumbPad.hidden = !show;
      thumbPad.classList.toggle('cols-2', group.length === 2);
      thumbPad.classList.toggle('cols-3', group.length === 3);
    }
    rootEl.classList.toggle('has-thumbs', !!show);
    THUMB_BTNS.forEach(function (b) {
      var on = show && group.indexOf(b.group) >= 0;
      if (b.el) {
        b.el.hidden = !on;
        if (!on) { b.el.classList.remove('due', 'snap', 'down'); if (b.ring) b.ring.style.transform = ''; b.active = false; b.wasDue = false; }
      }
    });
    if (thumbNote) {
      var showNote = game && state.subview === 'top' && !show;
      thumbNote.hidden = !showNote;
      if (showNote) {
        thumbNote.textContent = (G.diff === 'full')
          ? '풀세트는 위 탑뷰 드럼 세트를 직접 두드려요!'
          : '🎮 엄지 버튼 OFF — 위 탑뷰 드럼 세트를 직접 두드려요!';
      }
    }
    if (thumbToggle) {
      var locked = gameLocked();
      thumbToggle.disabled = locked;
      thumbToggle.classList.toggle('on', state.thumb);
      thumbToggle.setAttribute('aria-pressed', state.thumb ? 'true' : 'false');
      var bb = thumbToggle.querySelector('b');
      if (bb) bb.textContent = state.thumb ? 'ON' : 'OFF';
      thumbToggle.setAttribute('aria-label', (state.thumb ? '엄지 버튼 켜짐 — 누르면 끄기' : '엄지 버튼 꺼짐 — 누르면 켜기') + (locked ? ' (게임 중에는 그만하기 후)' : ''));
    }
  }
  function setThumb(on) {
    if (gameLocked()) { toast('게임 중에는 바꿀 수 없어요 — ⏹ 그만하기 후 조절'); return; }
    state.thumb = !!on;
    savePrefs();
    paintThumbPad();
    toast(state.thumb ? '🎮 엄지 버튼 ON — 아래 큰 버튼으로 쳐요!' : '🎮 엄지 버튼 OFF — 위 탑뷰 드럼 세트를 직접 두드려요');
  }
  function thumbHit(def) {
    if (!def || !BY_ID[def.inst]) return;
    ensureCtx();
    trigger(def.inst, undefined, 1);
    flashInstrument(def.inst, 300);
    var el = def.el;
    if (el) {
      el.classList.remove('jhit');
      void el.offsetWidth;
      el.classList.add('jhit');
      clearTimeout(hitTimers['t:' + def.id]);
      hitTimers['t:' + def.id] = setTimeout(function () { el.classList.remove('jhit'); }, 250);
    }
    if (state.mode === 'game') gameTapGroup(def.insts, def.inst);
    if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) {} }
  }
  // 양엄지 버튼 테두리에도 탑뷰와 같은 예고 링(점선 타깃 + 수축 링)을 동시에 표시
  function updateThumbRings(now) {
    if (!thumbVisible()) return;
    var win = judgeWin();
    var ahead = G.beatDur;
    for (var bi = 0; bi < THUMB_BTNS.length; bi++) {
      var b = THUMB_BTNS[bi];
      if (!b.el || b.el.hidden) continue;
      var best = null;
      for (var i = 0; i < G.notes.length; i++) {
        var n = G.notes[i];
        if (n.judged) continue;
        if (b.insts.indexOf(n.inst) < 0) continue;
        best = n; break;   // G.notes 는 시간순 → 이 버튼이 칠 다음 노트
      }
      if (!best) {
        b.el.classList.remove('due', 'snap');
        if (b.ring) b.ring.style.transform = '';
        b.wasDue = false; b.active = false; b.scale = 0; b.remMs = null;
        continue;
      }
      var dt = best.at - now;
      if (dt <= ahead && dt >= -win.good) {
        if (!b.wasDue) { b.wasDue = true; b.el.classList.add('due'); }
        var frac = Math.max(0, Math.min(1, dt / ahead));
        var s = 1 + 0.30 * frac;
        b.scale = Math.round(s * 1000) / 1000;
        b.remMs = Math.round(dt * 1000);
        if (b.ring) b.ring.style.transform = 'scale(' + s.toFixed(3) + ')';
        b.el.classList.toggle('snap', dt <= 0.022);
        b.active = true;
      } else {
        b.el.classList.remove('due', 'snap');
        if (b.ring) b.ring.style.transform = '';
        b.wasDue = false; b.active = false; b.scale = 0; b.remMs = null;
      }
    }
  }

  // ── v3.3: 메트로놈 클릭 가이드음 (1박 높게 · 2·3·4박 부드럽게, 아주 은은한 볼륨) ──
  function metroClick(when, accent) {
    if (!ctx) return;
    var t = Math.max(when, ctx.currentTime);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1397 : 880, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(accent ? 0.15 : 0.08, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (accent ? 0.06 : 0.045));
    osc.connect(g); g.connect(master);
    try { osc.start(t); } catch (e) { return; }
    try { osc.stop(t + 0.09); } catch (e) {}
    var v = { osc: osc, gain: g, when: when };
    metroVoices.push(v);
    G.metroScheduled = (G.metroScheduled || 0) + 1;
    osc.onended = function () { var i = metroVoices.indexOf(v); if (i >= 0) metroVoices.splice(i, 1); };
  }
  function killMetro() {
    if (!ctx) { metroVoices = []; return; }
    var now = ctx.currentTime;
    metroVoices.slice().forEach(function (v) {
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setValueAtTime(0.0001, now);
        v.osc.stop(now + 0.02);
      } catch (e) {}
    });
    metroVoices = [];
  }
  function scheduleMetroFrom(k0) {
    if (!state.metro || !ctx) return;
    if (G.phase !== 'countin' && G.phase !== 'play') return;
    var p = getPreset(state.preset);
    var bpb = p ? (p.beats || 4) : 4;
    var total = 4 + G.bars * bpb;
    var start = Math.max(0, k0 || 0);
    for (var k = start; k < total; k++) {
      var accent = (k < 4) ? (k === 0) : (((k - 4) % bpb) === 0);   // 1박은 높고 선명, 2·3·4박은 부드럽게
      metroClick(G.tStart + k * G.beatDur, accent);
    }
  }
  function setMetro(on) {
    state.metro = !!on;
    savePrefs();
    if (!state.metro) {
      killMetro();
      toast('🥁 메트로놈 OFF');
    } else {
      if ((G.phase === 'countin' || G.phase === 'play') && ctx) {
        var k = Math.max(0, Math.ceil((ctx.currentTime - G.tStart) / G.beatDur));
        scheduleMetroFrom(k);
      }
      if ((L.phase === 'countin' || L.phase === 'play') && ctx) {     // v4.0: 노트 레인 플레이 중에도 남은 박부터 다시 예약
        var k2 = Math.max(0, Math.ceil((ctx.currentTime - L.tStart) / L.beatDur));
        laneMetroFrom(k2);
      }
      toast('🥁 메트로놈 ON — 박마다 딸깍 소리로 박자를 알려줘요');
    }
    paintToggles();
  }
  function paintToggles() {
    if (metroToggle) {
      metroToggle.classList.toggle('on', state.metro);
      metroToggle.setAttribute('aria-pressed', state.metro ? 'true' : 'false');
      var mb = metroToggle.querySelector('b');
      if (mb) mb.textContent = state.metro ? 'ON' : 'OFF';
      metroToggle.setAttribute('aria-label', state.metro ? '메트로놈 켜짐 — 누르면 끄기' : '메트로놈 꺼짐 — 누르면 켜기');
    }
    // v4.0: 노트 레인에도 같은 메트로놈 토글(공유 상태)
    if (laneMetroToggle) {
      var lLocked = gameLocked();
      laneMetroToggle.classList.toggle('on', state.metro);
      laneMetroToggle.setAttribute('aria-pressed', state.metro ? 'true' : 'false');
      var lb = laneMetroToggle.querySelector('b');
      if (lb) lb.textContent = state.metro ? 'ON' : 'OFF';
      laneMetroToggle.disabled = false; // 메트로놈은 플레이 중에도 켜고 끌 수 있어요(v3.3과 동일)
      laneMetroToggle.setAttribute('aria-label', (state.metro ? '메트로놈 켜짐 — 누르면 끄기' : '메트로놈 꺼짐 — 누르면 켜기') + (lLocked ? ' (메트로놈은 플레이 중에도 바꿀 수 있어요)' : ''));
    }
    paintThumbPad();
  }
  function paintHelpJudges() {
    if (!helpJudges) return;
    var rows = helpJudges.querySelectorAll('.hj-row');
    for (var i = 0; i < rows.length; i++) {
      rows[i].classList.toggle('cur', rows[i].getAttribute('data-diff') === G.diff);
    }
  }

  function showCount(n) {
    if (G.countNum === n || !countInEl) return;
    G.countNum = n;
    countInEl.hidden = false;
    countInEl.innerHTML = '<span>' + n + '</span>';
  }

  function gameLoop() {
    gRaf = null;
    if (G.phase !== 'countin' && G.phase !== 'play') return;
    if (!ctx) return;
    var now = ctx.currentTime;
    if (G.phase === 'countin') {
      var idx = Math.floor((now - G.tStart) / G.beatDur);
      if (idx >= 0) showCount(4 - Math.min(3, idx));
      if (now >= G.t0) { G.phase = 'play'; if (countInEl) countInEl.hidden = true; }
    }
    if (G.phase === 'play') {
      var bar = Math.min(G.bars, Math.floor((now - G.t0) / G.barDur) + 1);
      if (bar !== G.curBar) { G.curBar = bar; updateHud(); }
      updateRings(now);
      updateThumbRings(now);
      processMisses(now);
      while (G.backPtr < G.back.length && G.back[G.backPtr].time <= now) {
        flashInstrument(G.back[G.backPtr].inst, 130);
        G.backPtr++;
      }
      if (now >= G.tEnd) { finishGame(); return; }
    }
    gRaf = requestAnimationFrame(gameLoop);
  }

  function resetGameIdle() {
    if (gRaf) { cancelAnimationFrame(gRaf); gRaf = null; }
    G.phase = 'idle';
    G.notes = []; G.back = []; G.backPtr = 0; G.total = 0;
    G.judged = 0; G.perfect = 0; G.good = 0; G.miss = 0; G.score = 0; G.combo = 0; G.maxCombo = 0;
    G.curBar = 0; G.countNum = -1; G.lastJudge = null; G.result = null;
    if (countInEl) countInEl.hidden = true;
    clearRings();
    killMetro();
    G.metroScheduled = 0;
    resetThumbRings();
    updateHud();
    updateGameButtons();
    paintSpeedUI();               // v3.2: 정지·대기 시 속도 조절 다시 활성
    paintToggles();               // v3.3: 양엄지 버튼 · 메트로놈 토글 상태
  }

  function startGame() {
    if (state.mode !== 'game') return;
    var c = ensureCtx();
    if (!c) { toast('이 기기에서는 소리를 낼 수 없어요'); return; }
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    if (state.playing) stop();
    hideResult();
    var p = getPreset(state.preset);
    if (!p) { selectPreset('eight'); p = getPreset('eight'); }
    if (!p) return;
    // v3.2: state.bpm(설정 카드의 속도 · 배속 칩 · 슬라이더) 그대로 진행 — 시작할 때 권장 BPM으로 덮어쓰지 않음
    if (gRaf) { cancelAnimationFrame(gRaf); gRaf = null; }
    killVoices();
    G.syncSec = G.syncMs / 1000;
    var chart = chartFor(p, G.diff, state.bpm, G.bars);
    var beat = 60 / state.bpm;
    var tStart = c.currentTime + 0.14;
    var t0 = tStart + 4 * beat;
    G.beatDur = beat; G.stepDur = chart.stepDur; G.barDur = chart.barDur;
    G.tStart = tStart; G.t0 = t0; G.tEnd = t0 + G.bars * chart.barDur;
    G.notes = chart.notes.map(function (n) {
      var time = t0 + n.t;
      return { inst: n.inst, bar: n.bar, step: n.step, time: time, at: time + G.syncSec, judged: false, result: null, el: null, shrink: null, geo: null, shown: false, snapped: false, lastScale: 0 };
    });
    G.back = chart.back.map(function (b) { return { inst: b.inst, time: t0 + b.t }; });
    G.backPtr = 0;
    G.total = G.notes.length; G.judged = 0; G.perfect = 0; G.good = 0; G.miss = 0;
    G.score = 0; G.combo = 0; G.maxCombo = 0; G.curBar = 0; G.countNum = -1;
    G.lastJudge = null; G.result = null;
    G.phase = 'countin';
    buildRings(G.notes);
    // 4·3·2·1 카운트인 (림샷 클릭, "1"은 크게)
    for (var k = 0; k < 4; k++) trigger('rim', tStart + k * beat, k === 3 ? 1 : 0.78);
    // 반주 트랙은 자동으로 예약 재생
    for (var bi = 0; bi < G.back.length; bi++) trigger(G.back[bi].inst, G.back[bi].time, 0.72);
    if (countInEl) { countInEl.hidden = false; countInEl.innerHTML = ''; }
    G.countNum = -1;
    showCount(4);                 // 시작하자마자 "4"부터 크게 표시
    resetThumbRings();
    G.metroScheduled = 0;
    scheduleMetroFrom(0);         // v3.3: 카운트인·플레이 정박마다 은은한 메트로놈 클릭
    updateGameInfo();
    updateHud();
    updateGameButtons();
    paintSpeedUI();               // v3.2: 플레이 중 속도 조절 잠금(disabled)
    paintToggles();               // v3.3: 플레이 중 엄지 버튼 토글 잠금 · 메트로놈 토글은 유지
    if (!gRaf) gRaf = requestAnimationFrame(gameLoop);
  }

  function stopGame(silent) {
    if (gRaf) { cancelAnimationFrame(gRaf); gRaf = null; }
    var wasRunning = (G.phase === 'countin' || G.phase === 'play');
    if (wasRunning) killVoices();
    resetGameIdle();
    if (wasRunning && !silent) toast('리듬 게임을 그만뒀어요');
  }

  function finishGame() {
    if (gRaf) { cancelAnimationFrame(gRaf); gRaf = null; }
    var now = ctx ? ctx.currentTime : 0;
    for (var i = 0; i < G.notes.length; i++) if (!G.notes[i].judged) judge(G.notes[i], 'MISS', now);
    G.phase = 'result';
    G.curBar = G.bars;
    if (countInEl) countInEl.hidden = true;
    for (var j = 0; j < G.notes.length; j++) if (G.notes[j].el) { G.notes[j].el.classList.remove('show', 'snap', 'hit', 'miss'); G.notes[j].shown = false; }
    var acc = accuracyNow();
    var accR = Math.round(acc * 10) / 10;
    var grade = gradeOf(acc);
    var p = getPreset(state.preset);
    var key = state.preset + '|' + G.diff;
    var prev = G.records[key] || null;
    var cand = { grade: grade, score: G.score, acc: accR, maxCombo: G.maxCombo, bars: G.bars, at: Date.now() };
    var isBest = recordBetter(cand, prev);
    if (isBest) { G.records[key] = cand; saveRecords(); }
    var best = G.records[key] || cand;
    G.result = {
      preset: state.preset, presetName: p ? p.name : '', diff: G.diff, bars: G.bars,
      grade: grade, acc: accR, score: G.score, perfect: G.perfect, good: G.good, miss: G.miss,
      maxCombo: G.maxCombo, total: G.total, isBest: isBest, prevBest: !!prev,
      bestGrade: best.grade, bestScore: best.score
    };
    updateHud();
    updateGameButtons();
    paintSpeedUI();               // v3.2: 게임 끝(result) → 속도 조절 다시 활성
    killMetro();
    resetThumbRings();
    paintToggles();
    paintGrades();
    showResult(G.result);
  }

  function showResult(res) {
    if (!resultOverlay) return;
    resGrade.textContent = res.grade;
    resGrade.className = 'result-grade g-' + res.grade;
    if (res.mode === 'lane') {
      resSub.textContent = res.presetName + ' · 노트 레인 ' + res.lanesName + ' · ' + res.bars + '마디 · 정확도 ' + res.acc + '%';
      if (resultTitle) resultTitle.textContent = '⚡ 노트 레인 결과';
    } else {
      resSub.textContent = res.presetName + ' · ' + getDiff(res.diff).name + ' · ' + res.bars + '마디 · 정확도 ' + res.acc + '%';
      if (resultTitle) resultTitle.textContent = '🎮 리듬 게임 결과';
    }
    resScore.textContent = String(res.score);
    resPerfect.textContent = String(res.perfect);
    resGood.textContent = String(res.good);
    resMiss.textContent = String(res.miss);
    resCombo.textContent = String(res.maxCombo);
    if (res.isBest) resBest.textContent = (res.prevBest ? '🏆 신기록! ' : '🏆 첫 기록! ') + res.grade + ' · ' + res.score + '점';
    else resBest.textContent = '최고 기록 ' + res.bestGrade + ' · ' + res.bestScore + '점 (이번 ' + res.grade + ' · ' + res.score + '점)';
    resultOverlay.hidden = false;
    try { retryBtn.focus({ preventScroll: true }); } catch (e) {}
  }
  function hideResult() {
    if (resultOverlay) resultOverlay.hidden = true;
  }
  function closeResult() {
    hideResult();
    if (G.phase === 'result') { G.phase = 'idle'; updateGameButtons(); }
    if (L.phase === 'result') { L.phase = 'idle'; updateLaneButtons(); drawLane(); }
  }
  function retryGame() {
    hideResult();
    if (state.subview === 'lane') { startLane(); return; }
    startGame();
  }

  // ── v3.1: ❓ 게임 방법 모달 ──
  function helpOpen() { return !!(helpOverlay && !helpOverlay.hidden); }
  function openHelp() {
    if (!helpOverlay) return;
    if (G.phase === 'countin' || G.phase === 'play') stopGame(true);
    hideResult();
    if (G.phase === 'result') { G.phase = 'idle'; updateGameButtons(); }
    lastHelpFocus = document.activeElement;
    if (helpNeverChk) helpNeverChk.checked = true;
    paintHelpJudges();
    helpOverlay.hidden = false;
    try { if (helpOkBtn) helpOkBtn.focus({ preventScroll: true }); } catch (e) {}
  }
  function commitHelpSeen() {
    saveHelpSeen(!helpNeverChk || helpNeverChk.checked);
  }
  function closeHelp(start) {
    if (!helpOverlay) return;
    commitHelpSeen();
    helpOverlay.hidden = true;
    var back = lastHelpFocus; lastHelpFocus = null;
    if (back && back.focus) { try { back.focus({ preventScroll: true }); } catch (e) {} }
    if (start) {
      ensureCtx();
      startGame();
    }
  }
  // 반주(자동) 피스에 붙는 작은 [자동] 태그 생성 (게임 모드에서 흐려진 피스에만 표시)
  function buildAutoTags() {
    Object.keys(AUTO_TAG_POS).forEach(function (id) {
      var piece = pieceEls[id];
      if (!piece) return;
      var pos = AUTO_TAG_POS[id];
      var g = svgEl('g', { 'class': 'auto-tag', 'aria-hidden': 'true' });
      g.appendChild(svgEl('rect', {
        'class': 'at-pill', x: (pos[0] - 15).toFixed(1), y: (pos[1] - 7.5).toFixed(1), width: 30, height: 15, rx: 7.5
      }));
      var t = svgEl('text', { 'class': 'at-txt', x: pos[0], y: (pos[1] + 3.8).toFixed(1) });
      t.textContent = '자동';
      g.appendChild(t);
      piece.appendChild(g);
    });
  }
  function nextBeat() {
    var idx = -1;
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === state.preset) { idx = i; break; }
    var nxt = PRESETS[(idx + 1) % PRESETS.length];
    hideResult();
    if (G.phase === 'result') G.phase = 'idle';
    if (L.phase === 'result') L.phase = 'idle';
    selectPreset(nxt.id);
    toast('다음 비트 · ' + nxt.name);
    if (state.subview === 'lane') { startLane(); return; }
    startGame();
  }

  // ── 난이도 · 마디 · 싱크 보정 ──
  function setDiff(id) {
    if (G.phase === 'countin' || G.phase === 'play') { toast('게임 중에는 난이도를 바꿀 수 없어요'); return; }
    G.diff = getDiff(id).id;
    [[diffIntroBtn, 'intro'], [diffBasicBtn, 'basic'], [diffFullBtn, 'full']].forEach(function (pair) {
      if (!pair[0]) return;
      var on = pair[1] === G.diff;
      pair[0].classList.toggle('active', on);
      pair[0].setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    updateGameInfo();
    paintGrades();
    paintDiffBadge();
    paintThumbPad();
    paintHelpJudges();
  }
  function setBars(n) {
    if (gameLocked()) { toast('게임 중에는 마디 수를 바꿀 수 없어요'); return; }
    G.bars = (Number(n) === 8) ? 8 : 4;
    if (L.phase === 'result') { L.phase = 'idle'; updateLaneButtons(); }
    [[bars4Btn, 4], [bars8Btn, 8]].forEach(function (pair) {
      if (!pair[0]) return;
      var on = pair[1] === G.bars;
      pair[0].classList.toggle('active', on);
      pair[0].setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    updateGameInfo();
    updateHud();
    paintLaneMeta();
    drawLane();
  }
  function setSyncMs(v) {
    v = Math.max(-150, Math.min(150, Math.round(Number(v))));
    if (!isFinite(v)) v = 0;
    G.syncMs = v;
    G.syncSec = v / 1000;
    paintSync();
    saveSync();
    if (G.phase === 'countin' || G.phase === 'play') {
      for (var i = 0; i < G.notes.length; i++) G.notes[i].at = G.notes[i].time + G.syncSec;
    }
    if (L.phase === 'countin' || L.phase === 'play') {
      for (var j = 0; j < L.notes.length; j++) L.notes[j].at = L.notes[j].time + G.syncSec;
    }
  }

  // ── 모드 전환 (🥁 자유 연주 · 리듬판 | 🎮 리듬 게임) ──
  function paintMode() {
    var game = state.mode === 'game';
    if (modeFreeBtn) {
      modeFreeBtn.classList.toggle('active', !game);
      modeFreeBtn.setAttribute('aria-selected', game ? 'false' : 'true');
      modeFreeBtn.setAttribute('aria-pressed', game ? 'false' : 'true');
      modeGameBtn.classList.toggle('active', game);
      modeGameBtn.setAttribute('aria-selected', game ? 'true' : 'false');
      modeGameBtn.setAttribute('aria-pressed', game ? 'true' : 'false');
    }
  }
  function setMode(mode) {
    mode = (mode === 'game') ? 'game' : 'free';
    if (state.mode === mode) { paintMode(); return; }
    state.mode = mode;
    rootEl.classList.toggle('mode-game', mode === 'game');
    syncChromeOffset();
    if (mode === 'game') {
      if (state.playing) stop();
      setView('top');
      if (gameHud) gameHud.hidden = false;
      if (gameSettings) gameSettings.hidden = false;
      if (drumTitle) drumTitle.innerHTML = '🎮 리듬 게임 <span class="t">탑뷰 따라 치기</span>';
      if (drumHint) drumHint.textContent = '골드 링이 겹치는 순간 두드려요!';
      if (kitHint) kitHint.textContent = '골드 링이 북·심벌 위로 수축해요 · 링이 겹치는 순간 톡 치면 PERFECT! (반주 트랙은 자동으로 울려요)';
      var p = getPreset(state.preset);
      if (p) setBpm(G.mult ? speedTargetFor(p, G.mult) : p.bpm);
      resetGameIdle();
      updateGameInfo();
      paintGrades();
      paintDiffBadge();
      updateGameButtons();
      paintToggles();
      applySubview();          // v4.0: 마지막 서브뷰(탑뷰/노트 레인/비트 퀴즈) 화면 반영
      paintSubBar();
      if (state.subview === 'lane') { resetLaneIdle(); paintLaneMeta(); }
      if (state.subview === 'quiz') quizEnter();
      if (!helpSeen()) openHelp();      // 처음 🎮 리듬 게임에 들어올 때 딱 1회 자동 안내
      applySubview();
    } else {
      stopGame(true);
      stopLane(true);
      quizLeave();
      hideResult();
      hideQuizResult();
      if (helpOverlay) helpOverlay.hidden = true;
      if (gameHud) gameHud.hidden = true;
      if (gameSettings) gameSettings.hidden = true;
      clearRings();
      paintActivePieces();
      if (kitHint) kitHint.textContent = kitHintOrig;
      applySubview();
      setView(state.view);
      paintSubBar();
      paintToggles();
    }
    paintMode();
  }

  // 검증용 리듬 게임 스냅샷 (읽기 전용)
  function gameSnapshot() {
    var now = ctx ? ctx.currentTime : 0;
    var next = null, rings = [];
    for (var i = 0; i < G.notes.length; i++) {
      var n = G.notes[i];
      if (!next && !n.judged) {
        next = { inst: n.inst, bar: n.bar, step: n.step, time: n.time, at: n.at, remainMs: Math.round((n.at - now) * 1000) };
      }
      if (n.el && n.el.classList.contains('show')) rings.push({ inst: n.inst, bar: n.bar, step: n.step, scale: n.lastScale, snap: n.el.classList.contains('snap') });
    }
    return {
      phase: G.phase, diff: G.diff, bars: G.bars, syncMs: G.syncMs,
      bpm: state.bpm, mult: G.mult, locked: gameLocked(),
      score: G.score, combo: G.combo, maxCombo: G.maxCombo,
      perfect: G.perfect, good: G.good, miss: G.miss, judged: G.judged, total: G.total,
      accuracy: Math.round(accuracyNow() * 10) / 10, curBar: G.curBar,
      now: Math.round(now * 1000) / 1000, tStart: G.tStart, t0: G.t0, tEnd: G.tEnd,
      beatDur: G.beatDur, barDur: G.barDur, countNum: G.countNum, rings: rings,
      next: next, lastJudge: G.lastJudge, result: G.result, records: Object.assign({}, G.records),
      win: { perfectMs: Math.round(judgeWin().perfect * 1000), goodMs: Math.round(judgeWin().good * 1000) },
      metro: { on: state.metro, scheduled: G.metroScheduled || 0, active: metroVoices.length },
      thumb: {
        on: state.thumb, visible: thumbPad ? !thumbPad.hidden : false,
        cols: thumbPad ? (thumbPad.classList.contains('cols-3') ? 3 : 2) : 0,
        note: (thumbNote && !thumbNote.hidden) ? thumbNote.textContent : null,
        buttons: THUMB_BTNS.map(function (b) {
          var el = b.el; var r = el ? el.getBoundingClientRect() : null;
          return {
            id: b.id, group: b.group, inst: b.inst, insts: b.insts.slice(),
            hidden: el ? el.hidden : true,
            due: el ? el.classList.contains('due') : false,
            snap: el ? el.classList.contains('snap') : false,
            active: !!b.active, scale: b.scale || 0, remMs: (b.remMs == null ? null : b.remMs),
            rect: r ? { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) } : null
          };
        })
      }
    };
  }
  function chartInfo(presetId, diffId, bars, bpmOpt) {
    var p = getPreset(presetId) || getPreset('eight');
    var useBpm = clampBpm(bpmOpt || p.bpm);
    var chart = chartFor(p, getDiff(diffId).id, useBpm, bars || 4);
    var counts = {}, bcounts = {};
    chart.notes.forEach(function (n) { counts[n.inst] = (counts[n.inst] || 0) + 1; });
    chart.back.forEach(function (n) { bcounts[n.inst] = (bcounts[n.inst] || 0) + 1; });
    return {
      preset: p.id, diff: getDiff(diffId).id, bars: bars || 4, bpm: useBpm, presetBpm: p.bpm, len: chart.len,
      barDur: chart.barDur, total: chart.notes.length, counts: counts,
      backTotal: chart.back.length, backCounts: bcounts, notes: chart.notes,
      back: chart.back.map(function (n) { return { inst: n.inst, bar: n.bar, step: n.step, t: n.t }; })
    };
  }

  // ═════════════════════ v4.0 · 게임 선택 3탭 서브바 (탑뷰 따라 치기 / ⚡ 노트 레인 / 👂 비트 퀴즈) ═════════════════════
  function paintSubBar() {
    var sv = state.subview;
    [[gameSubTop, 'top'], [gameSubLane, 'lane'], [gameSubQuiz, 'quiz']].forEach(function (pair) {
      var btn = pair[0]; if (!btn) return;
      var on = pair[1] === sv;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  // 서브뷰(탑뷰/노트 레인/비트 퀴즈) 표시를 한 곳에서 맞춘다
  function applySubview() {
    var game = state.mode === 'game';
    var sv = game ? state.subview : 'free';
    rootEl.classList.toggle('sub-top', sv === 'top');
    rootEl.classList.toggle('sub-lane', sv === 'lane');
    rootEl.classList.toggle('sub-quiz', sv === 'quiz');
    if (gameSubBar) gameSubBar.hidden = !game;
    if (lanePane) lanePane.hidden = sv !== 'lane';
    if (quizPane) quizPane.hidden = sv !== 'quiz';
    if (gameHud) gameHud.hidden = !(game && sv === 'top');
    if (game) {
      var topOn = sv === 'top';
      if (topPane) topPane.hidden = !topOn;
      if (padPane) padPane.hidden = true;
    }
    paintSubBar();
    paintThumbPad();
  }

  function setSubview(v) {
    v = (v === 'lane' || v === 'quiz') ? v : 'top';
    if (state.mode !== 'game') { state.subview = v; applySubview(); return; }
    if (state.subview === v) { applySubview(); return; }
    var prev = state.subview;
    if (prev === 'top') { stopGame(true); hideResult(); if (helpOverlay) helpOverlay.hidden = true; }
    else if (prev === 'lane') { stopLane(true); hideResult(); }
    else if (prev === 'quiz') { quizLeave(); }
    state.subview = v;
    applySubview();
    if (v === 'top') {
      updateGameInfo(); updateGameButtons(); paintGrades(); paintDiffBadge(); paintSpeedUI(); paintToggles();
    } else if (v === 'lane') {
      resetLaneIdle(); paintLaneMeta(); updateGameInfo(); paintSpeedUI(); paintToggles(); drawLane();
    } else if (v === 'quiz') {
      paintSpeedUI(); quizEnter();
    }
  }

  // ═════════════════════ v4.0 ① · ⚡ 노트 레인 (위에서 떨어지는 리듬게임) ═════════════════════
  // 9트랙을 레인에 매핑: 2줄 = 킥 | 스네어(+림샷) · 4줄 = 킥 | 스네어(+림샷) | 하이햇(닫힘+열림) | 심벌·탐(크래시·라이드·하이탐·로우탐)
  var LANE_DIFFS = {
    '2': { id: '2', name: '2줄 (쉬움)', short: '2줄', perfect: 0.150, good: 0.280,
      lanes: [
        { name: '킥', ic: '🟡', insts: ['kick'], def: 'kick' },
        { name: '스네어', ic: '⚪', insts: ['snare', 'rim'], def: 'snare' }
      ],
      back: ['hhc', 'hho', 'crash', 'ride', 'htom', 'ltom'] },
    '4': { id: '4', name: '4줄 (보통)', short: '4줄', perfect: 0.120, good: 0.220,
      lanes: [
        { name: '킥', ic: '🟡', insts: ['kick'], def: 'kick' },
        { name: '스네어', ic: '⚪', insts: ['snare', 'rim'], def: 'snare' },
        { name: '하이햇', ic: '🔵', insts: ['hho', 'hhc'], def: 'hhc' },
        { name: '심벌/탐', ic: '🔔', insts: ['crash', 'ride', 'htom', 'ltom'], def: 'crash' }
      ],
      back: [] }
  };
  var LS_LANE = 'kitarun_drum_v4_lane_records';
  var LANE_FALL_BEATS = 2;
  var L = {
    lanes: '2', phase: 'idle', notes: [], back: [], backPtr: 0,
    tStart: 0, t0: 0, tEnd: 0, beatDur: 0, barDur: 0, stepDur: 0, len: 16, fall: 1.2,
    total: 0, judged: 0, perfect: 0, good: 0, miss: 0, score: 0, combo: 0, maxCombo: 0,
    curBar: 0, countNum: -1, lastJudge: null, result: null, records: {},
    metroScheduled: 0, pressT: [-9, -9, -9, -9], fx: []
  };
  var lRaf = null;

  function laneDiff(id) { return LANE_DIFFS[id === '4' ? '4' : '2']; }
  function laneWin() { var ld = laneDiff(L.lanes); return { perfect: ld.perfect, good: ld.good }; }
  function laneAccuracy() {
    if (!L.judged) return 100;
    return (L.perfect * 100 + L.good * G_G_SCORE) / L.judged;
  }
  function loadLaneRecords() {
    try {
      var raw = localStorage.getItem(LS_LANE);
      var o = raw ? JSON.parse(raw) : {};
      L.records = (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { L.records = {}; }
  }
  function saveLaneRecords() {
    try { localStorage.setItem(LS_LANE, JSON.stringify(L.records)); } catch (e) {}
  }
  function laneRecordKey() { return state.preset + '|' + L.lanes; }

  // 32종 비트 → 레인별 노트 + (2줄은) 자동 반주. 스윙은 스케줄러와 같은 방식으로 누적.
  function laneChartFor(p, lanesId, bpm, bars) {
    var ld = laneDiff(lanesId);
    var per = p.perBeat || 4;
    var len = (p.beats || 4) * per;
    var d = 60 / bpm / per;
    var swing = p.swing || 0;
    function off(n) { return (swing > 0 && per === 4 && (n % 4) >= 2) ? swing : 0; }
    var st = [0];
    for (var n = 1; n < len; n++) st[n] = st[n - 1] + d * (1 + off(n) - off(n - 1));
    var barDur = len * d;
    var notes = [], back = [];
    for (var b = 0; b < bars; b++) {
      for (var s = 0; s < len; s++) {
        var t = b * barDur + st[s];
        for (var li = 0; li < ld.lanes.length; li++) {
          var got = [];
          var insts = ld.lanes[li].insts;
          for (var k = 0; k < insts.length; k++) {
            var id = insts[k];
            if (p.steps[id] && p.steps[id].indexOf(s) >= 0) got.push(id);
          }
          if (got.length) notes.push({ lane: li, inst: got[0], insts: got, bar: b, step: s, t: t });
        }
        for (var bi = 0; bi < ld.back.length; bi++) {
          var bid = ld.back[bi];
          if (p.steps[bid] && p.steps[bid].indexOf(s) >= 0) back.push({ inst: bid, bar: b, step: s, t: t });
        }
      }
    }
    back.sort(function (a, b2) { return a.t - b2.t; });
    return { notes: notes, back: back, barDur: barDur, stepDur: d, len: len };
  }
  function laneChartInfo(presetId, lanesId, bars, bpmOpt) {
    var p = getPreset(presetId) || getPreset('eight');
    var useBpm = clampBpm(bpmOpt || p.bpm);
    var lid = lanesId === '4' ? '4' : '2';
    var chart = laneChartFor(p, lid, useBpm, bars || 4);
    var counts = {}, bcounts = {};
    chart.notes.forEach(function (n) { counts[n.inst] = (counts[n.inst] || 0) + 1; });
    chart.back.forEach(function (n) { bcounts[n.inst] = (bcounts[n.inst] || 0) + 1; });
    return {
      preset: p.id, lanes: lid, bars: bars || 4, bpm: useBpm, presetBpm: p.bpm,
      len: chart.len, barDur: chart.barDur, total: chart.notes.length, counts: counts,
      backTotal: chart.back.length, backCounts: bcounts, notes: chart.notes,
      back: chart.back.map(function (n) { return { inst: n.inst, bar: n.bar, step: n.step, t: n.t }; })
    };
  }
  function laneInfoText() {
    var p = getPreset(state.preset);
    var ld = laneDiff(L.lanes);
    var txt = '노트 레인 ' + ld.name + ' — 판정 PERFECT ±' + Math.round(ld.perfect * 1000) + 'ms · GOOD ±' + Math.round(ld.good * 1000) + 'ms';
    if (p) txt += ' · 이 비트 노트 ' + laneChartFor(p, L.lanes, state.bpm, G.bars).notes.length + '개';
    return txt;
  }

  function paintLaneMeta() {
    var p = getPreset(state.preset);
    if (laneBeatInfo) {
      laneBeatInfo.textContent = '🎵 ' + (p ? p.name : '비트 없음') + ' · ' + state.bpm + ' BPM · ' + G.bars + '마디';
    }
    if (laneBest) {
      var rec = L.records[laneRecordKey()];
      if (rec && rec.grade) {
        laneBest.hidden = false;
        laneBest.textContent = '🏆 최고 ' + rec.grade + ' · ' + rec.score + '점';
      } else {
        laneBest.hidden = true;
        laneBest.textContent = '';
      }
    }
  }
  function updateLaneHud(bump) {
    if (laneScore) laneScore.textContent = String(L.score);
    if (laneCombo) laneCombo.textContent = String(L.combo);
    if (laneBars) laneBars.textContent = (L.curBar < 0 ? 0 : Math.min(L.curBar, G.bars)) + '/' + G.bars;
    if (laneAcc) laneAcc.textContent = (L.judged ? Math.round(laneAccuracy()) : 100) + '%';
    if (bump) { bumpStat(laneScore); bumpStat(laneCombo); }
  }
  function updateLaneButtons() {
    if (!laneStartBtn) return;
    var running = (L.phase === 'countin' || L.phase === 'play');
    laneStartBtn.disabled = running;
    laneStopBtn.disabled = !running;
    laneStartBtn.textContent = (L.phase === 'result') ? '▶ 다시 시작' : '▶ 시작';
    [[lane2Btn, '2'], [lane4Btn, '4']].forEach(function (pair) {
      if (!pair[0]) return;
      var on = pair[1] === L.lanes;
      pair[0].classList.toggle('active', on);
      pair[0].setAttribute('aria-pressed', on ? 'true' : 'false');
      pair[0].disabled = running;
    });
    if (laneIdle) laneIdle.hidden = (L.phase !== 'idle');
  }
  function paintLanePads() {
    var ld = laneDiff(L.lanes);
    if (lanePads) {
      lanePads.classList.toggle('cols-2', ld.lanes.length === 2);
      lanePads.classList.toggle('cols-4', ld.lanes.length === 4);
    }
    LANE_PADS.forEach(function (btn, i) {
      if (!btn) return;
      var lane = ld.lanes[i];
      btn.hidden = !lane;
      if (!lane) return;
      btn.dataset.inst = lane.def;
      var nm = btn.querySelector('.lp-name'); if (nm) nm.textContent = lane.name;
      var ic = btn.querySelector('.lp-ic'); if (ic) ic.textContent = lane.ic;
      btn.setAttribute('aria-label', (i + 1) + '번 줄 ' + lane.name + ' 패드 — 누르면 ' + lane.name + ' 소리와 판정');
    });
  }
  function resetLaneIdle() {
    if (lRaf) { cancelAnimationFrame(lRaf); lRaf = null; }
    L.phase = 'idle';
    L.notes = []; L.back = []; L.backPtr = 0; L.total = 0;
    L.judged = 0; L.perfect = 0; L.good = 0; L.miss = 0; L.score = 0; L.combo = 0; L.maxCombo = 0;
    L.curBar = 0; L.countNum = -1; L.lastJudge = null; L.result = null;
    L.metroScheduled = 0; L.fx = []; L.pressT = [-9, -9, -9, -9];
    if (laneCount) laneCount.hidden = true;
    killMetro();
    updateLaneHud(); updateLaneButtons(); paintLanePads(); paintLaneMeta(); paintToggles(); paintSpeedUI();
    drawLane();
  }

  function laneRoundRect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y); g.arcTo(x + w, y, x + w, y + r, r);
    g.lineTo(x + w, y + h - r); g.arcTo(x + w, y + h, x + w - r, y + h, r);
    g.lineTo(x + r, y + h); g.arcTo(x, y + h, x, y + h - r, r);
    g.lineTo(x, y + r); g.arcTo(x, y, x + r, y, r);
    g.closePath();
  }
  // 캔버스에 레인·금빛 판정선·떨어지는 노트를 그린다 (Web Audio currentTime 기준)
  function drawLane(nowOpt) {
    if (!laneCanvas || !laneStage || state.mode !== 'game' || state.subview !== 'lane') return;
    var w = laneStage.clientWidth, h = laneStage.clientHeight;
    if (!w || !h) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (laneCanvas.width !== pw || laneCanvas.height !== ph) { laneCanvas.width = pw; laneCanvas.height = ph; }
    if (!laneCtx) { try { laneCtx = laneCanvas.getContext('2d'); } catch (e) { laneCtx = null; } }
    var g = laneCtx; if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    var ld = laneDiff(L.lanes);
    var n = ld.lanes.length;
    var lw = w / n;
    var lineY = h - 44;
    var topPad = 34;
    var now = (typeof nowOpt === 'number') ? nowOpt : (ctx ? ctx.currentTime : 0);
    var win = laneWin();

    for (var i = 0; i < n; i++) {
      g.fillStyle = (i % 2 === 0) ? 'rgba(20,36,64,.92)' : 'rgba(14,27,51,.92)';
      g.fillRect(i * lw, 0, lw, h);
      if (i > 0) { g.fillStyle = 'rgba(120,160,220,.18)'; g.fillRect(i * lw - 0.5, 0, 1, h); }
      g.fillStyle = 'rgba(245,217,126,.06)';
      g.fillRect(i * lw + 1, lineY, lw - 2, h - lineY);
      var since = now - (L.pressT[i] == null ? -9 : L.pressT[i]);
      if (since >= 0 && since < 0.18) {
        var a = 1 - since / 0.18;
        g.fillStyle = 'rgba(245,217,126,' + (a * 0.32).toFixed(3) + ')';
        g.fillRect(i * lw + 2, lineY, lw - 4, h - lineY - 2);
      }
    }
    g.font = '800 11.5px "Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#A7B6CF';
    for (var t = 0; t < n; t++) g.fillText(ld.lanes[t].name, t * lw + lw / 2, 16);

    g.save();
    g.shadowColor = 'rgba(245,217,126,.95)'; g.shadowBlur = 12;
    g.fillStyle = '#F5D97E';
    g.fillRect(0, lineY - 2, w, 4);
    g.restore();

    // 떨어지는 노트 (dt=0 일 때 판정선) — 짝수 줄 금빛 · 홀수 줄 민트
    var nh = Math.max(20, Math.min(26, lw * 0.34));
    for (var k = 0; k < L.notes.length; k++) {
      var note = L.notes[k];
      if (note.judged) continue;
      var dt = note.at - now;
      if (dt > L.fall || dt < -win.good - 0.02) continue;
      var y = lineY - (dt / L.fall) * (lineY - topPad);
      var nx = note.lane * lw + 5, nw = lw - 10;
      var gold = (note.lane % 2 === 0);
      var grad = g.createLinearGradient(0, y - nh / 2, 0, y + nh / 2);
      if (gold) { grad.addColorStop(0, '#FFF1C4'); grad.addColorStop(0.5, '#F5D97E'); grad.addColorStop(1, '#C79A34'); }
      else { grad.addColorStop(0, '#D8FFF8'); grad.addColorStop(0.5, '#7FE7D9'); grad.addColorStop(1, '#3FA99C'); }
      var near = Math.abs(dt) <= win.perfect;
      g.save();
      if (near) { g.shadowColor = 'rgba(255,246,216,.95)'; g.shadowBlur = 10; }
      g.fillStyle = grad;
      laneRoundRect(g, nx, y - nh / 2, nw, nh, 7);
      g.fill();
      g.restore();
      g.save();
      g.strokeStyle = near ? '#FFFFFF' : 'rgba(255,255,255,.35)';
      g.lineWidth = near ? 2 : 1;
      laneRoundRect(g, nx + 0.5, y - nh / 2 + 0.5, nw - 1, nh - 1, 6.5);
      g.stroke();
      g.restore();
    }

    // 히트 불꽃 (판정 순간 판정선에서 퍼지는 링)
    for (var f = L.fx.length - 1; f >= 0; f--) {
      var fx = L.fx[f];
      var age = now - fx.t0;
      if (age > 0.26) { L.fx.splice(f, 1); continue; }
      if (age < 0) continue;
      var p2 = age / 0.26;
      var rr = 8 + p2 * lw * 0.42;
      g.save();
      g.globalAlpha = (1 - p2) * 0.95;
      g.strokeStyle = fx.res === 'PERFECT' ? '#FFE28A' : '#7FE7D9';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(fx.lane * lw + lw / 2, lineY, rr, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
  }

  function showLaneCount(n) {
    if (L.countNum === n || !laneCount) return;
    L.countNum = n;
    laneCount.hidden = false;
    laneCount.innerHTML = '<span>' + n + '</span>';
  }
  function flashLaneJudge(res) {
    if (!laneJudge) return;
    laneJudge.textContent = res;
    laneJudge.className = 'judge-flash lane-judge ' + res.toLowerCase();
    void laneJudge.offsetWidth;
    laneJudge.classList.add('show');
  }
  function laneJudgeNote(n, res, now) {
    if (n.judged) return;
    n.judged = true;
    n.result = res;
    if (res === 'PERFECT') { L.perfect++; L.score += G_P_SCORE; L.combo++; }
    else if (res === 'GOOD') { L.good++; L.score += G_G_SCORE; L.combo++; }
    else { L.miss++; L.combo = 0; }
    if (L.combo > L.maxCombo) L.maxCombo = L.combo;
    L.judged++;
    L.lastJudge = {
      lane: n.lane, inst: n.inst, res: res, bar: n.bar, step: n.step,
      rawMs: Math.round((now - n.time) * 1000),
      adjMs: Math.round((now - n.at) * 1000),
      syncMs: G.syncMs
    };
    if (res !== 'MISS') L.fx.push({ lane: n.lane, t0: now, res: res });
    flashLaneJudge(res);
    updateLaneHud(true);
  }
  function laneProcessMisses(now) {
    var win = laneWin();
    for (var i = 0; i < L.notes.length; i++) {
      var n = L.notes[i];
      if (n.judged) continue;
      if (now > n.at + win.good) laneJudgeNote(n, 'MISS', now);
    }
  }
  // 아래 큰 터치 패드: 소리 1회 + 불빛 + 진동 15ms + 판정 (벌점 없는 빈 터치는 소리만)
  function lanePadDown(li) {
    if (state.mode !== 'game' || state.subview !== 'lane') return;
    ensureCtx();
    var ld = laneDiff(L.lanes);
    var lane = ld.lanes[li];
    if (!lane) return;
    var now = ctx ? ctx.currentTime : 0;
    var soundInst = lane.def, vel = 0.85;
    if (L.phase === 'play') {
      var win = laneWin();
      var best = null, bestAbs = 1e9;
      for (var i = 0; i < L.notes.length; i++) {
        var n = L.notes[i];
        if (n.judged || n.lane !== li) continue;
        if (n.at - now > win.good) continue;
        var ab = Math.abs(now - n.at);
        if (ab <= win.good && ab < bestAbs) { best = n; bestAbs = ab; }
      }
      if (best) {
        soundInst = best.inst; vel = 1;
        laneJudgeNote(best, bestAbs <= win.perfect ? 'PERFECT' : 'GOOD', now);
      }
    }
    trigger(soundInst, undefined, vel);
    L.pressT[li] = now;
    var btn = LANE_PADS[li];
    if (btn) {
      btn.classList.remove('jhit');
      void btn.offsetWidth;
      btn.classList.add('jhit');
      clearTimeout(hitTimers['lp:' + li]);
      hitTimers['lp:' + li] = setTimeout(function () { btn.classList.remove('jhit'); }, 240);
    }
    if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) {} }
    drawLane();
  }
  function laneMetroFrom(k0) {
    if (!state.metro || !ctx) return;
    if (L.phase !== 'countin' && L.phase !== 'play') return;
    var p = getPreset(state.preset);
    var bpb = p ? (p.beats || 4) : 4;
    var total = 4 + G.bars * bpb;
    var start = Math.max(0, k0 || 0);
    for (var k = start; k < total; k++) {
      var accent = (k < 4) ? (k === 0) : (((k - 4) % bpb) === 0);
      metroClick(L.tStart + k * L.beatDur, accent);
      L.metroScheduled++;
    }
  }
  function startLane() {
    if (state.mode !== 'game' || state.subview !== 'lane') return;
    var c = ensureCtx();
    if (!c) { toast('이 기기에서는 소리를 낼 수 없어요'); return; }
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    if (state.playing) stop();
    if (G.phase === 'countin' || G.phase === 'play') stopGame(true);
    hideResult();
    var p = getPreset(state.preset);
    if (!p) { selectPreset('eight'); p = getPreset('eight'); }
    if (!p) return;
    if (lRaf) { cancelAnimationFrame(lRaf); lRaf = null; }
    killVoices();
    var chart = laneChartFor(p, L.lanes, state.bpm, G.bars);
    var beat = 60 / state.bpm;
    var tStart = c.currentTime + 0.14;
    var t0 = tStart + 4 * beat;
    L.beatDur = beat; L.stepDur = chart.stepDur; L.barDur = chart.barDur; L.len = chart.len;
    L.fall = LANE_FALL_BEATS * beat;
    L.tStart = tStart; L.t0 = t0; L.tEnd = t0 + G.bars * chart.barDur;
    L.notes = chart.notes.map(function (n) {
      var time = t0 + n.t;
      return { lane: n.lane, inst: n.inst, insts: n.insts, bar: n.bar, step: n.step, time: time, at: time + G.syncSec, judged: false, result: null };
    });
    L.back = chart.back.map(function (b) { return { inst: b.inst, time: t0 + b.t }; });
    L.backPtr = 0;
    L.total = L.notes.length; L.judged = 0; L.perfect = 0; L.good = 0; L.miss = 0;
    L.score = 0; L.combo = 0; L.maxCombo = 0; L.curBar = 0; L.countNum = -1;
    L.lastJudge = null; L.result = null; L.fx = []; L.pressT = [-9, -9, -9, -9];
    L.phase = 'countin';
    // 4·3·2·1 카운트인 (림샷 클릭, 마지막 "1"은 크게)
    for (var k = 0; k < 4; k++) trigger('rim', tStart + k * beat, k === 3 ? 1 : 0.78);
    // 2줄: 나머지 트랙은 반주로 자동 재생 / 4줄: 9트랙 전부 노트
    for (var bi = 0; bi < L.back.length; bi++) trigger(L.back[bi].inst, L.back[bi].time, 0.72);
    if (laneCount) { laneCount.hidden = false; laneCount.innerHTML = ''; }
    L.countNum = -1;
    showLaneCount(4);
    L.metroScheduled = 0;
    laneMetroFrom(0);
    updateLaneHud(); updateLaneButtons(); paintLaneMeta(); paintToggles(); paintSpeedUI();
    if (!lRaf) lRaf = requestAnimationFrame(laneLoop);
    drawLane();
  }
  function stopLane(silent) {
    if (lRaf) { cancelAnimationFrame(lRaf); lRaf = null; }
    var wasRunning = (L.phase === 'countin' || L.phase === 'play');
    if (wasRunning) killVoices();
    resetLaneIdle();
    if (wasRunning && !silent) toast('노트 레인을 그만뒀어요');
  }
  function laneLoop() {
    lRaf = null;
    if (L.phase !== 'countin' && L.phase !== 'play') return;
    if (!ctx) return;
    var now = ctx.currentTime;
    if (L.phase === 'countin') {
      var idx = Math.floor((now - L.tStart) / L.beatDur);
      if (idx >= 0) showLaneCount(4 - Math.min(3, idx));
      if (now >= L.t0) { L.phase = 'play'; if (laneCount) laneCount.hidden = true; updateLaneButtons(); }
    }
    if (L.phase === 'play') {
      var bar = Math.min(G.bars, Math.floor((now - L.t0) / L.barDur) + 1);
      if (bar !== L.curBar) { L.curBar = bar; updateLaneHud(); }
      laneProcessMisses(now);
      if (now >= L.tEnd) { finishLane(); return; }
    }
    drawLane(now);
    lRaf = requestAnimationFrame(laneLoop);
  }
  function finishLane() {
    if (lRaf) { cancelAnimationFrame(lRaf); lRaf = null; }
    var now = ctx ? ctx.currentTime : 0;
    for (var i = 0; i < L.notes.length; i++) if (!L.notes[i].judged) laneJudgeNote(L.notes[i], 'MISS', now);
    L.phase = 'result';
    L.curBar = G.bars;
    if (laneCount) laneCount.hidden = true;
    var ld = laneDiff(L.lanes);
    var acc = laneAccuracy();
    var accR = Math.round(acc * 10) / 10;
    var grade = gradeOf(acc);
    var p = getPreset(state.preset);
    var key = laneRecordKey();
    var prev = L.records[key] || null;
    var cand = { grade: grade, score: L.score, acc: accR, maxCombo: L.maxCombo, bars: G.bars, lanes: L.lanes, at: Date.now() };
    var isBest = recordBetter(cand, prev);
    if (isBest) { L.records[key] = cand; saveLaneRecords(); }
    var best = L.records[key] || cand;
    L.result = {
      mode: 'lane', preset: state.preset, presetName: p ? p.name : '', lanes: L.lanes, lanesName: ld.name,
      bars: G.bars, grade: grade, acc: accR, score: L.score, perfect: L.perfect, good: L.good, miss: L.miss,
      maxCombo: L.maxCombo, total: L.total, isBest: isBest, prevBest: !!prev,
      bestGrade: best.grade, bestScore: best.score
    };
    updateLaneHud(); updateLaneButtons(); paintLaneMeta(); paintSpeedUI(); killMetro();
    drawLane();
    showResult(L.result);
  }
  function setLaneLanes(id) {
    if (state.mode === 'game' && state.subview === 'lane' && (L.phase === 'countin' || L.phase === 'play')) {
      toast('플레이 중에는 줄 수를 바꿀 수 없어요'); return;
    }
    id = (id === '4') ? '4' : '2';
    if (L.lanes !== id) {
      L.lanes = id;
      if (L.phase === 'result') { L.phase = 'idle'; hideResult(); }
      L.notes = []; L.fx = []; L.curBar = 0;
      updateLaneHud();
    }
    updateLaneButtons(); paintLanePads(); paintLaneMeta(); updateGameInfo(); drawLane();
    toast('노트 레인 ' + laneDiff(L.lanes).name + ' — ' + (L.lanes === '4' ? '킥 · 스네어 · 하이햇 · 심벌/탐 4줄' : '킥 · 스네어 2줄 (나머지는 반주)'));
  }
  function laneSnapshot() {
    var now = ctx ? ctx.currentTime : 0;
    var win = laneWin();
    var next = null, visible = 0;
    var laneNext = [], seenLane = {};
    for (var i = 0; i < L.notes.length; i++) {
      var n = L.notes[i];
      if (n.judged) continue;
      var dt = n.at - now;
      if (dt <= L.fall && dt >= -win.good) visible++;
      if (!seenLane[n.lane]) { seenLane[n.lane] = true; laneNext[n.lane] = { inst: n.inst, remainMs: Math.round(dt * 1000) }; }
      if (!next) next = { lane: n.lane, inst: n.inst, insts: n.insts.slice(), bar: n.bar, step: n.step, time: n.time, at: n.at, remainMs: Math.round(dt * 1000) };
    }
    return {
      phase: L.phase, lanes: L.lanes, lanesName: laneDiff(L.lanes).name, bars: G.bars,
      bpm: state.bpm, mult: G.mult, locked: gameLocked(),
      score: L.score, combo: L.combo, maxCombo: L.maxCombo, perfect: L.perfect, good: L.good, miss: L.miss,
      judged: L.judged, total: L.total, accuracy: Math.round(laneAccuracy() * 10) / 10, curBar: L.curBar,
      now: Math.round(now * 1000) / 1000, tStart: L.tStart, t0: L.t0, tEnd: L.tEnd,
      beatDur: L.beatDur, barDur: L.barDur, fall: L.fall, countNum: L.countNum,
      visibleNotes: visible, next: next,
      laneNext: laneDiff(L.lanes).lanes.map(function (v, li2) { return laneNext[li2] || null; }),
      lastJudge: L.lastJudge, result: L.result,
      records: Object.assign({}, L.records),
      win: { perfectMs: Math.round(win.perfect * 1000), goodMs: Math.round(win.good * 1000) },
      metro: { on: state.metro, scheduled: L.metroScheduled || 0, active: metroVoices.length },
      pads: LANE_PADS.map(function (b) {
        if (!b) return null;
        var r = b.getBoundingClientRect();
        var nm = b.querySelector('.lp-name');
        return { hidden: b.hidden, name: nm ? nm.textContent : '', inst: b.dataset.inst || '',
          h: Math.round(r.height), w: Math.round(r.width), top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom) };
      }),
      canvas: laneCanvas ? { w: laneCanvas.width, h: laneCanvas.height } : null,
      idleMsg: (laneIdle && !laneIdle.hidden) ? laneIdle.textContent : null
    };
  }

  // ═════════════════════ v4.0 ② · 👂 비트 퀴즈 (소리만 듣고 맞히는 4지선다 주법 퀴즈) ═════════════════════
  var LS_QUIZ = 'kitarun_drum_v4_quiz_best';
  var QZ_EASY = ['eight', 'sixteen', 'ballad', 'waltz', 'shuffle', 'trot', 'hardrock', 'reggae', 'shaft', 'bossa'];
  var QZ_SET_SIZE = 10;
  var QZ = {
    pool: 'easy', set: [], idx: 0, correct: 0, streak: 0, maxStreak: 0, score: 0,
    answered: false, chosen: null, current: null,
    playing: false, playRate: 1, playStart: 0, playEnd: 0, played: 0,
    best: {}, done: false, lastJudge: null, result: null, started: false
  };
  var qzRaf = null;

  function quizPoolIds(pool) {
    if (pool === 'all') return PRESETS.map(function (p) { return p.id; });
    return QZ_EASY.slice();
  }
  function quizGrade(correct) { return correct >= 9 ? 'S' : correct >= 7 ? 'A' : correct >= 5 ? 'B' : 'C'; }
  function loadQuizBest() {
    try {
      var raw = localStorage.getItem(LS_QUIZ);
      var o = raw ? JSON.parse(raw) : {};
      QZ.best = (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { QZ.best = {}; }
  }
  function saveQuizBest() {
    try { localStorage.setItem(LS_QUIZ, JSON.stringify(QZ.best)); } catch (e) {}
  }
  function quizShuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function paintQuizPool() {
    [[qzEasyBtn, 'easy'], [qzAllBtn, 'all']].forEach(function (pair) {
      if (!pair[0]) return;
      var on = pair[1] === QZ.pool;
      pair[0].classList.toggle('active', on);
      pair[0].setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function setQuizPlayState(stateName, text) {
    if (!qzPlayState) return;
    qzPlayState.dataset.state = stateName;
    qzPlayState.textContent = text;
  }
  function updateQuizHud() {
    var total = QZ.set.length || QZ_SET_SIZE;
    if (qzScore) qzScore.textContent = String(QZ.score);
    if (qzStreak) qzStreak.textContent = String(QZ.streak);
    if (qzProg) qzProg.textContent = Math.min(QZ.idx + 1, total) + '/' + total;
    if (qzBarFill) qzBarFill.style.width = Math.round(((QZ.idx + (QZ.answered ? 1 : 0)) / total) * 100) + '%';
  }
  function paintQuizChoices() {
    if (!qzChoices) return;
    var q = QZ.current;
    if (!q) { qzChoices.innerHTML = ''; return; }
    var letters = ['A', 'B', 'C', 'D'];
    qzChoices.innerHTML = '';
    q.options.forEach(function (id, i) {
      var op = getPreset(id);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'qz-choice';
      b.dataset.preset = id;
      var num = document.createElement('span'); num.className = 'qc-num'; num.textContent = letters[i];
      var nm = document.createElement('span'); nm.className = 'qc-name'; nm.textContent = op ? op.name : id;
      b.appendChild(num); b.appendChild(nm);
      b.setAttribute('aria-label', letters[i] + '번 선택지 ' + (op ? op.name : id));
      if (QZ.answered) {
        b.disabled = true;
        if (id === q.answer) b.classList.add('correct');
        else if (id === QZ.chosen) b.classList.add('wrong');
        else b.classList.add('dim');
      }
      qzChoices.appendChild(b);
    });
  }
  function paintQuizFeedback() {
    var q = QZ.current;
    if (!q) return;
    var p = getPreset(q.answer);
    var correct = (QZ.chosen === q.answer);
    if (qzVerdict) {
      qzVerdict.className = 'qz-verdict ' + (correct ? 'ok' : 'no');
      qzVerdict.textContent = correct ? ('⭕ 정답! · ' + p.name) : ('❌ 아쉬워요 — 정답은 ' + p.name);
    }
    if (qzPoint) qzPoint.textContent = '💡 ' + p.point;
    if (qzGuitar) qzGuitar.textContent = '🎸 기타 주법: ' + p.guitar;
    if (qzNextBtn) qzNextBtn.textContent = QZ.done ? '🔄 새 퀴즈 도전' : ((QZ.idx >= QZ.set.length - 1) ? '결과 보기 ▶' : '다음 문제 ▶');
    if (qzFeed) qzFeed.hidden = false;
  }
  function quizRenderQuestion() {
    var q = QZ.current;
    if (!q) return;
    if (qzAsk) qzAsk.textContent = '어떤 드럼 비트일까요? (' + (QZ.idx + 1) + '번 문제)';
    paintQuizChoices();
    if (QZ.answered) paintQuizFeedback();
    else {
      if (qzFeed) qzFeed.hidden = true;
      if (qzNextBtn) qzNextBtn.textContent = QZ.done ? '🔄 새 퀴즈 도전' : ((QZ.idx >= QZ.set.length - 1) ? '결과 보기 ▶' : '다음 문제 ▶');
    }
    updateQuizHud();
  }
  function quizNewSet() {
    var pool = quizPoolIds(QZ.pool);
    var poolShuf = quizShuffle(pool.slice());
    var answers = [];
    if (poolShuf.length >= QZ_SET_SIZE) answers = poolShuf.slice(0, QZ_SET_SIZE);
    else { for (var i = 0; i < QZ_SET_SIZE; i++) answers.push(poolShuf[i % poolShuf.length]); }
    QZ.set = answers.map(function (aid) {
      var others = quizShuffle(pool.filter(function (id) { return id !== aid; }));
      var opts = quizShuffle([aid].concat(others.slice(0, 3)));
      return { answer: aid, options: opts };
    });
    QZ.idx = 0; QZ.correct = 0; QZ.streak = 0; QZ.maxStreak = 0; QZ.score = 0;
    QZ.done = false; QZ.result = null; QZ.lastJudge = null; QZ.answered = false; QZ.chosen = null;
    QZ.started = true;
    hideQuizResult();
    quizShowQuestion(true);
  }
  function quizShowQuestion(autoplay) {
    var q = QZ.set[QZ.idx];
    if (!q) return;
    QZ.current = q;
    QZ.answered = false; QZ.chosen = null;
    quizRenderQuestion();
    setQuizPlayState('idle', '🔊 문제 소리를 듣고 4개 중에 골라요');
    if (autoplay) quizPlay(1);
  }
  // 문제 비트 2마디를 실드럼으로 자동 재생 (rate 0.75 = 느리게 듣기)
  function quizPlay(rate) {
    if (state.mode !== 'game' || state.subview !== 'quiz' || !QZ.current) return;
    var c = ensureCtx();
    if (!c) return;
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    var p = getPreset(QZ.current.answer);
    if (!p) return;
    killVoices();
    var r = (rate === 0.75) ? 0.75 : 1;
    var bpm = p.bpm * r;
    var per = p.perBeat || 4;
    var len = (p.beats || 4) * per;
    var d = 60 / bpm / per;
    var swing = p.swing || 0;
    function off(n) { return (swing > 0 && per === 4 && (n % 4) >= 2) ? swing : 0; }
    var st = [0];
    for (var n = 1; n < len; n++) st[n] = st[n - 1] + d * (1 + off(n) - off(n - 1));
    var barDur = len * d;
    var t0 = c.currentTime + 0.22;
    var count = 0;
    for (var b = 0; b < 2; b++) {
      for (var s = 0; s < len; s++) {
        var t = t0 + b * barDur + st[s];
        for (var ti = 0; ti < TRACKS.length; ti++) {
          var id = TRACKS[ti];
          if (p.steps[id] && p.steps[id].indexOf(s) >= 0) { trigger(id, t, 1); count++; }
        }
      }
    }
    QZ.playing = true; QZ.playRate = r; QZ.playStart = t0; QZ.playEnd = t0 + 2 * barDur; QZ.played = count;
    setQuizPlayState('playing', (r === 0.75 ? '⚡ 0.75× 느리게 재생 중…' : '🔊 문제 소리를 재생 중이에요…') + ' (' + Math.round(bpm) + ' BPM · 2마디)');
    if (!qzRaf) {
      var tick = function () {
        qzRaf = null;
        if (!QZ.playing || state.mode !== 'game' || state.subview !== 'quiz') { QZ.playing = false; return; }
        var now = ctx ? ctx.currentTime : 0;
        if (now >= QZ.playEnd) {
          QZ.playing = false;
          setQuizPlayState('done', '🔇 소리가 끝났어요 — 🔁 다시 듣기로 또 들어요');
          return;
        }
        qzRaf = requestAnimationFrame(tick);
      };
      qzRaf = requestAnimationFrame(tick);
    }
  }
  function quizAnswer(id) {
    if (state.mode !== 'game' || state.subview !== 'quiz') return;
    if (QZ.answered || QZ.done || !QZ.current) return;
    var q = QZ.current;
    if (q.options.indexOf(id) < 0) return;
    QZ.answered = true; QZ.chosen = id;
    var correct = (id === q.answer);
    if (correct) { QZ.correct++; QZ.streak++; if (QZ.streak > QZ.maxStreak) QZ.maxStreak = QZ.streak; QZ.score += 100; }
    else { QZ.streak = 0; }
    QZ.lastJudge = { idx: QZ.idx, chosen: id, answer: q.answer, correct: correct, correctCount: QZ.correct, streak: QZ.streak };
    quizRenderQuestion();
  }
  function quizNext() {
    if (!QZ.started) return;
    if (QZ.done) { quizNewSet(); return; }     // 결과 카드를 닫은 뒤에는 '🔄 새 퀴즈 도전'
    if (!QZ.answered) return;
    if (QZ.idx >= QZ.set.length - 1) { quizFinish(); return; }
    QZ.idx++;
    quizShowQuestion(true);
  }
  function quizFinish() {
    QZ.done = true;
    QZ.playing = false;
    if (qzRaf) { cancelAnimationFrame(qzRaf); qzRaf = null; }
    var total = QZ.set.length || QZ_SET_SIZE;
    var correct = QZ.correct;
    var grade = quizGrade(correct);
    var rate = Math.round((correct / total) * 100);
    var prev = QZ.best[QZ.pool] || null;
    var cand = { grade: grade, correct: correct, maxStreak: QZ.maxStreak, total: total, pool: QZ.pool, at: Date.now() };
    var isBest = !prev || correct > (prev.correct || 0) || (correct === prev.correct && QZ.maxStreak > (prev.maxStreak || 0));
    if (isBest) { QZ.best[QZ.pool] = cand; saveQuizBest(); }
    var best = QZ.best[QZ.pool] || cand;
    QZ.result = {
      pool: QZ.pool, poolName: QZ.pool === 'all' ? '전체 · 32종' : '쉬움 · 대표 10종',
      correct: correct, total: total, wrong: total - correct, grade: grade, rate: rate,
      maxStreak: QZ.maxStreak, isBest: isBest, prevBest: !!prev, bestCorrect: best.correct, bestGrade: best.grade
    };
    updateQuizHud();
    showQuizResult(QZ.result);
  }
  function showQuizResult(res) {
    if (!quizResultOverlay || !res) return;
    qzResGrade.textContent = res.grade;
    qzResGrade.className = 'result-grade g-' + res.grade;
    qzResSub.textContent = res.poolName + ' · 정답률 ' + res.rate + '%';
    qzResCorrect.textContent = res.correct + ' / ' + res.total;
    qzResStreak.textContent = String(res.maxStreak);
    qzResWrong.textContent = String(res.wrong);
    qzResRate.textContent = res.rate + '%';
    if (res.isBest) qzResBest.textContent = (res.prevBest ? '🏆 신기록! ' : '🏆 첫 기록! ') + res.grade + ' · ' + res.correct + '/' + res.total + ' 정답';
    else qzResBest.textContent = '최고 기록 ' + res.bestGrade + ' · ' + res.bestCorrect + '/' + res.total + ' 정답 (이번 ' + res.grade + ' · ' + res.correct + '/' + res.total + ')';
    quizResultOverlay.hidden = false;
    try { qzRetryBtn.focus({ preventScroll: true }); } catch (e) {}
  }
  function hideQuizResult() { if (quizResultOverlay) quizResultOverlay.hidden = true; }
  function closeQuizResult() { hideQuizResult(); quizRenderQuestion(); }
  function quizLeave() {
    QZ.playing = false;
    if (qzRaf) { cancelAnimationFrame(qzRaf); qzRaf = null; }
    killVoices();
    hideQuizResult();
    setQuizPlayState('idle', '🔊 문제 소리를 듣고 4개 중에 골라요');
  }
  function quizEnter() {
    paintQuizPool();
    if (!QZ.set.length) { quizNewSet(); return; }
    quizRenderQuestion();
  }
  function setQuizPool(pool) {
    pool = (pool === 'all') ? 'all' : 'easy';
    if (QZ.pool === pool && QZ.set.length && !QZ.done) { paintQuizPool(); return; }
    QZ.pool = pool;
    paintQuizPool();
    toast(pool === 'all' ? '전체 32종으로 새 퀴즈를 시작해요!' : '쉬움 · 대표 10종으로 새 퀴즈를 시작해요!');
    quizNewSet();
  }
  function quizSnapshot() {
    var now = ctx ? ctx.currentTime : 0;
    var q = QZ.current;
    var choices = [];
    if (qzChoices) {
      var btns = qzChoices.querySelectorAll('.qz-choice');
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i];
        var nm = b.querySelector('.qc-name');
        choices.push({ preset: b.dataset.preset, name: nm ? nm.textContent : '', correct: b.classList.contains('correct'), wrong: b.classList.contains('wrong'), dim: b.classList.contains('dim'), disabled: b.disabled });
      }
    }
    return {
      pool: QZ.pool, started: QZ.started, done: QZ.done, idx: QZ.idx, total: QZ.set.length || QZ_SET_SIZE,
      correct: QZ.correct, streak: QZ.streak, maxStreak: QZ.maxStreak, score: QZ.score,
      answered: QZ.answered, chosen: QZ.chosen,
      answer: q ? q.answer : null, answerName: q ? (getPreset(q.answer) || {}).name : null,
      options: q ? q.options.slice() : [], choices: choices,
      questionIds: QZ.set.map(function (x) { return x.answer; }),
      optionSetOk: q ? (q.options.length === 4 && q.options.indexOf(q.answer) >= 0 && q.options.filter(function (v, i2, a) { return a.indexOf(v) === i2; }).length === 4) : false,
      playing: QZ.playing, playRate: QZ.playRate, played: QZ.played,
      playRemainMs: QZ.playing ? Math.max(0, Math.round((QZ.playEnd - now) * 1000)) : 0,
      playState: qzPlayState ? qzPlayState.dataset.state : null, playText: qzPlayState ? qzPlayState.textContent : null,
      lastJudge: QZ.lastJudge, result: QZ.result, best: Object.assign({}, QZ.best),
      feedHidden: qzFeed ? qzFeed.hidden : null,
      verdict: qzVerdict ? qzVerdict.textContent : null, verdictCls: qzVerdict ? qzVerdict.className : null,
      point: qzPoint ? qzPoint.textContent : null, guitar: qzGuitar ? qzGuitar.textContent : null,
      hud: { score: qzScore ? qzScore.textContent : null, streak: qzStreak ? qzStreak.textContent : null, prog: qzProg ? qzProg.textContent : null },
      poolButtons: [[qzEasyBtn, 'easy'], [qzAllBtn, 'all']].map(function (pair) {
        return pair[0] ? { pool: pair[1], active: pair[0].classList.contains('active'), pressed: pair[0].getAttribute('aria-pressed') } : null;
      }),
      resultCard: quizResultOverlay ? {
        hidden: quizResultOverlay.hidden, grade: qzResGrade ? qzResGrade.textContent : null,
        gradeCls: qzResGrade ? qzResGrade.className : null,
        sub: qzResSub ? qzResSub.textContent : null, correct: qzResCorrect ? qzResCorrect.textContent : null,
        streak: qzResStreak ? qzResStreak.textContent : null, wrong: qzResWrong ? qzResWrong.textContent : null,
        rate: qzResRate ? qzResRate.textContent : null, best: qzResBest ? qzResBest.textContent : null,
        retry: qzRetryBtn ? qzRetryBtn.textContent.trim() : null, close: qzCloseBtn ? qzCloseBtn.textContent.trim() : null
      } : null
    };
  }

  // ───────────────────────── 토스트 ─────────────────────────
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 1900);
  }

  // ───────────────────────── 이벤트 연결 ─────────────────────────
  function bind() {
    playBtn.addEventListener('click', function () { ensureCtx(); play(); });
    stopBtn.addEventListener('click', function () { stop(); });
    fillBtn.addEventListener('click', function () { ensureCtx(); requestFill(); });
    bpmSlider.addEventListener('input', function () { setBpm(bpmSlider.value); });
    bpmDown.addEventListener('click', function () { setBpm(state.bpm - 1); });
    bpmUp.addEventListener('click', function () { setBpm(state.bpm + 1); });

    tapBtn.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      tapTempo();
    });
    tapBtn.addEventListener('click', function (e) { if (e.detail === 0) tapTempo(); });

    clearBtn.addEventListener('click', clearPattern);

    autoBpmChk.addEventListener('change', function () {
      state.autoBpm = !!autoBpmChk.checked;
      toast(state.autoBpm ? '프리셋을 고르면 권장 BPM으로 자동으로 맞춰요' : '프리셋을 골라도 BPM은 그대로 둘게요');
    });

    applyBpmBtn.addEventListener('click', function () {
      var p = getPreset(state.preset);
      if (!p) return;
      setBpm(p.bpm);
      toast('권장 BPM ' + p.bpm + '로 맞췄어요!');
    });

    catTabs.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.cat-tab') : null;
      if (!b) return;
      ensureCtx();
      selectCategory(b.dataset.cat);
    });

    presetChips.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.chip') : null;
      if (!b) return;
      ensureCtx();
      var p = getPreset(b.dataset.preset);
      selectPreset(b.dataset.preset);
      if (state.mode === 'game') {
        if (p) toast(p.name + ' 선택 · ▶ 시작을 누르세요');
      } else if (p && state.autoBpm && state.bpm === p.bpm) {
        toast(p.name + ' · 권장 BPM ' + p.bpm + '으로 맞췄어요');
      }
    });

    seqGrid.addEventListener('click', function (e) {
      var c = e.target.closest ? e.target.closest('.cell') : null;
      if (!c) return;
      ensureCtx();
      var r = TRACKS.indexOf(c.dataset.track);
      var s = Number(c.dataset.step);
      if (r < 0 || !(s >= 0 && s < state.len)) return;
      state.pattern[r][s] = !state.pattern[r][s];
      paintPattern();
      markCustom();
      if (state.pattern[r][s]) trigger(TRACKS[r], undefined, 0.8);  // 켤 때 소리 미리듣기
    });

    // 탑뷰 SVG 피스 두드리기
    kitSvg.addEventListener('pointerdown', function (e) {
      var g = e.target.closest ? e.target.closest('[data-inst]') : null;
      if (!g) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      hitInstrument(g.getAttribute('data-inst'));
    });
    var lastKeyHit = 0;
    kitSvg.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
      var g = e.target.closest ? e.target.closest('[data-inst]') : null;
      if (!g) return;
      e.preventDefault();
      lastKeyHit = Date.now();
      hitInstrument(g.getAttribute('data-inst'));
    });
    kitSvg.addEventListener('click', function (e) {
      if (e.detail !== 0) return;  // 보조기기(스크린리더)가 만든 click 접근성
      if (Date.now() - lastKeyHit < 400) return;  // Enter/Space keydown과 겹쳐 두 번 울리지 않게
      var g = e.target.closest ? e.target.closest('[data-inst]') : null;
      if (!g) return;
      hitInstrument(g.getAttribute('data-inst'));
    });
    kitSvg.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // 패드 보기 두드리기
    padGrid.addEventListener('pointerdown', function (e) {
      var p = e.target.closest ? e.target.closest('.pad') : null;
      if (!p) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      hitInstrument(p.dataset.inst);
    });
    padGrid.addEventListener('click', function (e) {
      var p = e.target.closest ? e.target.closest('.pad') : null;
      if (!p) return;
      if (e.detail === 0) hitInstrument(p.dataset.inst);  // 키보드 Enter/Space 접근성
    });
    padGrid.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    viewTopBtn.addEventListener('click', function () { setView('top'); });
    viewPadBtn.addEventListener('click', function () { setView('pad'); });

    // ── v3: 모드 전환 · 리듬 게임 ──
    modeFreeBtn.addEventListener('click', function () { ensureCtx(); setMode('free'); });
    modeGameBtn.addEventListener('click', function () { ensureCtx(); setMode('game'); });
    gameStartBtn.addEventListener('click', function () { ensureCtx(); startGame(); });
    gameStopBtn.addEventListener('click', function () { stopGame(false); });
    diffIntroBtn.addEventListener('click', function () { setDiff('intro'); });
    diffBasicBtn.addEventListener('click', function () { setDiff('basic'); });
    diffFullBtn.addEventListener('click', function () { setDiff('full'); });
    bars4Btn.addEventListener('click', function () { setBars(4); });
    bars8Btn.addEventListener('click', function () { setBars(8); });
    syncSlider.addEventListener('input', function () { setSyncMs(syncSlider.value); });
    retryBtn.addEventListener('click', function () { ensureCtx(); retryGame(); });
    nextBeatBtn.addEventListener('click', function () { ensureCtx(); nextBeat(); });
    resCloseBtn.addEventListener('click', function () { closeResult(); });
    resultOverlay.addEventListener('click', function (e) { if (e.target === resultOverlay) closeResult(); });

    // ── v3.2: 게임 속도 조절 (배속 칩 · BPM 슬라이더 · −/+ · HUD 속도 배지) ──
    if (speedSlowBtn) speedSlowBtn.addEventListener('click', function () { applySpeedMult(0.75); });
    if (speedNormBtn) speedNormBtn.addEventListener('click', function () { applySpeedMult(1); });
    if (speedFastBtn) speedFastBtn.addEventListener('click', function () { applySpeedMult(1.25); });
    if (gameBpmSlider) gameBpmSlider.addEventListener('input', function () { setGameBpm(gameBpmSlider.value); });
    if (gameBpmDown) gameBpmDown.addEventListener('click', function () { setGameBpm(state.bpm - 1); });
    if (gameBpmUp) gameBpmUp.addEventListener('click', function () { setGameBpm(state.bpm + 1); });
    if (hudSpeedBtn) hudSpeedBtn.addEventListener('click', function () { jumpToSpeed(); });

    // ── v3.1: ❓ 게임 방법 버튼 · 모달 ──
    if (gameHelpBtn) gameHelpBtn.addEventListener('click', function () { ensureCtx(); openHelp(); });
    if (helpCloseBtn) helpCloseBtn.addEventListener('click', function () { closeHelp(false); });
    if (helpOkBtn) helpOkBtn.addEventListener('click', function () { ensureCtx(); closeHelp(true); });
    if (helpOverlay) helpOverlay.addEventListener('click', function (e) { if (e.target === helpOverlay) closeHelp(false); });
    if (helpNeverChk) helpNeverChk.addEventListener('change', function () { saveHelpSeen(helpNeverChk.checked); });
    document.addEventListener('keydown', function (e) {
      if (!isVisible()) return;
      if (e.key === 'Escape' && helpOpen()) { e.preventDefault(); closeHelp(false); }
    });

    // ── v3.3: 양엄지 버튼 · 메트로놈 토글 ──
    THUMB_BTNS.forEach(function (b) {
      if (!b.el) return;
      var bEl = b.el;
      var lastKeyThumb = 0;
      bEl.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        bEl.classList.add('down');
        thumbHit(b);
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
        bEl.addEventListener(ev, function () { bEl.classList.remove('down'); });
      });
      bEl.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
        e.preventDefault();
        lastKeyThumb = Date.now();
        bEl.classList.add('down');
        thumbHit(b);
      });
      bEl.addEventListener('keyup', function () { bEl.classList.remove('down'); });
      bEl.addEventListener('click', function (e) {
        if (e.detail !== 0) return;  // 보조기기(스크린리더)가 만든 click 접근성
        if (Date.now() - lastKeyThumb < 400) return;
        thumbHit(b);
      });
      bEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });
    if (thumbToggle) thumbToggle.addEventListener('click', function () { setThumb(!state.thumb); });
    if (metroToggle) metroToggle.addEventListener('click', function () { setMetro(!state.metro); });

    // ── v4.0: 게임 선택 3탭 서브바 ──
    [[gameSubTop, 'top'], [gameSubLane, 'lane'], [gameSubQuiz, 'quiz']].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].addEventListener('click', function () { ensureCtx(); setSubview(pair[1]); });
    });

    // ── v4.0 ①: ⚡ 노트 레인 터치 패드 ──
    LANE_PADS.forEach(function (btn, i) {
      if (!btn) return;
      var lastKeyPad = 0;
      btn.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        btn.classList.add('down');
        lanePadDown(i);
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
        btn.addEventListener(ev, function () { btn.classList.remove('down'); });
      });
      btn.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
        e.preventDefault();
        lastKeyPad = Date.now();
        btn.classList.add('down');
        lanePadDown(i);
      });
      btn.addEventListener('keyup', function () { btn.classList.remove('down'); });
      btn.addEventListener('click', function (e) {
        if (e.detail !== 0) return;            // 보조기기(스크린리더)가 만든 click 접근성
        if (Date.now() - lastKeyPad < 400) return;
        lanePadDown(i);
      });
      btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });
    if (lane2Btn) lane2Btn.addEventListener('click', function () { ensureCtx(); setLaneLanes('2'); });
    if (lane4Btn) lane4Btn.addEventListener('click', function () { ensureCtx(); setLaneLanes('4'); });
    if (laneStartBtn) laneStartBtn.addEventListener('click', function () { ensureCtx(); startLane(); });
    if (laneStopBtn) laneStopBtn.addEventListener('click', function () { stopLane(false); });
    if (laneMetroToggle) laneMetroToggle.addEventListener('click', function () { ensureCtx(); setMetro(!state.metro); });

    // ── v4.0 ②: 👂 비트 퀴즈 ──
    if (qzEasyBtn) qzEasyBtn.addEventListener('click', function () { ensureCtx(); setQuizPool('easy'); });
    if (qzAllBtn) qzAllBtn.addEventListener('click', function () { ensureCtx(); setQuizPool('all'); });
    if (qzReplayBtn) qzReplayBtn.addEventListener('click', function () { ensureCtx(); quizPlay(1); });
    if (qzSlowBtn) qzSlowBtn.addEventListener('click', function () { ensureCtx(); quizPlay(0.75); });
    if (qzChoices) qzChoices.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.qz-choice') : null;
      if (!b || b.disabled) return;
      ensureCtx();
      quizAnswer(b.dataset.preset);
    });
    if (qzNextBtn) qzNextBtn.addEventListener('click', function () { ensureCtx(); quizNext(); });
    if (qzRetryBtn) qzRetryBtn.addEventListener('click', function () { ensureCtx(); hideQuizResult(); quizNewSet(); });
    if (qzCloseBtn) qzCloseBtn.addEventListener('click', function () { closeQuizResult(); });
    if (quizResultOverlay) quizResultOverlay.addEventListener('click', function (e) { if (e.target === quizResultOverlay) closeQuizResult(); });

    window.addEventListener('resize', function () {
      syncChromeOffset();
      if (state.mode === 'game' && state.subview === 'lane') drawLane();
    });

    // 첫 터치에서 AudioContext 잠금 해제 (iOS·Android 공통)
    ['pointerdown', 'touchstart', 'mousedown', 'keydown'].forEach(function (ev) {
      document.addEventListener(ev, function () {
        if (!isVisible()) return;
        var c = ensureCtx();
        if (c && c.state === 'suspended') { try { c.resume(); } catch (e) {} }
      }, { capture: true, passive: true });
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && state.playing && ctx && ctx.state === 'suspended') {
        try { ctx.resume(); } catch (e) {}
      }
    });
  }

  // ───────────────────────── 통합 제어 API (키타런 본체 연동) ─────────────────────────
  // 자유연주·탑뷰 리듬게임·노트 레인·비트 퀴즈·메트로놈·예약 음원까지 전부 즉시 정지한다.
  // (기타↔드럼 전환, 다른 상단 탭 이동, 페이지 숨김 시 키타런 본체가 호출)
  function stopAll() {
    try { stop(); } catch (e) {}
    try { stopGame(true); } catch (e) {}
    try { stopLane(true); } catch (e) {}
    try { quizLeave(); } catch (e) {}
    try { killMetro(); } catch (e) {}
    try { killVoices(); } catch (e) {}
    try { resetThumbRings(); } catch (e) {}
    if (helpOverlay) helpOverlay.hidden = true;
    try { hideResult(); } catch (e) {}
    try { hideQuizResult(); } catch (e) {}
    try { paintToggles(); } catch (e) {}
  }
  function isPlaying() {
    return !!(state.playing ||
      G.phase === 'countin' || G.phase === 'play' ||
      L.phase === 'countin' || L.phase === 'play' ||
      QZ.playing);
  }

  // ───────────────────────── 검증용 스냅샷 (읽기 전용) ─────────────────────────
  function snapshot() {
    var p = getPreset(state.preset);
    return {
      ready: state.ready,
      loaded: state.loaded.slice(),
      failed: state.failed.slice(),
      ctxState: ctx ? ctx.state : 'none',
      bpm: state.bpm,
      swing: state.swing,
      preset: state.preset,
      presetName: p ? p.name : null,
      presetBpm: p ? p.bpm : null,
      presetGuitar: p ? p.guitar : null,
      presetPoint: p ? p.point : null,
      category: state.category,
      view: state.view,
      beats: state.beats,
      perBeat: state.perBeat,
      stepLen: state.len,
      autoBpm: state.autoBpm,
      playing: state.playing,
      currentStep: state.currentStep,
      pattern: state.pattern.map(function (row) {
        return row.slice(0, state.len).map(function (v) { return v ? '1' : '0'; }).join('');
      }),
      activeCount: state.pattern.reduce(function (n, row) {
        return n + row.slice(0, state.len).filter(Boolean).length;
      }, 0),
      triggerCounts: Object.assign({}, triggerCounts),
      synthCount: synthCount,
      voices: voices.length,
      voiceIds: voices.map(function (v) { return v.choked ? v.id + ':choked' : v.id; }),
      bufferSec: Object.keys(buffers).reduce(function (o, k) {
        o[k] = Math.round(buffers[k].duration * 1000) / 1000;
        return o;
      }, {}),
      pointText: pointText ? pointText.textContent : '',
      fillArmed: state.fillArmed,
      fillBar: state.fillBar,
      fillCrashBar: state.fillCrashBar,
      fillRequests: state.fillRequests,
      fillEvents: state.fillEvents.slice(-24),
      mode: state.mode,
      subview: state.subview,
      badge: diffBadge ? diffBadge.textContent : null,
      help: { open: helpOpen(), seen: helpSeen(), neverChk: helpNeverChk ? !!helpNeverChk.checked : null },
      thumb: {
        on: state.thumb, visible: thumbPad ? !thumbPad.hidden : false,
        cols: thumbPad ? (thumbPad.classList.contains('cols-3') ? 3 : 2) : 0,
        toggleText: thumbToggle ? thumbToggle.textContent.replace(/\s+/g, ' ').trim() : null,
        pressed: thumbToggle ? thumbToggle.getAttribute('aria-pressed') : null,
        disabled: thumbToggle ? thumbToggle.disabled : null,
        note: (thumbNote && !thumbNote.hidden) ? thumbNote.textContent : null
      },
      metro: {
        on: state.metro, scheduled: G.metroScheduled || 0, active: metroVoices.length,
        toggleText: metroToggle ? metroToggle.textContent.replace(/\s+/g, ' ').trim() : null,
        pressed: metroToggle ? metroToggle.getAttribute('aria-pressed') : null
      },
      speed: {
        bpm: state.bpm, mult: G.mult, locked: gameLocked(),
        hudText: hudSpeedVal ? hudSpeedVal.textContent : null,
        hudMul: hudSpeedMul ? hudSpeedMul.textContent : null,
        hudBtnDisabled: hudSpeedBtn ? hudSpeedBtn.disabled : null,
        sliderVal: gameBpmSlider ? gameBpmSlider.value : null,
        sliderMin: gameBpmSlider ? gameBpmSlider.min : null,
        sliderMax: gameBpmSlider ? gameBpmSlider.max : null,
        sliderDisabled: gameBpmSlider ? gameBpmSlider.disabled : null,
        downDisabled: gameBpmDown ? gameBpmDown.disabled : null,
        upDisabled: gameBpmUp ? gameBpmUp.disabled : null,
        blockLocked: gameSpeedBlock ? gameSpeedBlock.classList.contains('locked') : null,
        chips: [speedSlowBtn, speedNormBtn, speedFastBtn].map(function (b) {
          return b ? { id: b.id, active: b.classList.contains('active'), pressed: b.getAttribute('aria-pressed'), disabled: b.disabled } : null;
        }),
        valText: gameBpmVal ? gameBpmVal.textContent : null,
        multText: gameSpeedMult ? gameSpeedMult.textContent : null,
        note: gameSpeedNote ? gameSpeedNote.textContent : null
      },
      pieces: TRACKS.map(function (id) {
        var el = pieceEls[id];
        var art = el ? el.querySelector('.art') : null;
        var tag = el ? el.querySelector('.auto-tag') : null;
        return {
          id: id,
          dim: el ? el.classList.contains('dim') : false,
          artOpacity: art ? Math.round(parseFloat(getComputedStyle(art).opacity) * 100) / 100 : null,
          tagShown: tag ? getComputedStyle(tag).display !== 'none' : false
        };
      }),
      game: gameSnapshot()
    };
  }

  // ───────────────────────── 시작 ─────────────────────────
  function init() {
    playBtn = $('playBtn'); stopBtn = $('stopBtn'); fillBtn = $('fillBtn');
    bpmSlider = $('bpmSlider'); bpmValue = $('bpmValue');
    bpmDown = $('bpmDown'); bpmUp = $('bpmUp'); tapBtn = $('tapBtn');
    clearBtn = $('clearBtn'); presetChips = $('presetChips'); catTabs = $('catTabs');
    rhythmPoint = $('rhythmPoint'); pointText = $('pointText');
    pointBpm = $('pointBpm'); pointGuitar = $('pointGuitar');
    applyBpmBtn = $('applyBpmBtn'); autoBpmChk = $('autoBpmChk');
    seqGrid = $('seqGrid'); seqTitle = $('seqTitle'); padGrid = $('padGrid'); soundStatus = $('soundStatus');
    toastEl = $('toast');
    viewTopBtn = $('viewTopBtn'); viewPadBtn = $('viewPadBtn');
    topPane = $('topPane'); padPane = $('padPane');
    drumTitle = $('drumTitle'); drumHint = $('drumHint');
    kitSvg = $('kitSvg');
    kitHint = $('kitHint');
    if (kitHint) kitHintOrig = kitHint.textContent;
    modeFreeBtn = $('modeFreeBtn'); modeGameBtn = $('modeGameBtn');
    gameHud = $('gameHud'); gameSettings = $('gameSettings');
    hudScore = $('hudScore'); hudCombo = $('hudCombo'); hudBars = $('hudBars'); hudAcc = $('hudAcc');
    gameStartBtn = $('gameStartBtn'); gameStopBtn = $('gameStopBtn');
    diffIntroBtn = $('diffIntroBtn'); diffBasicBtn = $('diffBasicBtn'); diffFullBtn = $('diffFullBtn');
    diffNote = $('diffNote'); bars4Btn = $('bars4Btn'); bars8Btn = $('bars8Btn');
    syncSlider = $('syncSlider'); syncVal = $('syncVal');
    countInEl = $('countIn'); judgeFlash = $('judgeFlash'); gameRings = $('gameRings');
    resultOverlay = $('resultOverlay'); resGrade = $('resGrade'); resSub = $('resSub'); resScore = $('resScore');
    resPerfect = $('resPerfect'); resGood = $('resGood'); resMiss = $('resMiss'); resCombo = $('resCombo');
    resBest = $('resBest'); retryBtn = $('retryBtn'); nextBeatBtn = $('nextBeatBtn'); resCloseBtn = $('resCloseBtn');
    diffBadge = $('diffBadge'); gameHelpBtn = $('gameHelpBtn');
    helpOverlay = $('helpOverlay'); helpCard = $('helpCard'); helpCloseBtn = $('helpCloseBtn');
    helpOkBtn = $('helpOkBtn'); helpNeverChk = $('helpNeverChk');
    hudSpeedBtn = $('hudSpeedBtn'); hudSpeedVal = $('hudSpeedVal'); hudSpeedMul = $('hudSpeedMul');
    gameSpeedBlock = $('gameSpeedBlock'); gameBpmVal = $('gameBpmVal'); gameSpeedMult = $('gameSpeedMult');
    gameBpmSlider = $('gameBpmSlider'); gameBpmDown = $('gameBpmDown'); gameBpmUp = $('gameBpmUp'); gameSpeedNote = $('gameSpeedNote');
    speedSlowBtn = $('speedSlowBtn'); speedNormBtn = $('speedNormBtn'); speedFastBtn = $('speedFastBtn');
    thumbPad = $('thumbPad'); thumbNote = $('thumbNote'); thumbToggle = $('thumbToggle');
    metroToggle = $('metroToggle'); helpJudges = $('helpJudges');
    THUMB_BTNS.forEach(function (b) {
      b.el = $(b.id);
      b.ring = b.el ? b.el.querySelector('.th-ring') : null;
    });

    ['crash', 'ride', 'htom', 'ltom', 'hho', 'hhc', 'snare', 'rim', 'kick'].forEach(function (id) {
      pieceEls[id] = document.getElementById('krd_pc-' + id);
    });

    // v4.0 DOM
    resultTitle = $('resultTitle');
    gameSubBar = $('gameSubBar'); gameSubTop = $('gameSubTop'); gameSubLane = $('gameSubLane'); gameSubQuiz = $('gameSubQuiz');
    lanePane = $('lanePane'); laneHint = $('laneHint'); laneBeatInfo = $('laneBeatInfo'); laneBest = $('laneBest');
    laneScore = $('laneScore'); laneCombo = $('laneCombo'); laneBars = $('laneBars'); laneAcc = $('laneAcc');
    laneStage = $('laneStage'); laneCanvas = $('laneCanvas'); laneCount = $('laneCount'); laneJudge = $('laneJudge'); laneIdle = $('laneIdle');
    lanePads = $('lanePads'); lane2Btn = $('lane2Btn'); lane4Btn = $('lane4Btn'); laneMetroToggle = $('laneMetroToggle');
    laneStartBtn = $('laneStartBtn'); laneStopBtn = $('laneStopBtn'); diffRow = $('diffRow');
    LANE_PADS = [$('lanePad0'), $('lanePad1'), $('lanePad2'), $('lanePad3')];
    quizPane = $('quizPane'); qzEasyBtn = $('qzEasyBtn'); qzAllBtn = $('qzAllBtn'); qzScore = $('qzScore'); qzStreak = $('qzStreak');
    qzProg = $('qzProg'); qzBarFill = $('qzBarFill'); qzAsk = $('qzAsk'); qzPlayState = $('qzPlayState');
    qzReplayBtn = $('qzReplayBtn'); qzSlowBtn = $('qzSlowBtn'); qzChoices = $('qzChoices'); qzFeed = $('qzFeed');
    qzVerdict = $('qzVerdict'); qzPoint = $('qzPoint'); qzGuitar = $('qzGuitar'); qzNextBtn = $('qzNextBtn');
    quizResultOverlay = $('quizResultOverlay'); qzResGrade = $('qzResGrade'); qzResSub = $('qzResSub'); qzResCorrect = $('qzResCorrect');
    qzResStreak = $('qzResStreak'); qzResWrong = $('qzResWrong'); qzResRate = $('qzResRate'); qzResBest = $('qzResBest');
    qzRetryBtn = $('qzRetryBtn'); qzCloseBtn = $('qzCloseBtn');

    loadRecords();
    loadSync();
    loadPrefs();
    loadLaneRecords();
    loadQuizBest();
    paintSync();
    decorateKit();
    buildAutoTags();
    buildSeq();
    buildPads();
    buildCats();
    buildChips();
    bind();

    setView('top');
    setBpm(84);
    state.category = 'folk';
    buildChips();
    selectPreset('eight');
    updateTransportUI();
    paintDiffBadge();
    paintSpeedUI();
    paintHelpJudges();
    paintToggles();
    paintLanePads();
    paintLaneMeta();
    paintSubBar();
    applySubview();

    window.__drumTest = {
      snapshot: snapshot,
      game: gameSnapshot,
      chart: chartInfo,
      lane: laneSnapshot,
      laneChart: laneChartInfo,
      quiz: quizSnapshot,
      quizPools: { easy: QZ_EASY.slice(), all: PRESETS.map(function (p) { return p.id; }) },
      diffs: DIFFS.map(function (d) { return { id: d.id, name: d.name, tracks: d.tracks.slice() }; }),
      presets: PRESETS.map(function (p) {
        return {
          id: p.id, cat: p.cat, name: p.name, bpm: p.bpm, beats: p.beats, perBeat: p.perBeat,
          stepLen: p.beats * p.perBeat, swing: p.swing, point: p.point, guitar: p.guitar,
          signature: signatureOf(p)
        };
      }),
      categories: CATS.map(function (c) { return { id: c.id, name: c.name }; }),
      instruments: INSTRUMENTS.map(function (i) { return { id: i.id, ko: i.ko, en: i.en }; })
    };

    window.KRDrum = {
      stopAll: stopAll,
      isPlaying: isPlaying,
      isVisible: isVisible,
      refreshChrome: syncChromeOffset,
      mode: function () { return state.mode; },
      subview: function () { return state.subview; },
      version: '4.0'
    };

    loadSamples();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
