/* 🥁 키타런 드럼 랩 (테스트) — drum.js
   독립 테스트용 드럼 머신. 기존 kitarun/ 과는 완전히 분리된 화면(drum-test/)에서만 동작한다.
   · 실드럼 샘플 8종(CC0, Virtuosity Drums) + Web Audio 스케줄러
   · 샘플을 못 불러오면 같은 이름의 합성 드럼으로 대체 재생 */
(function () {
  'use strict';

  // ───────────────────────── 악기 정의 (트랙 순서 = 시퀀서 행 순서 = 패드 순서) ─────────────────────────
  var INSTRUMENTS = [
    { id: 'kick',  ko: '킥',     en: 'KICK',     file: 'samples/kick.wav',  gain: 0.85 },
    { id: 'snare', ko: '스네어', en: 'SNARE',    file: 'samples/snare.wav', gain: 1.00 },
    { id: 'hhc',   ko: '닫힘햇', en: 'HI-HAT',   file: 'samples/hhc.wav',   gain: 0.42 },
    { id: 'hho',   ko: '열림햇', en: 'OPEN HAT', file: 'samples/hho.wav',   gain: 0.55 },
    { id: 'crash', ko: '크래시', en: 'CRASH',    file: 'samples/crash.wav', gain: 0.50 },
    { id: 'htom',  ko: '하이탐', en: 'HIGH TOM', file: 'samples/htom.wav',  gain: 0.80 },
    { id: 'ltom',  ko: '로우탐', en: 'LOW TOM',  file: 'samples/ltom.wav',  gain: 0.80 },
    { id: 'rim',   ko: '림샷',   en: 'RIM SHOT', file: 'samples/rim.wav',   gain: 0.80 }
  ];
  var TRACKS = INSTRUMENTS.map(function (i) { return i.id; });
  var BY_ID = {};
  INSTRUMENTS.forEach(function (i) { BY_ID[i.id] = i; });
  var STEPS = 16;

  // ───────────────────────── 장르 프리셋 6종 (스텝 0~15 = 16분음표) ─────────────────────────
  // swing: 한 박(4스텝) 안의 2·3번째 스텝을 swing*스텝만큼 늦춰 '쿵-다' 셔플 굴림을 만든다.
  var PRESETS = [
    {
      id: 'eight', name: '8비트', swing: 0,
      point: '1·3박 킥, 2·4박 스네어! 통기타 스트럼의 기본 뼈대예요.',
      steps: { kick: [0, 8], snare: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12], hho: [14] }
    },
    {
      id: 'sixteen', name: '16비트', swing: 0,
      point: '하이햇이 16분음표로 쉬지 않고 달려요! 오른손 스트럼을 촘촘한 16비트로 굴릴 때예요.',
      steps: { kick: [0, 8], snare: [4, 12], hhc: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15], hho: [14] }
    },
    {
      id: 'ballad', name: '발라드', swing: 0,
      point: '1박과 3박 앤드에 킥, 2·4박은 가벼운 림샷! 잔잔하게 부르는 발라드 반주예요.',
      steps: { kick: [0, 10], rim: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12], hho: [14] }
    },
    {
      id: 'slowrock', name: '슬로우록', swing: 0,
      point: "3박 앤드에 킥을 한 번 더! '쿵-짝-쿵쿵-짝' 묵직하게 끌고 가는 슬로우록이에요.",
      steps: { kick: [0, 8, 10], snare: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12], hho: [14] }
    },
    {
      id: 'shuffle', name: '셔플', swing: 0.667,
      point: "하이햇이 '쿵-다-짝-다' 3연음으로 굴러가요! 블루스·어쿠스틱 셔플의 맛이에요.",
      steps: { kick: [0, 8], snare: [4, 12], hhc: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    {
      id: 'trot', name: '트로트', swing: 0,
      point: "1·3박 쿵, 2박 짝, 3박 앤드 '쿵따', 4박 앤드 '짝'! 트로트 특유의 흥을 돋우는 리듬이에요.",
      steps: { kick: [0, 8, 10], snare: [4, 12, 14], rim: [11], hhc: [0, 2, 4, 6, 8, 12], hho: [10] }
    }
  ];

  // ───────────────────────── DOM ─────────────────────────
  var $ = function (id) { return document.getElementById(id); };
  var playBtn, stopBtn, bpmSlider, bpmValue, bpmDown, bpmUp, tapBtn, clearBtn;
  var presetChips, rhythmPoint, pointText, seqGrid, padGrid, soundStatus;
  var hcellEls = [], cellEls = [], rowEls = [], padEls = {}, chipEls = {};

  // ───────────────────────── 상태 ─────────────────────────
  var state = {
    bpm: 84,
    swing: 0,
    preset: null,
    pattern: emptyPattern(),
    playing: false,
    currentStep: -1,
    ready: false,
    loaded: [],
    failed: []
  };

  function emptyPattern() {
    var p = [];
    for (var r = 0; r < TRACKS.length; r++) {
      var row = [];
      for (var s = 0; s < STEPS; s++) row.push(false);
      p.push(row);
    }
    return p;
  }
  function patternFromSteps(map) {
    var p = emptyPattern();
    Object.keys(map).forEach(function (id) {
      var r = TRACKS.indexOf(id);
      if (r < 0) return;
      map[id].forEach(function (s) { if (s >= 0 && s < STEPS) p[r][s] = true; });
    });
    return p;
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
      if (ctx.addEventListener) ctx.addEventListener('statechange', function () {});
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
      soundStatus.textContent = '소리 준비 완료 · CC0 실드럼 샘플 8종';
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
      case 'htom': tone(200, 125, 0.30, 0.75); break;
      case 'ltom': tone(130, 78, 0.42, 0.8); break;
      case 'rim': noise(0.03, 'bandpass', 1900, 6, 0.5); tone(900, 600, 0.04, 0.3); break;
    }
  }

  // ───────────────────────── 시퀀서 스케줄러 ─────────────────────────
  var TIMER = null, raf = null;
  var LOOKAHEAD = 0.12;       // 앞으로 0.12초까지 미리 예약
  var nextStep = 0, nextTime = 0;
  var queue = [];             // { step, time } 화면 점등용

  function stepDur() { return 60 / state.bpm / 4; }
  function swingOffset(n) { return (state.swing > 0 && (n % 4) >= 2) ? state.swing : 0; }

  function scheduler() {
    if (!state.playing || !ctx) return;
    var guard = 0;
    while (nextTime < ctx.currentTime + LOOKAHEAD && guard++ < 64) {
      var step = nextStep;
      var t = nextTime;
      for (var i = 0; i < TRACKS.length; i++) {
        if (state.pattern[i][step]) trigger(TRACKS[i], t, 1);
      }
      queue.push({ step: step, time: t });
      var d = stepDur();
      var curOff = swingOffset(step);
      var nxtOff = swingOffset((step + 1) % STEPS);
      nextTime = t + d * (1 + nxtOff - curOff);
      nextStep = (step + 1) % STEPS;
    }
  }

  function uiLoop() {
    raf = null;
    if (!state.playing || !ctx) return;
    var now = ctx.currentTime;
    while (queue.length && queue[0].time <= now + 0.001) {
      var q = queue.shift();
      paintStep(q.step);
      flashRowPads(q.step);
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
    nextTime = c.currentTime + 0.06;
    queue.length = 0;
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
    updateTransportUI();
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
  }

  // ───────────────────────── 화면 그리기 ─────────────────────────
  function buildSeq() {
    seqGrid.innerHTML = '';
    hcellEls = []; cellEls = []; rowEls = [];

    var head = document.createElement('div');
    head.className = 'seq-headline';
    var hl = document.createElement('div');
    hl.className = 'seq-label';
    hl.textContent = '박자';
    head.appendChild(hl);
    var hb = document.createElement('div');
    hb.className = 'beats';
    for (var b = 0; b < 4; b++) {
      var beat = document.createElement('div');
      beat.className = 'beat';
      for (var k = 0; k < 4; k++) {
        var s = b * 4 + k;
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

    var SUB = ['', ' e', ' &', ' a'];
    for (var r = 0; r < TRACKS.length; r++) {
      var inst = INSTRUMENTS[r];
      var row = document.createElement('div');
      row.className = 'seq-row';
      row.dataset.track = inst.id;
      var lab = document.createElement('div');
      lab.className = 'seq-label';
      lab.textContent = inst.ko;
      row.appendChild(lab);
      var beats = document.createElement('div');
      beats.className = 'beats';
      cellEls[r] = [];
      for (var b2 = 0; b2 < 4; b2++) {
        var bt = document.createElement('div');
        bt.className = 'beat';
        for (var k2 = 0; k2 < 4; k2++) {
          var s2 = b2 * 4 + k2;
          var c = document.createElement('button');
          c.type = 'button';
          c.className = 'cell';
          c.dataset.track = inst.id;
          c.dataset.step = String(s2);
          c.setAttribute('aria-label', inst.ko + ' ' + (b2 + 1) + '박' + SUB[k2] + ' 칸');
          c.setAttribute('aria-pressed', 'false');
          bt.appendChild(c);
          cellEls[r][s2] = c;
        }
        beats.appendChild(bt);
      }
      row.appendChild(beats);
      seqGrid.appendChild(row);
      rowEls[r] = row;
    }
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

  function buildChips() {
    presetChips.innerHTML = '';
    chipEls = {};
    PRESETS.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.preset = p.id;
      b.textContent = p.name;
      b.setAttribute('aria-pressed', 'false');
      presetChips.appendChild(b);
      chipEls[p.id] = b;
    });
  }

  function paintChips() {
    PRESETS.forEach(function (p) {
      var active = (state.preset === p.id);
      chipEls[p.id].classList.toggle('active', active);
      chipEls[p.id].setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function paintPattern() {
    for (var r = 0; r < TRACKS.length; r++) {
      var any = false;
      for (var s = 0; s < STEPS; s++) {
        var on = !!state.pattern[r][s];
        var el = cellEls[r][s];
        el.classList.toggle('on', on);
        el.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (on) any = true;
      }
      rowEls[r].classList.toggle('is-on', any);
    }
  }

  function paintStep(step) {
    for (var s = 0; s < STEPS; s++) {
      var h = hcellEls[s];
      if (s === step) {
        h.classList.add('now');
        h.textContent = (h.dataset.dot === '1') ? '●' : h.dataset.num;
      } else {
        h.classList.remove('now');
        h.textContent = h.dataset.num;
      }
    }
    for (var r = 0; r < TRACKS.length; r++) {
      var row = cellEls[r];
      for (var c2 = 0; c2 < STEPS; c2++) {
        row[c2].classList.toggle('now', c2 === step);
      }
    }
    state.currentStep = step;
  }

  function clearStepHighlight() {
    for (var s = 0; s < STEPS; s++) {
      hcellEls[s].classList.remove('now');
      hcellEls[s].textContent = hcellEls[s].dataset.num;
    }
    for (var r = 0; r < TRACKS.length; r++) {
      for (var c2 = 0; c2 < STEPS; c2++) cellEls[r][c2].classList.remove('now');
    }
    state.currentStep = -1;
  }

  var padTimers = {};
  function flashPad(id, cls, ms) {
    var el = padEls[id];
    if (!el) return;
    el.classList.add(cls);
    clearTimeout(padTimers[id + cls]);
    padTimers[id + cls] = setTimeout(function () { el.classList.remove(cls); }, ms);
  }
  function flashRowPads(step) {
    for (var r = 0; r < TRACKS.length; r++) {
      if (state.pattern[r][step]) flashPad(TRACKS[r], 'hit', 100);
    }
  }

  // ───────────────────────── 프리셋·패턴 ─────────────────────────
  function selectPreset(id) {
    var p = null;
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) p = PRESETS[i];
    if (!p) return;
    state.preset = p.id;
    state.swing = p.swing || 0;
    state.pattern = patternFromSteps(p.steps);
    paintPattern();
    paintChips();
    pointText.textContent = p.point;
    rhythmPoint.dataset.preset = p.id;
  }

  function markCustom() {
    state.preset = null;
    paintChips();
    rhythmPoint.dataset.preset = 'custom';
    pointText.textContent = '직접 만든 리듬이에요! 칸을 다시 누르면 고치고, 아래 드럼 패드를 두드려도 돼요.';
  }

  function clearPattern() {
    state.pattern = emptyPattern();
    state.preset = null;
    state.swing = 0;
    paintPattern();
    paintChips();
    rhythmPoint.dataset.preset = 'none';
    pointText.textContent = '패턴을 비웠어요. 칸을 찍거나 아래 드럼 패드를 두드려 나만의 리듬을 만들어 보세요.';
  }

  // ───────────────────────── BPM · TAP ─────────────────────────
  function setBpm(v) {
    v = Math.round(Number(v));
    if (!isFinite(v)) return;
    v = Math.max(60, Math.min(160, v));
    state.bpm = v;
    bpmSlider.value = String(v);
    bpmValue.textContent = String(v);
    var pct = ((v - 60) / (160 - 60)) * 100;
    bpmSlider.style.setProperty('--pct', pct.toFixed(1) + '%');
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

  // ───────────────────────── 패드 두드리기 ─────────────────────────
  function hitPad(id) {
    ensureCtx();
    trigger(id, undefined, 1);
    flashPad(id, 'down', 130);
    if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) {} }
  }

  // ───────────────────────── 이벤트 연결 ─────────────────────────
  function bind() {
    playBtn.addEventListener('click', function () { ensureCtx(); play(); });
    stopBtn.addEventListener('click', function () { stop(); });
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

    presetChips.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.chip') : null;
      if (!b) return;
      ensureCtx();
      selectPreset(b.dataset.preset);
    });

    seqGrid.addEventListener('click', function (e) {
      var c = e.target.closest ? e.target.closest('.cell') : null;
      if (!c) return;
      ensureCtx();
      var r = TRACKS.indexOf(c.dataset.track);
      var s = Number(c.dataset.step);
      if (r < 0 || !(s >= 0 && s < STEPS)) return;
      state.pattern[r][s] = !state.pattern[r][s];
      paintPattern();
      markCustom();
      if (state.pattern[r][s]) trigger(TRACKS[r], undefined, 0.8);  // 켤 때 소리 미리듣기
    });

    padGrid.addEventListener('pointerdown', function (e) {
      var p = e.target.closest ? e.target.closest('.pad') : null;
      if (!p) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      hitPad(p.dataset.inst);
    });
    padGrid.addEventListener('click', function (e) {
      var p = e.target.closest ? e.target.closest('.pad') : null;
      if (!p) return;
      if (e.detail === 0) hitPad(p.dataset.inst);  // 키보드 Enter/Space 접근성
    });
    padGrid.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // 첫 터치에서 AudioContext 잠금 해제 (iOS·Android 공통)
    ['pointerdown', 'touchstart', 'mousedown', 'keydown'].forEach(function (ev) {
      document.addEventListener(ev, function () {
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

  // ───────────────────────── 검증용 스냅샷 (읽기 전용) ─────────────────────────
  function snapshot() {
    return {
      ready: state.ready,
      loaded: state.loaded.slice(),
      failed: state.failed.slice(),
      ctxState: ctx ? ctx.state : 'none',
      bpm: state.bpm,
      swing: state.swing,
      preset: state.preset,
      playing: state.playing,
      currentStep: state.currentStep,
      pattern: state.pattern.map(function (row) {
        return row.map(function (v) { return v ? '1' : '0'; }).join('');
      }),
      activeCount: state.pattern.reduce(function (n, row) {
        return n + row.filter(Boolean).length;
      }, 0),
      triggerCounts: Object.assign({}, triggerCounts),
      synthCount: synthCount,
      voices: voices.length,
      voiceIds: voices.map(function (v) { return v.choked ? v.id + ':choked' : v.id; }),
      bufferSec: Object.keys(buffers).reduce(function (o, k) {
        o[k] = Math.round(buffers[k].duration * 1000) / 1000;
        return o;
      }, {}),
      pointText: pointText ? pointText.textContent : ''
    };
  }

  // ───────────────────────── 시작 ─────────────────────────
  function init() {
    playBtn = $('playBtn'); stopBtn = $('stopBtn');
    bpmSlider = $('bpmSlider'); bpmValue = $('bpmValue');
    bpmDown = $('bpmDown'); bpmUp = $('bpmUp'); tapBtn = $('tapBtn');
    clearBtn = $('clearBtn'); presetChips = $('presetChips');
    rhythmPoint = $('rhythmPoint'); pointText = $('pointText');
    seqGrid = $('seqGrid'); padGrid = $('padGrid'); soundStatus = $('soundStatus');

    buildSeq();
    buildPads();
    buildChips();
    bind();

    setBpm(84);
    selectPreset('eight');
    updateTransportUI();

    window.__drumTest = {
      snapshot: snapshot,
      presets: PRESETS.map(function (p) { return { id: p.id, name: p.name, point: p.point, swing: p.swing }; }),
      instruments: INSTRUMENTS.map(function (i) { return { id: i.id, ko: i.ko, en: i.en }; })
    };

    loadSamples();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
