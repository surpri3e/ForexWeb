import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

import authRoutes from './routes/auth.js';
import meRoutes from './routes/me.js';
import backupRoutes from './routes/backup.js';
import adminRoutes from './routes/admin.js';
import messageRoutes from './routes/messages.js';
import supportRoutes from './routes/support.js';
import aiRoutes from './routes/ai.js';
import telegramRoutes, { setupTelegram } from './routes/telegram.js';
import englishRoutes from './routes/english.js';
import syncRoutes from './routes/sync.js';
import newsRoutes, { startNewsRefresh } from './routes/news.js';
import adsRoutes from './routes/ads.js';
import gvRoutes from './routes/gv.js';
import dmRoutes from './routes/dm.js';
import { build as dmBuild } from './lib/dmembed.js';
import ratesRoutes from './routes/rates.js';
import forexRoutes from './routes/forex.js';
import statementRoutes from './routes/statement.js';
import { rateLimit } from './lib/limit.js';
import * as TGL from './lib/tglogin.js';
import { userForTg } from './lib/store.js';
import pwaRoutes from './lib/pwa.js';
import { ensureSchema, getAuth, sql, tokenFresh, startMirror, dbState, dbx, splitInit } from './lib/db.js';
import { loadAiConfig, loadAiUsage } from './lib/aicore.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// شبکهٔ ایمنی ۱: خطای ناهمزمان هر مسیر (مثلا قطع بودن دیتابیس) به جای افتادن سرور، پاسخ ۵۰۰ می‌شه.
// Express نسخهٔ ۴ خطای async رو خودش نمی‌گیره؛ اینجا نتیجهٔ هر هندلر رو می‌گیریم و به next می‌دیم.
try {
  const { default: Layer } = await import('express/lib/router/layer.js');
  if (Layer && Layer.prototype && !Layer.prototype.__sfxAsync) {
    Layer.prototype.handle_request = function (req, res, next) {
      const fn = this.handle;
      if (fn.length > 3) return next();
      try { const r = fn(req, res, next); if (r && typeof r.catch === 'function') r.catch(next); } catch (e) { next(e); }
    };
    Layer.prototype.__sfxAsync = true;
  }
} catch (e) { console.error('async guard skipped:', e && e.message); }
// شبکهٔ ایمنی ۲: هر وعدهٔ ردشده یا خطای بیرون از مسیرها (ربات، تایمرها) فقط لاگ می‌شه و پروسه نمی‌میره.
process.on('unhandledRejection', (e) => console.error('unhandledRejection:', e && (e.stack || e.message) || e));
process.on('uncaughtException', (e) => console.error('uncaughtException:', e && (e.stack || e.message) || e));

const app = express();
app.set('trust proxy', 1); // Render sits behind a proxy (correct client IP)
app.disable('x-powered-by');

// سیاست محتوا: فقط از همین سایت و چند میزبان مشخص چیز بارگذاری می‌شه (فونت گوگل، اسکریپت مینی‌اپ تلگرام، تقویم اقتصادی).
// 'unsafe-inline' و 'unsafe-eval' برای اسکریپت لازمه چون سایت با onclick درونی نوشته شده و بخش‌هاش رو با new Function بارگذاری می‌کنه؛ اگه روزی چیزی خراب شد، CSP_REPORT_ONLY=1 بذار تا فقط هشدار بده.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://telegram.org",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob:",
  "connect-src 'self' https://nfs.faireconomy.media https://cdn-nfs.faireconomy.media",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org https://t.me"
].join('; ');

// Security headers
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    // مینی‌اپ تلگرام (نسخهٔ وب) سایت رو داخل iframe باز می‌کنه؛ بقیه اجازهٔ قاب‌گرفتن ندارن
    [process.env.CSP_REPORT_ONLY === '1' ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy']: CSP,
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'X-Permitted-Cross-Domain-Policies': 'none',
    'Strict-Transport-Security': 'max-age=15552000'
  });
  next();
});

// The site and API share one domain, so cross-origin access is only needed for extra origins you list.
const allowed = (process.env.ALLOWED_ORIGINS || 'https://forexweb.onrender.com').split(',').map((s) => s.trim());
// اپ اندروید مستقل (Capacitor) صفحه‌ها رو از خود گوشی باز می‌کنه و با این مبداها به سرور وصل می‌شه
allowed.push('https://localhost', 'capacitor://localhost');
app.use(cors({ origin: (origin, cb) => cb(null, !origin || allowed.includes(origin)) }));


// آخرین زمان حضور کاربر (برای «فعال در ۲۴ ساعت» تو مدیریت)؛ حداکثر هر ۱۰ دقیقه یه بار برای هر کاربر نوشته می‌شه
const seenAt = new Map();
setInterval(() => { const t = Date.now() - 7 * 3600e3; for (const [k, v] of seenAt) if (v < t) seenAt.delete(k); }, 3600e3).unref();
// سقف کلی درخواست از یک IP (جلوی سیل ساده)؛ سقف‌های دقیق‌تر هر مسیر جداست
app.use('/api', rateLimit({ windowMs: 10 * 60 * 1000, max: 3000, key: (r) => 'all' + r.ip }));

// مسیرهایی که توکن لازم ندارن؛ برای اینا توکن قدیمی/باطل مانع کار نمی‌شه
const OPEN = /^\/(ads|online|auth\/(login|register|telegram|logout)|telegram\/|healthz)/;
app.use('/api', async (req, res, next) => {
  let u;
  try { u = getAuth(req); } catch { return next(); } // بدون توکن (یا توکن خراب: خود مسیر ۴۰۱ می‌ده)
  if (u && u.tg && !u.uid) { // توکن موقتِ ورود با تلگرام: اول بار که داده می‌خوایم، به حساب واقعی تبدیلش می‌کنیم
    if (OPEN.test(req.path) || /^\/english\//.test(req.path)) return next(); // انگلیسی با خود آیدی تلگرام کار می‌کنه، بدون دیتابیس
    try {
      const r = await TGL.resolveTgUser(u.tg, userForTg);
      const tok = TGL.signUid(r.id);
      req.headers.authorization = 'Bearer ' + tok;
      res.set('X-New-Token', tok); res.set('X-New-Email', encodeURIComponent(r.email));
      res.set('Access-Control-Expose-Headers', 'X-New-Token,X-New-Email');
      u = { uid: r.id, iat: Math.floor(Date.now() / 1000) };
    } catch (e) { return res.status(503).json({ error: 'db_down' }); }
  }
  if (!OPEN.test(req.path)) {
    // توکنی که قبل از تغییر رمز صادر شده یا کاربرش حذف شده باطله
    try { if (!(await tokenFresh(u.uid, u.iat))) return res.status(401).json({ error: 'unauthorized' }); }
    catch (e) { console.error('token check:', e && e.message); } // خطای دیتابیس: مسیر خودش مدیریت می‌کنه
  }
  const now = Date.now();
  if (!seenAt.has(u.uid) || now - seenAt.get(u.uid) > 6 * 3600e3) { // «آخرین بازدید» هر ۶ ساعت یک بار ثبت می‌شه تا هر بازدید یک نوشتن روی دیتابیس نباشه
    seenAt.set(u.uid, now);
    Promise.resolve(sql`UPDATE users SET last_seen=NOW() WHERE id=${u.uid}`).catch(() => {});
  }
  next();
});

// نوشتن‌های سنگین (بکاپ/سینک/ژورنال مشترک) سقف جدا دارن؛ خواندن‌ها (مثل چک نسخه) محدود نمی‌شن
const writes = (max) => { const l = rateLimit({ windowMs: 10 * 60 * 1000, max, key: (r) => 'w' + r.ip }); return (req, res, next) => (req.method === 'GET' || req.method === 'HEAD' ? next() : l(req, res, next)); };

// Small body for auth/admin, big body only where the backup needs it
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 150 }), express.json({ limit: '20kb' }), authRoutes);
app.use('/api/me', rateLimit({ windowMs: 10 * 60 * 1000, max: 600, key: (r) => 'me' + r.ip }), meRoutes);
app.use('/api/backup', writes(120), express.json({ limit: '5mb' }), backupRoutes);
app.use('/api/admin', express.json({ limit: '300kb' }), adminRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/support', express.json({ limit: '20kb' }), supportRoutes);
app.use('/api/news', newsRoutes);
app.use('/api/rates', ratesRoutes);
app.use('/api/forex', forexRoutes);
app.use('/api/gv', gvRoutes); // بخش قرعه‌کشی سایت
app.use('/api/dm', dmRoutes); // تنظیمات پنل دایرکت (فقط مدیر، با توکن کوتاه‌مدت)
app.use('/api', adsRoutes); // نوار تبلیغات و شمارندهٔ آنلاین
app.use('/api/ai', express.json({ limit: '60kb' }), aiRoutes);
app.use('/api/statement', express.json({ limit: '3mb' }), statementRoutes); // تحلیل استیتمنت از عکس
app.use('/api/telegram', telegramRoutes);
app.use('/api/english', englishRoutes); // آموزش انگلیسی (فقط ادمین)
app.use('/api/sync', writes(400), syncRoutes);

// نصب‌پذیری به‌صورت اپ: manifest و service worker و آیکن‌ها و مدرک اتصال به اپ اندروید
app.use(pwaRoutes);
app.use('/lang', cors(), express.static(path.join(__dirname, 'lang'), { maxAge: 0, etag: true })); // فرهنگ لغت و موتور زبان انگلیسی
app.use('/icons', express.static(path.join(__dirname, 'icons'), { maxAge: '7d' }));

app.get('/healthz', (req, res) => res.json({ ok: true, db: dbState.active === 'p' ? 'main' : 'standby', standby: dbx.s ? (dbState.seeded ? 'ready' : 'syncing') : 'off' }));
// صفحهٔ تستی روزشمار و رولت سه‌بعدی قرعه‌کشی (لینک‌دار نیست و ایندکس نمی‌شه)
app.get('/gv3d.js', (req, res) => { res.set('Cache-Control', 'public, max-age=300'); res.type('application/javascript').sendFile(path.join(__dirname, 'gv3d.js')); });
// پنل دایرکت اینستاگرام (فقط مدیر): خود صفحه چیز محرمانه‌ای نداره؛ کلیدها فقط با توکن کوتاه‌مدت از سرور می‌آن.
// این صفحه به‌خاطر اتصال به Zernio سیاست محتوای جدا داره و فقط همین‌جا به بیرون وصل می‌شه.
const DM_CSP = ["default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' data: blob: https:", "media-src 'self' blob: https:", "connect-src 'self' https:", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org https://t.me"].join('; ');
app.get('/dm', (req, res) => {
  res.removeHeader('Content-Security-Policy-Report-Only');
  res.set({ 'Content-Security-Policy': DM_CSP, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  res.sendFile(path.join(__dirname, 'dm-panel.html'));
});
app.get('/dm-embed.js', (req, res) => { // نسخهٔ داخل سایت (ادمین)؛ خودش چیز محرمانه‌ای نداره
  try { const c = dmBuild(path.join(__dirname, 'dm-panel.html')); res.set({ 'Cache-Control': 'no-cache', ETag: c.etag }); if (req.get('If-None-Match') === c.etag) return res.sendStatus(304); res.type('application/javascript').send(c.js); }
  catch (e) { console.error('dm-embed:', e && e.message); res.sendStatus(500); }
});
app.get('/dm/f/:n', (req, res) => {
  const f = { 'r.ttf': 'Vazirmatn-Regular.ttf', 'b.ttf': 'Vazirmatn-Bold.ttf' }[req.params.n];
  if (!f) return res.sendStatus(404);
  res.set('Cache-Control', 'public, max-age=604800');
  res.type('font/ttf').sendFile(path.join(__dirname, 'assets', 'fonts', f));
});
app.get('/draw-test', (req, res) => { res.set('X-Robots-Tag', 'noindex'); res.sendFile(path.join(__dirname, 'draw3d.html')); });
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/index.html', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

// JSON errors (body too large / bad JSON) instead of an HTML stack page
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'bad_size' });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json' });
  console.error(err);
  res.status(500).json({ error: 'server' });
});

const PORT = process.env.PORT || 3000;
try { await ensureSchema(); } catch (e) { console.error('schema setup failed:', e); }
try { await splitInit(); } catch (e) { console.error('db split failed:', e && e.message); } // جدول‌های ربات ← دیتابیس سوم (اگه DATABASE_URL_3 باشه)
startMirror().catch(() => {});
import('./lib/gvmirror.js').then((m) => m.start()).catch(() => {}); // پشتیبان ثبت‌نامی‌های قرعه‌کشی روی دیتابیس اصلی و یدک
try { await loadAiConfig(); await loadAiUsage(); } catch (e) { console.error('ai config load failed:', e && e.message); }
app.listen(PORT, () => {
  console.log(`Server running on ${PORT}`);
  startNewsRefresh().catch((e) => console.error('news start failed:', e.message));
  setupTelegram().catch((e) => console.error('telegram setup failed:', e.message));
});

// END-OF-FILE server.js
