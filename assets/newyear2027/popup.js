/* ============================================================================
 * 해피누리 2027 새해 인사 팝업 — 독립형 스크립트 (외부 라이브러리 0)
 * ----------------------------------------------------------------------------
 * · 노출 기간 : 2027-01-01 00:00:00 (KST) ~ 2027-02-01 00:00:00 (KST)
 *               → 2027-02-01 00:00:00 KST 부터는 자동으로 뜨지 않습니다.
 * · 닫기     : 닫기 버튼 · 우상단 × · ESC 키 · 어두운 배경(백드롭) 클릭
 * · 7일 숨김 : '일주일 동안 보지 않기' 체크 → localStorage
 *               happynuri_ny2027_hide_until = (지금 + 7일) 타임스탬프(ms)
 * · 영상     : 자동 재생 없음. controls · playsinline · preload="metadata" · poster
 * · 파일 위치: 이 스크립트와 같은 폴더의
 *               happynuri_2027_newyear_synced_16x9_light.mp4 / poster.jpg 를 씁니다.
 *               (스크립트 주소 기준 상대 경로 — 어느 사이트·경로에 놓아도 동작)
 * · 다른 페이지 코드와 충돌하지 않도록 모든 class/id 는 hny27- 접두사,
 *   localStorage 키는 happynuri_ny2027_ 접두사만 사용합니다.
 * ========================================================================== */
(function () {
  'use strict';

  if (window.__happynuriNy2027Popup) return;
  window.__happynuriNy2027Popup = true;

  /* ---- 설정 ------------------------------------------------------------- */
  var START_MS = Date.parse('2027-01-01T00:00:00+09:00');
  var END_MS = Date.parse('2027-02-01T00:00:00+09:00');
  var HIDE_KEY = 'happynuri_ny2027_hide_until';
  var HIDE_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
  var VIDEO_FILE = 'happynuri_2027_newyear_synced_16x9_light.mp4';
  var POSTER_FILE = 'poster.jpg';
  var TITLE_TEXT = '🎊 2027년 새해 인사 · 해피누리';

  /* ---- 지금 시각이 노출 기간인지 / 7일 숨김 상태인지 ---------------------- */
  function isInWindow() {
    var now = Date.now();
    return now >= START_MS && now < END_MS;
  }

  function isHiddenByUser() {
    try {
      var raw = window.localStorage.getItem(HIDE_KEY);
      if (!raw) return false;
      var until = parseInt(raw, 10);
      return isFinite(until) && until > Date.now();
    } catch (e) {
      return false;
    }
  }

  function saveHideUntil() {
    try {
      window.localStorage.setItem(HIDE_KEY, String(Date.now() + HIDE_DURATION_MS));
    } catch (e) { /* 저장소를 못 쓰는 브라우저는 조용히 무시 */ }
  }

  function clearHideUntil() {
    try {
      window.localStorage.removeItem(HIDE_KEY);
    } catch (e) { /* 무시 */ }
  }

  /* ---- 스크립트 위치 기준 미디어 주소 ------------------------------------ */
  function resolveMediaBase() {
    var script = document.currentScript;
    if (!script) {
      var list = document.querySelectorAll('script[src]');
      for (var i = list.length - 1; i >= 0; i--) {
        var s = list[i].getAttribute('src') || '';
        if (/newyear2027\/popup\.js/.test(s)) { script = list[i]; break; }
      }
    }
    if (!script) return null;
    try {
      return new URL('./', script.src).href;
    } catch (e) {
      var src = script.src || '';
      return src.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
    }
  }

  /* ---- 노출 조건을 만족하지 않으면 아무것도 하지 않음 --------------------- */
  if (!isInWindow()) return;
  if (isHiddenByUser()) return;

  var mediaBase = resolveMediaBase();
  if (!mediaBase) return;
  var videoUrl = mediaBase + VIDEO_FILE;
  var posterUrl = mediaBase + POSTER_FILE;

  /* ---- 스타일 (모두 hny27- 접두사로 격리) --------------------------------- */
  var CSS = [
    '.hny27-overlay{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;',
    'padding:clamp(10px,3vw,28px);background:rgba(4,10,22,.82);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);',
    'opacity:0;transition:opacity .2s ease;overscroll-behavior:contain;box-sizing:border-box;',
    "font-family:'Pretendard Variable','Pretendard','Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif;",
    'text-align:left;line-height:1.4;letter-spacing:0;-webkit-text-size-adjust:100%;}',
    '.hny27-overlay.is-open{opacity:1;}',
    '.hny27-overlay *,.hny27-overlay *::before,.hny27-overlay *::after{box-sizing:border-box;}',
    '.hny27-card{position:relative;width:min(680px,100%);max-width:100%;max-height:calc(100dvh - 20px);overflow-y:auto;',
    '-webkit-overflow-scrolling:touch;overscroll-behavior:contain;border-radius:22px;border:1.5px solid rgba(224,180,83,.85);',
    'background:radial-gradient(120% 80% at 50% 0%,rgba(245,196,81,.16) 0%,rgba(245,196,81,0) 55%),',
    'linear-gradient(180deg,#111c30 0%,#0d1b2a 62%,#0a1424 100%);',
    'box-shadow:0 26px 70px rgba(0,0,0,.66),inset 0 1px 0 rgba(253,230,138,.22);color:#eef2f8;padding:14px;',
    'transform:translateY(12px) scale(.97);opacity:0;',
    'transition:transform .26s cubic-bezier(.2,.8,.25,1),opacity .22s ease;',
    'word-break:keep-all;overflow-wrap:anywhere;outline:none;}',
    '.hny27-overlay.is-open .hny27-card{transform:none;opacity:1;}',
    '.hny27-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:2px 2px 10px;}',
    '.hny27-head-text{min-width:0;flex:1 1 auto;}',
    '.hny27-eyebrow{margin:0 0 4px;font-size:10.5px;font-weight:800;letter-spacing:1.6px;color:#e0b453;line-height:1.3;}',
    '.hny27-title{margin:0;font-size:clamp(16px,4.6vw,21px);line-height:1.3;font-weight:800;color:#fde68a;letter-spacing:-.2px;}',
    '.hny27-x{flex:0 0 auto;width:40px;height:40px;border-radius:999px;border:1px solid rgba(224,180,83,.58);',
    'background:rgba(7,18,36,.85);color:#fde68a;font-size:22px;line-height:1;font-weight:600;font-family:inherit;',
    'cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;margin:0;-webkit-tap-highlight-color:transparent;}',
    '.hny27-x:active{transform:scale(.95);}',
    '.hny27-x:focus-visible{outline:2px solid #fde68a;outline-offset:2px;}',
    '.hny27-video-wrap{position:relative;width:100%;aspect-ratio:16/9;max-height:60dvh;border-radius:14px;overflow:hidden;',
    'background:#000;border:1px solid rgba(224,180,83,.42);box-shadow:0 8px 24px rgba(0,0,0,.45);}',
    '.hny27-video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;display:block;}',
    '.hny27-sub{margin:11px 2px 0;font-size:clamp(12.5px,3.5vw,14px);line-height:1.5;color:#cfdcee;font-weight:600;text-align:center;}',
    '.hny27-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px;padding-top:12px;',
    'border-top:1px dashed rgba(224,180,83,.30);}',
    '.hny27-check{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:2px 4px 2px 0;margin:0;cursor:pointer;',
    'user-select:none;-webkit-user-select:none;color:#e8eef7;font-size:13.5px;font-weight:700;line-height:1.3;-webkit-tap-highlight-color:transparent;}',
    '.hny27-box{position:relative;width:22px;height:22px;flex:0 0 auto;display:inline-block;}',
    '.hny27-checkbox{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;opacity:0;cursor:pointer;z-index:2;}',
    '.hny27-box-ui{position:absolute;inset:0;display:block;border-radius:7px;border:1.5px solid rgba(224,180,83,.85);',
    'background:rgba(5,13,27,.9);pointer-events:none;transition:background .15s ease,border-color .15s ease;}',
    '.hny27-box-ui::after{content:"";position:absolute;left:50%;top:46%;width:11px;height:6px;border-left:2.6px solid #0d1b2a;',
    'border-bottom:2.6px solid #0d1b2a;transform:translate(-50%,-50%) rotate(-45deg) scale(.4);opacity:0;transition:opacity .12s ease,transform .12s ease;}',
    '.hny27-checkbox:checked + .hny27-box-ui{background:linear-gradient(135deg,#f5c542 0%,#e0b453 100%);border-color:#fde68a;}',
    '.hny27-checkbox:checked + .hny27-box-ui::after{opacity:1;transform:translate(-50%,-50%) rotate(-45deg) scale(1);}',
    '.hny27-checkbox:focus-visible + .hny27-box-ui{outline:2px solid #fde68a;outline-offset:2px;}',
    '.hny27-close{flex:0 0 auto;min-width:96px;min-height:44px;padding:10px 24px;border-radius:12px;border:1px solid #fde68a;',
    'background:linear-gradient(135deg,#fbbf24 0%,#f5c542 45%,#d97706 100%);color:#101a2c;font-family:inherit;font-size:15px;font-weight:900;',
    'line-height:1.2;cursor:pointer;box-shadow:0 6px 18px rgba(245,158,11,.28);-webkit-tap-highlight-color:transparent;}',
    '.hny27-close:active{transform:scale(.98);}',
    '.hny27-close:focus-visible{outline:2px solid #fde68a;outline-offset:2px;}',
    '@media (max-width:420px){',
    '.hny27-card{padding:12px;border-radius:18px;}',
    '.hny27-x{width:36px;height:36px;font-size:20px;}',
    '.hny27-video-wrap{border-radius:12px;}',
    '.hny27-sub{margin-top:9px;}',
    '.hny27-foot{gap:8px;margin-top:10px;padding-top:10px;}',
    '.hny27-check{font-size:13px;gap:7px;}',
    '.hny27-close{min-width:86px;padding:10px 18px;font-size:14px;}',
    '}',
    '@media (max-height:430px){.hny27-video-wrap{max-height:52dvh;}.hny27-sub{display:none;}}',
    '@media (prefers-reduced-motion:reduce){.hny27-overlay,.hny27-card,.hny27-box-ui,.hny27-box-ui::after{transition:none;}}'
  ].join('');

  /* ---- DOM 구성 ---------------------------------------------------------- */
  function escAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  var HTML = [
    '<div class="hny27-card" id="hny27Card" role="dialog" aria-modal="true" aria-labelledby="hny27Title" aria-describedby="hny27Sub" tabindex="-1">',
    '  <div class="hny27-head">',
    '    <div class="hny27-head-text">',
    '      <p class="hny27-eyebrow">HAPPY NURI · 2027</p>',
    '      <h2 class="hny27-title" id="hny27Title">' + escAttr(TITLE_TEXT) + '</h2>',
    '    </div>',
    '    <button type="button" class="hny27-x" id="hny27X" aria-label="새해 인사 팝업 닫기" title="닫기">×</button>',
    '  </div>',
    '  <div class="hny27-video-wrap">',
    '    <video class="hny27-video" id="hny27Video" controls playsinline webkit-playsinline preload="metadata" poster="' + escAttr(posterUrl) + '" aria-label="해피누리 2027년 새해 인사 영상">',
    '      <source src="' + escAttr(videoUrl) + '" type="video/mp4">',
    '      브라우저가 영상을 표시할 수 없습니다. <a href="' + escAttr(videoUrl) + '" target="_blank" rel="noopener">영상 열기</a>',
    '    </video>',
    '  </div>',
    '  <p class="hny27-sub" id="hny27Sub">2027 정미년, 새해 복 많이 받으세요. 해피누리가 늘 함께하겠습니다.</p>',
    '  <div class="hny27-foot">',
    '    <label class="hny27-check" for="hny27Never">',
    '      <span class="hny27-box">',
    '        <input type="checkbox" id="hny27Never" class="hny27-checkbox">',
    '        <span class="hny27-box-ui" aria-hidden="true"></span>',
    '      </span>',
    '      <span class="hny27-check-label">일주일 동안 보지 않기</span>',
    '    </label>',
    '    <button type="button" class="hny27-close" id="hny27Close">닫기</button>',
    '  </div>',
    '</div>'
  ].join('\n');

  var overlay = null;
  var card = null;
  var video = null;
  var checkbox = null;
  var prevBodyOverflow = null;
  var prevActiveEl = null;
  var closed = false;

  function onKeydown(e) {
    if (closed) return;
    var key = e.key || '';
    if (key === 'Escape' || key === 'Esc') {
      e.preventDefault();
      e.stopPropagation();
      closePopup();
      return;
    }
    if (key === 'Tab' && card) {
      var nodes = card.querySelectorAll('button, input, video, a[href]');
      var list = [];
      for (var i = 0; i < nodes.length; i++) {
        if (!nodes[i].disabled) list.push(nodes[i]);
      }
      if (!list.length) return;
      var first = list[0];
      var last = list[list.length - 1];
      var active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !card.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  function closePopup() {
    if (closed) return;
    closed = true;

    try { if (video) video.pause(); } catch (e) {}
    try {
      if (checkbox && checkbox.checked) saveHideUntil();
    } catch (e) {}

    document.removeEventListener('keydown', onKeydown, true);

    if (overlay) {
      overlay.classList.remove('is-open');
    }

    try {
      if (document.body) document.body.style.overflow = prevBodyOverflow === null ? '' : prevBodyOverflow;
    } catch (e) {}

    window.setTimeout(function () {
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }, 230);

    try {
      if (prevActiveEl && typeof prevActiveEl.focus === 'function') prevActiveEl.focus();
    } catch (e) {}
  }

  function mount() {
    if (document.getElementById('hny27Overlay')) return;

    // 스타일 1회 주입
    if (!document.getElementById('hny27-style')) {
      var style = document.createElement('style');
      style.id = 'hny27-style';
      style.appendChild(document.createTextNode(CSS));
      (document.head || document.documentElement).appendChild(style);
    }

    prevActiveEl = document.activeElement;
    prevBodyOverflow = document.body ? document.body.style.overflow : '';

    overlay = document.createElement('div');
    overlay.className = 'hny27-overlay';
    overlay.id = 'hny27Overlay';
    overlay.innerHTML = HTML;
    document.body.appendChild(overlay);

    card = document.getElementById('hny27Card');
    video = document.getElementById('hny27Video');
    checkbox = document.getElementById('hny27Never');

    // 배경 스크롤 잠금
    try { document.body.style.overflow = 'hidden'; } catch (e) {}

    // 닫기 동작들
    document.getElementById('hny27Close').addEventListener('click', closePopup);
    document.getElementById('hny27X').addEventListener('click', closePopup);

    var downOnOverlay = false;
    overlay.addEventListener('pointerdown', function (e) {
      downOnOverlay = (e.target === overlay);
    });
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay && downOnOverlay) closePopup();
      downOnOverlay = false;
    });

    // '일주일 동안 보지 않기' — 체크하는 즉시 저장, 해제하면 취소
    checkbox.addEventListener('change', function () {
      if (checkbox.checked) saveHideUntil();
      else clearHideUntil();
    });

    // 영상: 자동 재생 안 함. 열기 전에 이미 재생 중이면 건드리지 않음.
    try { video.pause(); } catch (e) {}

    document.addEventListener('keydown', onKeydown, true);

    // 다음 프레임에 열림 애니메이션
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        if (overlay) overlay.classList.add('is-open');
      });
    });

    try { card.focus({ preventScroll: true }); } catch (e) { try { card.focus(); } catch (e2) {} }
  }

  if (document.body) {
    mount();
  } else {
    document.addEventListener('DOMContentLoaded', mount);
  }
})();
