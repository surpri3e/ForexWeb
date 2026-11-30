// پرچم‌ها و نشان‌های گرد برای کارت نرخ‌ها (هم توی عکس ربات، هم توی سایت)
// همه‌چیز توی یک بوم ۶۴×۶۴ کشیده می‌شه و با دایره بریده می‌شه؛ هیچ فایل بیرونی لازم نیست.

const R = (x, y, w, h, f) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
const CIR = (x, y, r, f, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${extra}/>`;
function star(cx, cy, r, f, rot = -90) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = (rot + i * 36) * Math.PI / 180, rr = i % 2 ? r * 0.382 : r;
    pts.push((cx + rr * Math.cos(a)).toFixed(2) + ',' + (cy + rr * Math.sin(a)).toFixed(2));
  }
  return `<polygon points="${pts.join(' ')}" fill="${f}"/>`;
}

const FLAGS = {
  USD: () => {
    let s = R(0, 0, 64, 64, '#fff');
    for (let i = 0; i < 7; i++) s += R(0, i * 9.14, 64, 4.57, '#B22234');
    s += R(0, 0, 34, 32, '#3C3B6E');
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) s += CIR(5 + c * 8, 6 + r * 9, 1.7, '#fff');
    return s;
  },
  EUR: () => {
    let s = R(0, 0, 64, 64, '#003399');
    for (let i = 0; i < 12; i++) { const a = i * 30 * Math.PI / 180; s += star(32 + 19 * Math.sin(a), 32 - 19 * Math.cos(a), 3.6, '#FFCC00'); }
    return s;
  },
  GBP: () => R(0, 0, 64, 64, '#012169') +
    '<path d="M-4 -4L68 68M68 -4L-4 68" stroke="#fff" stroke-width="12"/><path d="M-4 -4L68 68M68 -4L-4 68" stroke="#C8102E" stroke-width="4"/>' +
    R(0, 24, 64, 16, '#fff') + R(24, 0, 16, 64, '#fff') + R(0, 27, 64, 10, '#C8102E') + R(27, 0, 10, 64, '#C8102E'),
  CHF: () => R(0, 0, 64, 64, '#D52B1E') + R(27, 14, 10, 36, '#fff') + R(14, 27, 36, 10, '#fff'),
  CAD: () => R(0, 0, 64, 64, '#fff') + R(0, 0, 16, 64, '#D80621') + R(48, 0, 16, 64, '#D80621') +
    '<path d="M32 14l3.6 7.4 4-1.6-1.6 9.2 5-4.4 1.4 3.2 4-.6-1.8 5.6 2.2 1.2-9.4 7.6.8 3.6-7.2-.8v8.2h-2.2v-8.2l-7.2.8.8-3.6-9.4-7.6 2.2-1.2-1.8-5.6 4 .6 1.4-3.2 5 4.4-1.6-9.2 4 1.6z" fill="#D80621"/>',
  TRY: () => R(0, 0, 64, 64, '#E30A17') + CIR(26, 32, 14, '#fff') + CIR(30, 32, 11.2, '#E30A17') + star(41, 32, 6.4, '#fff', 0),
  RUB: () => R(0, 0, 64, 22, '#fff') + R(0, 21, 64, 22, '#0039A6') + R(0, 42, 64, 22, '#D52B1E'),
  INR: () => R(0, 0, 64, 22, '#FF9933') + R(0, 21, 64, 22, '#fff') + R(0, 42, 64, 22, '#138808') +
    CIR(32, 32, 7, 'none', 'stroke="#000080" stroke-width="1.8"') + CIR(32, 32, 1.4, '#000080'),
  CNY: () => R(0, 0, 64, 64, '#DE2910') + star(17, 19, 10, '#FFDE00') + star(32, 8, 3.2, '#FFDE00', -70) + star(38, 15, 3.2, '#FFDE00', -50) + star(38, 24, 3.2, '#FFDE00', -20) + star(32, 31, 3.2, '#FFDE00', 0),
  IQD: () => R(0, 0, 64, 22, '#CE1126') + R(0, 21, 64, 22, '#fff') + R(0, 42, 64, 22, '#000') + R(18, 28, 28, 8, 'none') + '<rect x="19" y="28.5" width="26" height="7" rx="2" fill="#007A3D"/>',
  AED: () => R(0, 0, 64, 64, '#fff') + R(0, 0, 64, 22, '#00732F') + R(0, 42, 64, 22, '#000') + R(0, 0, 18, 64, '#FF0000'),
  AFN: () => R(0, 0, 22, 64, '#000') + R(21, 0, 22, 64, '#BE0000') + R(42, 0, 22, 64, '#007A36') + CIR(32, 32, 9, 'none', 'stroke="#fff" stroke-width="2.4"') + CIR(32, 32, 3, '#fff'),
  JPY: () => R(0, 0, 64, 64, '#fff') + CIR(32, 32, 14, '#BC002D'),
  AUD: () => R(0, 0, 64, 64, '#012169') + '<g transform="scale(.5)">' + R(0, 0, 64, 64, '#012169') + '<path d="M-4 -4L68 68M68 -4L-4 68" stroke="#fff" stroke-width="12"/><path d="M-4 -4L68 68M68 -4L-4 68" stroke="#C8102E" stroke-width="5"/>' + R(0, 24, 64, 16, '#fff') + R(24, 0, 16, 64, '#fff') + R(0, 27, 64, 10, '#C8102E') + R(27, 0, 10, 64, '#C8102E') + '</g>' +
    star(16, 46, 8, '#fff') + star(47, 12, 4, '#fff') + star(55, 28, 4, '#fff') + star(40, 31, 4, '#fff') + star(47, 50, 4, '#fff') + star(52, 38, 2.6, '#fff'),
  NZD: () => R(0, 0, 64, 64, '#012169') + '<g transform="scale(.5)">' + R(0, 0, 64, 64, '#012169') + '<path d="M-4 -4L68 68M68 -4L-4 68" stroke="#fff" stroke-width="12"/><path d="M-4 -4L68 68M68 -4L-4 68" stroke="#C8102E" stroke-width="5"/>' + R(0, 24, 64, 16, '#fff') + R(24, 0, 16, 64, '#fff') + R(0, 27, 64, 10, '#C8102E') + R(27, 0, 10, 64, '#C8102E') + '</g>' +
    star(47, 12, 4.6, '#C8102E') + star(55, 30, 4.6, '#C8102E') + star(40, 33, 4.6, '#C8102E') + star(48, 50, 4.6, '#C8102E'),
  KWD: () => R(0, 0, 64, 22, '#007A3D') + R(0, 21, 64, 22, '#fff') + R(0, 42, 64, 22, '#CE1126') + '<path d="M0 0L24 21V43L0 64Z" fill="#000"/>'
};

// ---------- طلا و نقره ----------
// پس‌زمینهٔ تیره (گرم یا نقره‌ای) + شمش و سکهٔ براق؛ هر کدوم شکل جدا دارن تا اشتباه نشن:
// COIN سکه | XAU انس (شمش بزرگ Au) | G18 طلای ۱۸ (شمش 18K) | MSG مثقال (قطعهٔ طلا) | XAG نقره (شمش Ag)
const defs = (id, body) => `<defs>${body.replace(/@/g, id)}</defs>`;
function goldArt(code, id) {
  const silver = code === 'XAG';
  const T = silver
    ? { bg0: '#3B4757', bg1: '#161C26', l: '#FFFFFF', m: '#D5DCE6', d: '#8C99AB', dd: '#5A6677', ink: '#3A4554', rim: '#C9D2DE' }
    : { bg0: '#4A3516', bg1: '#1A1209', l: '#FFF3BF', m: '#F6CB4A', d: '#D39A1C', dd: '#8F5E0B', ink: '#6B440A', rim: '#F0C14B' };
  const grads = `<radialGradient id="@bg" cx=".35" cy=".25" r=".95"><stop offset="0" stop-color="${T.bg0}"/><stop offset="1" stop-color="${T.bg1}"/></radialGradient>` +
    `<linearGradient id="@t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.l}"/><stop offset="1" stop-color="${T.m}"/></linearGradient>` +
    `<linearGradient id="@f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.m}"/><stop offset=".55" stop-color="${T.d}"/><stop offset="1" stop-color="${T.dd}"/></linearGradient>` +
    `<linearGradient id="@s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${T.l}"/><stop offset=".5" stop-color="${T.m}"/><stop offset="1" stop-color="${T.dd}"/></linearGradient>`;
  const base = defs(id, grads) + CIR(32, 32, 32, `url(#${id}bg)`) + CIR(32, 32, 29.5, 'none', `stroke="${T.rim}" stroke-opacity=".35" stroke-width="1.2"`);
  // شمش: روی (روشن) + جلو (ذوزنقه) + برق کناری؛ cx,cy مرکز بدنهٔ جلو
  const bar = (cx, cy, w, h, label, fs) => {
    const x0 = cx - w / 2, x1 = cx + w / 2, k = w * 0.09, tt = h * 0.5, dx = w * 0.14;
    return `<path d="M${x0 + k + dx} ${cy - h / 2 - tt}H${x1 - k - dx}L${x1 - k} ${cy - h / 2}H${x0 + k}z" fill="url(#${id}t)"/>` +
      `<path d="M${x0 + k} ${cy - h / 2}H${x1 - k}L${x1} ${cy + h / 2 - 1.5}a1.5 1.5 0 0 1-1.5 1.5H${x0 + 1.5}a1.5 1.5 0 0 1-1.5-1.5z" fill="url(#${id}f)"/>` +
      `<path d="M${x0 + k + 1.5} ${cy - h / 2 + 1.6}H${x1 - k - 1.5}" stroke="#fff" stroke-opacity=".55" stroke-width="1.2" stroke-linecap="round"/>` +
      `<path d="M${x0 + k + dx + 2} ${cy - h / 2 - tt + 1.8}H${x1 - k - dx - 5}" stroke="#fff" stroke-opacity=".8" stroke-width="1.4" stroke-linecap="round"/>` +
      (label ? `<text x="${cx}" y="${cy + fs * 0.36}" font-family="Vazirmatn, DejaVu Sans, sans-serif" font-weight="800" font-size="${fs}" fill="${T.ink}" fill-opacity=".92" text-anchor="middle">${label}</text>` : '');
  };
  if (code === 'COIN') {
    let ticks = '';
    for (let i = 0; i < 44; i++) { const a = i * (360 / 44) * Math.PI / 180; ticks += `<line x1="${(32 + 26 * Math.cos(a)).toFixed(2)}" y1="${(32 + 26 * Math.sin(a)).toFixed(2)}" x2="${(32 + 29.2 * Math.cos(a)).toFixed(2)}" y2="${(32 + 29.2 * Math.sin(a)).toFixed(2)}" stroke="${T.dd}" stroke-opacity=".6" stroke-width="1.1"/>`; }
    return base + CIR(32, 32, 28.6, `url(#${id}s)`) + ticks + CIR(32, 32, 23.4, 'none', `stroke="${T.l}" stroke-opacity=".8" stroke-width="1.5"`) + CIR(32, 32, 21.2, `url(#${id}t)`) +
      `<g fill="${T.d}"><rect x="23.5" y="23.5" width="17" height="17" rx="1.5"/><rect x="23.5" y="23.5" width="17" height="17" rx="1.5" transform="rotate(45 32 32)"/></g>` +
      `<g fill="${T.l}"><rect x="26.4" y="26.4" width="11.2" height="11.2" rx="1" transform="rotate(45 32 32)"/><rect x="26.4" y="26.4" width="11.2" height="11.2" rx="1"/></g>` + CIR(32, 32, 3.4, T.dd) +
      `<path d="M13.5 24a20.5 20.5 0 0 1 12.5-10" stroke="#fff" stroke-opacity=".9" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  }
  if (code === 'XAU') return base + bar(32, 37, 46, 17, 'Au', 12.5) + `<text x="32" y="17" font-family="Vazirmatn, DejaVu Sans, sans-serif" font-weight="700" font-size="7" fill="${T.l}" fill-opacity=".85" text-anchor="middle">31.1 g</text>`;
  if (code === 'XAG') return base + bar(32, 37, 46, 17, 'Ag', 12.5);
  if (code === 'G18') return base + bar(32, 38, 38, 15, '18K', 10.5) + `<circle cx="47" cy="17" r="1.6" fill="${T.l}" fill-opacity=".9"/><circle cx="19" cy="21" r="1.1" fill="${T.l}" fill-opacity=".7"/>`;
  if (code === 'MSG') { // مثقال: چند قطعهٔ کوچک طلا روی هم
    const nug = (x, y, w, h) => `<path d="M${x} ${y + h * 0.6}l${w * 0.18} ${-h * 0.5}l${w * 0.4} ${-h * 0.1}l${w * 0.32} ${h * 0.25}l${w * 0.1} ${h * 0.5}l${-w * 0.25} ${h * 0.35}l${-w * 0.5} ${h * 0.05}z" fill="url(#${id}s)"/><path d="M${x + w * 0.22} ${y + h * 0.18}l${w * 0.3} ${-h * 0.06}" stroke="#fff" stroke-opacity=".85" stroke-width="1.5" stroke-linecap="round"/>`;
    return base + nug(10, 30, 30, 20) + nug(28, 26, 28, 22) + nug(19, 40, 28, 16);
  }
  return base + bar(32, 37, 44, 16, '', 0) + bar(32, 24, 28, 12, '', 0);
}

// ---------- لوگوی ارزهای دیجیتال (کشیدهٔ خودمون) ----------
const W_ = '#fff';
const CRYPTO = {
  BTC: { bg: '#F7931A', g: () => `<g transform="rotate(14 32 32)"><rect x="27" y="11" width="3.4" height="8" fill="${W_}"/><rect x="34" y="11" width="3.4" height="8" fill="${W_}"/><rect x="27" y="45" width="3.4" height="8" fill="${W_}"/><rect x="34" y="45" width="3.4" height="8" fill="${W_}"/><path fill-rule="evenodd" fill="${W_}" d="M22 18h13c5.4 0 8.6 2.6 8.6 6.6 0 3-1.8 5.2-4.8 6 3.6.7 6 3.1 6 6.7 0 4.8-3.8 7.7-10 7.7H22zM28.4 23.6v5.6h5.6c2.4 0 3.7-1 3.7-2.8s-1.3-2.8-3.7-2.8zM28.4 34.4v6.2h6.4c2.6 0 4.2-1.2 4.2-3.1s-1.6-3.1-4.2-3.1z"/></g>` },
  ETH: { bg: '#627EEA', g: () => `<path d="M32 10l13.5 22.2L32 28z" fill="${W_}" fill-opacity=".95"/><path d="M32 10L18.5 32.2 32 28z" fill="${W_}" fill-opacity=".6"/><path d="M32 54l13.5-19L32 42.4z" fill="${W_}" fill-opacity=".95"/><path d="M32 54L18.5 35l13.5 7.4z" fill="${W_}" fill-opacity=".6"/><path d="M32 29.4l13.5 4.5L32 40.6z" fill="${W_}" fill-opacity=".72"/><path d="M32 29.4L18.5 33.9 32 40.6z" fill="${W_}" fill-opacity=".45"/>` },
  USDT: { bg: '#26A17B', g: () => `<rect x="17" y="16" width="30" height="7" rx="1.6" fill="${W_}"/><rect x="29" y="22" width="6.4" height="28" fill="${W_}"/><ellipse cx="32" cy="31" rx="15" ry="4.6" fill="none" stroke="${W_}" stroke-width="3.2"/>` },
  USDC: { bg: '#2775CA', g: () => `<circle cx="32" cy="32" r="15" fill="none" stroke="${W_}" stroke-width="3.6"/><text x="32" y="38" font-family="Vazirmatn, DejaVu Sans, sans-serif" font-weight="800" font-size="19" fill="${W_}" text-anchor="middle">$</text>` },
  BNB: { bg: '#F3BA2F', g: () => `<g fill="#1E2329"><path d="M32 12l7 7-4.4 4.4L32 20.8l-2.6 2.6L25 19z"/><path d="M32 52l-7-7 4.4-4.4 2.6 2.6 2.6-2.6L39 45z"/><path d="M12 32l7-7 4.4 4.4L20.8 32l2.6 2.6L19 39z"/><path d="M52 32l-7 7-4.4-4.4L43.2 32l-2.6-2.6L45 25z"/><path d="M32 26.4l5.6 5.6-5.6 5.6-5.6-5.6z"/></g>` },
  SOL: { bg: '#14151B', g: () => `<defs><linearGradient id="solg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9945FF"/><stop offset="1" stop-color="#14F195"/></linearGradient></defs><path d="M19 38.6a1.2 1.2 0 0 1 .85-.35h26.3c.75 0 1.1.9.6 1.4l-5.2 5.2a1.2 1.2 0 0 1-.85.35H15.4c-.75 0-1.1-.9-.6-1.4z" fill="url(#solg)"/><path d="M19 18.9a1.2 1.2 0 0 1 .85-.35h26.3c.75 0 1.1.9.6 1.4l-5.2 5.2a1.2 1.2 0 0 1-.85.35H15.4c-.75 0-1.1-.9-.6-1.4z" fill="url(#solg)" transform="translate(0 1)"/><path d="M40.9 28.6a1.2 1.2 0 0 0-.85-.35H13.75c-.75 0-1.1.9-.6 1.4l5.2 5.2c.22.22.52.35.85.35h26.3c.75 0 1.1-.9.6-1.4z" fill="url(#solg)" transform="translate(3 -.5)"/>` },
  XRP: { bg: '#23292F', g: () => `<path d="M17 19h6c2 4.4 5.2 7.4 9 7.4s7-3 9-7.4h6c-2.6 6.6-7.8 11-15 11s-12.4-4.4-15-11z" fill="${W_}"/><path d="M17 45h6c2-4.4 5.2-7.4 9-7.4s7 3 9 7.4h6c-2.6-6.6-7.8-11-15-11s-12.4 4.4-15 11z" fill="${W_}"/>` },
  TRX: { bg: '#EF0027', g: () => `<path d="M15 18l32 5.6-15 25z" fill="none" stroke="${W_}" stroke-width="3.4" stroke-linejoin="round"/><path d="M15 18l17.5 17M47 23.6L32.5 35" stroke="${W_}" stroke-width="3.2" fill="none" stroke-linecap="round"/>` },
  DOGE: { bg: '#C2A633', g: () => `<text x="32" y="43" font-family="Vazirmatn, DejaVu Sans, sans-serif" font-weight="800" font-size="34" fill="${W_}" text-anchor="middle">Ð</text>` },
  ADA: { bg: '#0033AD', g: () => { let o = `<circle cx="32" cy="32" r="3.6" fill="${W_}"/>`; for (let i = 0; i < 6; i++) { const a = i * 60 * Math.PI / 180, b = a + 30 * Math.PI / 180; o += `<circle cx="${(32 + 10 * Math.cos(a)).toFixed(1)}" cy="${(32 + 10 * Math.sin(a)).toFixed(1)}" r="2.5" fill="${W_}"/><circle cx="${(32 + 19 * Math.cos(b)).toFixed(1)}" cy="${(32 + 19 * Math.sin(b)).toFixed(1)}" r="2" fill="${W_}" fill-opacity=".8"/>`; } return o; } },
  GRAM: { bg: '#0A7BE8', g: () => `<defs><linearGradient id="gramg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#37B8FF"/><stop offset="1" stop-color="#0064D9"/></linearGradient></defs><circle cx="32" cy="32" r="32" fill="url(#gramg)"/><path d="M18 20.5h28c1.6 0 2.5 1.7 1.6 3L33.4 46.2c-.7 1.1-2.1 1.1-2.8 0L16.4 23.5c-.9-1.3 0-3 1.6-3z" fill="${W_}"/><path d="M32 24v17" stroke="#0A74E0" stroke-width="3.2" stroke-linecap="round"/><path d="M22.5 25.6l9.5 12.6 9.5-12.6" fill="none" stroke="#0A74E0" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" opacity=".55"/>` },
  LTC: { bg: '#345D9D', g: () => `<path d="M25 49l3-12-5 1.6 1-3.8 5-1.6 4-16h6.6l-3.4 13.8 5-1.6-1 3.8-5.2 1.7-1.6 6.4h14l-1.4 5.7z" fill="${W_}"/>` },
  AVAX: { bg: '#E84142', g: () => `<path d="M24 46h-8l16-28 4.6 8z" fill="${W_}"/><path d="M48 46H33.6l5.6-9.6h8.8z" fill="${W_}" transform="translate(-1.4 0)"/>` },
  LINK: { bg: '#2A5ADA', g: () => `<path d="M32 13l17 9.8v18.4L32 51 15 41.2V22.8z" fill="none" stroke="${W_}" stroke-width="3.6" stroke-linejoin="round"/><path d="M32 22l8.5 4.9v9.8L32 41.6l-8.5-4.9v-9.8z" fill="${W_}"/>` },
  DOT: { bg: '#E6007A', g: () => `<ellipse cx="32" cy="19" rx="5" ry="7" fill="${W_}"/><ellipse cx="32" cy="45" rx="5" ry="7" fill="${W_}"/><ellipse cx="19.5" cy="26" rx="5" ry="7" fill="${W_}" transform="rotate(60 19.5 26)"/><ellipse cx="44.5" cy="38" rx="5" ry="7" fill="${W_}" transform="rotate(60 44.5 38)"/><ellipse cx="44.5" cy="26" rx="5" ry="7" fill="${W_}" transform="rotate(-60 44.5 26)"/><ellipse cx="19.5" cy="38" rx="5" ry="7" fill="${W_}" transform="rotate(-60 19.5 38)"/>` },
  BCH: { bg: '#8DC351', g: () => `<text x="32" y="43" font-family="Vazirmatn, DejaVu Sans, sans-serif" font-weight="800" font-size="30" fill="${W_}" text-anchor="middle">₿</text>` },
  XLM: { bg: '#14B6E7', g: () => `<circle cx="32" cy="32" r="12" fill="none" stroke="${W_}" stroke-width="3.4"/><path d="M14 24l36-8M14 40l36-8" stroke="${W_}" stroke-width="3" stroke-linecap="round"/>` },
  SHIB: { bg: '#F00500', g: () => `<path d="M20 22l6 6 6-4 6 4 6-6v16c0 6-5 10-12 10s-12-4-12-10z" fill="${W_}"/>` }
};

let uid = 0;
// خروجی: یک <g> آمادهٔ جاگذاری توی SVG (مرکز (cx,cy)، شعاع r)
export function badgeG(kind, code, cx, cy, r) {
  const id = 'fl' + (++uid), s = (r * 2) / 64, tx = cx - r, ty = cy - r;
  let inner;
  if (kind === 'gold') inner = goldArt(code, id);
  else if (kind === 'crypto') {
    const c = CRYPTO[code === 'TON' ? 'GRAM' : code];
    inner = c ? CIR(32, 32, 32, c.bg) + c.g().replace(/id="(solg|gramg)"/g, `id="${id}s"`).replace(/url\(#(solg|gramg)\)/g, `url(#${id}s)`)
      : CIR(32, 32, 32, '#5B6B7A') + `<text x="32" y="40" font-family="Vazirmatn, DejaVu Sans, sans-serif" font-weight="700" font-size="${code.length > 3 ? 20 : 24}" fill="#fff" text-anchor="middle">${code.slice(0, 4)}</text>`;
  } else {
    const f = FLAGS[code];
    inner = f ? f() : CIR(32, 32, 32, '#8A96A3') + `<text x="32" y="40" font-family="Vazirmatn, DejaVu Sans, sans-serif" font-weight="700" font-size="24" fill="#fff" text-anchor="middle">${String(code).slice(0, 3)}</text>`;
  }
  return `<g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s.toFixed(4)})"><clipPath id="${id}k"><circle cx="32" cy="32" r="32"/></clipPath><g clip-path="url(#${id}k)">${inner}</g>` +
    `<defs><linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".5" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/></linearGradient></defs>` +
    `<g clip-path="url(#${id}k)"><ellipse cx="32" cy="12" rx="27" ry="17" fill="url(#${id}h)"/></g>` +
    `<circle cx="32" cy="32" r="30.6" fill="none" stroke="url(#${id}r)" stroke-width="2.4"/><circle cx="32" cy="32" r="31.6" fill="none" stroke="#000" stroke-opacity=".14" stroke-width=".8"/></g>`;
}

// SVG مستقل (برای <img> توی سایت)
export function badgeSvg(kind, code) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">${badgeG(kind, code, 32, 32, 32)}</svg>`;
}
export const hasFlag = (code) => Object.prototype.hasOwnProperty.call(FLAGS, code);

// END-OF-FILE lib/flags.js
