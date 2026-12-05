/* موتور زبان انگلیسی: فقط وقتی زبان انگلیسیه کار می‌کنه؛ فارسی دست‌نخورده می‌مونه. */
(function () {
  var D = window.SFX_EN; if (!D || !D.d) return;
  var de = document.documentElement;
  var A = '\u0621-\u063F\u0640-\u065F\u0670-\u06D3\u06D5-\u06EF\u06FA-\u06FF\u200c';
  var RUN = new RegExp('[' + A + '][' + A + ' ,.\u060C\u061B:\u061F!\u00AB\u00BB()\\-\u2013\u2014/%+\u00B7\u066A\u066C]*', 'g');
  var TAIL = /[ ,.\u060C\u061B:\u061F!\u00AB\u00BB()\-\u2013\u2014\/%+\u00B7\u066A\u066C]+$/;
  var HAS = /[\u0600-\u06FF]/;
  function norm(s) { return s.replace(/[\u200c\u200d\u200e\u200f\u064B-\u065F]/g, '').replace(/\u064A/g, '\u06CC').replace(/\u0643/g, '\u06A9').replace(/\s+/g, ' ').trim(); }
  var MAP = Object.create(null), k;
  for (k in D.d) MAP[norm(k)] = D.d[k];
  var PLU = { Win: 'wins', Loss: 'losses', Strategy: 'strategies', Day: 'days', Trade: 'trades', Week: 'weeks', Month: 'months', Year: 'years', Hour: 'hours', Minute: 'minutes', Second: 'seconds', Account: 'accounts', Setup: 'setups', Lesson: 'lessons', Word: 'words', Question: 'questions', Message: 'messages', Order: 'orders', Position: 'positions', Session: 'sessions', Point: 'points', Pip: 'pips', Item: 'items', Row: 'rows', Note: 'notes', File: 'files', Photo: 'photos', Image: 'images', Rule: 'rules', Step: 'steps', User: 'users', Candle: 'candles', Task: 'tasks', Result: 'results' };
  var MISS = window.__sfxMiss = Object.create(null);
  var DIG = { '\u06F0': 0, '\u06F1': 1, '\u06F2': 2, '\u06F3': 3, '\u06F4': 4, '\u06F5': 5, '\u06F6': 6, '\u06F7': 7, '\u06F8': 8, '\u06F9': 9, '\u0660': 0, '\u0661': 1, '\u0662': 2, '\u0663': 3, '\u0664': 4, '\u0665': 5, '\u0666': 6, '\u0667': 7, '\u0668': 8, '\u0669': 9 };
  var SWAP = { '\u25C0': '\u25B6', '\u25B6': '\u25C0', '\u2190': '\u2192', '\u2192': '\u2190', '\u2039': '\u203A', '\u203A': '\u2039', '\u276E': '\u276F', '\u276F': '\u276E', '\u25C2': '\u25B8', '\u25B8': '\u25C2', '\u25C4': '\u25BA', '\u25BA': '\u25C4' };
  function lookup(core) {
    var n = norm(core); if (!n) return null;
    var v = MAP[n]; if (v != null) return v;
    // اگه همه‌اش پیدا نشد، به جمله‌ها و بخش‌های جدا شده با نقطه‌گذاری می‌شکنیم
    if (/[.:\u060C\u061B\u061F!\-\u2013\u2014\/()]/.test(core)) {
      var parts = core.split(/([.:\u060C\u061B\u061F!\-\u2013\u2014\/()]+)/), any = false;
      for (var i = 0; i < parts.length; i += 2) { var p = parts[i], pn = norm(p); if (!pn) continue; var pv = MAP[pn]; if (pv != null) { parts[i] = p.replace(p.trim(), pv); any = true; } }
      if (any) return parts.join('');
    }
    // آخرین راه: تطبیق حریصانهٔ بلندترین عبارت‌ها از روی کلمه‌ها
    var ws = n.split(' ');
    if (ws.length > 1) {
      var res = [], hit = 0, i2 = 0;
      while (i2 < ws.length) {
        var found = false;
        for (var j2 = Math.min(ws.length, i2 + 8); j2 > i2; j2--) { var ph = ws.slice(i2, j2).join(' '); var pv2 = MAP[ph]; if (pv2 != null) { res.push(pv2); i2 = j2; found = true; hit++; break; } }
        if (!found) { res.push(ws[i2]); i2++; }
      }
      if (hit) return res.join(' ');
    }
    return null;
  }
  function tr(s) {
    if (!s) return s;
    var o = s;
    if (HAS.test(o)) {
      o = o.replace(RUN, function (m) {
        var t = TAIL.exec(m), tail = t ? t[0] : '', core = tail ? m.slice(0, m.length - tail.length) : m;
        var v = lookup(core);
        if (v == null) { if (core.length > 1) MISS[norm(core)] = 1; return m; }
        return v + tail;
      });
      o = o.replace(/[\u06F0-\u06F9\u0660-\u0669]/g, function (c) { return DIG[c]; })
        .replace(/\u066B/g, '.').replace(/\u066C/g, ',').replace(/\u066A/g, '%').replace(/\u060C/g, ',').replace(/\u061B/g, ';').replace(/\u061F/g, '?')
        .replace(/\u00AB/g, '\u201C').replace(/\u00BB/g, '\u201D');
      o = o.replace(/(^|[^\w.])(\d[\d,]*(?:\.\d+)?)(\s)(Win|Loss|Day|Trade|Week|Month|Year|Hour|Minute|Second|Account|Strategy|Setup|Lesson|Word|Question|Message|Order|Position|Session|Point|Pip|Item|Row|Note|File|Photo|Image|Rule|Step|User|Candle|Task|Result)(?![A-Za-z])/g, function (m, pre, num, sp, w) { var n = parseFloat(num.replace(/,/g, '')); var lw = w.toLowerCase(); return pre + num + sp + (n === 1 ? lw : (PLU[w] || lw + 's')); });
    }
    if (o.length < 400 && /[\u25C0\u25B6\u2190\u2192\u2039\u203A\u276E\u276F\u25C2\u25B8\u25C4\u25BA]/.test(o)) o = o.replace(/[\u25C0\u25B6\u2190\u2192\u2039\u203A\u276E\u276F\u25C2\u25B8\u25C4\u25BA]/g, function (c) { return SWAP[c]; });
    return o;
  }
  window.SFXTr = tr;
  // ---------- متن‌ها و ویژگی‌ها ----------
  var ATTR = ['placeholder', 'title', 'aria-label', 'alt', 'data-tip', 'data-title', 'data-label', 'label'];
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, NOSCRIPT: 1 };
  function skipEl(e) { return e && (SKIP[e.nodeName] || (e.closest && e.closest('[data-sfx-skip],[contenteditable="true"]'))); }
  function txt(n) {
    var p = n.parentNode; if (p && (SKIP[p.nodeName] || (p.closest && p.closest('[data-sfx-skip],[contenteditable="true"]')))) return;
    var v = n.nodeValue, t = tr(v); if (t !== v) { if (HAS.test(v) && !/[A-Za-z0-9]/.test(v) && /^\s*[a-z]/.test(t)) t = t.replace(/[a-z]/, function (c) { return c.toUpperCase(); }); n.nodeValue = t; }
  }
  function attrs(e) {
    if (!e.getAttribute) return;
    for (var i = 0; i < ATTR.length; i++) { var a = ATTR[i], v = e.getAttribute(a); if (v && (HAS.test(v))) { var t = tr(v); if (t !== v) e.setAttribute(a, t); } }
    if (e.nodeName === 'INPUT' && /^(button|submit|reset)$/.test(e.type)) { var vv = e.value; if (vv && HAS.test(vv)) { var tt = tr(vv); if (tt !== vv) e.value = tt; } }
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { txt(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 11 && root.nodeType !== 9) return;
    if (root.nodeType === 1) { if (skipEl(root)) return; attrs(root); if (root.shadowRoot) watch(root.shadowRoot); }
    var tw = document.createTreeWalker(root, 1 | 4, { acceptNode: function (n) { if (n.nodeType === 1 && (SKIP[n.nodeName] || (n.hasAttribute && n.hasAttribute('data-sfx-skip')) || n.getAttribute('contenteditable') === 'true')) return 2; return 1; } }), n;
    while ((n = tw.nextNode())) {
      if (n.nodeType === 3) txt(n); else { attrs(n); if (n.shadowRoot) watch(n.shadowRoot); }
    }
  }
  // ---------- آینه کردن CSS برای چپ‌به‌راست ----------
  var doneSheets = typeof WeakSet === 'function' ? new WeakSet() : null;
  function splitTop(v, sep) { var out = [], d = 0, cur = '', q = '', i, c; for (i = 0; i < v.length; i++) { c = v[i]; if (q) { cur += c; if (c === q) q = ''; continue; } if (c === '"' || c === "'") { q = c; cur += c; continue; } if (c === '(') d++; if (c === ')') d--; if (c === sep && d === 0) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out; }
  function words(v) { var out = [], d = 0, cur = '', i, c; v = v.trim(); for (i = 0; i < v.length; i++) { c = v[i]; if (c === '(') d++; if (c === ')') d--; if (/\s/.test(c) && d === 0) { if (cur) out.push(cur); cur = ''; } else cur += c; } if (cur) out.push(cur); return out; }
  function parseDecls(t) { var out = [], parts = splitTop(t, ';'); for (var i = 0; i < parts.length; i++) { var p = parts[i].trim(); if (!p) continue; var ix = p.indexOf(':'); if (ix < 0) continue; var n = p.slice(0, ix).trim(), v = p.slice(ix + 1).trim(), imp = false; if (/!\s*important$/i.test(v)) { imp = true; v = v.replace(/\s*!\s*important$/i, ''); } out.push([n, v, imp]); } return out; }
  function negNum(w) { var m = /^(-?)(\d*\.?\d+)(px|%|em|rem|vw|vh|ch|vmin|vmax)$/.exec(w); if (!m) return w; if (+m[2] === 0) return w; return (m[1] ? '' : '-') + m[2] + m[3]; }
  function flipX(v) {
    return v.replace(/translate(3d|X)?\(([^)]*)\)/g, function (all, kind, args) { var a = args.split(','); a[0] = negNum(a[0].trim()); return 'translate' + (kind || '') + '(' + a.join(',') + ')'; })
      .replace(/skewX\((-?[\d.]+)(deg|rad|turn)\)/g, function (m, n, u) { return 'skewX(' + (-n) + u + ')'; })
      .replace(/matrix\(([^)]*)\)/g, function (m, args) { var a = args.split(',').map(function (x) { return +x; }); if (a.length !== 6) return m; return 'matrix(' + [a[0], -a[1], -a[2], a[3], -a[4], a[5]].join(',') + ')'; });
  }
  function gradFlip(v) {
    return v.replace(/(linear-gradient\(\s*)(?:(to\s+[a-z\s]+?)(\s*,)|(-?[\d.]+)deg(\s*,))/g, function (m, pre, to, c1, deg, c2) {
      if (to) return pre + to.replace(/left|right/g, function (x) { return x === 'left' ? 'right' : 'left'; }) + c1;
      return pre + (((360 - (+deg)) % 360 + 360) % 360) + 'deg' + c2;
    });
  }
  function posFlip(w) { if (w === 'left') return 'right'; if (w === 'right') return 'left'; var m = /^(-?[\d.]+)%$/.exec(w); if (m) return (100 - m[1]) + '%'; return w; }
  function swap4(vals) { return vals.length === 4 ? [vals[0], vals[3], vals[2], vals[1]] : vals; }
  var SIDE = { 'left': 'right', 'right': 'left' };
  var ltrRule = false, curSel = '';
  function mirrorDecl(n, v) {
    var ln = n.toLowerCase(), vs, i;
    if (ln === 'left' || ln === 'right') return [[SIDE[ln], v]];
    var m = /^(margin|padding|scroll-margin|scroll-padding)-(left|right)$/.exec(ln); if (m) return [[m[1] + '-' + SIDE[m[2]], v]];
    m = /^border-(left|right)(-(?:width|style|color))?$/.exec(ln); if (m) return [['border-' + SIDE[m[1]] + (m[2] || ''), v]];
    m = /^border-(top|bottom)-(left|right)-radius$/.exec(ln); if (m) return [['border-' + m[1] + '-' + SIDE[m[2]] + '-radius', v]];
    if (ln === 'margin' || ln === 'padding' || ln === 'inset' || ln === 'border-width' || ln === 'border-style' || ln === 'border-color' || ln === 'scroll-margin' || ln === 'scroll-padding') { vs = words(v); if (vs.length === 4) return [[n, swap4(vs).join(' ')]]; return null; }
    if (ln === 'border-radius') {
      var halves = v.split('/'), outH = [];
      for (i = 0; i < halves.length; i++) { vs = words(halves[i]); if (vs.length === 1) outH.push(vs[0]); else if (vs.length === 2) outH.push(vs[1] + ' ' + vs[0]); else if (vs.length === 3) outH.push(vs[1] + ' ' + vs[0] + ' ' + vs[1] + ' ' + vs[2]); else if (vs.length === 4) outH.push(vs[1] + ' ' + vs[0] + ' ' + vs[3] + ' ' + vs[2]); else outH.push(halves[i]); }
      return [[n, outH.join(' / ')]];
    }
    if ((ln === 'text-align') && /(^|[\s,>+~(])(input|textarea|select)\b|placeholder/i.test(curSel)) { var tv = v.trim().toLowerCase(); if (tv === 'right' || tv === 'left') return [[n, 'left']]; return null; } // فیلدها در انگلیسی همیشه از چپ
    if ((ltrRule || /\[dir=["']?ltr/i.test(curSel)) && (ln === 'text-align' || ln === 'text-align-last')) return null; // محتوای ذاتا چپ‌به‌راست (عددها، لاتین) آینه نمی‌شه
    if (ln === 'text-align' || ln === 'text-align-last' || ln === 'float' || ln === 'clear') { var t = v.trim().toLowerCase(); if (t === 'left' || t === 'right') return [[n, SIDE[t]]]; return null; }
    if (ln === 'direction') { if (/^rtl$/i.test(v.trim())) return [[n, 'ltr']]; return null; }
    if (ln === 'transform' || ln === 'translate') { var nv = flipX(v); return nv !== v ? [[n, nv]] : null; }
    if (ln === 'transform-origin' || ln === 'perspective-origin') { vs = words(v); if (vs.length >= 1) { vs[0] = posFlip(vs[0]); return [[n, vs.join(' ')]]; } return null; }
    if (ln === 'background-position' || ln === 'mask-position' || ln === '-webkit-mask-position' || ln === 'object-position') { var segs = splitTop(v, ','); return [[n, segs.map(function (sg) { var w = words(sg); if (w.length) w[0] = posFlip(w[0]); return w.join(' '); }).join(', ')]]; }
    if (ln === 'background-position-x' || ln === 'mask-position-x') { return [[n, posFlip(v.trim())]]; }
    if (ln === 'box-shadow' || ln === 'text-shadow' || ln === 'filter' || ln === '-webkit-filter') {
      if (ln === 'filter' || ln === '-webkit-filter') { var f2 = v.replace(/drop-shadow\(\s*(-?[\d.]+(?:px|em|rem)?)/g, function (mm, x) { return 'drop-shadow(' + negNum(x); }); return f2 !== v ? [[n, f2]] : null; }
      return [[n, splitTop(v, ',').map(function (sh) { var w = words(sh), j; for (j = 0; j < w.length; j++) { if (/^-?[\d.]+(px|em|rem)?$/.test(w[j]) && w[j] !== 'inset') { w[j] = negNum(w[j]); break; } } return w.join(' '); }).join(', ')]];
    }
    if (/gradient\(/.test(v) && /^(background|background-image|mask|mask-image|-webkit-mask|-webkit-mask-image|border-image|border-image-source)$/.test(ln)) { var gv = gradFlip(v); return gv !== v ? [[n, gv]] : null; }
    if (ln === 'clip-path' && /polygon\(/.test(v)) { var cv = v.replace(/polygon\(([^)]*)\)/g, function (mm, args) { return 'polygon(' + splitTop(args, ',').map(function (pt) { var w = words(pt); if (w.length === 2) w[0] = posFlip(w[0]); return w.join(' '); }).join(', ') + ')'; }); return cv !== v ? [[n, cv]] : null; }
    return null;
  }
  function mirrorStyleRule(r) {
    var t = r.style && r.style.cssText; if (!t) return;
    var ds = parseDecls(t), out = [], ch = false, i, j, mm;
    curSel = r.selectorText || '';
    ltrRule = false; for (i = 0; i < ds.length; i++) if (/^direction$/i.test(ds[i][0]) && /^ltr$/i.test(ds[i][1].trim())) ltrRule = true;
    for (i = 0; i < ds.length; i++) {
      var d = ds[i]; mm = null; try { mm = mirrorDecl(d[0], d[1]); } catch (e) { mm = null; }
      if (mm) { ch = true; for (j = 0; j < mm.length; j++) out.push([mm[j][0], mm[j][1], d[2]]); } else out.push(d);
    }
    if (ch) { try { r.style.cssText = out.map(function (x) { return x[0] + ':' + x[1] + (x[2] ? '!important' : ''); }).join(';'); } catch (e) { } }
  }
  function mirrorRules(rules) {
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i], ty = r.type;
      if (ty === 1) { mirrorStyleRule(r); if (r.cssRules && r.cssRules.length) mirrorRules(r.cssRules); }
      else if (ty === 7 || r.keyText != null) { /* keyframes handled via cssRules */ if (r.cssRules) mirrorRules(r.cssRules); else if (r.style) mirrorStyleRule(r); }
      else if (r.cssRules) mirrorRules(r.cssRules);
    }
  }
  function mirrorSheet(sh) {
    if (!sh || (doneSheets && doneSheets.has(sh))) return;
    var rules; try { rules = sh.cssRules; } catch (e) { return; }
    if (doneSheets) doneSheets.add(sh);
    try { mirrorRules(rules); } catch (e) { }
  }
  function sheetsOf(root) {
    try { var l = root.styleSheets; for (var i = 0; i < l.length; i++) mirrorSheet(l[i]); } catch (e) { }
    try { var a = root.adoptedStyleSheets; if (a) for (var j = 0; j < a.length; j++) mirrorSheet(a[j]); } catch (e) { }
  }
  // ---------- تماشای تغییرها (سند و shadow) ----------
  var watched = typeof WeakSet === 'function' ? new WeakSet() : null;
  function onMut(list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'childList') {
        for (var j = 0; j < m.addedNodes.length; j++) {
          var n = m.addedNodes[j];
          if (n.nodeType === 1) {
            if (n.nodeName === 'STYLE') mirrorSheet(n.sheet);
            else if (n.querySelectorAll) { var ss = n.querySelectorAll('style'); for (var q = 0; q < ss.length; q++) mirrorSheet(ss[q].sheet); }
          }
          walk(n);
        }
        if (m.target && m.target.nodeName === 'STYLE') mirrorSheet(m.target.sheet);
      } else if (m.type === 'characterData') {
        var p = m.target.parentNode;
        if (p && p.nodeName === 'STYLE') mirrorSheet(p.sheet); else txt(m.target);
      } else if (m.type === 'attributes') { attrs(m.target); }
    }
  }
  function watch(root) {
    if (!root || (watched && watched.has(root))) return; if (watched) watched.add(root);
    sheetsOf(root); walk(root);
    new MutationObserver(onMut).observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
  }
  // shadow root تازه
  var origAS = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (o) { var r = origAS.call(this, o); try { watch(r); Promise.resolve().then(function () { sheetsOf(r); }); } catch (e) { } return r; };
  // پیام‌ها و کپی و اشتراک و بوم
  try { var oa = window.alert; window.alert = function (m) { return oa.call(window, tr(String(m == null ? '' : m))); }; } catch (e) { }
  try { var oc = window.confirm; window.confirm = function (m) { return oc.call(window, tr(String(m == null ? '' : m))); }; } catch (e) { }
  try { var op = window.prompt; window.prompt = function (m, d) { return op.call(window, tr(String(m == null ? '' : m)), d); }; } catch (e) { }
  try { if (navigator.share) { var os = navigator.share.bind(navigator); navigator.share = function (d) { if (d) { d = Object.assign({}, d); if (d.title) d.title = tr(d.title); if (d.text) d.text = tr(d.text); } return os(d); }; } } catch (e) { }
  try { if (navigator.clipboard && navigator.clipboard.writeText) { var ow = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = function (t) { return ow(tr(String(t == null ? '' : t))); }; } } catch (e) { }
  try { var C = CanvasRenderingContext2D.prototype, of = C.fillText, ost = C.strokeText, om = C.measureText; C.fillText = function (t) { arguments[0] = tr(String(t)); return of.apply(this, arguments); }; C.strokeText = function (t) { arguments[0] = tr(String(t)); return ost.apply(this, arguments); }; C.measureText = function (t) { return om.call(this, tr(String(t))); }; } catch (e) { }
  // ---------- شروع ----------
  function boot() {
    try { sheetsOf(document); walk(document); } catch (e) { console.error('lang boot', e); }
    de.classList.add('sfx-lr');
  }
  window.SFXLangBoot = boot;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  // مشاهده از همین حالا هم شروع می‌شه تا چیزی جا نمونه
  try { if (watched) watched.add(document); new MutationObserver(onMut).observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR }); } catch (e) { }
  setTimeout(function () { de.classList.add('sfx-lr'); }, 3000);
})();
