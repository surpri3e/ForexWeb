// بخش قرعه‌کشی سایت: تا وقتی ادمین «برای همه» نکرده، فقط با کلید مدیریت دیده می‌شه.
import express from 'express';
import crypto from 'crypto';
import { rateLimit } from '../lib/limit.js';
import * as GV from '../lib/gv.js';

const router = express.Router();
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
// بدون شمارش تلاش ناموفق (این مسیر عمومیه)؛ فقط می‌گه کلید درسته یا نه
function isAdminReq(req) {
  const exp = process.env.ADMIN_KEY, given = req.get('X-Admin-Key') || '';
  if (!exp || !given) return false;
  try { return crypto.timingSafeEqual(sha(given), sha(exp)); } catch (e) { return false; }
}
router.get('/site', rateLimit({ windowMs: 60 * 1000, max: 40, key: (r) => 'gvs' + r.ip }), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try { res.json(await GV.siteView(isAdminReq(req))); } catch (e) { res.json({ on: false }); }
});
// اسم شرکت‌کننده‌ها برای چرخیدن توی رولت (حداکثر ۳۰۰ اسم تصادفی)
router.get('/names', rateLimit({ windowMs: 60 * 1000, max: 12, key: (r) => 'gvn' + r.ip }), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const c = await GV.getSite();
    const adm = isAdminReq(req);
    if (!adm && (c.vis !== 'all' || !c.namesOn)) return res.json({ names: [], total: 0 });
    const all = await GV.publicNames(), a = all.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    res.json({ names: a.slice(0, 300), total: all.length });
  } catch (e) { res.json({ names: [], total: 0 }); }
});
export default router;
