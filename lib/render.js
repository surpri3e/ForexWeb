// ساخت تصویر اخبار و سشن‌ها برای ربات تلگرام (سمت سرور).
// اول یک SVG ساخته می‌شه و بعد با @resvg/resvg-js به PNG تبدیل می‌شه. اگه اون پکیج نصب نباشه،
// تابع‌ها null برمی‌گردونن و ربات خودش نسخهٔ متنی رو نشون می‌ده؛ پس هیچ چیز خراب نمی‌شه.
import fs from 'fs';
import path from 'path';
import { faStamp, fmtInt, fmtUsd, fmtChg, cryptoRows } from './rates.js';
import { badgeG } from './flags.js';

// آیدی ربات که زیر همهٔ عکس‌ها چاپ می‌شه
let BRAND = 'Surpri3eAGbot';
export function setBrand(n) { const v = String(n || '').replace(/^@/, '').trim(); if (/^[A-Za-z0-9_]{3,40}$/.test(v)) BRAND = v; }
export const getBrand = () => BRAND;
// لوگوی تلگرام: دایرهٔ آبی با هواپیمای کاغذی
const tgLogo = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#2AABEE"/><path transform="translate(${cx} ${cy}) scale(${r})" d="M-0.64 -0.03 L0.62 -0.52 C0.68 -0.54 0.72 -0.5 0.70 -0.43 L0.49 0.55 C0.47 0.62 0.43 0.63 0.38 0.60 L0.12 0.41 L-0.02 0.55 C-0.07 0.60 -0.12 0.58 -0.13 0.52 L-0.18 0.27 L-0.62 0.11 C-0.69 0.09 -0.69 0.00 -0.64 -0.03 Z M-0.14 0.22 L0.43 -0.32 L-0.30 0.12 Z" fill="#fff"/>`;
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const FONT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'fonts');
const FONTS = ['Vazirmatn-Regular.ttf', 'Vazirmatn-Bold.ttf', 'DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'].map((f) => path.join(FONT_DIR, f)).filter((f) => fs.existsSync(f));

// موتور تبدیل SVG به PNG: اول @resvg/resvg-js (بومی، سریع)، اگه نصب نشد @resvg/resvg-wasm (بدون نیاز به کامپایل).
let engine;      // undefined = هنوز بررسی نشده، null = هیچ‌کدوم کار نکرد
let engineErr = '';
const shortErr = (e) => String((e && (e.message || e.code)) || e).split('\n')[0].slice(0, 160);
async function loadEngine() {
  if (engine !== undefined) return engine;
  const errs = [];
  try {
    const { Resvg } = await import('@resvg/resvg-js');
    engine = { name: 'resvg-js', run: (svg, w) => Buffer.from(new Resvg(svg, { fitTo: { mode: 'width', value: w }, font: { fontFiles: FONTS, loadSystemFonts: FONTS.length === 0, defaultFontFamily: 'Vazirmatn' } }).render().asPng()) };
    return engine;
  } catch (e) { errs.push('resvg-js: ' + shortErr(e)); }
  try {
    const wasm = await import('@resvg/resvg-wasm');
    const req = createRequire(import.meta.url);
    let wp;
    try { wp = req.resolve('@resvg/resvg-wasm/index_bg.wasm'); } catch { wp = path.join(path.dirname(req.resolve('@resvg/resvg-wasm')), 'index_bg.wasm'); }
    await wasm.initWasm(fs.readFileSync(wp));
    const bufs = FONTS.map((f) => new Uint8Array(fs.readFileSync(f)));
    engine = { name: 'resvg-wasm', run: (svg, w) => Buffer.from(new wasm.Resvg(svg, { fitTo: { mode: 'width', value: w }, font: { fontBuffers: bufs, defaultFontFamily: 'Vazirmatn' } }).render().asPng()) };
    return engine;
  } catch (e) { errs.push('resvg-wasm: ' + shortErr(e)); }
  engine = null; engineErr = errs.join(' | ');
  return engine;
}
export async function engineInfo() { const e = await loadEngine(); return { name: e ? e.name : null, error: e ? '' : engineErr, fonts: FONTS.length }; }
// کیفیت کامل: همه‌چیز با ضریب ۲ (مثلاً ۱۰۸۰ -> ۲۱۶۰ پیکسل) ساخته می‌شه؛ ولی مجموع طول و عرض زیر سقف ۱۰۰۰۰ تلگرام می‌مونه
export async function svgToPng(svg, width) {
  const E = await loadEngine();
  if (!E) return null;
  try {
    const m = String(svg).match(/<svg[^>]*\swidth="([\d.]+)"[^>]*\sheight="([\d.]+)"/), w0 = m ? +m[1] : 1080, h0 = m ? +m[2] : 1080;
    let w = width || Math.round(w0 * 2);
    const maxSum = 9600; if (w * (1 + h0 / w0) > maxSum) w = Math.floor(maxSum / (1 + h0 / w0));
    return E.run(svg, Math.max(w0, w) > 4096 ? 4096 : Math.max(w0, w));
  } catch (e) { engineErr = 'render: ' + shortErr(e); console.error('png render failed:', engineErr); return null; }
}

/* ---------- زمان در منطقهٔ زمانی ---------- */
const WD_FA = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه']; // 0 = Sunday
const WD_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n) => String(n).padStart(2, '0');
export function partsIn(ms, tz) {
  let f;
  try { f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }); }
  catch { f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }); }
  const o = {};
  f.formatToParts(new Date(ms)).forEach((x) => { o[x.type] = x.value; });
  const wd = WD_EN.indexOf(o.weekday);
  return { y: +o.year, m: +o.month - 1, d: +o.day, hh: +o.hour, mm: +o.minute, wd: wd < 0 ? 0 : wd };
}
const dayNum = (p) => Math.floor(Date.UTC(p.y, p.m, p.d) / 864e5);
export const dateEn = (p) => WD_EN[p.wd] + ' ' + p.d + ' ' + MON_EN[p.m] + ' ' + p.y;
const hmOf = (p) => p2(p.hh) + ':' + p2(p.mm);

/* ---------- انتخاب خبرها ---------- */
export const IMPACT_LABEL = { H: 'فقط مهم‌ها', M: 'مهم و متوسط', L: 'همهٔ سطح‌ها' };
function impactOk(ev, f) {
  if (f === 'H') return ev.i === 'High';
  if (f === 'M') return ev.i === 'High' || ev.i === 'Medium' || ev.i === 'Holiday';
  return true;
}
// mode: d0 امروز | d1 فردا | w این هفته (دوشنبه تا یکشنبه) | nw هفتهٔ بعد
export function pickNews(events, { tz, mode, impact, nowMs }) {
  const now = partsIn(nowMs, tz), today = dayNum(now);
  const mon = today - ((now.wd + 6) % 7);
  let from, to;
  if (mode === 'd0') { from = today; to = today; }
  else if (mode === 'd1') { from = today + 1; to = today + 1; }
  else if (mode === 'nw') { from = mon + 7; to = mon + 13; }
  else { from = mon; to = mon + 6; }
  const rows = [];
  for (const ev of events) {
    const p = partsIn(ev.d, tz), dn = dayNum(p);
    if (dn < from || dn > to || !impactOk(ev, impact)) continue;
    rows.push({ ev, p, dn });
  }
  rows.sort((a, b) => a.ev.d - b.ev.d);
  return { rows, from, to, now };
}
export const MODE_TITLE = { d0: 'اخبار امروز', d1: 'اخبار فردا', w: 'اخبار این هفته', nw: 'اخبار هفتهٔ بعد' };

/* ---------- SVG: قالب Obsidian ---------- */
const X = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// رنگ‌های کارت اخبار/سشن/نتیجه از همان تم‌های کارت نرخ می‌آد (پیش‌فرض: روشن)
const EXTRA = {
  light: { card2: '#F1EEE9', card2Op: 1, ln: '#15171A', lnOp: 0.09, be: '#C98A00', glow: '#FFFFFF' },
  dark: { card2: '#262B35', card2Op: 1, ln: '#FFFFFF', lnOp: 0.12, be: '#F5BE50', glow: '#34D399' },
  ocean: { card2: '#FFFFFF', card2Op: 0.2, ln: '#FFFFFF', lnOp: 0.22, be: '#FFD27A', glow: '#5CC8FF' },
  emerald: { card2: '#FFFFFF', card2Op: 0.18, ln: '#FFFFFF', lnOp: 0.2, be: '#FFD27A', glow: '#7CF5C0' },
  violet: { card2: '#FFFFFF', card2Op: 0.18, ln: '#FFFFFF', lnOp: 0.2, be: '#FFD27A', glow: '#B79CFF' },
  sunset: { card2: '#FFFFFF', card2Op: 0.9, ln: '#3A1F2B', lnOp: 0.1, be: '#B26A00', glow: '#FFFFFF' }
};
let C = null;
function useTheme(name) {
  const key = RATE_THEMES[name] ? name : 'light', T = RATE_THEMES[key], E = EXTRA[key];
  C = Object.assign({ key, T, bg: T.bg[0], card: T.card, cardOp: T.cardOp, tx: T.tx, mu: T.mu, ac: T.up, lo: T.dn }, E);
  return C;
}
const impOf = (i) => ({ High: [C.lo, 'HIGH', 3], Medium: [C.be, 'MED', 2], Low: [C.mu, 'LOW', 1], Holiday: ['#9D7BE0', 'HOL', 1] }[i] || [C.mu, 'LOW', 1]);
const clip = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const FF = 'Vazirmatn, DejaVu Sans, sans-serif';
const txt = (x, y, s, size, o = {}) => `<text x="${x}" y="${y}" font-family="${FF}" font-size="${size}"${o.bold ? ' font-weight="700"' : ''} fill="${o.fill || C.tx}"${o.op != null ? ` fill-opacity="${o.op}"` : ''} text-anchor="${o.anchor || 'start'}">${X(s)}</text>`;
// کوچک و کم‌رنگ، سمت راست، با لوگوی تلگرامِ سیاه‌وسفید چسبیده به آیدی (مثل کارت نرخ)
function handleMark(rx, ry, fs) {
  const lr = fs * 0.46, lcx = rx - lr, lcy = ry - fs * 0.3;
  return `<circle cx="${lcx}" cy="${lcy}" r="${lr}" fill="${C.mu}"/><path transform="translate(${lcx} ${lcy}) scale(${lr})" d="M-0.64 -0.03 L0.62 -0.52 C0.68 -0.54 0.72 -0.5 0.70 -0.43 L0.49 0.55 C0.47 0.62 0.43 0.63 0.38 0.60 L0.12 0.41 L-0.02 0.55 C-0.07 0.60 -0.12 0.58 -0.13 0.52 L-0.18 0.27 L-0.62 0.11 C-0.69 0.09 -0.69 0.00 -0.64 -0.03 Z" fill="${C.bg}"/>` + txt(rx - lr * 2 - 8, ry, BRAND, fs, { bold: true, anchor: 'end', fill: C.mu });
}
function frame(W, H, inner) {
  const T = C.T;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<linearGradient id="rbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.bg[0]}"/><stop offset=".55" stop-color="${T.bg[1]}"/><stop offset="1" stop-color="${T.bg[2]}"/></linearGradient>
<radialGradient id="gl" cx="1" cy="0" r="1"><stop offset="0" stop-color="${C.glow}" stop-opacity=".22"/><stop offset="1" stop-color="${C.glow}" stop-opacity="0"/></radialGradient>
<linearGradient id="lgx" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.ac}"/><stop offset="1" stop-color="${C.ac}" stop-opacity="0"/></linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#rbg)"/><rect width="${W}" height="620" fill="url(#gl)"/>
${inner}
</svg>`;
}
const card = (x, y, w, h, r = 24, fill) => {
  const two = fill === 'c2';
  return `<rect x="${x}" y="${y + 5}" width="${w}" height="${h}" rx="${r}" fill="#000" fill-opacity="${C.T.sh * 0.8}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${two ? C.card2 : C.card}" fill-opacity="${two ? C.card2Op : C.cardOp}" stroke="${C.ln}" stroke-opacity="${C.lnOp}" stroke-width="2"/>`;
};
// سربرگ: نشان «Surpri3eFX» بالا چپ، عنوان و تاریخ و آیدی ربات (کوچیک و کم‌رنگ) سمت راست
function header(W, title, sub) {
  return `<text x="34" y="100" font-family="${FF}" font-size="46" font-weight="700" letter-spacing="0.5" fill="${C.tx}">Surpri3e<tspan fill="${C.ac}">FX</tspan></text>` +
    `<rect x="36" y="114" width="150" height="5" rx="2.5" fill="url(#lgx)"/>` +
    txt(W - 34, 88, title, 54, { bold: true, anchor: 'end' }) +
    txt(W - 34, 128, sub, 26, { bold: true, anchor: 'end', fill: C.mu }) +
    handleMark(W - 34, 166, 24);
}
function footer(W, y, note) {
  return txt(W / 2, y, note, 24, { anchor: 'middle', fill: C.mu, op: 0.8 });
}
// نوار قدرت تأثیر: ۱ تا ۳ میله
const bars = (x, y, n, col) => [0, 1, 2].map((k) => `<rect x="${x + k * 16}" y="${y - 12 - k * 9}" width="10" height="${12 + k * 9}" rx="3" fill="${k < n ? col : C.mu}" fill-opacity="${k < n ? 1 : 0.28}"/>`).join('');
// یک ردیف خبر؛ h ارتفاع ردیف است و اندازهٔ نوشته‌ها بر اساس آن کم/زیاد می‌شود
function eventRow(x, y, w, h, r) {
  const ev = r.ev, im = impOf(ev.i), two = h >= 84 && (ev.f || ev.p), cy = y + h / 2;
  let s = card(x, y, w, h, 28);
  if (ev.i === 'High') s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="28" fill="${im[0]}" fill-opacity="0.09"/>`;
  s += `<rect x="${x + w - 8}" y="${y + 18}" width="6" height="${h - 36}" rx="3" fill="${im[0]}"/>`;
  const base = two ? cy - 6 : cy + 11;
  s += txt(x + 30, cy + 13, hmOf(r.p), 37, { bold: true });
  const fr = Math.min(30, h * 0.34);
  s += badgeG('fiat', ev.c, x + 214, cy, fr);
  s += txt(x + 214 + fr + 18, base, clip(ev.t, r.n > 1 ? 28 : 31), 31, { bold: !!(ev.i === 'High') });
  if (r.n > 1) s += txt(x + w - 150, base, '+' + (r.n - 1), 28, { bold: true, anchor: 'end', fill: im[0] });
  if (two) {
    const fp = ev.c + (ev.f ? '   Forecast ' + clip(ev.f, 10) : '') + (ev.p ? '   Previous ' + clip(ev.p, 10) : '');
    s += txt(x + 214 + fr + 18, cy + 30, fp, 24, { bold: true, fill: C.mu });
  }
  s += bars(x + w - 98, cy + 17, im[2], im[0]);
  return s;
}

/* ---------- برداشت سناریویی برای خبرهای مهم ---------- */
const num = (v) => { const m = /^(-?\d+(?:\.\d+)?)\s*([KMBT%]?)/i.exec(String(v == null ? '' : v).replace(/,/g, '').trim()); if (!m) return null; const k = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[m[2].toUpperCase()] || 1; return +m[1] * k; };
// نوع رویداد: rates | infl | jobs | jobsInv | growth | speech | other
const KINDS = [
  [/unemployment rate|jobless claims|unemployment claims/i, 'jobsInv', null],
  [/non-?farm|nfp|payrolls|employment change|employment|adp|jolts|average hourly/i, 'jobs', 'آمار اشتغال'],
  [/\bcpi\b|consumer price|inflation/i, 'infl', 'تورم مصرف‌کننده'],
  [/\bppi\b|producer price|\bpce\b|core price/i, 'infl', 'تورم تولیدکننده / PCE'],
  [/interest rate|rate statement|rate decision|cash rate|bank rate|monetary policy|fomc statement|policy rate|rate announcement/i, 'rates', 'تصمیم نرخ بهره'],
  [/speaks|testifies|press conference|minutes|meeting|statement/i, 'speech', 'سخنرانی یا صورت‌جلسهٔ بانک مرکزی'],
  [/retail sales/i, 'growth', 'خرده‌فروشی'],
  [/gdp/i, 'growth', 'رشد اقتصادی (GDP)'],
  [/pmi|ism|manufacturing|services|industrial|factory|durable|orders/i, 'growth', 'شاخص فعالیت اقتصادی'],
  [/retail sales|consumer spending|consumer confidence|sentiment|confidence|trade balance|housing|home sales|building permits|permits/i, 'growth', 'آمار مصرف و فعالیت']
];
const FXMAP = {
  USD: ['دلار قوی‌تر: طلا و EURUSD معمولاً پایین، USDJPY بالا', 'دلار ضعیف‌تر: طلا و EURUSD معمولاً بالا، USDJPY پایین'],
  EUR: ['یورو قوی‌تر: EURUSD معمولاً بالا', 'یورو ضعیف‌تر: EURUSD معمولاً پایین'],
  GBP: ['پوند قوی‌تر: GBPUSD معمولاً بالا', 'پوند ضعیف‌تر: GBPUSD معمولاً پایین'],
  AUD: ['دلار استرالیا قوی‌تر: AUDUSD معمولاً بالا', 'دلار استرالیا ضعیف‌تر: AUDUSD معمولاً پایین'],
  NZD: ['دلار نیوزیلند قوی‌تر: NZDUSD معمولاً بالا', 'دلار نیوزیلند ضعیف‌تر: NZDUSD معمولاً پایین'],
  CAD: ['دلار کانادا قوی‌تر: USDCAD معمولاً پایین', 'دلار کانادا ضعیف‌تر: USDCAD معمولاً بالا'],
  CHF: ['فرانک قوی‌تر: USDCHF معمولاً پایین', 'فرانک ضعیف‌تر: USDCHF معمولاً بالا'],
  JPY: ['ین قوی‌تر: USDJPY و نیکی معمولاً پایین', 'ین ضعیف‌تر: USDJPY معمولاً بالا']
};
export function outlookFor(ev) {
  let kind = 'other', label = 'داده‌ٔ اقتصادی';
  for (const [re, k, l] of KINDS) if (re.test(ev.t)) { kind = k; label = l || (k === 'jobsInv' ? (/claims/i.test(ev.t) ? 'مدعیان بیمهٔ بیکاری' : 'نرخ بیکاری') : label); break; }
  const fx = FXMAP[ev.c] || [ev.c + ' قوی‌تر در برابر ارزهای مقابل', ev.c + ' ضعیف‌تر در برابر ارزهای مقابل'];
  const f = num(ev.f), pv = num(ev.p);
  let lean = '';
  if (f != null && pv != null && f !== pv) {
    const up = f > pv, inv = kind === 'jobsInv';
    lean = 'پیش‌بینی ' + ev.f + ' از قبلی ' + ev.p + ' ' + (up ? 'بیشتره' : 'کمتره') + (inv ? (up ? '؛ برای ارز نگران‌کننده‌ست' : '؛ برای ارز مثبته') : (kind === 'growth' || kind === 'jobs' || kind === 'infl' ? (up ? '؛ انتظار بهتر شدن' : '؛ انتظار ضعیف‌تر شدن') : ''));
  } else if (f != null || ev.f) lean = 'پیش‌بینی ' + ev.f + (ev.p ? '  |  قبلی ' + ev.p : '');
  let strongIf, weakIf;
  if (kind === 'rates' || kind === 'speech') { strongIf = 'اگر لحن یا تصمیم سخت‌گیرانه‌تر از انتظار باشه'; weakIf = 'اگر نرم‌تر از انتظار باشه'; }
  else if (kind === 'jobsInv') { strongIf = 'اگر عدد واقعی پایین‌تر از پیش‌بینی بیاد'; weakIf = 'اگر بالاتر از پیش‌بینی بیاد'; }
  else { strongIf = 'اگر عدد واقعی بالاتر از پیش‌بینی بیاد'; weakIf = 'اگر پایین‌تر از پیش‌بینی بیاد'; }
  return { label, lean, pairs: [[strongIf, fx[0]], [weakIf, fx[1]]] };
}
// توکن‌های لاتین و عددی توی متن فارسی جدا (ایزوله) می‌شن تا ترتیب نمایش به‌هم نریزه
const iso = (s) => String(s).replace(/([A-Za-z][A-Za-z0-9\/%.\-]*|\d[\d.,]*[%KMBT]?)/g, '\u2066$1\u2069');
const wrapFa = (s, n) => { const out = []; let cur = ''; for (const w of String(s).split(' ')) { if ((cur + ' ' + w).trim().length > n && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } if (cur) out.push(cur); return out; };
const RANK = { High: 3, Medium: 2, Holiday: 2, Low: 1 };

// ردیف‌هایی که هم‌زمان و برای یک ارز هستند، یکی می‌شن (مهم‌ترینشون نمایش داده می‌شه)
function mergeRows(rows) {
  const out = [], idx = new Map();
  for (const r of rows) {
    const k = r.dn + '|' + hmOf(r.p) + '|' + r.ev.c;
    if (idx.has(k)) { const t = out[idx.get(k)]; t.n++; if ((RANK[r.ev.i] || 0) > (RANK[t.ev.i] || 0)) { t.ev = r.ev; } }
    else { idx.set(k, out.length); out.push(Object.assign({}, r, { n: 1 })); }
  }
  return out;
}
export function newsSvg({ events, tz, mode, impact, nowMs, theme }) {
  useTheme(theme);
  const W = 1080, sel = pickNews(events, { tz, mode, impact, nowMs });
  const weekly = mode === 'w' || mode === 'nw';
  const BUDGET = weekly ? 1250 : 1180;           // ارتفاع مجاز بخش خبرها تا همه توی یک عکس بمونن
  const dayHeads = (rs) => (weekly ? new Set(rs.map((r) => r.dn)).size * 84 : 0);
  const fit = (rs) => dayHeads(rs) + rs.length * 76;
  let rows = sel.rows.map((r) => Object.assign({}, r, { n: 1 }));
  let merged = false;
  if (fit(rows) > BUDGET) { rows = mergeRows(rows); merged = true; }
  for (const keepMin of [2, 3]) {                 // اگه هنوز زیاده: اول کم‌اهمیت‌ها حذف می‌شن
    if (fit(rows) <= BUDGET) break;
    const f = rows.filter((r) => (RANK[r.ev.i] || 0) >= keepMin);
    if (f.length) rows = f;
  }
  while (fit(rows) > BUDGET && rows.length > 1) {  // آخرین راه: کم‌اهمیت‌ترین و دورترین
    let k = 0; for (let i = 1; i < rows.length; i++) if ((RANK[rows[i].ev.i] || 0) <= (RANK[rows[k].ev.i] || 0)) k = i;
    rows.splice(k, 1);
  }
  const shown = rows.reduce((n, r) => n + r.n, 0), cut = Math.max(0, sel.rows.length - shown);
  const rowH = rows.length <= 7 ? 100 : rows.length <= 11 ? 88 : 76;
  let y = 206, body = '';
  if (!rows.length) {
    body += card(30, y, W - 60, 220, 30) + txt(W / 2, y + 126, 'خبری با این فیلتر پیدا نشد', 44, { anchor: 'middle', op: 0.9 });
    y += 250;
  } else {
    let cur = -1;
    rows.forEach((r) => {
      if (weekly && r.dn !== cur) {
        cur = r.dn;
        body += `<rect x="${W - 30 - 250}" y="${y + 14}" width="250" height="58" rx="29" fill="${C.ac}" fill-opacity="0.16"/>` + txt(W - 30 - 125, y + 55, WD_FA[r.p.wd], 34, { bold: true, anchor: 'middle', fill: C.ac });
        body += txt(40, y + 55, r.p.d + ' ' + MON_EN[r.p.m], 32, { bold: true, fill: C.mu });
        y += 84;
      }
      body += eventRow(30, y, W - 60, rowH, r); y += rowH + 12;
    });
  }
  if (cut > 0) { body += txt(W / 2, y + 26, '+' + cut + ' more' + (merged ? ' (grouped)' : ' (low impact hidden)'), 26, { anchor: 'middle', fill: C.mu }); y += 54; }
  // برداشت سناریویی: حداکثر ۲ خبر مهم
  const key = rows.filter((r) => r.ev.i === 'High' && r.ev.d >= nowMs - 36e5).concat(rows.filter((r) => r.ev.i === 'High' && r.ev.d < nowMs - 36e5));
  const seen = new Set(), picks = [];
  for (const r of key) { const k = r.ev.c + '|' + r.ev.t; if (seen.has(k)) continue; seen.add(k); picks.push(r); if (picks.length >= 2) break; }
  if (picks.length) {
    y += 22;
    body += txt(W - 40, y + 40, 'برداشت سناریویی', 40, { bold: true, anchor: 'end', fill: C.tx });
    y += 66;
    for (const r of picks) {
      const o = outlookFor(r.ev);
      const h = 80 + (o.lean ? 40 : 0) + o.pairs.length * 82 + 12;
      body += card(30, y, W - 60, h, 26);
      body += `<rect x="${W - 56}" y="${y + 20}" width="9" height="${h - 40}" rx="4.5" fill="${C.be}"/>`;
      body += txt(W - 80, y + 56, o.label + '  ' + iso(r.ev.c) + '  ' + iso(hmOf(r.p)), 34, { bold: true, anchor: 'end' });
      let yy = y + 56;
      if (o.lean) { yy += 40; body += txt(W - 80, yy, iso(o.lean), 26, { anchor: 'end', fill: C.mu }); }
      o.pairs.forEach((pr, k) => {
        const col = k === 0 ? C.ac : C.lo;
        yy += 42; body += txt(W - 80, yy, iso(pr[0]), 27, { anchor: 'end', fill: C.mu });
        yy += 40; body += txt(W - 80, yy, iso(pr[1]), 30, { bold: true, anchor: 'end', fill: col });
      });
      y += h + 14;
    }
    body += txt(W - 40, y + 30, 'این فقط یک سناریوی احتمالیه و توصیهٔ معاملاتی نیست', 24, { anchor: 'end', fill: C.mu, op: 0.9 });
    y += 52;
  }
  const H = y + 40;
  const dstr = (dn) => dateEn(partsIn(dn * 864e5 + 12 * 36e5, 'UTC'));
  const subRange = weekly ? dstr(sel.from).replace(/^\w+ /, '') + '  -  ' + dstr(sel.to).replace(/^\w+ /, '') : dstr(sel.from);
  const hd = header(W, MODE_TITLE[mode] || 'اخبار', subRange + '  |  ' + (impact === 'H' ? 'High impact' : impact === 'M' ? 'High + Medium' : 'All impacts') + '  |  ' + tz);
  return frame(W, H, hd + body);
}

/* ---------- سشن‌ها ---------- */
export const SESSIONS = [
  { fa: 'سیدنی', en: 'Sydney', tz: 'Australia/Sydney', o: 8, c: 17, col: '#60A5FA' },
  { fa: 'توکیو', en: 'Tokyo', tz: 'Asia/Tokyo', o: 9, c: 18, col: '#FB7185' },
  { fa: 'لندن', en: 'London', tz: 'Europe/London', o: 8, c: 17, col: '#F5BE50' },
  { fa: 'نیویورک', en: 'New York', tz: 'America/New_York', o: 8, c: 17, col: '#34D399' }
];
function tzOffsetMin(ms, tz) {
  const p = partsIn(ms, tz);
  return Math.round((Date.UTC(p.y, p.m, p.d, p.hh, p.mm) - Math.floor(ms / 6e4) * 6e4) / 6e4);
}
// بازهٔ باز بودن هر سشن به‌صورت دقیقه‌های UTC (امروزِ همان شهر)
export function sessionWindows(nowMs) {
  return SESSIONS.map((s) => {
    const off = tzOffsetMin(nowMs, s.tz), loc = partsIn(nowMs, s.tz);
    const base = Date.UTC(loc.y, loc.m, loc.d) / 6e4;
    let o = base + s.o * 60 - off, c = base + s.c * 60 - off;
    const nowMin = Math.floor(nowMs / 6e4);
    if (c < nowMin) { o += 1440; c += 1440; } // امروز تموم شده؛ فردا
    if (loc.wd === 6 || loc.wd === 0) { /* آخر هفته: بازار بسته‌ست */ }
    return Object.assign({}, s, { open: o, close: c, isOpen: nowMin >= o && nowMin < c && loc.wd !== 6 && loc.wd !== 0 });
  });
}
// برای کارت هر سشن: بازهٔ جاری یا نزدیک‌ترین بازهٔ بعدی (آخر هفته‌ها رد می‌شن)
function sessionCardInfo(s, nowMs) {
  const nowMin = Math.floor(nowMs / 6e4), loc = partsIn(nowMs, s.tz), off = tzOffsetMin(nowMs, s.tz);
  const base = Date.UTC(loc.y, loc.m, loc.d) / 6e4;
  for (let k = 0; k < 9; k++) {
    const wd = (loc.wd + k) % 7; if (wd === 0 || wd === 6) continue;
    const o = base + k * 1440 + s.o * 60 - off, c = base + k * 1440 + s.c * 60 - off;
    if (c > nowMin) return { o, c, open: nowMin >= o };
  }
  return null;
}
const durFa = (min) => { min = Math.max(0, Math.round(min)); const d = Math.floor(min / 1440), h = Math.floor(min % 1440 / 60), m = min % 60; return (d ? d + ' روز و ' : '') + (h ? h + ' ساعت' : '') + (h && m ? ' و ' : '') + (m || (!h && !d) ? m + ' دقیقه' : ''); };
export function sessionsSvg({ tz, nowMs, theme }) {
  useTheme(theme);
  const W = 1080, now = partsIn(nowMs, tz), nowMin = Math.floor(nowMs / 6e4);
  const midnight = nowMin - (now.hh * 60 + now.mm); // دقیقهٔ UTC نیمه‌شب محلی کاربر
  const win = sessionWindows(nowMs);
  const info = SESSIONS.map((s) => sessionCardInfo(s, nowMs));
  const openNames = SESSIONS.filter((s, i) => info[i] && info[i].open).map((s) => s.fa);
  let body = '', y = 206;
  // --- کارت ساعت و وضعیت (مثل بخش بالای صفحهٔ سشن‌ها در سایت) ---
  const heroH = 330, st = faStamp(nowMs, tz);
  body += card(30, y, W - 60, heroH, 32);
  body += txt(W / 2, y + 52, tz === 'Asia/Tehran' ? 'ساعت تهران' : 'ساعت شما  ' + iso(tz), 28, { anchor: 'middle', fill: C.mu });
  body += txt(W / 2, y + 168, hmOf(now), 128, { bold: true, anchor: 'middle', fill: C.ac });
  body += txt(W / 2, y + 212, st.date, 30, { bold: true, anchor: 'middle' });
  body += txt(W / 2, y + 248, dateEn(now), 24, { anchor: 'middle', fill: C.mu });
  const ovNow = openNames.includes('لندن') && openNames.includes('نیویورک');
  const stText = !openNames.length ? 'الان بازار بسته‌ست' : ovNow ? 'همپوشانی لندن و نیویورک' : 'الان بازه: ' + openNames.join('، ');
  const pw = Math.min(W - 140, 120 + stText.length * 17), px = (W - pw) / 2;
  body += `<rect x="${px}" y="${y + heroH - 70}" width="${pw}" height="52" rx="26" fill="${openNames.length ? C.ac : C.mu}" fill-opacity="${openNames.length ? 0.2 : 0.16}" stroke="${openNames.length ? C.ac : C.mu}" stroke-opacity=".6" stroke-width="2"/>`;
  body += txt(W / 2, y + heroH - 34, stText, 28, { bold: true, anchor: 'middle', fill: openNames.length ? C.ac : C.mu });
  y += heroH + 56;
  // --- نقشهٔ ۲۴ ساعتهٔ امروز ---
  const X0 = 70, X1 = W - 60, PH = (X1 - X0) / 24;
  const toX = (min) => X0 + ((min - midnight) / 60) * PH;
  const rowH = 116, bodyH = 96 + rowH * win.length;
  body += txt(W - 50, y - 12, 'نقشهٔ ۲۴ ساعتهٔ امروز', 32, { bold: true, anchor: 'end' });
  y += 14;
  body += card(30, y, W - 60, bodyH, 32);
  for (let h = 0; h <= 24; h += 2) {
    const x = X0 + h * PH;
    body += `<line x1="${x}" y1="${y + 76}" x2="${x}" y2="${y + bodyH - 24}" stroke="${C.mu}" stroke-opacity="0.22" stroke-width="2"/>`;
    body += txt(x, y + 58, p2(h % 24), 24, { anchor: 'middle', fill: C.mu });
  }
  const L = win[2], N = win[3];
  const segs = (w) => [[w.open - 1440, w.close - 1440], [w.open, w.close], [w.open + 1440, w.close + 1440]].filter((q) => q[1] > midnight && q[0] < midnight + 1440).map((q) => [Math.max(q[0], midnight), Math.min(q[1], midnight + 1440)]);
  const ov = [];
  segs(L).forEach((a1) => segs(N).forEach((b1) => { const s1 = Math.max(a1[0], b1[0]), e1 = Math.min(a1[1], b1[1]); if (e1 > s1) ov.push([s1, e1]); }));
  ov.forEach((o) => { body += `<rect x="${toX(o[0])}" y="${y + 72}" width="${toX(o[1]) - toX(o[0])}" height="${bodyH - 96}" rx="16" fill="${C.ac}" fill-opacity=".08" stroke="${C.ac}" stroke-opacity=".55" stroke-width="2" stroke-dasharray="10 8"/>`; });
  win.forEach((w, i) => {
    const ry = y + 92 + i * rowH;
    body += txt(X0, ry + 14, w.en, 28, { bold: true, fill: w.col });
    segs(w).forEach((q) => {
      const x = toX(q[0]), ww = Math.max(8, toX(q[1]) - x);
      body += `<rect x="${x}" y="${ry + 28}" width="${ww}" height="56" rx="28" fill="${w.col}" fill-opacity="${w.isOpen ? 1 : 0.4}"/>`;
      if (ww > 200) {
        const oh = partsIn(Math.max(q[0], w.open) * 6e4, tz), ch = partsIn(Math.min(q[1], w.close) * 6e4, tz);
        body += txt(x + ww / 2, ry + 66, hmOf(oh) + ' - ' + hmOf(ch), 26, { bold: true, anchor: 'middle', fill: '#06150F' });
      }
    });
  });
  const nx = X0 + ((nowMin - midnight) / 60) * PH;
  body += `<line x1="${nx}" y1="${y + 70}" x2="${nx}" y2="${y + bodyH - 20}" stroke="${C.lo}" stroke-width="4"/>`;
  body += `<rect x="${nx - 52}" y="${y + bodyH - 22}" width="104" height="42" rx="21" fill="${C.lo}"/>` + txt(nx, y + bodyH + 8, hmOf(now), 26, { bold: true, anchor: 'middle', fill: '#1A0A07' });
  y += bodyH + 70;
  // --- چهار کارت سشن (دو در دو): وضعیت، ساعت کاری، شمارش معکوس، نوار پیشرفت ---
  body += txt(W - 50, y, 'سشن‌ها', 32, { bold: true, anchor: 'end' });
  y += 24;
  const cw = (W - 60 - 24) / 2, ch2 = 262;
  SESSIONS.forEach((s, i) => {
    const q = info[i], cx = 30 + (i % 2 === 0 ? cw + 24 : 0), cy = y + Math.floor(i / 2) * (ch2 + 22);
    body += card(cx, cy, cw, ch2, 28);
    body += `<rect x="${cx + cw - 12}" y="${cy + 22}" width="7" height="${ch2 - 44}" rx="3.5" fill="${s.col}"/>`;
    body += txt(cx + cw - 34, cy + 58, s.fa, 40, { bold: true, anchor: 'end' });
    body += txt(cx + cw - 34, cy + 92, s.en, 23, { anchor: 'end', fill: C.mu });
    let pill = 'بسته', pc = C.mu, left = '', prog = 0, hours = '';
    if (q) {
      hours = hmOf(partsIn(q.o * 6e4, tz)) + ' - ' + hmOf(partsIn(q.c * 6e4, tz));
      if (q.open) { pill = 'باز است'; pc = C.ac; left = 'تا بسته شدن  ' + durFa(q.c - nowMin); prog = (nowMin - q.o) / (q.c - q.o); }
      else { const soon = q.o - nowMin <= 60; pill = soon ? 'به‌زودی' : 'بسته'; pc = soon ? C.be : C.mu; left = 'تا باز شدن  ' + durFa(q.o - nowMin); }
    }
    body += `<rect x="${cx + 26}" y="${cy + 28}" width="150" height="46" rx="23" fill="${pc}" fill-opacity="${pill === 'بسته' ? 0.18 : 1}"/>`;
    body += txt(cx + 26 + 75, cy + 60, pill, 25, { bold: true, anchor: 'middle', fill: pill === 'بسته' ? C.mu : '#10130F' });
    body += txt(cx + cw - 34, cy + 146, 'به وقت ' + (tz === 'Asia/Tehran' ? 'تهران' : 'شما'), 22, { anchor: 'end', fill: C.mu });
    body += txt(cx + 34, cy + 146, hours, 32, { bold: true, fill: C.tx });
    body += txt(cx + cw / 2, cy + 196, iso(left), 25, { bold: true, anchor: 'middle' });
    body += `<rect x="${cx + 34}" y="${cy + 222}" width="${cw - 68}" height="12" rx="6" fill="${C.mu}" fill-opacity=".2"/>`;
    if (prog > 0) body += `<rect x="${cx + 34}" y="${cy + 222}" width="${Math.max(12, (cw - 68) * Math.min(1, prog))}" height="12" rx="6" fill="${s.col}"/>`;
  });
  y += 2 * ch2 + 22 + 34;
  if (ov.length) {
    const o = ov[0];
    body += card(30, y, W - 60, 128, 28);
    body += `<rect x="${W - 56}" y="${y + 22}" width="9" height="84" rx="4.5" fill="${C.ac}"/>`;
    body += txt(W - 80, y + 56, 'همپوشانی لندن و نیویورک', 36, { bold: true, anchor: 'end' });
    body += txt(W - 80, y + 102, 'پرنوسان‌ترین ساعت‌های روز  ' + iso(hmOf(partsIn(o[0] * 6e4, tz)) + ' - ' + hmOf(partsIn(o[1] * 6e4, tz))), 28, { anchor: 'end', fill: C.mu });
    y += 160;
  }
  const H = y + 70;
  const hd = header(W, 'سشن‌های بازار', dateEn(now) + '   |   ' + tz);
  return frame(W, H, hd + body + footer(W, H - 30, 'Session hours follow each city local time (DST included)'));
}

/* ---------- API ---------- */
// ---------- کارت نتیجهٔ ژورنال (کارت آمار یک بازه) ----------
export function cardSvg(o) {
  useTheme(o.theme);
  const W = 1080, H = 830, pos = o.net >= 0;
  let s = header(W, o.title, o.sub || '');
  s += card(46, 205, W - 92, 245, 34, 'c2');
  s += txt(W / 2, 215 + 40, o.hasData ? 'سود خالص' : 'بدون داده', 30, { anchor: 'middle', fill: C.mu });
  s += txt(W / 2, 215 + 150, o.hasData ? o.pct : '—', 124, { bold: true, anchor: 'middle', fill: o.hasData ? (pos ? C.ac : C.lo) : C.mu });
  s += txt(W / 2, 215 + 210, o.hasData ? o.money : '', 42, { anchor: 'middle', fill: C.mu });
  const tiles = [['معامله', o.count], ['وین‌ریت', o.wr], ['پرافیت فکتور', o.pf], ['TP / SL / BE', o.tsb], ['حداکثر دراودان', o.dd], ['میانگین RR', o.rr]];
  const tw = (W - 92 - 40) / 3, th = 142;
  tiles.forEach((t, i) => {
    const x = 46 + (i % 3) * (tw + 20), y = 480 + Math.floor(i / 3) * (th + 20);
    s += card(x, y, tw, th, 26) + txt(x + tw / 2, y + 50, t[0], 27, { anchor: 'middle', fill: C.mu }) + txt(x + tw / 2, y + 110, String(t[1]), 50, { bold: true, anchor: 'middle' });
  });
  return frame(W, H, s);
}
export async function renderCard(o) { return svgToPng(cardSvg(o)); }

export async function renderNews(opts) { return svgToPng(newsSvg(opts)); }
export async function renderSessions(opts) { return svgToPng(sessionsSvg(opts)); }

// ---------- نرخ ارز، طلا و ارز دیجیتال (کارت‌های روشن با پرچم) ----------
// تم‌های کارت نرخ: bg سه رنگ گرادیان، card رنگ کارت، sh سایه، tx/mu متن، up/dn رنگ تغییر
export const RATE_THEMES = {
  light: { name: 'روشن', bg: ['#D8D5D0', '#E4D6CE', '#E9CFC3'], card: '#FBFAF8', cardOp: 1, sh: 0.06, tx: '#15171A', mu: '#8D8A86', up: '#1F9D5B', dn: '#D9453B', ring: 0.10 },
  dark: { name: 'تیره', bg: ['#0C0E12', '#12151B', '#161A22'], card: '#1C2028', cardOp: 1, sh: 0.35, tx: '#F3F4F6', mu: '#8B93A1', up: '#34D399', dn: '#F87171', ring: 0.18 },
  ocean: { name: 'اقیانوسی', bg: ['#0A2A43', '#0F4468', '#1A6A8F'], card: '#FFFFFF', cardOp: 0.14, sh: 0.18, tx: '#FFFFFF', mu: '#B9D4E6', up: '#5CF2B0', dn: '#FF8A8A', ring: 0.25 },
  emerald: { name: 'زمردی', bg: ['#07261D', '#0D3F2F', '#17664C'], card: '#FFFFFF', cardOp: 0.12, sh: 0.2, tx: '#F2FFF9', mu: '#A7D4C3', up: '#7CF5C0', dn: '#FF9A9A', ring: 0.22 },
  violet: { name: 'بنفش', bg: ['#1B1038', '#2C1A5C', '#47298A'], card: '#FFFFFF', cardOp: 0.12, sh: 0.22, tx: '#FFFFFF', mu: '#C9BDEB', up: '#6EF2B8', dn: '#FF9AA8', ring: 0.22 },
  sunset: { name: 'غروب', bg: ['#FFE3C7', '#FFC9B0', '#F7A8B8'], card: '#FFFFFF', cardOp: 0.78, sh: 0.08, tx: '#3A1F2B', mu: '#8A5A63', up: '#177A4B', dn: '#C93A3A', ring: 0.10 }
};
useTheme('light');
const FIAT_NAME = { USD: 'دلار آمریکا', EUR: 'یورو', GBP: 'پوند انگلیس', CHF: 'فرانک سوئیس', CAD: 'دلار کانادا', TRY: 'لیر ترکیه', RUB: 'روبل روسیه', INR: 'روپیه هند', CNY: 'یوان چین', IQD: 'دینار عراق', AED: 'درهم امارات', AFN: 'افغانی' };
const GOLD_NAME = { coin: 'سکه امامی', mesghal: 'مثقال طلا', gram18: 'طلای ۱۸ عیار', silver: 'نقره', ons: 'انس طلا' };
// اندازه‌های کارت: خودکار (به اندازهٔ محتوا) | مربع | پست ۴:۵ | استوری ۹:۱۶ | افقی ۱۶:۹
export const RATE_SIZES = { auto: ['خودکار', 0, 0], sq: ['مربع', 1080, 1080], p45: ['پست ۴:۵', 1080, 1350], st: ['استوری', 1080, 1920], ls: ['افقی', 1920, 1080] };
const GOLD_CODE = { ons: 'XAU', coin: 'COIN', silver: 'XAG', gram18: 'G18', mesghal: 'MSG' };
const GOLD_TAG = { XAU: 'XAU', COIN: 'Coin', XAG: 'XAG', G18: '18K', MSG: 'Mesghal' };
// opts: data, tz, only ('fx'|'crypto'), bot, picks, theme, handle (false = بدون آیدی؛ برای اشتراک‌گذاری), size
// قیمت‌های تومانیِ میلیونی به «هزار تومان» تبدیل می‌شن تا عدد کوتاه و درشت بمونه
function tomanFmt(n) { n = Number(n); return Math.abs(n) >= 1e6 ? { price: fmtInt(Math.round(n / 1000)), unit: 'هزار تومان' } : { price: fmtInt(n), unit: 'تومان' }; }
export function ratesSvg({ data, tz, only, bot, picks, theme, handle: showHandle, size }) {
  const T = RATE_THEMES[theme] || RATE_THEMES.light;
  const W0 = 1080, PAD = 28, GAP = 16, BOT = 28;
  const d = data || { fiat: [], gold: [], crypto: [], usdt: null };
  const st = faStamp(d.at || Date.now(), tz || 'Asia/Tehran');
  const handle = String(bot || BRAND).replace(/^@/, '');
  const P = picks ? { fiat: new Set(picks.fiat || []), gold: new Set(picks.gold || []), crypto: new Set(picks.crypto || []) } : null;
  let fiat = (d.fiat || []).map((f) => ({ kind: f.code === "USDT" ? "crypto" : "fiat", code: f.code, tag: f.code, name: f.manual ? f.name : (FIAT_NAME[f.code] || f.name), ...tomanFmt(f.price), chg: f.chg }));
  let gold = (d.gold || []).map((g) => { const c = GOLD_CODE[g.key] || 'G18'; return { kind: 'gold', code: c, tag: GOLD_TAG[c] || c, key: g.key, name: GOLD_NAME[g.key] || g.name, ...(g.unit === 'دلار' ? { price: fmtUsd(g.price), unit: g.unit } : tomanFmt(g.price)), chg: g.chg }; });
  let crypto = cryptoRows(d).map((r) => (r.usd == null || (r.sym === 'USDT' && r.toman)
    ? { kind: 'crypto', code: r.sym, tag: r.sym, name: r.name, ...tomanFmt(r.toman), chg: r.chg }
    : { kind: 'crypto', code: r.sym, tag: r.sym, name: r.name, price: '$' + fmtUsd(r.usd), unit: 'دلار', chg: r.chg }));
  if (only === 'crypto') { fiat = []; gold = []; } else if (only === 'fx') crypto = [];
  if (P) { fiat = fiat.filter((x) => P.fiat.has(x.code)); gold = gold.filter((x) => P.gold.has(x.key)); crypto = crypto.filter((x) => P.crypto.has(x.code)); }
  const items = fiat.concat(gold, crypto);
  const withHandle = showHandle !== false;
  const LT = (x) => '⁦' + x + '⁩';
  const sz = RATE_SIZES[size] || RATE_SIZES.auto, fixed = sz[1] > 0;
  // کاشی‌ها همیشه مربع‌اند و تا جای ممکن بزرگ؛ کادر بیرونی حداقل فضای خالی دارد
  const H0f = fixed ? Math.round(W0 * sz[2] / sz[1]) : 0, compactHead = fixed && H0f < 800;
  const TOP = compactHead ? 150 : (withHandle ? 214 : 176);
  const geo = (c) => { const Sw = (W0 - PAD * 2 - GAP * (c - 1)) / c, rows = Math.max(1, Math.ceil(items.length / c)), Sh = fixed ? (H0f - TOP - BOT - GAP * (rows - 1)) / rows : Infinity, S = Math.min(Sw, Sh); return { c, S, rows, H0: fixed ? H0f : Math.round(TOP + rows * (S + GAP) - GAP + BOT), empty: rows * c - items.length }; };
  let g;
  if (!fixed) g = geo(items.length <= 4 ? 2 : 3);
  else { let best = null; for (let c = 1; c <= Math.max(1, Math.min(6, items.length)); c++) { const x = geo(c), score = x.S * (1 - 0.14 * x.empty / (x.c * x.rows)); if (!best || score > best.score) best = Object.assign(x, { score }); } g = best; }
  const gridW = g.c * g.S + GAP * (g.c - 1), gridH = g.rows * g.S + GAP * (g.rows - 1);
  const gx0 = fixed ? (W0 - gridW) / 2 : PAD, gy0 = fixed ? TOP + Math.max(0, (g.H0 - TOP - BOT - gridH) / 2) : TOP;
  const S = g.S, pad = S * 0.07, nf = Math.max(26, Math.round(S * 0.072)), cf = Math.max(20, Math.round(S * 0.052)), chf = Math.max(24, Math.round(S * 0.064)), br = S * 0.115;
  const tile = (it, x, ty) => {
    let o = `<rect x="${x}" y="${ty + 6}" width="${S}" height="${S}" rx="${S * 0.095}" fill="#000" fill-opacity="${T.sh}"/><rect x="${x}" y="${ty}" width="${S}" height="${S}" rx="${S * 0.095}" fill="${T.card}" fill-opacity="${T.cardOp}"/>`;
    if (T.cardOp < 1) o += `<rect x="${x}" y="${ty}" width="${S}" height="${S}" rx="${S * 0.095}" fill="none" stroke="#fff" stroke-opacity="${T.ring}" stroke-width="2"/>`;
    const gc = it.kind === 'gold' ? '#F5B73B' : it.kind === 'crypto' ? '#34D399' : '#4C8DFF';
    o += `<circle cx="${x + pad + br}" cy="${ty + pad + br}" r="${br * 1.2}" fill="${gc}" fill-opacity="0.16"/><circle cx="${x + pad + br}" cy="${ty + pad + br + br * 0.08}" r="${br * 1.04}" fill="#000" fill-opacity="0.22"/>` + badgeG(it.kind, it.code, x + pad + br, ty + pad + br, br);
    const compact = S < 300; // کاشی‌های کوچک: نام زیر نشان می‌آد تا بریده نشه
    let rowY;
    if (compact) {
      o += txt(x + S - pad, ty + pad + br + cf * 0.36, it.tag, cf, { bold: true, anchor: 'end', fill: T.mu });
      o += txt(x + S - pad, ty + pad + br * 2 + nf * 1.25, clip(it.name, Math.max(6, Math.floor((S - pad * 2) / (nf * 0.5)))), nf, { bold: true, anchor: 'end', fill: T.tx });
      rowY = ty + S * 0.665;
    } else {
      const maxCh = Math.max(6, Math.floor((S - pad * 2 - br * 2 - 10) / (nf * 0.52)));
      o += txt(x + S - pad, ty + pad + nf * 0.95, clip(it.name, maxCh), nf, { bold: true, anchor: 'end', fill: T.tx });
      o += txt(x + S - pad, ty + pad + nf * 0.95 + cf * 1.4, it.tag, cf, { bold: true, anchor: 'end', fill: T.mu });
      rowY = ty + S * 0.585;
    }
    if (it.chg != null && Math.abs(it.chg) >= 0.005) {
      const up = it.chg > 0, col = up ? T.up : T.dn, a = chf * 0.62, bx = x + pad, by = rowY - a * 0.9;
      o += `<path d="${up ? `M${bx} ${by + a}l${a / 2} ${-a}l${a / 2} ${a}z` : `M${bx} ${by}l${a / 2} ${a}l${a / 2} ${-a}z`}" fill="${col}"/>`;
      o += txt(bx + a + 8, rowY, LT(Math.abs(it.chg).toFixed(2) + '%'), compact ? chf * 0.8 : chf, { bold: true, fill: col });
    }
    o += txt(x + S - pad, rowY, it.unit, compact ? cf * 0.85 : cf, { bold: true, anchor: 'end', fill: T.mu });
    const n = it.price.length, fs = Math.max(22, Math.min(S * 0.17, (S - pad * 2) / (n * 0.66)));
    o += txt(x + pad, ty + S - pad - S * 0.045, LT(it.price), fs, { bold: true, fill: T.tx });
    return o;
  };
  let body = '';
  items.forEach((it, i) => { body += tile(it, gx0 + (i % g.c) * (S + GAP), gy0 + Math.floor(i / g.c) * (S + GAP)); });
  let H0 = g.H0;
  if (!items.length) { body += `<rect x="${PAD}" y="${TOP}" width="${W0 - PAD * 2}" height="220" rx="46" fill="${T.card}" fill-opacity="${T.cardOp}"/>` + txt(W0 / 2, TOP + 126, 'اطلاعاتی در دسترس نیست', 36, { anchor: 'middle', bold: true, fill: T.mu }); H0 = fixed ? H0f : TOP + 244 + BOT; }
  const ink = T.tx, k = compactHead ? 0.82 : 1;
  // نشان نوشتاری: «Surpri3e» ساده + «FX» رنگی با یک خط زیرین کوتاه
  const tfs = compactHead ? 40 : 50, ty0 = compactHead ? 64 : 106;
  let inner = `<defs><linearGradient id="lgx" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${T.up}"/><stop offset="1" stop-color="${T.up}" stop-opacity="0"/></linearGradient></defs>` +
    `<text x="${PAD + 4}" y="${ty0}" font-family="${FF}" font-size="${tfs}" font-weight="700" letter-spacing="0.5" fill="${T.tx}" text-anchor="start">Surpri3e<tspan fill="${T.up}">FX</tspan></text>` +
    `<rect x="${PAD + 6}" y="${ty0 + 16}" width="${tfs * 3.1}" height="5" rx="2.5" fill="url(#lgx)"/>`;
  inner += txt(W0 - PAD - 4, compactHead ? 56 : 96, '‫' + st.date + '‬', compactHead ? 24 : 27, { bold: true, anchor: 'end', fill: T.mu }) + txt(W0 - PAD - 4, compactHead ? 90 : 134, '‫' + 'ساعت ' + st.time + '‬', compactHead ? 24 : 27, { bold: true, anchor: 'end', fill: T.mu });
  inner += body;
  if (withHandle) {
    // آیدی ربات: کوچیک، کم‌رنگ مثل تاریخ، سمت راست؛ لوگوی سیاه‌وسفید چسبیده به متن
    const fs2 = (compactHead ? 22 : 26), rx = W0 - PAD - 4, ry = compactHead ? 122 : 176, lr = fs2 * 0.46, lcx = rx - lr, lcy = ry - fs2 * 0.3;
    inner += `<circle cx="${lcx}" cy="${lcy}" r="${lr}" fill="${T.mu}"/><path transform="translate(${lcx} ${lcy}) scale(${lr})" d="M-0.64 -0.03 L0.62 -0.52 C0.68 -0.54 0.72 -0.5 0.70 -0.43 L0.49 0.55 C0.47 0.62 0.43 0.63 0.38 0.60 L0.12 0.41 L-0.02 0.55 C-0.07 0.60 -0.12 0.58 -0.13 0.52 L-0.18 0.27 L-0.62 0.11 C-0.69 0.09 -0.69 0.00 -0.64 -0.03 Z M-0.14 0.22 L0.43 -0.32 L-0.30 0.12 Z" fill="${T.bg[0]}"/>`;
    inner += txt(rx - lr * 2 - 8, ry, handle, fs2, { bold: true, anchor: 'end', fill: T.mu });
  }
  const CW = fixed ? sz[1] : W0, CH = fixed ? sz[2] : H0;
  const sc = fixed ? CW / W0 : 1, ox = 0, oy = 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CW}" height="${Math.round(CH)}" viewBox="0 0 ${CW} ${CH}"><defs><linearGradient id="rbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.bg[0]}"/><stop offset=".55" stop-color="${T.bg[1]}"/><stop offset="1" stop-color="${T.bg[2]}"/></linearGradient></defs><rect width="${CW}" height="${CH}" fill="url(#rbg)"/><g transform="translate(${ox.toFixed(2)} ${oy.toFixed(2)}) scale(${sc.toFixed(4)})">${inner}</g></svg>`;
}
// حداکثر ۲ ساخت هم‌زمان؛ بقیه توی صف (حداکثر ۱۰)، بیشتر از اون «busy» (ضد فشار)
let rrActive = 0; const rrQ = [];
export async function renderRates(opts) {
  if (rrActive >= 2) { if (rrQ.length >= 10) throw new Error('busy'); await new Promise((r) => rrQ.push(r)); }
  rrActive++;
  try { return await svgToPng(ratesSvg(opts)); }
  finally { rrActive--; const n = rrQ.shift(); if (n) n(); }
}

// END-OF-FILE lib/render.js

// ---------- بنر روزشمار قرعه‌کشی (بنر ادمین + عددهای زنده روی همون) ----------
let gvBanner = null;
function gvBannerUri() {
  if (gvBanner) return gvBanner;
  try { gvBanner = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(FONT_DIR, '..', 'gv-banner.jpg')).toString('base64'); } catch (e) { gvBanner = ''; }
  return gvBanner;
}
// left: میلی‌ثانیهٔ مونده؛ started: وقتش رسیده؛ sub: نوشتهٔ پایین
export function gvTimerSvg({ left, started, sub }) {
  const uri = gvBannerUri(); if (!uri) return null;
  const s = Math.max(0, Math.floor((left || 0) / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  const p2 = (n) => (n < 10 ? '0' : '') + n;
  const boxes = [[251, d, 'روز'], [519, h, 'ساعت'], [784, m, 'دقیقه']].map(([x, v, l]) =>
    `<rect x="${x - 3}" y="186" width="224" height="192" rx="38" fill="url(#gb)" stroke="#1d5fd8" stroke-width="3.5"/>` +
    `<text x="${x + 109}" y="305" font-family="Vazirmatn, DejaVu Sans, sans-serif" font-weight="700" font-size="${started ? 118 : 126}" fill="#0b1f5c" fill-opacity="${started ? 0.35 : 1}" text-anchor="middle">${p2(v)}</text>` +
    `<text x="${x + 109}" y="352" font-family="Vazirmatn, DejaVu Sans, sans-serif" font-weight="700" font-size="30" fill="#0b1f5c" text-anchor="middle">${l}</text>`).join('');
  const txt = String(sub || '').replace(/[<>&]/g, ' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1400" height="525" viewBox="0 0 1400 525">` +
    `<defs><linearGradient id="gb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e6efff"/></linearGradient>` +
    `<linearGradient id="gp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e3a96"/><stop offset="1" stop-color="#06174a"/></linearGradient></defs>` +
    `<image x="0" y="0" width="1400" height="525" xlink:href="${uri}" href="${uri}"/>` + boxes +
    `<rect x="410" y="394" width="500" height="92" rx="46" fill="url(#gp)" stroke="#5aaaff" stroke-opacity="0.75" stroke-width="3"/>` +
    `<text x="660" y="452" font-family="Vazirmatn, DejaVu Sans, sans-serif" font-weight="700" font-size="${txt.length > 22 ? 34 : 42}" fill="#ffffff" text-anchor="middle">${txt}</text></svg>`;
}
export async function renderGvTimer(o) { const svg = gvTimerSvg(o); return svg ? svgToPng(svg, 1400) : null; }
