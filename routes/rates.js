import express from 'express';
import { rateLimit } from '../lib/limit.js';
import { getRates, hasAnyRates, faStamp } from '../lib/rates.js';
import { badgeSvg } from '../lib/flags.js';
import { renderRates, RATE_THEMES, RATE_SIZES } from '../lib/render.js';

const router = express.Router();
// عمومی و فقط‌خواندنی؛ پاسخ از کش سرور می‌آد، پس فشاری روی منبع قیمت نمی‌ره
router.get('/', rateLimit({ windowMs: 60 * 1000, max: 40 }), async (req, res) => {
  try {
    const d = await getRates();
    if (!hasAnyRates(d)) return res.status(503).json({ error: 'unavailable' });
    res.set('Cache-Control', 'public, max-age=30');
    res.json(Object.assign({}, d, { stamp: faStamp(d.at) }));
  } catch (e) { console.error('rates:', e && e.message); res.status(503).json({ error: 'unavailable' }); }
});
// پرچم و نشان گرد هر ارز (SVG ثابت؛ مرورگر یک روز کش می‌کنه)
router.get('/flag/:code', rateLimit({ windowMs: 60 * 1000, max: 400 }), (req, res) => {
  const code = String(req.params.code || '').toUpperCase().replace(/\.SVG$/, '');
  if (!/^[A-Z0-9]{2,8}$/.test(code)) return res.status(404).end();
  const k = ['gold', 'crypto'].includes(req.query.k) ? req.query.k : 'fiat';
  res.set({ 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
  res.send(badgeSvg(k, code));
});
// کارت تصویری نرخ‌ها برای اشتراک‌گذاری (با آیدی ربات)؛ کاربر ارزها و تم رو انتخاب می‌کنه
const strs = (a) => (Array.isArray(a) ? a.map((x) => String(x).slice(0, 12)).filter((x) => /^[A-Za-z0-9]+$/.test(x)).slice(0, 40) : []);
router.post('/card', rateLimit({ windowMs: 60 * 1000, max: 8 }), rateLimit({ windowMs: 60 * 60 * 1000, max: 60 }), express.json({ limit: '20kb' }), async (req, res) => {
  try {
    const b = req.body || {}, pk = b.picks || {};
    const picks = { fiat: strs(pk.fiat), gold: strs(pk.gold), crypto: strs(pk.crypto) };
    if (!picks.fiat.length && !picks.gold.length && !picks.crypto.length) return res.status(400).json({ error: 'empty' });
    const d = await getRates();
    if (!hasAnyRates(d)) return res.status(503).json({ error: 'unavailable' });
    const theme = RATE_THEMES[b.theme] ? b.theme : 'light';
    const size = RATE_SIZES[b.size] ? b.size : 'auto';
    const png = await renderRates({ data: d, picks, theme, size, handle: true });
    res.set('Cache-Control', 'no-store');
    res.json({ image: 'data:image/png;base64,' + png.toString('base64') });
  } catch (e) { console.error('rates card:', e && e.message); if (e && e.message === 'busy') return res.status(429).json({ error: 'busy' }); res.status(503).json({ error: 'unavailable' }); }
});
export default router;
