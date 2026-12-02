// قیمت‌های بازار جهانی: جفت‌ارزهای فارکس، طلا و نفت، شاخص‌ها و سهام آمریکا
// منبع اصلی Yahoo Finance (بدون کلید)، جایگزین Stooq. جدا از نرخ‌های ایران ساخته شده تا کندی یکی روی اون یکی اثر نذاره.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const TTL_MS = 45e3;          // قیمت تا ۴۵ ثانیه از حافظه جواب داده می‌شه
const KEEP_MS = 30 * 60e3;    // اگه منبع قطع شد، آخرین نتیجهٔ سالم تا ۳۰ دقیقه نشون داده می‌شه
const STALE_MS = 10 * 60e3;

// [کلید ما، نماد Yahoo، نماد Stooq، اسم فارسی، دستهٔ نشان، کد نشان]
const L = [
  ['EURUSD', 'EURUSD=X', 'eurusd', 'یورو به دلار', 'fx', 'EUR'],
  ['GBPUSD', 'GBPUSD=X', 'gbpusd', 'پوند به دلار', 'fx', 'GBP'],
  ['USDJPY', 'USDJPY=X', 'usdjpy', 'دلار به ین', 'fx', 'JPY'],
  ['USDCHF', 'USDCHF=X', 'usdchf', 'دلار به فرانک', 'fx', 'CHF'],
  ['USDCAD', 'USDCAD=X', 'usdcad', 'دلار به دلار کانادا', 'fx', 'CAD'],
  ['AUDUSD', 'AUDUSD=X', 'audusd', 'دلار استرالیا به دلار', 'fx', 'AUD'],
  ['NZDUSD', 'NZDUSD=X', 'nzdusd', 'دلار نیوزیلند به دلار', 'fx', 'NZD'],
  ['EURGBP', 'EURGBP=X', 'eurgbp', 'یورو به پوند', 'fx', 'EUR'],
  ['EURJPY', 'EURJPY=X', 'eurjpy', 'یورو به ین', 'fx', 'EUR'],
  ['GBPJPY', 'GBPJPY=X', 'gbpjpy', 'پوند به ین', 'fx', 'GBP'],
  ['EURCHF', 'EURCHF=X', 'eurchf', 'یورو به فرانک', 'fx', 'EUR'],
  ['AUDJPY', 'AUDJPY=X', 'audjpy', 'دلار استرالیا به ین', 'fx', 'AUD'],
  ['USDTRY', 'USDTRY=X', 'usdtry', 'دلار به لیر', 'fx', 'TRY'],
  ['XAUUSD', 'GC=F', 'xauusd', 'طلا (انس)', 'gold', 'XAU'],
  ['XAGUSD', 'SI=F', 'xagusd', 'نقره (انس)', 'gold', 'XAG'],
  ['WTI', 'CL=F', 'cl.f', 'نفت خام آمریکا', 'x', 'WTI'],
  ['BRENT', 'BZ=F', 'lco.f', 'نفت برنت', 'x', 'BRT'],
  ['DXY', 'DX-Y.NYB', 'dx.f', 'شاخص دلار', 'x', 'DXY'],
  ['US500', '^GSPC', '^spx', 'اس‌اندپی ۵۰۰', 'x', 'SPX'],
  ['US100', '^NDX', '^ndx', 'نزدک ۱۰۰', 'x', 'NDX'],
  ['US30', '^DJI', '^dji', 'داوجونز', 'x', 'DJI'],
  ['DAX', '^GDAXI', '^dax', 'داکس آلمان', 'x', 'DAX'],
  ['VIX', '^VIX', '^vix', 'شاخص ترس', 'x', 'VIX'],
  ['AAPL', 'AAPL', 'aapl.us', 'اپل', 's', 'AAPL'],
  ['MSFT', 'MSFT', 'msft.us', 'مایکروسافت', 's', 'MSFT'],
  ['NVDA', 'NVDA', 'nvda.us', 'انویدیا', 's', 'NVDA'],
  ['TSLA', 'TSLA', 'tsla.us', 'تسلا', 's', 'TSLA'],
  ['AMZN', 'AMZN', 'amzn.us', 'آمازون', 's', 'AMZN'],
  ['GOOGL', 'GOOGL', 'googl.us', 'گوگل', 's', 'GOOG'],
  ['META', 'META', 'meta.us', 'متا', 's', 'META'],
  ['AMD', 'AMD', 'amd.us', 'ای‌ام‌دی', 's', 'AMD'],
  ['NFLX', 'NFLX', 'nflx.us', 'نتفلیکس', 's', 'NFLX'],
  ['JPM', 'JPM', 'jpm.us', 'جی‌پی‌مورگان', 's', 'JPM'],
  ['COIN', 'COIN', 'coin.us', 'کوین‌بیس', 's', 'COIN'],
  ['MSTR', 'MSTR', 'mstr.us', 'مایکرواستراتژی', 's', 'MSTR']
];
const GROUPS = [['fx', 'جفت‌ارزها'], ['gold', 'طلا و نقره'], ['x', 'نفت و شاخص‌ها'], ['s', 'سهام آمریکا']];
// جفت‌ارز سه‌ رقمی بعد از ممیز؛ ین و لیر دو رقم
const DEC = { USDJPY: 3, EURJPY: 3, GBPJPY: 3, AUDJPY: 3, USDTRY: 3, XAUUSD: 2, XAGUSD: 3, WTI: 2, BRENT: 2, US500: 2, US100: 2, US30: 2, DAX: 2, DXY: 3, VIX: 2 };

const num = (v) => { const n = typeof v === 'string' ? parseFloat(v) : v; return typeof n === 'number' && isFinite(n) ? n : null; };
const decOf = (key, kind, p) => (DEC[key] != null ? DEC[key] : kind === 'fx' ? (p < 20 ? 5 : 3) : 2);

async function getText(url, ms = 5500) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { signal: ac.signal, headers: { 'User-Agent': UA, Accept: 'application/json,text/csv,text/plain,*/*' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}

// ---- Yahoo: یک نماد در هر درخواست؛ دو آدرس به‌نوبت تا اگه یکی محدود شد اون یکی جواب بده ----
async function yahooOne(row, host) {
  const j = JSON.parse(await getText('https://' + host + '/v8/finance/chart/' + encodeURIComponent(row[1]) + '?interval=15m&range=1d'));
  const r = j && j.chart && j.chart.result && j.chart.result[0];
  const m = r && r.meta;
  const price = m && num(m.regularMarketPrice);
  if (!price || price <= 0) throw new Error('no price');
  const prev = num(m.chartPreviousClose != null ? m.chartPreviousClose : m.previousClose);
  const q = r.indicators && r.indicators.quote && r.indicators.quote[0];
  let spark = null;
  if (q && Array.isArray(q.close)) {
    const a = q.close.map(num).filter((x) => x != null);
    if (a.length > 5) { const n = 32, out = []; for (let i = 0; i < n; i++) out.push(+a[Math.round(i * (a.length - 1) / (n - 1))].toPrecision(7)); spark = out; }
  }
  return { price, prev, hi: num(m.regularMarketDayHigh), lo: num(m.regularMarketDayLow), spark };
}
async function fromYahoo() {
  const out = new Map(); let fails = 0;
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  let idx = 0;
  const worker = async () => {
    while (idx < L.length) {
      const row = L[idx++];
      let got = null;
      for (let h = 0; h < 2 && !got; h++) {
        try { got = await yahooOne(row, hosts[(idx + h) % 2]); } catch (e) { /* host بعدی */ }
      }
      if (got) out.set(row[0], got); else fails++;
    }
  };
  await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
  if (out.size < 5) throw new Error('yahoo ' + out.size + '/' + L.length);
  return out;
}

// ---- Stooq: یک درخواست برای همه؛ تغییر نسبت به قیمت باز شدن روز حساب می‌شه ----
async function fromStooq() {
  const url = 'https://stooq.com/q/l/?s=' + L.map((x) => encodeURIComponent(x[2])).join('+') + '&f=sd2t2ohlc&h&e=csv';
  const txt = await getText(url, 7000);
  const lines = txt.trim().split(/\r?\n/).slice(1);
  const bySym = new Map();
  for (const ln of lines) { const c = ln.split(','); if (c.length >= 7) bySym.set(c[0].toLowerCase(), c); }
  const out = new Map();
  for (const row of L) {
    const c = bySym.get(row[2].toLowerCase()); if (!c) continue;
    const o = num(c[3]), hi = num(c[4]), lo = num(c[5]), cl = num(c[6]);
    if (!cl || cl <= 0) continue;
    out.set(row[0], { price: cl, prev: o && o > 0 ? o : null, hi, lo, spark: null });
  }
  if (out.size < 5) throw new Error('stooq ' + out.size);
  return out;
}

let cache = null, inflight = null, lastErr = '';
async function build() {
  let map = null, src = '', errs = [];
  try { map = await fromYahoo(); src = 'yahoo'; } catch (e) { errs.push(String(e && e.message || e).slice(0, 60)); }
  if (!map || map.size < L.length * 0.6) {
    try {
      const s = await fromStooq();
      if (!map) { map = s; src = 'stooq'; }
      else { for (const [k, v] of s) if (!map.has(k)) map.set(k, v); src = 'yahoo+stooq'; }
    } catch (e) { errs.push(String(e && e.message || e).slice(0, 60)); }
  }
  lastErr = errs.join(' | ');
  if (!map || !map.size) throw new Error(lastErr || 'no data');
  const items = [];
  for (const [key, , , name, kind, code] of L) {
    const v = map.get(key); if (!v) continue;
    const chg = v.prev && v.prev > 0 ? +(((v.price - v.prev) / v.prev) * 100).toFixed(2) : null;
    const dec = decOf(key, kind, v.price);
    items.push({ key, name, g: kind, code, price: v.price, dec, chg, hi: v.hi, lo: v.lo, spark: v.spark });
  }
  return { at: Date.now(), src, items };
}

export async function getForex({ force = false } = {}) {
  if (force && cache && Date.now() - cache.at < 15e3) force = false; // اجبار به تازه‌سازی حداکثر هر ۱۵ ثانیه
  const fresh = cache && Date.now() - cache.at < TTL_MS;
  if (!force && fresh) return view(cache);
  if (!inflight) {
    inflight = build().then((d) => { cache = d; return d; }).catch((e) => {
      console.error('forex:', e && e.message);
      if (cache && Date.now() - cache.at < KEEP_MS) return cache;
      throw e;
    }).finally(() => { inflight = null; });
  }
  // اگه کش داریم و فقط کهنه شده، فوری جواب می‌دیم و پشت صحنه تازه می‌کنیم
  if (cache && !force && Date.now() - cache.at < KEEP_MS) { inflight.catch(() => {}); return view(cache); }
  return view(await inflight);
}
function view(d) {
  return { at: d.at, src: d.src, stale: Date.now() - d.at > STALE_MS, groups: GROUPS.map((g) => ({ k: g[0], name: g[1] })), items: d.items };
}
export const forexStatus = () => ({ at: cache ? cache.at : 0, count: cache ? cache.items.length : 0, src: cache ? cache.src : '', error: lastErr });
export const FOREX_KEYS = L.map((x) => x[0]);
