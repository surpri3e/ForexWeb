import fs from 'fs';
import express from 'express';
import crypto from 'crypto';
import { rateLimit } from '../lib/limit.js';
import { sql, getAuth } from '../lib/db.js';

// Economic calendar proxy. The server (not each visitor) pulls the free Forex Factory feed
// published by Fair Economy, validates it and serves a cached copy.
//  - a failed/odd refresh NEVER replaces the last good data
//  - the last good copy is also saved in the database, so a restart / sleeping server keeps serving it
//  - when the source cannot be reached from the host, the admin can import the JSON by hand
//  - data older than STALE_MS is flagged stale; older than EXPIRE_MS is withheld completely
const BASES = (process.env.NEWS_FEED_BASE || 'https://nfs.faireconomy.media,https://cdn-nfs.faireconomy.media')
  .split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
const IMPACTS = new Set(['High', 'Medium', 'Low', 'Holiday']);
const REFRESH_MS = 30 * 60 * 1000;
const STALE_MS = 3 * 60 * 60 * 1000;
const EXPIRE_MS = 24 * 60 * 60 * 1000 * 3; // a manual import may be a day or two old; users still get the stale warning after 3h
const UAS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
];

let cache = { events: [], updatedAt: 0, source: 'none' };
let state = { lastError: null, failCount: 0, lastTry: 0 };
let nextInfo = { count: 0, error: null, at: 0 }; // وضعیت آخرین گرفتن اخبار هفتهٔ بعد
let refreshing = null;
let retryTimer = null;

export function normalize(raw) {
  if (raw && !Array.isArray(raw) && Array.isArray(raw.events)) {
    // already normalized (our own format)
    raw = raw.events.map((e) => ({ title: e.t, country: e.c, date: new Date(e.d).toISOString(), impact: e.i, forecast: e.f, previous: e.p }));
  }
  if (!Array.isArray(raw)) throw new Error('not_array');
  const out = [];
  let bad = 0;
  for (const r of raw) {
    const d = Date.parse(r && r.date);
    if (!r || typeof r.title !== 'string' || typeof r.country !== 'string' || !IMPACTS.has(r.impact) || Number.isNaN(d)) { bad++; continue; }
    out.push({
      id: crypto.createHash('sha1').update(r.title + '|' + r.country + '|' + r.date).digest('hex').slice(0, 12),
      t: r.title.slice(0, 120),
      c: r.country.slice(0, 8),
      d,
      i: r.impact,
      f: String(r.forecast ?? '').slice(0, 32),
      p: String(r.previous ?? '').slice(0, 32)
    });
  }
  if (raw.length && bad / raw.length > 0.2) throw new Error('too_many_invalid');
  return out;
}

async function getJson(url, attempt) {
  const ac = new AbortController();
  const to = setTimeout(() => ac.abort(), 10000);
  try {
    const r = await fetch(url, {
      signal: ac.signal,
      headers: { 'User-Agent': UAS[attempt % UAS.length], Accept: 'application/json,text/plain,*/*', 'Accept-Language': 'en-US,en;q=0.9', Referer: 'https://www.forexfactory.com/' }
    });
    if (!r.ok) throw new Error('http_' + r.status); // ۴۲۹/۴۰۳ یعنی منبع جلوی تکرار درخواست رو گرفته؛ پایین‌تر عقب‌نشینی می‌کنیم
    const text = await r.text();
    try { return JSON.parse(text); } catch { throw new Error('not_json'); }
  } finally { clearTimeout(to); }
}

// try every mirror, twice, with a different User-Agent each time
async function fetchWeek(file) {
  let err = new Error('no_source');
  for (let a = 0; a < 2; a++) {
    let blocked = false;
    for (const base of BASES) {
      try { return await getJson(base + '/' + file, a); } catch (e) { err = e; if (/http_(429|403)/.test(String(e.message))) blocked = true; }
    }
    if (blocked) break; // منبع تکرار درخواست رو نمی‌پذیره؛ دوباره زدن فقط بدترش می‌کنه
  }
  throw err;
}

// ذخیرهٔ خبرها توی دیتابیس فقط هر ۳ ساعت یک بار (برای بعد از ری‌استارت)؛ هر ۳۰ دقیقه نوشتن دیتابیس رایگان Neon رو بیدار نگه می‌داشت
const NEWS_FILE = process.env.SFX_NEWS_FILE || '/tmp/sfx_news.json';
function persistFile() { try { fs.writeFileSync(NEWS_FILE, JSON.stringify({ updatedAt: cache.updatedAt, source: cache.source, events: cache.events })); } catch (e) { /* ignore */ } }
let lastPersist = 0;
async function persist() {
  persistFile(); // فایل موقت هر بار؛ برای وقتی که دیتابیس قطعه و سرور ری‌استارت می‌شه
  if (Date.now() - lastPersist < 3 * 3600e3) return;
  lastPersist = Date.now();
  try {
    const v = JSON.stringify({ updatedAt: cache.updatedAt, source: cache.source, events: cache.events });
    const ex = await sql`SELECT k FROM site_settings WHERE k = 'news_cache'`;
    if (ex.length) await sql`UPDATE site_settings SET v = ${v} WHERE k = 'news_cache'`;
    else await sql`INSERT INTO site_settings (k, v) VALUES ('news_cache', ${v})`;
  } catch (e) { console.error('news persist failed:', e.message); }
}
async function loadFromDb() {
  try {
    let j = null;
    try { const r = await sql`SELECT v FROM site_settings WHERE k = 'news_cache'`; if (r.length && r[0].v) j = JSON.parse(r[0].v); }
    catch (e) { console.error('news restore (db) failed:', e.message); }
    if (!j) { try { j = JSON.parse(fs.readFileSync(NEWS_FILE, 'utf8')); } catch (e) { j = null; } }
    if (!j) return;
    const ev = normalize({ events: j.events || [] });
    if (ev.length >= 5 && j.updatedAt > cache.updatedAt) cache = { events: ev, updatedAt: +j.updatedAt, source: (j.source || 'db') + '(restored)' };
  } catch (e) { console.error('news restore failed:', e.message); }
}

function scheduleRetry() {
  clearTimeout(retryTimer);
  const limited = /http_(429|403)/.test(String(state.lastError || ''));
  const wait = Math.max(limited ? 8 * 60 * 1000 : 0, Math.min(15 * 60 * 1000, 60 * 1000 * 2 ** Math.min(state.failCount, 4)));
  retryTimer = setTimeout(refresh, wait);
  if (retryTimer.unref) retryTimer.unref();
}

export function refresh(force) {
  if (refreshing) return refreshing;
  // پشت‌سرهم زدنِ دکمهٔ اخبار نباید منبع رو اذیت کنه (و مسدودمون کنه)؛ مگه ادمین دستی بخواد
  if (!force && state.lastTry && Date.now() - state.lastTry < (/http_(429|403)/.test(String(state.lastError || '')) ? 7 * 60e3 : 40e3)) return Promise.resolve();
  refreshing = (async () => {
    state.lastTry = Date.now();
    try {
      const thisWeek = normalize(await fetchWeek('ff_calendar_thisweek.json'));
      if (thisWeek.length < 5) throw new Error('too_few_events');
      // هفتهٔ بعد: فید فقط وقتی منتشر شده که فورکس‌فکتوری گذاشته باشه (معمولاً از اواخر هفته). اگه الان نشد، قبلی‌هایی که داشتیم نگه داشته می‌شن.
      let nextWeek = [];
      // هفتهٔ بعد فقط هر ۴ ساعت یک بار گرفته می‌شه تا منبع (که برای هر IP سقف درخواست داره) ما رو مسدود نکنه
      if (Date.now() - nextInfo.at > 4 * 3600e3) {
        try { nextWeek = normalize(await fetchWeek('ff_calendar_nextweek.json')); nextInfo = { count: nextWeek.length, error: null, at: Date.now() }; }
        catch (e) { nextInfo = { count: 0, error: String((e && e.message) || e), at: Date.now() }; }
      }
      const map = new Map();
      const keepFrom = Date.now() - 8 * 24 * 3600e3;
      cache.events.forEach((e) => { if (e.d >= keepFrom) map.set(e.id, e); }); // قبلی‌ها (مثلاً هفتهٔ بعدی که قبلاً گرفتیم)
      [...thisWeek, ...nextWeek].forEach((e) => map.set(e.id, e));
      cache = { events: [...map.values()].sort((a, b) => a.d - b.d), updatedAt: Date.now(), source: 'auto' };
      state = { lastError: null, failCount: 0, lastTry: state.lastTry };
      await persist();
    } catch (e) {
      state.lastError = String((e && e.message) || e);
      state.failCount++;
      console.error('news refresh failed:', state.lastError, '(attempt', state.failCount + ')');
      scheduleRetry();
    } finally { refreshing = null; }
  })();
  return refreshing;
}

export async function importFeed(raw) {
  const ev = normalize(raw);
  if (ev.length < 5) throw new Error('too_few_events');
  cache = { events: ev.sort((a, b) => a.d - b.d), updatedAt: Date.now(), source: 'manual' };
  state = { lastError: null, failCount: 0, lastTry: state.lastTry };
  await persist();
  return ev.length;
}

export function newsStatus() {
  const age = cache.updatedAt ? Date.now() - cache.updatedAt : null;
  return { count: cache.events.length, updatedAt: Math.floor(cache.updatedAt / 1000), ageMin: age === null ? null : Math.floor(age / 60000), source: cache.source, stale: age === null ? null : age > STALE_MS, lastError: state.lastError, failCount: state.failCount, lastTry: Math.floor(state.lastTry / 1000), mirrors: BASES, nextCount: cache.events.filter((e) => e.d > Date.now() + 3 * 24 * 3600e3).length, nextError: nextInfo.error, nextTry: Math.floor(nextInfo.at / 1000) };
}
export function newsEvents() { return cache.events; }

export async function startNewsRefresh() {
  refresh(); // منتظر دیتابیس نمی‌مونیم؛ اگه دیتابیس قطع بود هم اخبار از خود منبع میاد
  await loadFromDb();
  setInterval(refresh, REFRESH_MS).unref();
}

function adminOk(req) {
  const exp = process.env.ADMIN_KEY;
  const got = req.get('X-Admin-Key') || '';
  if (!exp || !got) return false;
  return crypto.timingSafeEqual(crypto.createHash('sha256').update(got).digest(), crypto.createHash('sha256').update(exp).digest());
}

const router = express.Router();
router.get('/', rateLimit({ windowMs: 60 * 1000, max: 60 }), async (req, res) => {
  const admin = adminOk(req);
  // اخبار برای همه بازه (ورود اختیاری است)؛ محدودیت نرخ بالا جلوی سوءاستفاده رو می‌گیره
  if (!cache.updatedAt) await Promise.race([refresh(), new Promise((r) => setTimeout(r, 8000))]);
  else if (Date.now() - cache.updatedAt > REFRESH_MS && !refreshing) refresh(); // a sleeping free server refreshes on the first visit
  if (!cache.updatedAt) return res.status(503).json({ error: 'unavailable', detail: admin ? state.lastError : undefined });

  const age = Date.now() - cache.updatedAt;
  const expired = age > EXPIRE_MS;
  res.set('Cache-Control', 'no-store');
  res.json({
    updatedAt: Math.floor(cache.updatedAt / 1000),
    stale: age > STALE_MS,
    expired,
    events: expired ? [] : cache.events
  });
});

export default router;

// END-OF-FILE routes/news.js
