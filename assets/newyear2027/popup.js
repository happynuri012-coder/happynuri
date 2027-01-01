/* ============================================================================
 * 해피누리 공용 동영상 팝업 — assets/videos.json 중앙 제어 (독립형 · 외부 라이브러리 0)
 * ----------------------------------------------------------------------------
 * · 설정 파일 : ../videos.json (assets/videos.json) 을 fetch(cache: 'no-store') 로 읽음
 *               → 페이지 HTML 을 고치지 않고 videos.json 만 수정하면 팝업이 바뀜
 * · 노출 대상 : videos[].pages 에 현재 페이지(kitarun | wedding)가 들어 있고
 *               enabled:true · type:popup · 지금 시각이 start ~ end(KST) 안이며
 *               사용자가 7일 숨김을 켜지 않은 첫 번째 항목 1개만
 * · 영상 종류 : source_type "mp4"    → <video controls playsinline preload="metadata"> (자동 재생 없음)
 *               source_type "youtube" → https://www.youtube-nocookie.com/embed/{id}?rel=0 <iframe>
 *               (watch / youtu.be / shorts / embed / live 주소 모두 id 자동 파싱)
 * · 닫기      : 닫기 버튼 · 우상단 × · ESC 키 · 어두운 배경(백드롭) 클릭
 * · 7일 숨김  : hide_7days:true 일 때만 '일주일 동안 보지 않기' 체크 표시.
 *               저장 키 — id 가 ny2027 이면 기존 호환 'happynuri_ny2027_hide_until',
 *               그 외 새 id 는 'happynuri_vid_hide_{id}'  (값 = 지금 + 7일 타임스탬프 ms)
 * · 미디어 경로: src / poster 는 이 스크립트와 같은 폴더(assets/newyear2027/) 기준.
 *               '/' 로 시작하는 사이트 경로나 https:// URL 도 그대로 사용 가능.
 * · 안전장치  : videos.json fetch 실패(오프라인·일시 오류·형식 오류) 시 내장 기본값
 *               (ny2027 새해 인사, videos.json 과 같은 내용)으로 조용히 대체. 콘솔 오류 0.
 * · 격리      : 다른 페이지 코드와 충돌하지 않도록 class/id 는 hny27- 접두사만 사용.
 * ========================================================================== */
(function () {
  'use strict';

  if (window.__happynuriVideosPopup) return;
  window.__happynuriVideosPopup = true;
  window.__happynuriNy2027Popup = true; /* 구버전 플래그 호환 */

  /* ---- 상수 ------------------------------------------------------------- */
  var HIDE_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
  var HIDE_KEY_PREFIX = 'happynuri_vid_hide_';
  var LEGACY_HIDE_KEYS = { ny2027: 'happynuri_ny2027_hide_until' };

  /* fetch 실패 시에만 쓰는 내장 기본값 — assets/videos.json 의 ny2027 항목과 같은 내용 */
  var FALLBACK_VIDEOS = [
    {
      id: 'ny2027',
      enabled: true,
      type: 'popup',
      pages: ['kitarun', 'wedding'],
      start: '2027-01-01T00:00:00+09:00',
      end: '2027-02-01T00:00:00+09:00',
      source_type: 'mp4',
      src: 'happynuri_2027_newyear_synced_16x9_light.mp4',
      poster: 'poster.jpg',
      title: '🎊 2027년 새해 인사 · 해피누리',
      desc: '2027 정미년, 새해 복 많이 받으세요. 해피누리가 늘 함께하겠습니다.',
      hide_7days: true,
      eyebrow: 'HAPPY NURI · 2027'
    }
  ];

  /* ---- 스크립트 위치 · 설정 파일 주소 ------------------------------------ */
  var SCRIPT_EL = document.currentScript;
  if (!SCRIPT_EL) {
    var _list = document.querySelectorAll('script[src]');
    for (var _i = _list.length - 1; _i >= 0; _i--) {
      var _s = _list[_i].getAttribute('src') || '';
      if (/newyear2027\/popup\.js/.test(_s)) { SCRIPT_EL = _list[_i]; break; }
    }
  }

  var mediaBase = null;
  var jsonUrl = null;
  if (SCRIPT_EL && SCRIPT_EL.src) {
    try {
      mediaBase = new URL('./', SCRIPT_EL.src).href;
      jsonUrl = new URL('../videos.json', SCRIPT_EL.src).href;
    } catch (e) {
      var _src = String(SCRIPT_EL.src).replace(/[?#].*$/, '');
      mediaBase = _src.replace(/[^/]*$/, '');
      jsonUrl = mediaBase + '../videos.json';
    }
  }
  if (!jsonUrl) return;

  /* ---- 현재 페이지 이름 --------------------------------------------------- */
  function detectPage() {
    try {
      if (window.HAPPYNURI_VIDEOS_PAGE) return String(window.HAPPYNURI_VIDEOS_PAGE);
    } catch (e) { /* 무시 */ }
    if (SCRIPT_EL) {
      var dp = SCRIPT_EL.getAttribute('data-page');
      if (dp) return dp;
    }
    var path = '/';
    try { path = location.pathname || '/'; } catch (e) { return ''; }
    var segs = path.split('/').filter(function (x) { return !!x; });
    if (!segs.length) return 'home';
    var first = segs[0].replace(/\.html?$/i, '');
    return first || 'home';
  }

  /* ---- 유틸 --------------------------------------------------------------- */
  function escHtml(s) {
    return String(s === null || typeof s === 'undefined' ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* start/end: 비었으면 null(제한 없음), 잘못된 날짜면 NaN(항목 무효) */
  function parseBound(v) {
    if (v === null || typeof v === 'undefined') return null;
    if (typeof v === 'string' && v.trim() === '') return null;
    var t = Date.parse(String(v));
    return isFinite(t) ? t : NaN;
  }

  function parseYouTubeId(url) {
    if (!url) return null;
    var u = String(url).trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(u)) return u;
    var m = u.match(/(?:youtube\.com|youtube-nocookie\.com)\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/)([A-Za-z0-9_-]{11})/);
    if (m) return m[1];
    m = u.match(/youtu\.be\/([A-Za-z0-9_-]{11})/);
    if (m) return m[1];
    try {
      var parsed = new URL(u, location.href);
      var v = parsed.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      var seg = parsed.pathname.split('/').filter(function (x) { return !!x; });
      if (seg.length >= 2 && ['shorts', 'embed', 'live', 'v'].indexOf(seg[0]) >= 0 && /^[A-Za-z0-9_-]{11}$/.test(seg[1])) return seg[1];
      if (/(^|\.)youtu\.be$/.test(parsed.hostname) && seg.length >= 1 && /^[A-Za-z0-9_-]{11}$/.test(seg[0])) return seg[0];
    } catch (e) { /* 무시 */ }
    return null;
  }

  function hideKeyFor(id) {
    return Object.prototype.hasOwnProperty.call(LEGACY_HIDE_KEYS, id) ? LEGACY_HIDE_KEYS[id] : HIDE_KEY_PREFIX + id;
  }

  function isHiddenByUser(id, now) {
    try {
      var raw = window.localStorage.getItem(hideKeyFor(id));
      if (!raw) return false;
      var until = parseInt(raw, 10);
      return isFinite(until) && until > now;
    } catch (e) {
      return false;
    }
  }

  function saveHideUntil(key) {
    try {
      window.localStorage.setItem(key, String(Date.now() + HIDE_DURATION_MS));
    } catch (e) { /* 저장소를 못 쓰는 브라우저는 조용히 무시 */ }
  }

  function clearHideUntil(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (e) { /* 무시 */ }
  }

  function resolveAsset(ref) {
    if (!ref) return null;
    var s = String(ref).trim();
    if (!s) return null;
    if (/^(https?:)?\/\//i.test(s) || /^data:/i.test(s)) return s;
    if (s.charAt(0) === '/') return s;
    try { return new URL(s, mediaBase).href; } catch (e) { return mediaBase + s; }
  }

  /* ---- 노출 조건 ---------------------------------------------------------- */
  function isEligible(item, page, now) {
    if (!item || typeof item !== 'object') return false;
    if (item.enabled !== true) return false;
    if (!item.id || typeof item.id !== 'string') return false;
    if ((item.type || 'popup') !== 'popup') return false;

    var pages = item.pages;
    if (Array.isArray(pages)) {
      if (pages.indexOf('all') < 0 && pages.indexOf(page) < 0) return false;
    } else if (typeof pages === 'string') {
      if (pages !== 'all' && pages !== page) return false;
    } else {
      return false;
    }

    var start = parseBound(item.start);
    var end = parseBound(item.end);
    if (start !== null && !isFinite(start)) return false;
    if (end !== null && !isFinite(end)) return false;
    if (start !== null && now < start) return false;
    if (end !== null && now >= end) return false;

    var st = String(item.source_type || 'mp4').toLowerCase();
    if (st === 'youtube') {
      if (!parseYouTubeId(item.youtube_url || item.src)) return false;
    } else if (st === 'mp4') {
      if (!item.src) return false;
    } else {
      return false;
    }

    if (isHiddenByUser(item.id, now)) return false;
    return true;
  }

  function buildMedia(item) {
    var st = String(item.source_type || 'mp4').toLowerCase();
    if (st === 'youtube') {
      var yid = parseYouTubeId(item.youtube_url || item.src);
      if (!yid) return null;
      return {
        kind: 'youtube',
        youtubeId: yid,
        embedUrl: 'https://www.youtube-nocookie.com/embed/' + yid + '?rel=0'
      };
    }
    if (st === 'mp4') {
      var v = resolveAsset(item.src);
      if (!v) return null;
      return { kind: 'mp4', videoUrl: v, posterUrl: item.poster ? resolveAsset(item.poster) : null };
    }
    return null;
  }

  /* ---- videos.json 읽기 --------------------------------------------------- */
  function normalizeList(data) {
    if (Array.isArray(data)) return data;
    if (data && typeof data === 'object' && Array.isArray(data.videos)) return data.videos;
    return null;
  }

  function loadVideos() {
    if (typeof window.fetch !== 'function') return Promise.resolve(FALLBACK_VIDEOS.slice());
    var p;
    try {
      p = window.fetch(jsonUrl, { cache: 'no-store', credentials: 'same-origin' });
    } catch (e) {
      return Promise.resolve(FALLBACK_VIDEOS.slice());
    }
    return Promise.resolve(p).then(function (res) {
      if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : 0));
      return res.json();
    }).then(function (data) {
      var list = normalizeList(data);
      if (!list) throw new Error('videos.json 형식 오류');
      return list;
    }).catch(function () {
      return FALLBACK_VIDEOS.slice();
    });
  }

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
    '.hny27-frame{position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:#000;}',
    '.hny27-sub{margin:11px 2px 0;font-size:clamp(12.5px,3.5vw,14px);line-height:1.5;color:#cfdcee;font-weight:600;text-align:center;}',
    '.hny27-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px;padding-top:12px;',
    'border-top:1px dashed rgba(224,180,83,.30);}',
    '.hny27-foot.is-single{justify-content:flex-end;}',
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
  function buildHtml(item, media) {
    var title = escHtml(item.title || '해피누리');
    var descRaw = item.desc ? String(item.desc) : '';
    var eyebrow = escHtml(item.eyebrow || 'HAPPY NURI');
    var hide7 = item.hide_7days !== false;
    var xAria = escHtml((item.title || '동영상') + ' 팝업 닫기');

    var mediaHtml;
    if (media.kind === 'youtube') {
      mediaHtml = '<iframe class="hny27-frame" id="hny27Frame" src="' + escHtml(media.embedUrl) + '" title="' + title + '"'
        + ' allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"'
        + ' referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
    } else {
      var posterAttr = media.posterUrl ? ' poster="' + escHtml(media.posterUrl) + '"' : '';
      mediaHtml = '<video class="hny27-video" id="hny27Video" controls playsinline webkit-playsinline preload="metadata"' + posterAttr
        + ' aria-label="' + title + '">'
        + '<source src="' + escHtml(media.videoUrl) + '" type="video/mp4">'
        + '브라우저가 영상을 표시할 수 없습니다. <a href="' + escHtml(media.videoUrl) + '" target="_blank" rel="noopener">영상 열기</a>'
        + '</video>';
    }

    var descAttr = descRaw ? ' aria-describedby="hny27Sub"' : '';
    var descHtml = descRaw ? '  <p class="hny27-sub" id="hny27Sub">' + escHtml(descRaw) + '</p>' : '';
    var checkHtml = hide7
      ? ['    <label class="hny27-check" for="hny27Never">',
         '      <span class="hny27-box">',
         '        <input type="checkbox" id="hny27Never" class="hny27-checkbox">',
         '        <span class="hny27-box-ui" aria-hidden="true"></span>',
         '      </span>',
         '      <span class="hny27-check-label">일주일 동안 보지 않기</span>',
         '    </label>'].join('\n')
      : '';
    var footClass = hide7 ? 'hny27-foot' : 'hny27-foot is-single';

    return [
      '<div class="hny27-card" id="hny27Card" role="dialog" aria-modal="true" aria-labelledby="hny27Title"' + descAttr + ' tabindex="-1">',
      '  <div class="hny27-head">',
      '    <div class="hny27-head-text">',
      '      <p class="hny27-eyebrow">' + eyebrow + '</p>',
      '      <h2 class="hny27-title" id="hny27Title">' + title + '</h2>',
      '    </div>',
      '    <button type="button" class="hny27-x" id="hny27X" aria-label="' + xAria + '" title="닫기">×</button>',
      '  </div>',
      '  <div class="hny27-video-wrap">',
      mediaHtml,
      '  </div>',
      descHtml,
      '  <div class="' + footClass + '">',
      checkHtml,
      '    <button type="button" class="hny27-close" id="hny27Close">닫기</button>',
      '  </div>',
      '</div>'
    ].filter(function (x) { return x !== ''; }).join('\n');
  }

  var overlay = null;
  var card = null;
  var video = null;
  var checkbox = null;
  var prevBodyOverflow = null;
  var prevActiveEl = null;
  var closed = false;
  var activeHideKey = null;
  var activeHide7 = false;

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
      var nodes = card.querySelectorAll('button, input, video, iframe, a[href]');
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
      if (checkbox && checkbox.checked && activeHide7) saveHideUntil(activeHideKey);
    } catch (e) {}

    document.removeEventListener('keydown', onKeydown, true);

    if (overlay) overlay.classList.remove('is-open');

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

  function mount(item, media) {
    if (document.getElementById('hny27Overlay')) return;

    // 스타일 1회 주입
    if (!document.getElementById('hny27-style')) {
      var style = document.createElement('style');
      style.id = 'hny27-style';
      style.appendChild(document.createTextNode(CSS));
      (document.head || document.documentElement).appendChild(style);
    }

    activeHideKey = hideKeyFor(item.id);
    activeHide7 = item.hide_7days !== false;

    prevActiveEl = document.activeElement;
    prevBodyOverflow = document.body ? document.body.style.overflow : '';

    overlay = document.createElement('div');
    overlay.className = 'hny27-overlay';
    overlay.id = 'hny27Overlay';
    overlay.setAttribute('data-video-id', item.id);
    overlay.setAttribute('data-source-type', media.kind);
    overlay.innerHTML = buildHtml(item, media);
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
    if (checkbox) {
      checkbox.addEventListener('change', function () {
        if (checkbox.checked) saveHideUntil(activeHideKey);
        else clearHideUntil(activeHideKey);
      });
    }

    // 영상: 자동 재생 안 함.
    try { if (video) video.pause(); } catch (e) {}

    document.addEventListener('keydown', onKeydown, true);

    // 다음 프레임에 열림 애니메이션
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        if (overlay) overlay.classList.add('is-open');
      });
    });

    try { card.focus({ preventScroll: true }); } catch (e) { try { card.focus(); } catch (e2) {} }
  }

  function ready(fn) {
    if (document.body && document.readyState !== 'loading') { fn(); return; }
    if (document.body) { fn(); return; }
    document.addEventListener('DOMContentLoaded', fn);
  }

  function start() {
    var page = detectPage();
    if (!page) return;
    loadVideos().then(function (list) {
      if (!Array.isArray(list)) return;
      var now = Date.now();
      var pick = null;
      for (var i = 0; i < list.length; i++) {
        if (isEligible(list[i], page, now)) { pick = list[i]; break; }
      }
      if (!pick) return;
      var media = buildMedia(pick);
      if (!media) return;
      ready(function () { mount(pick, media); });
    });
  }

  /* 테스트·점검용 최소 공개 API (동작에는 영향 없음) */
  window.HappynuriVideos = {
    parseYouTubeId: parseYouTubeId,
    hideKeyFor: hideKeyFor,
    jsonUrl: jsonUrl
  };

  start();
})();
