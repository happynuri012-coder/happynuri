const menuButton = document.querySelector('.menu-toggle');
const nav = document.querySelector('.primary-nav');
if (menuButton && nav) {
  menuButton.addEventListener('click', () => {
    const isOpen = nav.classList.toggle('open');
    menuButton.setAttribute('aria-expanded', String(isOpen));
    menuButton.setAttribute('aria-label', isOpen ? '메뉴 닫기' : '메뉴 열기');
  });
  nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
    nav.classList.remove('open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', '메뉴 열기');
  }));
}
document.getElementById('year').textContent = new Date().getFullYear();

const backToTopButton = document.querySelector('.mobile-back-to-top');
if (backToTopButton) {
  backToTopButton.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}


/* Header shadow after scrolling */
(function(){const h=document.querySelector('.site-header');if(!h)return;const f=()=>h.classList.toggle('scrolled',window.scrollY>12);f();window.addEventListener('scroll',f,{passive:true});})();

/* Scroll reveal with light stagger */
(function(){
  const sel=['.section-heading','.intro-grid > *','.business-card','.service-item','.service-note','.values-heading','.value-item','.contact-panel','.ab-grid > *','.name-card','.name-op','.vision-grid article','.ab-value-grid article','.ci-grid > *','.swatch-grid article','.ratio','.ratio-note','.overview','.partner-grid > *'].join(',');
  const els=[...document.querySelectorAll(sel)];
  if(!('IntersectionObserver' in window)){return;}
  els.forEach(el=>{
    el.setAttribute('data-reveal','');
    const sibs=[...el.parentElement.children].filter(x=>x.hasAttribute('data-reveal')||els.includes(x));
    el.style.setProperty('--d',Math.min(sibs.indexOf(el)*0.09,0.45)+'s');
  });
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:0.12,rootMargin:'0px 0px -6% 0px'});
  els.forEach(el=>io.observe(el));
})();

/* Align the AI-chip pulse with the chip drawn in the hero artwork (chip is at 73.0% x, 35.5% y of the image) */
(function(){
  const hero=document.querySelector('.hero'),pulse=document.querySelector('.hero-pulse');
  if(!hero||!pulse)return;
  const fx=1752.5/2400,fy=425.7/1200;
  function place(){
    const W=hero.clientWidth,H=hero.clientHeight;let x,y;
    if(window.matchMedia('(max-width:700px)').matches){const iw=900,ih=450;x=-430+fx*iw;y=H-ih+fy*ih;}
    else if(window.matchMedia('(max-width:900px)').matches){const s=Math.max(W/1200,H/600),iw=1200*s,ih=600*s;x=(W-iw)*0.72+fx*iw;y=(H-ih)/2+fy*ih;}
    else{const s=Math.max(W/2400,H/1200),iw=2400*s,ih=1200*s;x=W-iw+fx*iw;y=(H-ih)/2+fy*ih;}
    pulse.style.left=x+'px';pulse.style.top=y+'px';
  }
  place();window.addEventListener('resize',place);window.addEventListener('load',place);
})();

/* Show the back-to-top button only after scrolling down */
(function(){const b=document.querySelector('.mobile-back-to-top');if(!b)return;const f=()=>b.classList.toggle('show',window.scrollY>400);f();window.addEventListener('scroll',f,{passive:true});})();

/* 대표 인사말 영상: 2026 연말 인사 ↔ 2027 새해 인사 자동 전환 (Asia/Seoul, UTC+9) */
(function(){
  const v=document.getElementById('greetingVideo');
  if(!v)return;
  const src=document.getElementById('greetingSource');
  const player=document.getElementById('greetingPlayer');
  const badge=document.getElementById('greetingBadge');
  const title=document.getElementById('greetingTitle');
  const msg=document.getElementById('greetingMessage');
  const meta=document.getElementById('greetingMeta');
  const btn=document.getElementById('greetingSoundBtn');
  const DATA={
    yearend:{mode:'yearend',src:'assets/greeting/greeting-2026-yearend.mp4?v=1',poster:'assets/greeting/greeting-2026-poster.jpg?v=1',badge:'2026 연말 인사',title:'2026 연말 인사',message:'한 해 동안 보내주신 관심과 응원에 진심으로 감사드립니다. 남은 연말 따뜻하고 평안하게 보내시길 바랍니다.',meta:'2026 연말 인사 영상 · 0:30',label:'2026 연말 인사 영상'},
    newyear:{mode:'newyear',src:'assets/greeting/greeting-2027-newyear.mp4?v=1',poster:'assets/greeting/greeting-2027-poster.jpg?v=1',badge:'2027 새해 인사',title:'2027 새해 인사',message:'2027 정미년 새해가 밝았습니다. 새해 복 많이 받으세요. 올 한 해도 변함없이 든든한 곁이 되겠습니다.',meta:'2027 새해 인사 영상 · 0:57',label:'2027 새해 인사 영상'}
  };
  /* Asia/Seoul is UTC+9 with no daylight saving time: 2027-01-01 00:00:00 KST = 2026-12-31T15:00:00Z */
  const NEWYEAR_START=Date.parse('2026-12-31T15:00:00Z');
  let preview=null;
  try{preview=new URLSearchParams(location.search).get('preview');}catch(e){}
  let mode;
  if(preview==='newyear'||preview==='2027')mode='newyear';
  else if(preview==='yearend'||preview==='2026')mode='yearend';
  else mode=Date.now()>=NEWYEAR_START?'newyear':'yearend';
  const d=DATA[mode];
  if(player)player.setAttribute('data-mode',d.mode);
  if(title)title.textContent=d.title;
  if(badge)badge.textContent=d.badge;
  if(msg)msg.textContent=d.message;
  if(meta)meta.textContent=d.meta;
  v.setAttribute('aria-label',d.label);
  if(mode==='newyear'&&src){
    src.src=d.src;
    v.poster=d.poster;
    if(typeof v.load==='function')v.load();
    const p=v.play(); if(p&&p.catch)p.catch(function(){});
  }
  /* 기본은 무음 자동재생(모바일·크롬 정책). 버튼을 누르면 소리를 켜고 처음부터 재생 */
  let soundOn=false;
  function paint(){
    if(!btn)return;
    btn.textContent=soundOn?'🔇 소리 끄기':'🔊 인사말 듣기';
    btn.setAttribute('aria-pressed',soundOn?'true':'false');
  }
  if(btn){
    btn.addEventListener('click',function(){
      if(!soundOn){
        soundOn=true;
        v.muted=false;
        try{v.volume=1;}catch(e){}
        try{v.currentTime=0;}catch(e){}
        const p=v.play(); if(p&&p.catch)p.catch(function(){});
      }else{
        soundOn=false;
        v.muted=true;
      }
      paint();
    });
  }
  paint();
  /* 움직임 최소화 설정을 켠 방문자에게는 자동 반복 재생을 멈춤 */
  if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    v.removeAttribute('autoplay');
    try{v.pause();}catch(e){}
  }
})();
