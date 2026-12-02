// نوار تبلیغات + شمارندهٔ کاربران آنلاین (واقعی)؛ هر دو بدون دیتابیس
import express from 'express';
import { rateLimit } from '../lib/limit.js';
import * as ADS from '../lib/ads.js';
import { tgApi } from './telegram.js';

import { online, onlineNow, simCount } from '../lib/online.js';

const router = express.Router();

// هر بازدیدکنندهٔ سایت هر ~۴۵ ثانیه یک پینگ می‌فرسته؛ فقط یک شناسهٔ تصادفی بی‌نام، نه اطلاعات شخصی
router.post('/online/ping', rateLimit({ windowMs: 60 * 1000, max: 12, key: (r) => 'onl' + r.ip }), express.json({ limit: '1kb' }), (req, res) => {
  const id = String((req.body && req.body.id) || '');
  if (/^[a-z0-9]{8,24}$/i.test(id) && online.size < 20000) online.set(id, Date.now());
  shown(res);
});
// عددی که به بازدیدکننده نشون داده می‌شه: حالت نمایشی (پیش‌فرض)، واقعی، یا خاموش؛ از پنل لوموس عوض می‌شه
async function shown(res) {
  res.set('Cache-Control', 'no-store');
  let m = 'sim'; try { m = (await ADS.getCfg()).online || 'sim'; } catch (e) { /* ignore */ }
  res.json({ n: m === 'off' ? null : m === 'real' ? Math.max(1, onlineNow()) : simCount() });
}
router.get('/online', rateLimit({ windowMs: 60 * 1000, max: 30, key: (r) => 'onl' + r.ip }), (req, res) => shown(res));

router.get('/ads', rateLimit({ windowMs: 60 * 1000, max: 60, key: (r) => 'ads' + r.ip }), async (req, res) => {
  try { const v = await ADS.publicView(); res.set('Cache-Control', 'public, max-age=60'); res.json(v); }
  catch (e) { res.json({ on: false }); }
});
router.post('/ads/view/:id', rateLimit({ windowMs: 60 * 1000, max: 20, key: (r) => 'adv' + r.ip }), (req, res) => { if (/^[a-z0-9]{3,16}$/.test(req.params.id)) ADS.hit(req.params.id, 'v'); res.status(204).end(); });
// عکس بنر: از تلگرام گرفته و توی حافظه کش می‌شه
const imgC = new Map();
router.get('/ads/img/:id', rateLimit({ windowMs: 60 * 1000, max: 60, key: (r) => 'adi' + r.ip }), async (req, res) => {
  try {
    const id = String(req.params.id);
    let e = imgC.get(id);
    if (!e) {
      const it = await ADS.itemFor(id); if (!it || !it.fid || !ADS.isLive(it)) return res.status(404).end();
      const f = await tgApi.getFile(it.fid); if (!f || !f.buf) return res.status(404).end();
      e = { buf: f.buf, mime: f.mime || 'image/jpeg' };
      if (imgC.size >= 12) imgC.delete(imgC.keys().next().value);
      imgC.set(id, e);
    }
    res.set({ 'Content-Type': e.mime, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' }); res.send(e.buf);
  } catch (err) { res.status(404).end(); }
});
// کلیک: شمرده می‌شه و به لینک تبلیغ‌دهنده می‌ره (فقط لینک‌هایی که ادمین ثبت کرده)
router.get('/ads/go/:id', rateLimit({ windowMs: 60 * 1000, max: 30, key: (r) => 'adg' + r.ip }), async (req, res) => {
  try {
    const it = await ADS.itemFor(String(req.params.id));
    const link = it && ADS.normLink(it.link);
    if (!link) return res.status(404).end();
    ADS.hit(String(req.params.id), 'c');
    res.set('Cache-Control', 'no-store'); res.redirect(302, link);
  } catch (e) { res.status(404).end(); }
});
export default router;
