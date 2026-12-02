import express from 'express';
import { rateLimit } from '../lib/limit.js';
import { getForex } from '../lib/forex.js';
import { faStamp } from '../lib/rates.js';

const router = express.Router();
// عمومی و فقط‌خواندنی؛ جواب از کش سرور می‌آد (حداکثر ۴۵ ثانیه قدیمی) پس فشاری روی منبع نمی‌ره
router.get('/', rateLimit({ windowMs: 60 * 1000, max: 40 }), async (req, res) => {
  try {
    const d = await getForex({ force: req.query.force === '1' });
    res.set('Cache-Control', 'public, max-age=20');
    res.json(Object.assign({}, d, { stamp: faStamp(d.at) }));
  } catch (e) { console.error('forex route:', e && e.message); res.status(503).json({ error: 'unavailable' }); }
});
export default router;
