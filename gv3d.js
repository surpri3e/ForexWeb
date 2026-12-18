/* قرعه‌کشی سه‌بعدی: روزشمار فلیپ + ماشین گوی شیشه‌ای (بدون کتابخانهٔ بیرونی)
   استفاده:  GV3D.cd(hostEl, {units:3|4}) -> {set(leftMs, animate), destroy()}
             GV3D.draw({names, winners:[{name,phone}], total, title, sub, speed, accent, onClose}) -> {close()} */
(function () {
  'use strict';
  if (window.GV3D) return;
  var FA = '۰۱۲۳۴۵۶۷۸۹';
  function fa(n) { return String(n).replace(/\d/g, function (d) { return FA[d]; }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var ACC = {
    blue: { t: '#2a7bff', b: '#0a38a8', s: '#7fd0ff', g0: '#14449f', g1: '#071b55', g2: '#030c2c', glow: '60,160,255' },
    gold: { t: '#f5b82e', b: '#a86a00', s: '#ffd98a', g0: '#6b4a08', g1: '#2e1f03', g2: '#120b01', glow: '255,190,60' },
    green: { t: '#19c28f', b: '#0a6a52', s: '#8ff0cf', g0: '#0b5d4a', g1: '#06281f', g2: '#020f0b', glow: '40,220,160' },
    violet: { t: '#8b5cf6', b: '#4c2aa8', s: '#c9b3ff', g0: '#3a1c8a', g1: '#170a44', g2: '#07031a', glow: '150,110,255' },
    rose: { t: '#f0568a', b: '#9b1c4f', s: '#ffb3cf', g0: '#8a1c4f', g1: '#3b0a22', g2: '#14030b', glow: '255,90,150' }
  };
  function theme(el, name) { var a = ACC[name] || ACC.blue; for (var k in a) el.style.setProperty('--g3-' + k, a[k]); }
  var CSS = [
    '.g3-cd{container-type:inline-size;perspective:900px;display:flex;justify-content:center;padding:4px 0}',
    '.g3-scene{display:flex;gap:clamp(8px,3cqw,18px);direction:ltr;transform-style:preserve-3d;transform:rotateX(calc(var(--ry,0)*-1deg)) rotateY(calc(var(--rx,0)*1deg));transition:transform .15s linear;animation:g3sway 9s ease-in-out infinite alternate}',
    '@keyframes g3sway{from{margin-left:-5px}to{margin-left:5px}}',
    '.g3-unit{display:flex;flex-direction:column;align-items:center;gap:8px;transform-style:preserve-3d}',
    '.g3-unit:nth-child(1){transform:translateZ(-12px)}.g3-unit:nth-child(3){transform:translateZ(12px)}.g3-unit:nth-child(4){transform:translateZ(24px)}',
    '.g3-pair{display:flex;gap:4px;transform-style:preserve-3d}',
    '.g3-dg{--w:clamp(22px,9.6cqw,52px);--h:calc(var(--w)*1.5);position:relative;width:var(--w);height:var(--h);transform-style:preserve-3d;font:900 calc(var(--h)*.74)/var(--h) Vazirmatn,system-ui,sans-serif}',
    '.g3-n3 .g3-dg{--w:clamp(24px,12.4cqw,64px)}',
    '.g3-slab{position:absolute;inset:0;border-radius:calc(var(--w)*.18);background:var(--g3-g1,#07215e);transform:translateZ(-16px);box-shadow:0 0 0 1px rgba(120,190,255,.25)}',
    '.g3-slab.s2{transform:translateZ(-8px);background:var(--g3-b,#0b2f80)}',
    '.g3-half{position:absolute;left:0;right:0;height:50%;overflow:hidden;background:linear-gradient(180deg,var(--g3-t,#2a7bff),var(--g3-b,#1250d8));color:#fff;text-shadow:0 2px 0 rgba(0,20,100,.5);backface-visibility:hidden;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.28)}',
    '.g3-half span{position:absolute;left:0;right:0;height:var(--h);text-align:center}',
    '.g3-half.t{top:0;border-radius:calc(var(--w)*.18) calc(var(--w)*.18) 0 0;transform-origin:50% 100%}',
    '.g3-half.b{bottom:0;border-radius:0 0 calc(var(--w)*.18) calc(var(--w)*.18);transform-origin:50% 0;filter:brightness(.82)}',
    '.g3-half.t span{top:0}.g3-half.b span{bottom:0}',
    '.g3-half::after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,calc(.14 + var(--gl,0)*.3)) 48%,transparent 66%);pointer-events:none}',
    '.g3-mid{position:absolute;left:-2px;right:-2px;top:calc(50% - 1.5px);height:3px;background:rgba(0,10,40,.8);z-index:5;border-radius:2px;transform:translateZ(1px)}',
    '.g3-half.flapT{z-index:3;transform:translateZ(.5px)}.g3-half.flapB{z-index:3;transform:translateZ(.5px) rotateX(90deg)}',
    '.g3-dg.flip .flapT{animation:g3fT .32s cubic-bezier(.5,0,.9,.5) forwards}',
    '.g3-dg.flip .flapB{animation:g3fB .32s .32s cubic-bezier(.1,.5,.5,1) forwards}',
    '@keyframes g3fT{to{transform:translateZ(.5px) rotateX(-90deg)}}',
    '@keyframes g3fB{to{transform:translateZ(.5px) rotateX(0deg)}}',
    '.g3-unit label{font:800 clamp(10px,3cqw,13px)/1 Vazirmatn,system-ui,sans-serif;color:var(--g3-s,#7fd0ff);letter-spacing:.3px}',
    /* صحنهٔ تمام‌صفحه */
    '.g3-ov{position:fixed;inset:0;z-index:2147483000;color:#eaf4ff;font-family:Vazirmatn,system-ui,sans-serif;direction:rtl;overflow:hidden;background:radial-gradient(120% 80% at 50% -10%,var(--g3-g0) 0%,var(--g3-g1) 52%,var(--g3-g2) 100%);animation:g3in .5s ease both;touch-action:none;-webkit-user-select:none;user-select:none}',
    '@keyframes g3in{from{opacity:0;transform:scale(1.12)}to{opacity:1;transform:none}}',
    '.g3-ov::before{content:"";position:absolute;inset:-20%;background:radial-gradient(circle at 18% 28%,rgba(var(--g3-glow),.2),transparent 38%),radial-gradient(circle at 82% 72%,rgba(140,100,255,.16),transparent 42%);animation:g3glow 14s ease-in-out infinite alternate;pointer-events:none}',
    '@keyframes g3glow{to{transform:scale(1.18) rotate(7deg)}}',
    '.g3-ov canvas{position:absolute;inset:0;width:100%;height:100%;display:block}',
    '.g3-x{position:absolute;top:calc(12px + env(safe-area-inset-top));inset-inline-start:12px;z-index:30;width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.14);color:#fff;font-size:20px;cursor:pointer;backdrop-filter:blur(8px)}',
    '.g3-skip{position:absolute;bottom:calc(10px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:30;border:0;border-radius:99px;padding:8px 16px;font:700 12px/1 Vazirmatn,system-ui,sans-serif;color:#cfe8ff;background:rgba(255,255,255,.14);backdrop-filter:blur(8px);cursor:pointer}',
    '.g3-top{position:absolute;top:calc(22px + env(safe-area-inset-top));left:0;right:0;z-index:12;text-align:center;pointer-events:none;opacity:0;transition:opacity .6s;padding:0 56px}',
    '.g3-top.on{opacity:1}',
    '.g3-big{position:absolute;left:0;right:0;top:36%;z-index:16;text-align:center;pointer-events:none;font:900 clamp(84px,30vw,150px)/1 Vazirmatn,system-ui,sans-serif;color:#fff;text-shadow:0 6px 40px rgba(var(--g3-glow),1),0 0 80px rgba(var(--g3-glow),.8);opacity:0}',
    '.g3-big.pop{animation:g3pop .85s ease both}',
    '@keyframes g3pop{0%{opacity:0;transform:scale(2.2)}25%{opacity:1;transform:scale(1)}80%{opacity:1;transform:scale(.96)}100%{opacity:0;transform:scale(.7)}}',
    '.g3-top small{display:block;color:var(--g3-s);font:700 clamp(11px,3vw,14px)/1.2 Vazirmatn,system-ui,sans-serif;letter-spacing:.3px}',
    '.g3-top b{display:block;margin-top:6px;font:900 clamp(20px,5.6vw,30px)/1.25 Vazirmatn,system-ui,sans-serif;text-shadow:0 3px 22px rgba(var(--g3-glow),.9)}',
    '.g3-rack{position:absolute;left:0;right:0;bottom:calc(48px + env(safe-area-inset-bottom));z-index:12;display:flex;flex-wrap:nowrap;gap:6px;justify-content:center;padding:0 8px;pointer-events:none;overflow:hidden}',
    '.g3-rack span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
    '.g3-rack .g3-cnt{flex:none;padding:6px 10px;background:rgba(0,0,0,.28);color:var(--g3-s);font-size:12px;animation:none}',
    '.g3-rack div{flex:0 1 auto;min-width:0;max-width:34vw;display:flex;align-items:center;gap:6px;padding:5px 10px 5px 6px;border-radius:99px;background:rgba(255,255,255,.14);backdrop-filter:blur(10px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.25),0 8px 22px -8px rgba(0,0,0,.6);animation:g3chip .6s cubic-bezier(.2,1.4,.4,1) both;font:800 12.5px/1 Vazirmatn,system-ui,sans-serif}',
    '.g3-rack i{flex:none;font-style:normal;min-width:26px;height:26px;padding:0 5px;border-radius:13px;display:flex;align-items:center;justify-content:center;color:#0b1f5c;font:900 13px/1 Vazirmatn,system-ui,sans-serif;background:radial-gradient(circle at 30% 25%,#fff,var(--c))}',
    '@keyframes g3chip{from{transform:translateY(30px) scale(.4);opacity:0}to{transform:none;opacity:1}}',
    '.g3-win{position:absolute;left:0;right:0;top:71%;z-index:14;text-align:center;pointer-events:none;opacity:0;transform:translateY(24px) scale(.9);transition:opacity .45s,transform .6s cubic-bezier(.2,1.3,.4,1);padding:0 16px}',
    '.g3-win.on{opacity:1;transform:none}',
    '.g3-win small{display:block;color:var(--g3-s);font:700 clamp(12px,3.2vw,15px)/1.2 Vazirmatn,system-ui,sans-serif}',
    '.g3-win b{display:block;margin-top:8px;font:900 clamp(26px,8vw,46px)/1.15 Vazirmatn,system-ui,sans-serif;text-shadow:0 4px 30px rgba(var(--g3-glow),1)}',
    '.g3-res{position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px 18px;background:radial-gradient(120% 80% at 50% 0%,var(--g3-g0),var(--g3-g2));opacity:0;pointer-events:none;transition:opacity .8s;overflow:auto}',
    '.g3-res.on{opacity:1;pointer-events:auto}',
    '.g3-res h2{margin:0;font:900 clamp(24px,7vw,36px)/1.2 Vazirmatn,system-ui,sans-serif;text-shadow:0 3px 24px rgba(var(--g3-glow),.9)}',
    '.g3-res p{margin:0 0 6px;color:var(--g3-s);font:700 13px/1.4 Vazirmatn,system-ui,sans-serif}',
    '.g3-li{width:min(92vw,440px);display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:18px;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);animation:g3up .55s calc(var(--i)*110ms) cubic-bezier(.2,.9,.3,1) both;flex:none}',
    '@keyframes g3up{from{opacity:0;transform:translateY(22px) scale(.96)}to{opacity:1;transform:none}}',
    '.g3-li .n{flex:none;min-width:48px;height:40px;padding:0 10px;border-radius:20px;display:flex;align-items:center;justify-content:center;font:900 17px/1 Vazirmatn,system-ui,sans-serif;color:#0b1f5c;background:radial-gradient(circle at 30% 25%,#fff,var(--c))}',
    '.g3-li div{flex:1;min-width:0}.g3-li b{display:block;font:800 17px/1.3 Vazirmatn,system-ui,sans-serif;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.g3-li small{display:block;color:var(--g3-s);font:700 12px/1.3 Vazirmatn,system-ui,sans-serif;direction:ltr;text-align:right}',
    '.g3-li .r{flex:none;font:800 12px/1 Vazirmatn,system-ui,sans-serif;color:var(--g3-s)}',
    '.g3-btn{margin-top:12px;height:46px;padding:0 30px;border:0;border-radius:23px;cursor:pointer;font:800 15px/1 Vazirmatn,system-ui,sans-serif;color:#fff;background:linear-gradient(180deg,var(--g3-t),var(--g3-b));box-shadow:inset 0 2px 2px rgba(255,255,255,.5),0 0 0 2px rgba(255,255,255,.55),0 10px 28px -6px rgba(var(--g3-glow),.9)}',
    '@media (prefers-reduced-motion:reduce){.g3-scene,.g3-ov::before{animation:none}}'
  ].join('\n');
  function css() { if (document.getElementById('g3css')) return; var s = document.createElement('style'); s.id = 'g3css'; s.textContent = CSS; document.head.appendChild(s); }

  /* ===================== روزشمار سه‌بعدی ===================== */
  function mkDigit() {
    var d = document.createElement('div'); d.className = 'g3-dg';
    d.innerHTML = '<i class="g3-slab"></i><i class="g3-slab s2"></i>' +
      '<div class="g3-half t"><span class="a">۰</span></div><div class="g3-half b"><span class="b2">۰</span></div>' +
      '<div class="g3-half t flapT"><span class="o">۰</span></div><div class="g3-half b flapB"><span class="n">۰</span></div><i class="g3-mid"></i>';
    d._v = '0'; return d;
  }
  function setDigit(d, v, anim) {
    v = String(v); if (d._v === v) return; var old = d._v; d._v = v;
    var q = function (s) { return d.querySelector(s); };
    if (!anim) { q('.a').textContent = fa(v); q('.b2').textContent = fa(v); q('.o').textContent = fa(v); q('.n').textContent = fa(v); return; }
    q('.a').textContent = fa(v); q('.o').textContent = fa(old); q('.b2').textContent = fa(old); q('.n').textContent = fa(v);
    d.classList.remove('flip'); void d.offsetWidth; d.classList.add('flip');
    clearTimeout(d._t); d._t = setTimeout(function () { q('.b2').textContent = fa(v); q('.o').textContent = fa(v); d.classList.remove('flip'); }, 680);
  }
  function cd(host, o) {
    css(); o = o || {};
    var units = o.units === 3 ? 3 : 4, wrap = document.createElement('div'); wrap.className = 'g3-cd' + (units === 3 ? ' g3-n3' : '');
    var scene = document.createElement('div'); scene.className = 'g3-scene'; wrap.appendChild(scene);
    var labs = o.labels || ['روز', 'ساعت', 'دقیقه', 'ثانیه'], list = [];
    for (var i = 0; i < units; i++) {
      var u = document.createElement('div'); u.className = 'g3-unit';
      var p = document.createElement('div'); p.className = 'g3-pair'; var a = mkDigit(), b = mkDigit(); p.appendChild(a); p.appendChild(b);
      var lb = document.createElement('label'); lb.textContent = labs[i]; u.appendChild(p); u.appendChild(lb); scene.appendChild(u); list.push([a, b]);
    }
    host.appendChild(wrap);
    function on(e) { var r = wrap.getBoundingClientRect(), mx = ((e.clientX - r.left) / r.width - .5) * 2, my = ((e.clientY - r.top) / r.height - .5) * 2; scene.style.setProperty('--rx', Math.max(-1, Math.min(1, mx)) * 16); scene.style.setProperty('--ry', Math.max(-1, Math.min(1, my)) * 10); scene.style.setProperty('--gl', (Math.max(-1, Math.min(1, mx)) + 1) / 2); }
    function off() { scene.style.setProperty('--rx', 0); scene.style.setProperty('--ry', 0); }
    wrap.addEventListener('pointermove', on); wrap.addEventListener('pointerleave', off);
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    return {
      set: function (left, anim) {
        var s = Math.max(0, Math.floor(left / 1000)), v = [Math.floor(s / 86400), Math.floor(s % 86400 / 3600), Math.floor(s % 3600 / 60), s % 60];
        for (var i = 0; i < units; i++) { var t = p2(v[i]); setDigit(list[i][0], t[0], anim); setDigit(list[i][1], t[1], anim); }
      },
      theme: function (n) { theme(wrap, n); },
      destroy: function () { wrap.remove(); }
    };
  }

  /* ===================== ماشین گوی شیشه‌ای ===================== */
  var PAL = [['#6fa8ff', '#1243b0'], ['#4fe0b8', '#0b6a52'], ['#ffc857', '#b36f00'], ['#ff7a7f', '#9b1c20'], ['#b79bff', '#5530b8'], ['#ff8fc0', '#a82d63'], ['#5fe3f5', '#0a7a8e'], ['#9be46a', '#3f7d12']];
  var spr = null;
  function sprites() {
    if (spr) return spr;
    spr = PAL.map(function (c) {
      var s = document.createElement('canvas'); s.width = s.height = 192; var x = s.getContext('2d'), g = x.createRadialGradient(70, 62, 8, 96, 96, 96);
      g.addColorStop(0, '#fff'); g.addColorStop(.28, c[0]); g.addColorStop(1, c[1]); x.fillStyle = g; x.beginPath(); x.arc(96, 96, 95, 0, 6.2832); x.fill();
      var h = x.createRadialGradient(64, 54, 2, 64, 54, 46); h.addColorStop(0, 'rgba(255,255,255,.85)'); h.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = h; x.beginPath(); x.arc(64, 54, 46, 0, 6.2832); x.fill();
      var e = x.createRadialGradient(96, 96, 60, 96, 96, 96); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,10,50,.45)'); x.fillStyle = e; x.beginPath(); x.arc(96, 96, 95, 0, 6.2832); x.fill();
      return s;
    });
    return spr;
  }

  function draw(o) {
    css(); o = o || {};
    var forced = !!o.forced, rs = Math.random, SP = ({ fast: .7, slow: 1.4 })[o.speed] || 1;
    var names = (o.names || []).map(function (x) { return String(x || '').trim(); }).filter(Boolean).slice(0, 400);
    var wins = (o.winners || []).slice(0, 10).map(function (w) { return { name: String(w.name || '').trim() || '—', phone: w.phone || '' }; });
    if (!wins.length) { wins = [{ name: 'برنده‌ای ثبت نشده', phone: '' }]; }
    var people = names.slice(), winIdx = [], used = {};
    wins.forEach(function (w) {
      var k = -1; for (var i = 0; i < people.length; i++) { if (!used[i] && people[i] === w.name) { k = i; break; } }
      if (k < 0) { people.push(w.name); k = people.length - 1; }
      used[k] = 1; winIdx.push(k);
    });
    while (people.length < 12) { people.push('—'); }
    var N = people.length, total = +o.total > 0 ? +o.total : N, W = wins.length;
    // شمارهٔ توپ‌ها: تصادفی و یکتا بین ۱ تا تعداد شرکت‌کننده‌ها (برای همهٔ بیننده‌ها و هر بار پخش یکسانه، چون از اسم برنده‌ها ساخته می‌شه)
    var NUM = (function () {
      var M = Math.max(total, N), a = [], h = 2166136261, str = wins.map(function (w) { return w.name; }).join('|') + '#' + M;
      for (var c = 0; c < str.length; c++) { h ^= str.charCodeAt(c); h = Math.imul(h, 16777619); }
      function rnd() { h |= 0; h = h + 0x6D2B79F5 | 0; var t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
      for (var q = 1; q <= M; q++) a.push(q);
      for (var q2 = M - 1; q2 > 0; q2--) { var r = Math.floor(rnd() * (q2 + 1)), tmp = a[q2]; a[q2] = a[r]; a[r] = tmp; }
      return a;
    })();
    var root = document.createElement('div'); root.className = 'g3-ov'; theme(root, o.accent);
    root.innerHTML = '<canvas class="g3-cv"></canvas><div class="g3-big"></div><div class="g3-top"><small></small><b></b></div><div class="g3-win"><small></small><b></b></div><div class="g3-rack"></div><div class="g3-res"></div>' +
      (forced ? '' : '<button class="g3-x" type="button" aria-label="بستن">✕</button>') + (o.allowSkip ? '<button class="g3-skip" type="button">رد کردن و دیدن نتیجه</button>' : '');
    document.body.appendChild(root);
    var cv = root.querySelector('canvas'), cx = cv.getContext('2d'), $ = function (s) { return root.querySelector(s); };
    $('.g3-top small').textContent = o.title || 'قرعه‌کشی';
    var dead = false, timers = [], raf = 0, VW = 0, VH = 0, DPR = 1, F = 800, CXs = 0, CYs = 0, slow = false;
    var R = 1, BR = Math.min(.17, Math.pow(.26 / N, 1 / 3)), G = 7.5, balls = [], agit = 1.1, swirl = 1, EXIT = { x: 0, y: -R + BR * .25, z: 0 };
    var cam = { yaw: .9, pitch: .95, D: 13, tx: 0, ty: -.3, tz: 0 }, camT = { yaw: 0, pitch: .16, D: 4.7, tx: 0, ty: -.12, tz: 0 }, shotName = 'over', T0 = performance.now(), camRight = { x: 1, y: 0, z: 0 }, camUp = { x: 0, y: 1, z: 0 }, camFwd = { x: 0, y: 0, z: -1 }, camPos = { x: 0, y: 0, z: 5 };
    var parts = [], rackN = 0, onOut = null, grid = new Map(), SPR = sprites();
    function sleep(ms) { return new Promise(function (r) { timers.push(setTimeout(r, ms * SP)); }); }
    function nb(i) { var a = rs() * 6.28, d = Math.pow(rs(), .5) * .7, b = { n: NUM[i], i: i, x: Math.cos(a) * d, y: -.2 + (rs() - .5) * .9, z: Math.sin(a) * d, vx: 0, vy: 0, vz: 0, px: rs() - .5, py: rs() - .5, pz: rs() - .5, c: i % PAL.length, st: 'in', sc: -(i / N) * 2.2, t: 0 }; var l = Math.hypot(b.px, b.py, b.pz) || 1; b.px /= l; b.py /= l; b.pz /= l; return b; }
    for (var bi = 0; bi < N; bi++) balls.push(nb(bi));
    function shot(n) { shotName = n; if (n === 'over') { camT.pitch = .16; camT.D = 4.7; camT.ty = -.12; } else if (n === 'exit') { camT.pitch = .08; camT.D = 3.9; camT.ty = -.62; } }
    function camUpdate(dt, t) {
      var k = 1 - Math.exp(-dt * 2.6); camT.yaw = shotName === 'over' ? Math.sin(t * .28) * .55 + Math.sin(t * .11) * .2 : Math.sin(t * .4) * .18;
      for (var q in camT) cam[q] += (camT[q] - cam[q]) * k;
      var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), sy = Math.sin(cam.yaw), cyw = Math.cos(cam.yaw);
      camPos = { x: cam.tx + cam.D * sy * cp, y: cam.ty + cam.D * sp, z: cam.tz + cam.D * cyw * cp };
      var fx = cam.tx - camPos.x, fy = cam.ty - camPos.y, fz = cam.tz - camPos.z, fl = Math.hypot(fx, fy, fz); camFwd = { x: fx / fl, y: fy / fl, z: fz / fl };
      var rx = -camFwd.z, rz = camFwd.x, rl = Math.hypot(rx, rz) || 1; camRight = { x: rx / rl, y: 0, z: rz / rl };
      camUp = { x: camRight.y * camFwd.z - camRight.z * camFwd.y, y: camRight.z * camFwd.x - camRight.x * camFwd.z, z: camRight.x * camFwd.y - camRight.y * camFwd.x };
    }
    function P(x, y, z) {
      var dx = x - camPos.x, dy = y - camPos.y, dz = z - camPos.z, zc = dx * camFwd.x + dy * camFwd.y + dz * camFwd.z; if (zc < .05) zc = .05;
      var xc = dx * camRight.x + dy * camRight.y + dz * camRight.z, yc = dx * camUp.x + dy * camUp.y + dz * camUp.z, s = F / zc; return { x: CXs + xc * s, y: CYs - yc * s, s: s, z: zc };
    }
    function size() { DPR = Math.min(2, window.devicePixelRatio || 1); if (slow) DPR = Math.min(DPR, 1.25); VW = root.clientWidth || innerWidth; VH = root.clientHeight || innerHeight; cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR); cx.setTransform(DPR, 0, 0, DPR, 0, 0); F = Math.min(VW * 1.95, VH * 1.6); CXs = VW / 2; CYs = VH * .47; }
    function stepPhys(dt) {
      var rr = BR, lim = R - rr, cell = rr * 2.2;
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i]; if (b.st === 'out') continue;
        if (b.st === 'ex') { b.vx += (EXIT.x - b.x) * 60 * dt; b.vy += (EXIT.y - b.y) * 60 * dt; b.vz += (EXIT.z - b.z) * 60 * dt; var dmp = Math.exp(-9 * dt); b.vx *= dmp; b.vy *= dmp; b.vz *= dmp; }
        else {
          b.vy -= G * dt; var hd = Math.hypot(b.x, b.z), jet = agit * (b.y < .15 ? 1 : .2);
          if (jet > 0) { var up = jet * (15 + rs() * 14) * (1 - Math.min(1, hd / (R * .95))) * (b.y < -.1 ? 1 : .35); b.vy += up * dt; var sw = swirl * agit * (3.2 + rs() * 2.2); b.vx += (-b.z / (hd + .25)) * sw * dt + (rs() - .5) * agit * 9 * dt; b.vz += (b.x / (hd + .25)) * sw * dt + (rs() - .5) * agit * 9 * dt; }
          var dmp2 = Math.exp(-.35 * dt); b.vx *= dmp2; b.vy *= dmp2; b.vz *= dmp2;
        }
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (b.st === 'in') { var d = Math.hypot(b.x, b.y, b.z); if (d > lim) { var nx = b.x / d, ny = b.y / d, nz = b.z / d; b.x = nx * lim; b.y = ny * lim; b.z = nz * lim; var vn = b.vx * nx + b.vy * ny + b.vz * nz; if (vn > 0) { b.vx -= 1.55 * vn * nx; b.vy -= 1.55 * vn * ny; b.vz -= 1.55 * vn * nz; b.vx *= .97; b.vz *= .97; } } }
        else if (b.st === 'ex') { var ex = b.x - EXIT.x, ey = b.y - EXIT.y, ez = b.z - EXIT.z; if (ex * ex + ey * ey + ez * ez < (rr * .5) * (rr * .5)) { b.st = 'out'; b.t = 0; b.fx = b.x; b.fy = b.y; b.fz = b.z; if (onOut) onOut(b); } }
        var wx = b.vz / rr * .5 + b.px * .4, wy = (b.vx - b.vz) * .2 / rr, wz = -b.vx / rr * .5; var qx = b.px + (wy * b.pz - wz * b.py) * dt, qy = b.py + (wz * b.px - wx * b.pz) * dt, qz = b.pz + (wx * b.py - wy * b.px) * dt; var ql = Math.hypot(qx, qy, qz) || 1; b.px = qx / ql; b.py = qy / ql; b.pz = qz / ql;
      }
      grid.clear();
      for (var i2 = 0; i2 < balls.length; i2++) { var a = balls[i2]; if (a.st !== 'in') continue; var key = ((a.x / cell) | 0) + ',' + ((a.y / cell) | 0) + ',' + ((a.z / cell) | 0); var l = grid.get(key); if (l) l.push(a); else grid.set(key, [a]); }
      var md = rr * 2;
      for (var i3 = 0; i3 < balls.length; i3++) {
        var a2 = balls[i3]; if (a2.st !== 'in') continue; var cx0 = Math.floor(a2.x / cell), cy0 = Math.floor(a2.y / cell), cz0 = Math.floor(a2.z / cell);
        for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) for (var oz = -1; oz <= 1; oz++) {
          var L = grid.get((cx0 + ox) + ',' + (cy0 + oy) + ',' + (cz0 + oz)); if (!L) continue;
          for (var m = 0; m < L.length; m++) { var c = L[m]; if (c.i <= a2.i) continue; var dx = c.x - a2.x, dy = c.y - a2.y, dz = c.z - a2.z, dd = dx * dx + dy * dy + dz * dz; if (dd < md * md && dd > 1e-8) { var dl = Math.sqrt(dd), nx2 = dx / dl, ny2 = dy / dl, nz2 = dz / dl, ov = (md - dl) * .5; a2.x -= nx2 * ov; a2.y -= ny2 * ov; a2.z -= nz2 * ov; c.x += nx2 * ov; c.y += ny2 * ov; c.z += nz2 * ov; var rv = (c.vx - a2.vx) * nx2 + (c.vy - a2.vy) * ny2 + (c.vz - a2.vz) * nz2; if (rv < 0) { var j = -.9 * rv; a2.vx -= j * nx2; a2.vy -= j * ny2; a2.vz -= j * nz2; c.vx += j * nx2; c.vy += j * ny2; c.vz += j * nz2; } } }
        }
      }
    }
    function sparks(x, y, n, pw) { for (var i = 0; i < n; i++) { var a = rs() * 6.28, v = (.3 + rs()) * pw; parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - pw * .3, l: 1, c: PAL[(rs() * PAL.length) | 0][0], r: 2 + rs() * 3, t: rs() > .5 }); } }
    var stars = []; for (var si = 0; si < 60; si++) stars.push({ x: rs(), y: rs(), s: .6 + rs() * 1.6, p: rs() * 6.28 });
    function ringPts(y, rad, n) { var o2 = []; for (var i = 0; i < n; i++) { var a = i / n * 6.2832; o2.push([Math.cos(a) * rad, y, Math.sin(a) * rad]); } return o2; }
    function hex(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
    function shade(c1, c2, t) { var a = hex(c1), b = hex(c2); return 'rgb(' + ((a[0] + (b[0] - a[0]) * t) | 0) + ',' + ((a[1] + (b[1] - a[1]) * t) | 0) + ',' + ((a[2] + (b[2] - a[2]) * t) | 0) + ')'; }
    function cone(y1, r1, y2, r2, top, bot, edge) {
      var n = 44, A = ringPts(y1, r1, n), B = ringPts(y2, r2, n);
      for (var i = 0; i < n; i++) {
        var j = (i + 1) % n, a = i / n * 6.2832, nx = Math.cos(a + 3.14159 / n), nz = Math.sin(a + 3.14159 / n), fac = nx * -camFwd.x + nz * -camFwd.z; if (fac < -.05) continue;
        var p1 = P(A[i][0], A[i][1], A[i][2]), p2 = P(A[j][0], A[j][1], A[j][2]), p3 = P(B[j][0], B[j][1], B[j][2]), p4 = P(B[i][0], B[i][1], B[i][2]);
        var lt = .35 + .65 * Math.max(0, nx * .5 + nz * .6 + .3); cx.fillStyle = shade(bot, top, lt); cx.beginPath(); cx.moveTo(p1.x, p1.y); cx.lineTo(p2.x, p2.y); cx.lineTo(p3.x, p3.y); cx.lineTo(p4.x, p4.y); cx.closePath(); cx.fill();
        if (edge) { cx.strokeStyle = edge; cx.lineWidth = .6; cx.stroke(); }
      }
    }
    function disc(y, rad, fill, stroke) { var pts = ringPts(y, rad, 48); cx.beginPath(); pts.forEach(function (p, i) { var q = P(p[0], p[1], p[2]); i ? cx.lineTo(q.x, q.y) : cx.moveTo(q.x, q.y); }); cx.closePath(); cx.fillStyle = fill; cx.fill(); if (stroke) { cx.strokeStyle = stroke; cx.lineWidth = 1.5; cx.stroke(); } }
    function drawBall(b, wx, wy, wz, mult, fog) {
      var q = P(wx, wy, wz), rad = BR * q.s * mult; if (rad < 1) return q;
      cx.drawImage(SPR[b.c], q.x - rad, q.y - rad, rad * 2, rad * 2);
      var fc = -(b.px * camFwd.x + b.py * camFwd.y + b.pz * camFwd.z);
      if (fc > .12) {
        var ox = (b.px * camRight.x + b.py * camRight.y + b.pz * camRight.z) * rad, oy = -(b.px * camUp.x + b.py * camUp.y + b.pz * camUp.z) * rad, pr = rad * (.18 + .3 * fc), ang = Math.atan2(oy, ox);
        cx.save(); cx.translate(q.x + ox * .62, q.y + oy * .62); cx.rotate(ang); cx.scale(Math.max(.28, fc), 1); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(0, 0, pr * 1.45, 0, 6.2832); cx.fill(); cx.restore();
        if (rad > 7 && fc > .4) { cx.fillStyle = '#0b1f5c'; var t = fa(b.n); cx.font = '900 ' + (pr * (t.length > 2 ? 1.05 : 1.4)) + 'px Vazirmatn,system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.save(); cx.globalAlpha = Math.min(1, (fc - .4) * 3); cx.fillText(t, q.x + ox * .62, q.y + oy * .62 + rad * .03); cx.restore(); }
      }
      if (fog > 0) { cx.fillStyle = 'rgba(4,14,56,' + fog + ')'; cx.beginPath(); cx.arc(q.x, q.y, rad, 0, 6.2832); cx.fill(); }
      return q;
    }
    function paint(t, dt) {
      cx.clearRect(0, 0, VW, VH);
      stars.forEach(function (s) { cx.globalAlpha = .2 + .3 * Math.sin(t * 1.6 + s.p); cx.fillStyle = '#cfe8ff'; cx.beginPath(); cx.arc(s.x * VW, s.y * VH, s.s, 0, 6.2832); cx.fill(); }); cx.globalAlpha = 1;
      var fl = P(0, -1.52, 0), fr = F * 1.9 / fl.z, fg = cx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, fr); fg.addColorStop(0, 'rgba(60,150,255,.5)'); fg.addColorStop(.5, 'rgba(40,100,230,.16)'); fg.addColorStop(1, 'rgba(40,100,230,0)');
      cx.save(); cx.translate(fl.x, fl.y); cx.scale(1, .22 + Math.abs(Math.sin(cam.pitch)) * .5); cx.translate(-fl.x, -fl.y); cx.fillStyle = fg; cx.beginPath(); cx.arc(fl.x, fl.y, fr, 0, 6.2832); cx.fill(); cx.restore();
      cone(-1.04, .5, -1.5, .78, '#2a63d8', '#0a2468', 'rgba(140,200,255,.25)'); disc(-1.5, .78, '#071b55', 'rgba(140,200,255,.5)'); disc(-1.04, .5, '#123d9c', 'rgba(170,220,255,.6)');
      cone(-.96, .15, -1.3, .15, '#7ec3ff', '#1a4fc2', 'rgba(190,230,255,.5)'); disc(-1.32, .3, 'rgba(10,40,130,.9)', 'rgba(160,215,255,.7)');
      var c0 = P(0, 0, 0), sr = F * R / Math.sqrt(Math.max(.01, c0.z * c0.z - R * R));
      var bg = cx.createRadialGradient(c0.x, c0.y, sr * .1, c0.x, c0.y, sr); bg.addColorStop(0, 'rgba(110,180,255,.12)'); bg.addColorStop(1, 'rgba(30,80,200,.3)'); cx.fillStyle = bg; cx.beginPath(); cx.arc(c0.x, c0.y, sr, 0, 6.2832); cx.fill();
      var vis = []; for (var i = 0; i < balls.length; i++) { var b = balls[i]; if (b.st === 'out') continue; var z = (b.x - camPos.x) * camFwd.x + (b.y - camPos.y) * camFwd.y + (b.z - camPos.z) * camFwd.z; vis.push([z, b]); }
      vis.sort(function (a, b) { return b[0] - a[0]; });
      for (var j = 0; j < vis.length; j++) { var bb = vis[j][1]; if (bb.sc < 0) { bb.sc = Math.min(1, bb.sc + dt * 2.2); if (bb.sc < 0) continue; } var fog = Math.max(0, Math.min(.5, (vis[j][0] - c0.z) * .22)), m = 1; if (bb.sc < 1) { bb.sc = Math.min(1, bb.sc + dt * 2.2); m = .3 + .7 * (1 - Math.pow(1 - bb.sc, 3)); } drawBall(bb, bb.x, bb.y, bb.z, m, fog); }
      var later = [];
      balls.forEach(function (b) {
        if (b.st !== 'out') return; var x, y, z, mult = 1;
        if (b.t < .7) { var u = b.t / .7; x = b.fx; z = b.fz; y = b.fy + (-1.3 - b.fy) * (u * u); b.q = drawBall(b, x, y, z, 1, 0); }
        else {
          var u2 = Math.min(1, (b.t - .7) / 1.25), e = 1 - Math.pow(1 - u2, 3), dd = 2.0 + (1 - e) * 1.5, tx = camPos.x + camFwd.x * dd + camUp.x * .05, ty = camPos.y + camFwd.y * dd + camUp.y * .05, tz = camPos.z + camFwd.z * dd + camUp.z * .05;
          x = b.fx + (tx - b.fx) * e; y = -1.3 + (ty + 1.3) * e; z = b.fz + (tz - b.fz) * e; mult = 1 + e * 1.9;
          if (!b.pop && u2 > .05) { b.pop = 1; showWin(b); }
          var kk = Math.min(1, .04 + e * .18); b.px += (-camFwd.x - b.px) * kk; b.py += (-camFwd.y - b.py) * kk; b.pz += (-camFwd.z - b.pz) * kk; var bl = Math.hypot(b.px, b.py, b.pz) || 1; b.px /= bl; b.py /= bl; b.pz /= bl;
          later.push([b, x, y, z, mult, Math.min(1, u2 * 1.6)]);
        }
      });
      var fg2 = cx.createRadialGradient(c0.x, c0.y, sr * .72, c0.x, c0.y, sr); fg2.addColorStop(0, 'rgba(120,200,255,0)'); fg2.addColorStop(.85, 'rgba(120,200,255,.12)'); fg2.addColorStop(1, 'rgba(170,225,255,.5)'); cx.fillStyle = fg2; cx.beginPath(); cx.arc(c0.x, c0.y, sr, 0, 6.2832); cx.fill();
      cx.strokeStyle = 'rgba(180,225,255,.75)'; cx.lineWidth = 2.5; cx.beginPath(); cx.arc(c0.x, c0.y, sr, 0, 6.2832); cx.stroke();
      cx.lineCap = 'round'; cx.strokeStyle = 'rgba(255,255,255,.55)'; cx.lineWidth = Math.max(3, sr * .035); cx.beginPath(); cx.arc(c0.x, c0.y, sr * .9, 3.55, 4.35); cx.stroke();
      cx.strokeStyle = 'rgba(255,255,255,.22)'; cx.lineWidth = Math.max(2, sr * .02); cx.beginPath(); cx.arc(c0.x, c0.y, sr * .9, .35, .75); cx.stroke();
      var sg = cx.createRadialGradient(c0.x - sr * .38, c0.y - sr * .45, 0, c0.x - sr * .38, c0.y - sr * .45, sr * .32); sg.addColorStop(0, 'rgba(255,255,255,.5)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = sg; cx.beginPath(); cx.arc(c0.x - sr * .38, c0.y - sr * .45, sr * .32, 0, 6.2832); cx.fill();
      cone(-.9, .34, -1.0, .5, '#9fd4ff', '#2a63d8', 'rgba(220,240,255,.6)');
      later.forEach(function (L) { cx.fillStyle = 'rgba(3,12,44,' + (.62 * L[5]) + ')'; cx.fillRect(0, 0, VW, VH); cx.save(); cx.shadowColor = PAL[L[0].c][0]; cx.shadowBlur = 40 * L[5]; L[0].q = drawBall(L[0], L[1], L[2], L[3], L[4], 0); cx.restore(); });
      for (var k = parts.length - 1; k >= 0; k--) { var p = parts[k]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 380 * dt; p.l -= dt * (p.t ? .45 : .8); if (p.l <= 0 || p.y > VH + 20) { parts.splice(k, 1); continue; } cx.globalAlpha = Math.max(0, p.l); cx.fillStyle = p.c; if (p.t) { cx.save(); cx.translate(p.x, p.y); cx.rotate(p.l * 9); cx.fillRect(-4, -2.5, 8, 5); cx.restore(); } else { cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 6.2832); cx.fill(); } } cx.globalAlpha = 1;
    }
    function showWin(b) { $('.g3-win small').textContent = 'برندهٔ شمارهٔ ' + fa(rackN + 1) + ' · توپ ' + fa(b.n); $('.g3-win b').textContent = people[b.i]; $('.g3-win').classList.add('on'); sparks(VW / 2, VH * .42, 60, 420); sparks(VW / 2, VH * .42, 34, 240); }
    function addRack(b) {
      var rk = $('.g3-rack'), d = document.createElement('div'); d.innerHTML = '<i style="--c:' + PAL[b.c][0] + '">' + fa(b.n) + '</i><span>' + esc(people[b.i]) + '</span>'; rackN++;
      var cn = rk.querySelector('.g3-cnt'); if (!cn) { cn = document.createElement('div'); cn.className = 'g3-cnt'; rk.insertBefore(cn, rk.firstChild); }
      cn.textContent = fa(rackN) + ' از ' + fa(W); rk.appendChild(d);
      var ch = rk.querySelectorAll('div:not(.g3-cnt)'); while (ch.length > 3) { ch[0].remove(); ch = rk.querySelectorAll('div:not(.g3-cnt)'); }
    }
    function showResults() {
      var h = '<h2>برندگان قرعه‌کشی</h2><p>' + esc(o.title || '') + '</p>' + (total > 1 ? '<p>از ' + fa(total) + ' شرکت‌کننده</p>' : '');
      winIdx.forEach(function (i, k) { h += '<div class="g3-li" style="--i:' + k + ';--c:' + PAL[i % PAL.length][0] + '"><span class="n">' + fa(NUM[i]) + '</span><div><b>' + esc(wins[k].name) + '</b>' + (wins[k].phone ? '<small>' + esc(wins[k].phone) + '</small>' : '') + '</div><span class="r">برندهٔ ' + fa(k + 1) + '</span></div>'; });
      h += '<button class="g3-btn" type="button" data-c>بستن</button>'; var rr = $('.g3-res'); rr.innerHTML = h; rr.classList.add('on'); rr.querySelector('[data-c]').onclick = close;
      var sk = $('.g3-skip'); if (sk) sk.hidden = true;
      if (o.onDone) try { o.onDone(); } catch (e) { /* ignore */ }
      for (var q = 0; q < 5; q++) timers.push(setTimeout(function () { sparks(rs() * VW, VH * .2, 40, 400); }, q * 350));
    }
    var running = true;
    async function run() {
      try {
        $('.g3-top').classList.add('on'); shot('over'); agit = .7; $('.g3-top b').textContent = 'ماشین قرعه‌کشی داره روشن می‌شه'; await sleep(2300); if (dead) return;
        var big = $('.g3-big'), seq = ['۳', '۲', '۱'];
        for (var q0 = 0; q0 < seq.length; q0++) { big.textContent = seq[q0]; big.classList.remove('pop'); void big.offsetWidth; big.classList.add('pop'); agit = 1 + q0 * .35; await sleep(900); if (dead) return; }
        big.textContent = 'شروع!'; big.style.fontSize = 'clamp(56px,20vw,100px)'; big.classList.remove('pop'); void big.offsetWidth; big.classList.add('pop'); agit = 2; $('.g3-top b').textContent = 'قرعه‌کشی شروع شد'; await sleep(900); if (dead) return;
        for (var j = 0; j < W; j++) {
          $('.g3-top b').textContent = 'قرعهٔ ' + fa(j + 1) + ' از ' + fa(W);
          shot('over'); agit = 2; await sleep(2900); if (dead) return;
          shot('exit'); agit = 1.3; await sleep(1000); if (dead) return;
          var ball = balls.filter(function (b) { return b.i === winIdx[j] && b.st === 'in'; })[0]; if (!ball) continue;
          var got = new Promise(function (res) { onOut = function (b) { onOut = null; res(b); }; });
          agit = .6; ball.st = 'ex'; var wb = await got; if (dead) return;
          await sleep(2600); if (dead) return;
          $('.g3-win').classList.remove('on'); await sleep(450); if (dead) return;
          addRack(wb); balls = balls.filter(function (x) { return x !== wb; }); shot('over'); agit = 1.2; await sleep(900); if (dead) return;
        }
        $('.g3-top b').textContent = 'قرعه‌کشی تمام شد'; agit = .8; sparks(VW / 2, VH * .35, 90, 520); await sleep(1600); if (dead) return;
        showResults();
      } catch (e) { /* بسته شد */ }
      running = false;
    }
    var last = 0, fpsAcc = 0, fpsN = 0, frames = 0;
    function loop(ts) {
      if (dead) return; raf = requestAnimationFrame(loop);
      var dt = Math.min(.033, (ts - (last || ts)) / 1000); last = ts;
      fpsAcc += dt; fpsN++; frames++; if (frames === 90 && fpsAcc / fpsN > .027 && !slow) { slow = true; size(); }
      var h = dt / 2; stepPhys(h); stepPhys(h);
      balls.forEach(function (b) { if (b.st === 'out') b.t += dt; });
      camUpdate(dt, (ts - T0) / 1000); paint((ts - T0) / 1000, dt);
    }
    function close() { if (dead) return; dead = true; cancelAnimationFrame(raf); timers.forEach(clearTimeout); window.removeEventListener('resize', size); document.removeEventListener('keydown', onKey); root.remove(); if (o.onClose) try { o.onClose(); } catch (e) { /* ignore */ } }
    function onKey(e) { if (e.key === 'Escape' && !forced) close(); }
    window.addEventListener('resize', size); document.addEventListener('keydown', onKey);
    var bx = $('.g3-x'); if (bx) bx.onclick = close;
    var bs = $('.g3-skip'); if (bs) bs.onclick = function () { if (dead || $('.g3-res').classList.contains('on')) return; dead = true; timers.forEach(clearTimeout); dead = false; showResults(); /* موتور می‌ایستد؛ فقط نتیجه */ running = false; balls = []; };
    size(); camUpdate(.5, 0); raf = requestAnimationFrame(loop);
    timers.push(setTimeout(run, 900));
    return { close: close };
  }

  window.GV3D = { cd: cd, draw: draw, version: 1, accents: Object.keys(ACC) };
})();
