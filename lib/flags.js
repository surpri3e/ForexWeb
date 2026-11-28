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
  KWD: () => R(0, 0, 64, 22, '#007A3D') + R(0, 21, 64, 22, '#fff') + R(0, 42, 64, 22, '#CE1126') + '<path d="M0 0L24 21V43L0 64Z" fill="#000"/>'
};

// ---------- طلا و نقره ----------
const defs = (id, body) => `<defs>${body.replace(/@/g, id)}</defs>`;
function goldArt(code, id) {
  const gold = '<linearGradient id="@a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1B8"/><stop offset=".45" stop-color="#F2C23C"/><stop offset="1" stop-color="#B9831A"/></linearGradient>' +
    '<linearGradient id="@b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE48A"/><stop offset="1" stop-color="#E0A526"/></linearGradient>' +
    '<linearGradient id="@c" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#C98F1D"/><stop offset="1" stop-color="#9A6A0E"/></linearGradient>' +
    '<radialGradient id="@d" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#FFF8DC"/><stop offset="1" stop-color="#F6DE9B"/></radialGradient>';
  const silver = '<linearGradient id="@a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#C9D1DB"/><stop offset="1" stop-color="#8794A3"/></linearGradient>' +
    '<linearGradient id="@b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4F7FA"/><stop offset="1" stop-color="#AEB8C4"/></linearGradient>' +
    '<linearGradient id="@c" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8F9BAA"/><stop offset="1" stop-color="#6C7886"/></linearGradient>' +
    '<radialGradient id="@d" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#DCE3EA"/></radialGradient>';
  const ingot = (cx, cy, w, h) => { const x0 = cx - w / 2, x1 = cx + w / 2, k = w * 0.16, th = h * 0.55;
    return `<path d="M${x0 + k} ${cy - th}H${x1 - k}L${x1} ${cy}H${x0}z" fill="url(#${id}b)"/><path d="M${x0} ${cy}H${x1}V${cy + h - 2}a2 2 0 0 1-2 2H${x0 + 2}a2 2 0 0 1-2-2z" fill="url(#${id}a)"/><path d="M${x0} ${cy + h * 0.62}H${x1}V${cy + h - 2}a2 2 0 0 1-2 2H${x0 + 2}a2 2 0 0 1-2-2z" fill="url(#${id}c)" fill-opacity=".55"/><path d="M${x0 + k + 2} ${cy - th + 2}H${x1 - k - 6}" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/><path d="M${x0 + 3} ${cy + 3}V${cy + h * 0.5}" stroke="#fff" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/>`; };
  const pile = () => ingot(32, 22, 26, 11) + ingot(19, 38, 26, 11) + ingot(45, 38, 26, 11);
  if (code === 'COIN') {
    let ticks = '';
    for (let i = 0; i < 36; i++) { const a = i * 10 * Math.PI / 180; ticks += `<line x1="${(32 + 27 * Math.cos(a)).toFixed(2)}" y1="${(32 + 27 * Math.sin(a)).toFixed(2)}" x2="${(32 + 30 * Math.cos(a)).toFixed(2)}" y2="${(32 + 30 * Math.sin(a)).toFixed(2)}" stroke="#A9740F" stroke-opacity=".55" stroke-width="1.3"/>`; }
    return defs(id, gold) + CIR(32, 32, 32, `url(#${id}a)`) + ticks + CIR(32, 32, 24.5, 'none', 'stroke="#fff" stroke-opacity=".7" stroke-width="1.6"') + CIR(32, 32, 21, `url(#${id}b)`) +
      `<g fill="#A9740F" fill-opacity=".85"><rect x="24" y="24" width="16" height="16" transform="rotate(45 32 32)"/><rect x="24" y="24" width="16" height="16"/></g><g fill="#FFF0B3"><rect x="27" y="27" width="10" height="10" transform="rotate(45 32 32)"/><rect x="27" y="27" width="10" height="10"/></g>` + CIR(32, 32, 3, '#A9740F') +
      `<path d="M14 22a21 21 0 0 1 14-9" stroke="#fff" stroke-opacity=".8" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  }
  if (code === 'XAG') return defs(id, silver) + CIR(32, 32, 32, `url(#${id}d)`) + pile();
  if (code === 'XAU') return defs(id, gold) + CIR(32, 32, 32, `url(#${id}d)`) + ingot(32, 26, 42, 18) + `<text x="32" y="41" font-family="Vazirmatn, DejaVu Sans, sans-serif" font-weight="800" font-size="12" fill="#7A520A" text-anchor="middle">Au</text>`;
  return defs(id, gold) + CIR(32, 32, 32, `url(#${id}d)`) + pile();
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
  TON: { bg: '#0098EA', g: () => `<path d="M17.5 19h29c1.4 0 2 1.5 1.2 2.6L33.5 46.4a1.7 1.7 0 0 1-3 0L16.3 21.6C15.5 20.5 16.1 19 17.5 19z" fill="none" stroke="${W_}" stroke-width="3.4" stroke-linejoin="round"/><path d="M32 21v27" stroke="${W_}" stroke-width="3.4"/>` },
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
    const c = CRYPTO[code];
    inner = c ? CIR(32, 32, 32, c.bg) + c.g().replace(/id="solg"/g, `id="${id}s"`).replace(/url\(#solg\)/g, `url(#${id}s)`)
      : CIR(32, 32, 32, '#5B6B7A') + `<text x="32" y="40" font-family="Vazirmatn, DejaVu Sans, sans-serif" font-weight="700" font-size="${code.length > 3 ? 20 : 24}" fill="#fff" text-anchor="middle">${code.slice(0, 4)}</text>`;
  } else {
    const f = FLAGS[code];
    inner = f ? f() : CIR(32, 32, 32, '#8A96A3') + `<text x="32" y="40" font-family="Vazirmatn, DejaVu Sans, sans-serif" font-weight="700" font-size="24" fill="#fff" text-anchor="middle">${String(code).slice(0, 3)}</text>`;
  }
  return `<g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s.toFixed(4)})"><clipPath id="${id}c"><circle cx="32" cy="32" r="32"/></clipPath><g clip-path="url(#${id}c)">${inner}</g>` +
    `<circle cx="32" cy="32" r="31.4" fill="none" stroke="#000" stroke-opacity=".10" stroke-width="1.2"/></g>`;
}

// SVG مستقل (برای <img> توی سایت)
export function badgeSvg(kind, code) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">${badgeG(kind, code, 32, 32, 32)}</svg>`;
}
export const hasFlag = (code) => Object.prototype.hasOwnProperty.call(FLAGS, code);

// END-OF-FILE lib/flags.js
