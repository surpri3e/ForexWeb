// پنل دایرکت (فقط مدیر): با کلید مدیریت (ادمین سایت) یا توکن کوتاه‌مدت (مینی‌اپ لوموس).
// سیاست امنیتی سایت اتصال مستقیم مرورگر به بیرون رو نمی‌ده؛ پس تماس‌های Zernio و آپلود عکس از راه همین سرور رد می‌شن.
import express from 'express';
import crypto from 'crypto';
import dns from 'dns';
import { rateLimit } from '../lib/limit.js';
import * as DM from '../lib/dm.js';

const router = express.Router();
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
function isAdminKey(req) {
  const exp = process.env.ADMIN_KEY, given = req.get('X-Admin-Key') || '';
  if (!exp || !given) return false;
  try { return crypto.timingSafeEqual(sha(given), sha(exp)); } catch (e) { return false; }
}
router.use(rateLimit({ windowMs: 60 * 1000, max: 240, key: (r) => 'dm' + r.ip }));
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (isAdminKey(req) || DM.verify(req.get('X-Dm-Token') || '')) return next();
  res.status(401).json({ error: 'unauthorized' });
});
router.get('/cfg', async (req, res) => {
  try { res.json(await DM.getCfg()); } catch (e) { res.status(500).json({ error: 'server_error' }); }
});
router.put('/cfg', express.json({ limit: '20kb' }), async (req, res) => {
  try { await DM.setCfg(req.body); res.json({ ok: true }); } catch (e) { console.error('dm cfg:', e && e.message); res.status(500).json({ error: 'server_error' }); }
});

const okHost = (h) => h === 'zernio.com' || h.endsWith('.zernio.com');
async function upstream(url, init, ms) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...init, signal: ac.signal }); } finally { clearTimeout(t); }
}
router.post('/z', express.json({ limit: '300kb' }), async (req, res) => {
  const b = req.body || {};
  let u;
  try { u = new URL(String(b.url)); } catch (e) { return res.status(400).json({ error: 'bad_url' }); }
  const method = String(b.method || 'GET').toUpperCase();
  if (u.protocol !== 'https:' || !okHost(u.hostname) || !['GET', 'POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) return res.status(400).json({ error: 'bad_target' });
  try {
    const r = await upstream(u.toString(), {
      method,
      headers: { Authorization: String(b.auth || '').slice(0, 400), ...(b.body ? { 'Content-Type': 'application/json' } : {}) },
      body: b.body && method !== 'GET' ? String(b.body).slice(0, 280000) : undefined
    }, 25000);
    const text = (await r.text()).slice(0, 3 * 1024 * 1024);
    res.json({ s: r.status, c: r.headers.get('content-type') || 'application/json', b: text });
  } catch (e) { res.status(502).json({ error: 'upstream' }); }
});

const privIp = (ip) => /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.|::1|fc|fd|fe80)/i.test(ip);
router.post('/up', express.raw({ type: '*/*', limit: '27mb' }), async (req, res) => {
  let u;
  try { u = new URL(String(req.query.u)); } catch (e) { return res.status(400).json({ error: 'bad_url' }); }
  if (u.protocol !== 'https:' || /^[\d.]+$/.test(u.hostname) || u.hostname.includes(':') || u.hostname === 'localhost') return res.status(400).json({ error: 'bad_target' });
  try {
    const addrs = await dns.promises.lookup(u.hostname, { all: true });
    if (!addrs.length || addrs.some((a) => privIp(a.address))) return res.status(400).json({ error: 'bad_target' });
    const ct = String(req.query.ct || 'application/octet-stream').slice(0, 80);
    const r = await upstream(u.toString(), { method: 'PUT', headers: { 'Content-Type': ct }, body: req.body }, 60000);
    res.json({ s: r.status });
  } catch (e) { res.status(502).json({ error: 'upstream' }); }
});
export default router;
