import { svgToPng } from './render.js';

// کارت‌های تصویری درس انگلیسی: یکی برای گرامر و یکی برای کلمه‌ها (۱۰۸۰ پیکسل عرض).
// متن انگلیسی چپ‌چین و فارسی راست‌چین، هرکدوم توی خط جدا تا ترکیبشون سرگیجه نده.
const FF = 'Vazirmatn, DejaVu Sans, sans-serif';
const X = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FA = '۰۱۲۳۴۵۶۷۸۹';
const fa = (x) => String(x).replace(/[0-9]/g, (d) => FA[d]);
const W = 1080, PAD = 48;
const C = { tx: '#14181F', mu: '#7B8494', ind: '#4F46E5', indBg: '#EEF0FF', grn: '#0E9F6E', grnBg: '#E6F7F0', card: '#FFFFFF', amb: '#F59E0B' };

// تخمین عرض متن (واحد: پیکسل)
function width(s, size, bold) {
  let w = 0;
  for (const ch of String(s)) {
    if (ch === ' ') w += 0.27;
    else if (/[؀-ۿ]/.test(ch)) w += 0.50;
    else if (/[0-9]/.test(ch)) w += 0.56;
    else if (/[A-Z]/.test(ch)) w += 0.64;
    else if (/[a-z]/.test(ch)) w += 0.54;
    else w += 0.40;
  }
  return w * size * (bold ? 1.06 : 1);
}
function wrap(str, size, maxW, bold) {
  const words = String(str || '').split(/\s+/).filter(Boolean), lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (width(t, size, bold) <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
const t = (x, y, s, size, o = {}) => `<text x="${x}" y="${y}" font-family="${FF}" font-size="${size}"${o.bold ? ' font-weight="700"' : ''} fill="${o.fill || C.tx}" text-anchor="${o.anchor || 'start'}"${o.dir ? ` direction="${o.dir}"` : ''}>${X(s)}</text>`;
const en = (x, y, s, size, o = {}) => t(x, y, '⁦' + s + '⁩', size, Object.assign({ anchor: 'start' }, o));
const faT = (x, y, s, size, o = {}) => t(x, y, '‫' + s + '‬', size, Object.assign({ anchor: 'end' }, o));
const pill = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}"/>`;
const card = (x, y, w, h, extra = '') => `<rect x="${x}" y="${y + 6}" width="${w}" height="${h}" rx="40" fill="#1E2A5A" fill-opacity=".07"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="40" fill="${C.card}"${extra}/>`;

function shell(H, inner, accent) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="eb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EEF1FB"/><stop offset=".55" stop-color="#F4F1EC"/><stop offset="1" stop-color="#E8F3EE"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#eb)"/>${inner}</svg>`;
}
function header(n, lvl, label, accent) {
  let s = t(PAD, 96, 'Surpri3eFX', 40, { bold: true, fill: C.tx }) + t(PAD + 4, 134, 'English', 26, { bold: true, fill: C.mu });
  s += pill(W - PAD - 196, 56, 196, 56, accent) + t(W - PAD - 98, 94, 'Level ' + lvl, 28, { bold: true, fill: '#fff', anchor: 'middle' });
  s += faT(W - PAD - 216, 94, 'درس ' + fa(n), 30, { bold: true, fill: C.tx });
  return s;
}

export function grammarSvg({ n, lvl, lesson }) {
  const g = lesson.grammar;
  let y = 190, body = '';
  // کارت عنوان و توضیح
  const innerW = W - PAD * 2 - 80;
  const titleLines = wrap(g.title, 56, innerW, true);
  const expl = wrap(g.fa, 32, innerW, false);
  const ruleLines = g.rule ? wrap(g.rule, 34, innerW - 40, true) : [];
  let h = 40 + 44 + titleLines.length * 70 + 26 + expl.length * 54 + 20 + (ruleLines.length ? 30 + ruleLines.length * 50 + 30 : 0) + 30;
  body += card(PAD, y, W - PAD * 2, h);
  let cy = y + 40;
  body += pill(PAD + 40, cy, 150, 44, C.indBg) + t(PAD + 40 + 75, cy + 31, 'GRAMMAR', 22, { bold: true, fill: C.ind, anchor: 'middle' });
  cy += 44;
  titleLines.forEach((l) => { cy += 70; body += en(PAD + 40, cy, l, 56, { bold: true }); });
  cy += 26;
  expl.forEach((l) => { cy += 54; body += faT(W - PAD - 40, cy, l, 32, { fill: '#2B313C' }); });
  cy += 20;
  if (ruleLines.length) {
    const rh = ruleLines.length * 50 + 30;
    cy += 30;
    body += `<rect x="${PAD + 40}" y="${cy - 8}" width="${innerW}" height="${rh}" rx="22" fill="${C.indBg}"/><rect x="${PAD + 40}" y="${cy - 8}" width="10" height="${rh}" rx="5" fill="${C.ind}"/>`;
    ruleLines.forEach((l, i) => { body += en(PAD + 76, cy + 38 + i * 50, l, 34, { bold: true, fill: C.ind }); });
    cy += rh;
  }
  y += h + 30;
  // مثال‌ها
  g.examples.forEach((e, i) => {
    const el = wrap(e.en, 40, innerW - 40, true), fl = wrap(e.fa, 30, innerW - 40, false);
    const eh = 36 + el.length * 56 + 14 + fl.length * 48 + 34;
    body += card(PAD, y, W - PAD * 2, eh);
    body += `<rect x="${PAD}" y="${y + 40}" width="12" height="${eh - 80}" rx="6" fill="${[C.ind, C.amb, C.grn][i % 3]}"/>`;
    let ey = y + 36;
    el.forEach((l) => { ey += 56; body += en(PAD + 44, ey, l, 40, { bold: true }); });
    ey += 14;
    fl.forEach((l) => { ey += 48; body += faT(W - PAD - 40, ey, l, 30, { fill: C.mu }); });
    y += eh + 26;
  });
  const H = y + 70;
  body += t(W / 2, H - 28, 'Surpri3eFX · English', 24, { bold: true, fill: C.mu, anchor: 'middle' });
  return shell(H, header(n, lvl, 'GRAMMAR', C.ind) + body, C.ind);
}

export function wordsSvg({ n, lvl, lesson }) {
  let y = 190, body = '';
  body += t(PAD, y + 40, 'VOCABULARY', 30, { bold: true, fill: C.grn }) + faT(W - PAD, y + 40, 'کلمه‌های امروز', 36, { bold: true });
  y += 80;
  const innerW = W - PAD * 2 - 80;
  lesson.words.forEach((w, i) => {
    const exL = w.ex ? wrap(w.ex, 30, innerW, false) : [], exF = w.exfa ? wrap(w.exfa, 26, innerW, false) : [];
    const h = 34 + 76 + 12 + 40 + (exL.length ? 14 + exL.length * 44 : 0) + (exF.length ? 8 + exF.length * 40 : 0) + 34;
    body += card(PAD, y, W - PAD * 2, h);
    body += `<circle cx="${PAD + 58}" cy="${y + 72}" r="30" fill="${C.grnBg}"/>` + t(PAD + 58, y + 83, fa(i + 1), 30, { bold: true, fill: C.grn, anchor: 'middle' });
    body += en(PAD + 108, y + 86, w.w, width(w.w, 56, true) > 480 ? 44 : 56, { bold: true });
    body += faT(W - PAD - 40, y + 82, w.fa, 40, { bold: true, fill: C.grn });
    let ly = y + 34 + 76 + 12 + 30;
    const meta = (w.ipa ? '/' + w.ipa + '/' : '') + (w.pos ? (w.ipa ? '   ' : '') + w.pos : '');
    if (meta) body += en(PAD + 108, ly, meta, 28, { fill: C.mu });
    ly += 10;
    exL.forEach((l) => { ly += 44; body += en(PAD + 40, ly, l, 30, { fill: '#2B313C' }); });
    if (exL.length) ly += 6;
    exF.forEach((l) => { ly += 40; body += faT(W - PAD - 40, ly, l, 26, { fill: C.mu }); });
    y += h + 22;
  });
  const H = y + 70;
  body += t(W / 2, H - 28, 'Surpri3eFX · English', 24, { bold: true, fill: C.mu, anchor: 'middle' });
  return shell(H, header(n, lvl, 'WORDS', C.grn) + body, C.grn);
}

export const renderGrammar = (o) => svgToPng(grammarSvg(o));
export const renderWords = (o) => svgToPng(wordsSvg(o));

// END-OF-FILE lib/englishimg.js
