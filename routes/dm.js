// تنظیمات پنل دایرکت (فقط مدیر): با توکن کوتاه‌مدتی که از پنل ادمین یا لوموس گرفته می‌شه.
import express from 'express';
import { rateLimit } from '../lib/limit.js';
import * as DM from '../lib/dm.js';

const router = express.Router();
router.use(rateLimit({ windowMs: 60 * 1000, max: 60, key: (r) => 'dm' + r.ip }));
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!DM.verify(req.get('X-Dm-Token') || '')) return res.status(401).json({ error: 'unauthorized' });
  next();
});
router.get('/cfg', async (req, res) => {
  try { res.json(await DM.getCfg()); } catch (e) { res.status(500).json({ error: 'server_error' }); }
});
router.put('/cfg', express.json({ limit: '20kb' }), async (req, res) => {
  try { await DM.setCfg(req.body); res.json({ ok: true }); } catch (e) { console.error('dm cfg:', e && e.message); res.status(500).json({ error: 'server_error' }); }
});
export default router;
