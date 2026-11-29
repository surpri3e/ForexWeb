// آموزش انگلیسی برای سایت و مینی‌اپ (فقط ادمین/صاحب پروژه). منطق درس‌ها همون lib/english.js ربات است؛
// این‌جا فقط یک در JSON برای صفحهٔ سایت می‌سازیم تا پیشرفت بین ربات و سایت یکی باشه.
import express from 'express';
import { getAuth, sql } from '../lib/db.js';
import { rateLimit } from '../lib/limit.js';
import { botStore } from '../lib/store.js';
import { verifyTelegram } from './auth.js';
import * as EN from '../lib/english.js';
import * as TTS from '../lib/tts.js';
import * as X from '../lib/engx.js';

const router = express.Router();
router.use(express.json({ limit: '24kb' }));

// هویت: مینی‌اپ تلگرام (initData معتبر) یا کاربر واردشدهٔ سایت که به تلگرام وصله
async function who(req, res, next) {
  try {
    const init = req.get('x-tg-init');
    let tgId = null;
    if (init) { const v = verifyTelegram(init); if (!v.error) tgId = String(v.id); }
    if (!tgId) {
      let u; try { u = getAuth(req); } catch { return res.status(401).json({ error: 'unauthorized' }); }
      const r = await sql`SELECT tg_id FROM tg_links WHERE user_id=${u.uid} ORDER BY tg_id`;
      for (const x of r) { if (await botStore.isAdmin(x.tg_id)) { tgId = String(x.tg_id); break; } }
      if (!tgId && r[0]) tgId = String(r[0].tg_id);
    }
    if (!tgId || !(await botStore.isAdmin(tgId))) return res.json({ admin: false });
    req.tgId = tgId; next();
  } catch (e) { console.error('english who:', e && e.message); res.status(503).json({ error: 'unavailable' }); }
}
const lim = (n, key) => rateLimit({ windowMs: 60 * 1000, max: n, key: (r) => key + (r.tgId || r.ip) });
router.use(rateLimit({ windowMs: 60 * 1000, max: 120, key: (r) => 'enip' + r.ip }));

const summary = (st) => {
  X.srsMigrate(st);
  const avg = st.hist.length ? Math.round(st.hist.slice(-3).reduce((a, c) => a + c, 0) / Math.min(3, st.hist.length)) : null;
  const S = X.srsStats(st), today = X.dayOf(), days = [];
  for (let i = 6; i >= 0; i--) { const d = X.dayOf(Date.now() - i * 86400e3); days.push({ d, xp: (st.days || {})[d] || 0 }); }
  return { n: st.n, cefr: EN.cefrOf(st), streak: st.streak, avg, words: Math.max(st.words.length, S.total), daily: !!st.on, hour: st.hour, roadmap: EN.roadmapData(st),
    hasLesson: !!st.cur, track: st.track || 'gen', xp: X.xpInfo(st.xp || 0), srs: S, week: days, doneToday: st.last === today, todayXp: (st.days || {})[today] || 0, nextTopic: EN.nextTopic(st) };
};
const lessonOut = (st) => {
  const c = st.cur; if (!c) return null; const L = c.lesson;
  return { n: c.n, cefr: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'][c.lvl - 1], grammar: L.grammar, words: L.words, dialogue: L.dialogue || [], scene: L.scene || '', tr: L.tr || [], quizCount: L.quiz.length, track: c.track || 'gen' };
};
const question = (st) => {
  const run = st.run, c = st.cur; if (!run || !c) return null;
  const q = c.lesson.quiz[run.qi];
  return { qi: run.qi, total: c.lesson.quiz.length, q: q.q, opts: q.opts };
};

router.get('/state', who, async (req, res) => {
  const st = await EN.getState(req.tgId);
  res.json({ admin: true, state: summary(st), lesson: lessonOut(st) });
});
router.post('/new', who, lim(6, 'enn'), async (req, res) => {
  try { const st = await EN.makeLesson(req.tgId); res.json({ admin: true, state: summary(st), lesson: lessonOut(st) }); }
  catch (e) { console.error('english new:', e && (e.code || e.message)); res.status(503).json({ error: e && e.code === 'lesson_failed' ? 'lesson_failed' : 'unavailable' }); }
});
router.post('/quiz', who, async (req, res) => {
  const st = await EN.getState(req.tgId);
  if (!EN.startQuiz(st)) return res.status(400).json({ error: 'no_lesson' });
  res.json({ ok: true, question: question(st) });
});
router.post('/answer', who, async (req, res) => {
  const st = await EN.getState(req.tgId), qi = +req.body.qi, oi = +req.body.oi;
  const q = st.cur && st.cur.lesson.quiz[qi];
  const r = await EN.answer(req.tgId, st, qi, oi);
  if (!r || !q) return res.status(409).json({ error: 'stale' });
  res.json({ ok: true, correct: oi === q.ci, ci: q.ci, why: q.why || '' });
});
router.post('/next', who, async (req, res) => {
  const st = await EN.getState(req.tgId);
  if (!st.run || !st.cur) return res.status(409).json({ error: 'no_quiz' });
  const total = st.cur.lesson.quiz.length, score = st.run.score;
  await EN.next(req.tgId, st);
  if (st.run) return res.json({ ok: true, question: question(st) });
  res.json({ ok: true, done: true, score, total, pct: Math.round(score / total * 100), streak: st.streak, state: summary(st) });
});
router.get('/words', who, async (req, res) => {
  const st = await EN.getState(req.tgId);
  res.json({ admin: true, words: st.bank.slice(-60).reverse() });
});
// تلفظ: mp3 به‌صورت data URL (صدای رایگان گوگل)
const ttsCache = new Map();
router.post('/tts', who, lim(40, 'ent'), async (req, res) => {
  const text = String(req.body.t || '').replace(/\s+/g, ' ').trim().slice(0, 220);
  if (!text || !/[A-Za-z]/.test(text)) return res.status(400).json({ error: 'bad_text' });
  const slow = !!req.body.slow, key = (slow ? 's|' : 'n|') + text;
  try {
    let a = ttsCache.get(key);
    if (!a) { const buf = await TTS.speakOne(text, { lang: 'en', slow }); if (!buf) throw new Error('tts_failed'); a = 'data:audio/mpeg;base64,' + Buffer.from(buf).toString('base64'); ttsCache.set(key, a); if (ttsCache.size > 150) ttsCache.delete(ttsCache.keys().next().value); }
    res.json({ audio: a });
  } catch (e) { res.status(503).json({ error: 'tts_unavailable' }); }
});

// ---- سیستم جدید: جلسه‌های تمرین، گزارش نتیجه، تصحیح ترجمه، عکس کلمه‌ها ----
const gramQs = (st) => (st.cur ? st.cur.lesson.quiz.slice(-2).map((q) => ({ t: 'gram', w: '', q: q.q, opts: q.opts, ci: q.ci, why: q.why || '' })) : []);
router.post('/session', who, lim(30, 'ens'), async (req, res) => {
  const st = await EN.getState(req.tgId); X.srsMigrate(st);
  const kind = ['lesson', 'review', 'mistakes'].includes(req.body.kind) ? req.body.kind : 'review';
  let items, ex;
  const pool = Object.values(st.srs || {});
  if (kind === 'lesson') {
    if (!st.cur) return res.status(400).json({ error: 'no_lesson' });
    const L = st.cur.lesson, ws = L.words.map((w) => st.srs[w.w.toLowerCase()] || w);
    ex = X.makeExercises(ws, { pool, withTr: L.tr, count: 10 });
    const g = gramQs(st); ex = ex.filter((e) => e.t !== 'tr').concat(g, ex.filter((e) => e.t === 'tr')).map((e, i) => Object.assign(e, { id: i + 1 }));
  } else {
    items = kind === 'mistakes' ? X.srsMistakes(st, 8) : X.srsDue(st, Date.now(), 8);
    if (!items.length) return res.json({ ok: true, empty: true });
    ex = X.makeExercises(items, { pool, count: 12, kinds: ['mean', 'rev', 'listen', 'img', 'gap', 'order'] });
  }
  res.json({ ok: true, kind, ex });
});
router.post('/report', who, lim(30, 'enr'), async (req, res) => {
  const st = await EN.getState(req.tgId); X.srsMigrate(st);
  const kind = ['lesson', 'review', 'mistakes'].includes(req.body.kind) ? req.body.kind : 'review';
  const r = await EN.completeSession(req.tgId, st, { kind, results: req.body.results, ok: req.body.ok, total: req.body.total });
  res.json({ ok: true, gain: r.gain, perfect: r.perfect, state: summary(st) });
});
router.post('/translate', who, lim(20, 'entr'), async (req, res) => {
  const fa = String(req.body.fa || '').slice(0, 300), en = String(req.body.en || '').slice(0, 300), ans = String(req.body.ans || '').slice(0, 300);
  if (!fa || !en || !ans.trim()) return res.status(400).json({ error: 'bad' });
  res.json(await X.checkTranslation({ fa, en, ans }));
});
router.post('/imgs', who, lim(12, 'eni'), async (req, res) => {
  const t = Array.isArray(req.body.t) ? req.body.t.map(String).slice(0, 12) : [];
  res.json({ imgs: await X.wikiImages(t) });
});
router.post('/track', who, async (req, res) => {
  const st = await EN.getState(req.tgId); await EN.setTrack(req.tgId, st, req.body.track); res.json({ ok: true, state: summary(st) });
});
router.get('/vocab', who, async (req, res) => {
  const st = await EN.getState(req.tgId); X.srsMigrate(st);
  res.json({ admin: true, words: Object.values(st.srs).sort((a, b) => b.box - a.box).map((x) => ({ w: x.w, fa: x.fa, ipa: x.ipa, emoji: x.emoji, img: x.img, box: x.box, wrong: x.wrong, tip: x.tip })).slice(0, 200) });
});
export default router;
