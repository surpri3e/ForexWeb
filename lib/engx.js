// موتور تمرین‌های انگلیسی: مرور فاصله‌دار (Leitner)، ساخت تمرین‌های متنوع، امتیاز، عکس کلمه‌ها (ویکی‌پدیا) و تصحیح ترجمه.
// همهٔ تمرین‌ها از خودِ کلمه‌ها و جمله‌های درس ساخته می‌شن (بدون ترجمهٔ ماشینی و بدون تماس اضافه با هوش مصنوعی)؛
// فقط «ترجمهٔ فارسی به انگلیسی» برای تصحیح به مایکی (هوش مصنوعی) می‌ره.
import { callAi } from './aicore.js';

const TZ = 'Asia/Tehran';
export const INTERVALS = [0, 1, 3, 7, 14, 30]; // روزِ بعدی مرور برای هر جعبه
export const dayOf = (now = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now);
const addDays = (day, n) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

let ai = callAi, fetcher = (u, o) => fetch(u, o);
export function _setDeps(d) { if (d.ai) ai = d.ai; if (d.fetch) fetcher = d.fetch; }

const rnd = (n) => Math.floor(Math.random() * n);
export const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (arr, n) => shuffle(arr).slice(0, n);

// کلمه‌های ساده برای گزینه‌های غلط وقتی دفترچهٔ کلمه‌ها هنوز کوچیکه
const BUILTIN = [['water', 'آب'], ['house', 'خونه'], ['book', 'کتاب'], ['road', 'جاده'], ['bridge', 'پل'], ['mountain', 'کوه'], ['river', 'رودخونه'], ['sun', 'خورشید'],
  ['moon', 'ماه'], ['tree', 'درخت'], ['bread', 'نون'], ['window', 'پنجره'], ['market', 'بازار'], ['price', 'قیمت'], ['train', 'قطار'], ['school', 'مدرسه'],
  ['friend', 'دوست'], ['light', 'نور'], ['strong', 'قوی'], ['quiet', 'ساکت'], ['borrow', 'قرض گرفتن'], ['gather', 'جمع کردن'], ['mistake', 'اشتباه'], ['future', 'آینده'],
  ['journey', 'سفر'], ['cloud', 'ابر'], ['island', 'جزیره'], ['storm', 'طوفان'], ['bottle', 'بطری'], ['garden', 'باغچه']];

// ---------- مرور فاصله‌دار ----------
export function srsAdd(st, words, now = Date.now()) {
  st.srs = st.srs || {};
  const day = dayOf(now);
  for (const w of words) {
    const k = String(w.w).toLowerCase();
    if (st.srs[k]) continue;
    st.srs[k] = { w: w.w, fa: w.fa, ipa: w.ipa || '', pos: w.pos || '', emoji: w.emoji || '', img: w.img || '', ex: w.ex || '', exfa: w.exfa || '', tip: w.tip || '', box: 0, due: day, seen: 0, wrong: 0 };
  }
  const keys = Object.keys(st.srs);
  if (keys.length > 400) { for (const k of keys.slice(0, keys.length - 400)) delete st.srs[k]; }
}
export function srsMigrate(st, now = Date.now()) { // کاربرهای قدیمی: از دفترچهٔ کلمه‌ها
  if (!st.srs || !Object.keys(st.srs).length) { st.srs = {}; srsAdd(st, (st.bank || []).map((x) => ({ w: x.w, fa: x.fa })), now); }
}
export function srsDue(st, now = Date.now(), limit = 8) {
  const day = dayOf(now);
  return Object.values(st.srs || {}).filter((x) => x.due <= day).sort((a, b) => a.box - b.box || b.wrong - a.wrong || (a.due < b.due ? -1 : 1)).slice(0, limit);
}
export const srsDueCount = (st, now = Date.now()) => { const d = dayOf(now); return Object.values(st.srs || {}).filter((x) => x.due <= d).length; };
export const srsMistakes = (st, limit = 10) => Object.values(st.srs || {}).filter((x) => x.wrong > 0 && x.box < 4).sort((a, b) => b.wrong - a.wrong).slice(0, limit);
export function srsGrade(st, w, ok, now = Date.now()) {
  const it = (st.srs || {})[String(w).toLowerCase()];
  if (!it) return;
  it.seen++;
  if (ok) it.box = Math.min(5, it.box + 1); else { it.box = Math.max(0, it.box - 2); it.wrong++; }
  it.due = addDays(dayOf(now), ok ? INTERVALS[it.box] || 1 : 1);
}
export function srsStats(st, now = Date.now()) {
  const v = Object.values(st.srs || {}), d = dayOf(now);
  return { total: v.length, due: v.filter((x) => x.due <= d).length, learned: v.filter((x) => x.box >= 4).length, mistakes: v.filter((x) => x.wrong > 0 && x.box < 4).length };
}

// ---------- امتیاز و رتبه ----------
const RANKS = ['تازه‌کار', 'کنجکاو', 'پیگیر', 'حرفه‌ای', 'استاد', 'افسانه'];
export function xpInfo(xp = 0) {
  const lvl = Math.floor(Math.sqrt(xp / 60)) + 1, base = 60 * (lvl - 1) ** 2, nxt = 60 * lvl ** 2;
  return { xp, lvl, rank: RANKS[Math.min(RANKS.length - 1, Math.floor((lvl - 1) / 2))], into: xp - base, need: nxt - base };
}

// ---------- ساخت تمرین ----------
const wordRe = (w) => new RegExp('\\b' + String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:s|es|ed|d|ing)?\\b', 'i');
function distract(pool, item, key, n = 3) {
  const seen = new Set([String(item[key]).toLowerCase()]), out = [];
  for (const p of shuffle(pool)) { const v = String(p[key] || ''); if (v && !seen.has(v.toLowerCase())) { seen.add(v.toLowerCase()); out.push(v); if (out.length >= n) break; } }
  return out;
}
function mc(t, item, q, rightKey, pool, extra = {}) {
  const wrong = distract(pool, item, rightKey);
  if (wrong.length < 2) return null;
  const right = item[rightKey], opts = shuffle([right].concat(wrong));
  return Object.assign({ t, w: item.w, q, opts, ci: opts.indexOf(right), why: '' }, extra);
}
export function makeExercises(items, { pool = [], withTr = [], count = 12, kinds } = {}) {
  const P = [...items, ...pool.filter((p) => !items.some((i) => i.w === p.w)), ...BUILTIN.map(([w, fa]) => ({ w, fa }))];
  const want = (k) => !kinds || kinds.includes(k);
  const out = [];
  for (const it of items) {
    const list = [];
    if (want('img') && (it.emoji || it.img)) { const e = mc('img', it, 'این چیه؟', 'w', P, { emoji: it.emoji || '', img: it.img || '', say: it.w, why: it.w + ' یعنی «' + it.fa + '»' }); if (e) list.push(e); }
    if (want('mean')) { const e = mc('mean', it, it.w, 'fa', P, { say: it.w, ipa: it.ipa || '', why: it.w + ' یعنی «' + it.fa + '»' }); if (e) list.push(e); }
    if (want('rev')) { const e = mc('rev', it, it.fa, 'w', P, { why: it.w + ' یعنی «' + it.fa + '»' }); if (e) list.push(e); }
    if (want('listen')) { const e = mc('listen', it, 'چی شنیدی؟', 'w', P, { say: it.w, why: it.w + ' یعنی «' + it.fa + '»' }); if (e) list.push(e); }
    if (want('gap') && it.ex && wordRe(it.w).test(it.ex)) {
      const m = it.ex.match(wordRe(it.w))[0], wrong = distract(P, it, 'w'); // گزینه‌ها: خودِ شکل کلمه‌ای که توی جمله اومده
      if (wrong.length >= 2) { const opts = shuffle([m].concat(wrong.slice(0, 3))); list.push({ t: 'gap', w: it.w, q: it.ex.replace(wordRe(it.w), '_____'), fa: it.exfa || '', opts, ci: opts.indexOf(m), say: it.ex, why: it.exfa || '' }); }
    }
    if (want('order') && it.ex) {
      const tok = it.ex.trim().split(/\s+/);
      if (tok.length >= 4 && tok.length <= 10) { let sh = shuffle(tok), n = 0; while (sh.join(' ') === tok.join(' ') && n++ < 5) sh = shuffle(tok); list.push({ t: 'order', w: it.w, q: 'جمله رو مرتب کن', fa: it.exfa || '', tokens: sh, ans: tok, say: it.ex, why: '' }); }
    }
    out.push(list);
  }
  // از هر کلمه یکی‌یکی (چرخشی) برمی‌داریم تا تنوع باشه
  const res = []; let r = 0;
  while (res.length < count && list_has(out)) { for (const l of out) { if (l.length && res.length < count) { res.push(l.splice(rnd(l.length), 1)[0]); } } if (++r > 8) break; }
  const tr = (withTr || []).filter((x) => x && x.fa && x.en).slice(0, 2).map((x) => ({ t: 'tr', w: '', q: x.fa, en: x.en }));
  const order = { img: 0, mean: 1, listen: 2, rev: 3, gap: 4, order: 5, tr: 6 };
  res.sort((a, b) => order[a.t] - order[b.t] + (Math.random() - 0.5) * 1.6);
  return res.concat(tr).map((e, i) => Object.assign({ id: i + 1 }, e));
}
const list_has = (arr) => arr.some((l) => l.length);

// ---------- تصحیح ترجمه با مایکی ----------
const normS = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
export async function checkTranslation({ fa, en, ans }) {
  const a = String(ans || '').slice(0, 300), ref = String(en || '').slice(0, 300);
  if (!/[A-Za-z]/.test(a)) return { ok: false, fix: ref, why: 'جوابت انگلیسی نبود؛ سعی کن با کلمه‌های انگلیسی بنویسی.' };
  if (normS(a) === normS(ref)) return { ok: true, fix: ref, why: '' };
  try {
    const out = await ai({
      system: 'You are a warm, precise English teacher for Persian speakers. Reply with JSON only.',
      contents: [{ role: 'user', parts: [{ text: `A Persian-speaking learner translated a sentence into English.\nPersian: ${String(fa).slice(0, 300)}\nReference translation: ${ref}\nLearner answer: ${a}\n\nJudge by MEANING and grammar, not exact wording: the answer is ok if it conveys the same meaning with no real grammar mistake (small differences in word choice are fine). If it is not ok, give the corrected natural sentence in "fix" and explain the mistake in "why" in 1-2 short sentences of casual, friendly spoken Persian (محاوره‌ای، مثل یه دوست؛ بدون ایموجی). If it is ok, "why" can be a very short praise or a tiny tip.\nReturn ONLY: {"ok":true|false,"fix":"","why":""}` }] }],
      maxTokens: 400, temperature: 0.2, timeoutMs: 25000
    });
    const s = String(out || ''), j = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
    return { ok: !!j.ok, fix: String(j.fix || ref).slice(0, 300), why: String(j.why || '').slice(0, 400) };
  } catch (e) { return { ok: false, fix: ref, why: 'الان نتونستم با دقت بررسی کنم؛ جمله‌ی نمونه رو ببین و مقایسه کن.', soft: true }; }
}

// ---------- بازبینی ترجمه‌های فارسی (یک مایکیِ دوم دوباره چک می‌کنه؛ اگه نشد، همون اولی می‌مونه) ----------
const hasFa = (x) => /[؀-ۿ]/.test(String(x || ''));
export async function reviewFa(items) {
  // items: [{en, fa}]  ->  آرایهٔ فارسیِ اصلاح‌شده با همون ترتیب
  const base = items.map((x) => x.fa);
  if (!items.length) return base;
  try {
    const list = items.map((x, i) => i + '. EN: ' + String(x.en).slice(0, 200) + '\n   FA: ' + String(x.fa).slice(0, 240)).join('\n');
    const out = await ai({
      system: 'You are a meticulous English-Persian translator and Persian copy editor. Reply with JSON only.',
      contents: [{ role: 'user', parts: [{ text: `Check each Persian text below against its English original. It is shown to Persian learners of English, so it must be (1) accurate for the meaning used in the English, (2) natural colloquial Persian a native would really say, (3) free of word-for-word translation, typos and stiff bookish wording. For a single word, FA must be its most common meaning in that context (1-3 words).\nIf an item is already good, mark ok true. If not, give the corrected Persian in "fa".\n\n${list}\n\nReturn ONLY JSON: {"r":[{"i":0,"ok":true,"fa":""}]}` }] }],
      maxTokens: 1500, temperature: 0.1, timeoutMs: 40000
    });
    const s = String(out || ''), j = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
    for (const r of (Array.isArray(j.r) ? j.r : [])) {
      const i = +r.i, f = String(r.fa || '').replace(/\s+/g, ' ').trim();
      if (!(i >= 0 && i < base.length) || r.ok !== false || !f || !hasFa(f) || f.length > Math.max(40, String(base[i]).length * 2.2)) continue;
      base[i] = f;
    }
  } catch (e) { /* بازبینی نشد؛ همون ترجمهٔ اول */ }
  return base;
}

// ---------- راهنمای کوچک: جواب کامل نمی‌ده، فقط می‌گه تا کجا درسته و قدم بعدی چیه (هیچ‌چیز ذخیره نمی‌شه) ----------
const helpUsed = new Map(); // کلید روز+کاربر -> تعداد؛ فقط توی حافظه
export const HELP_CAP = 5, HELP_CAP_ADMIN = 15;
export function helpLeft(id, admin, now = Date.now()) {
  const k = dayOf(now) + '|' + id;
  for (const x of helpUsed.keys()) if (!x.startsWith(dayOf(now))) helpUsed.delete(x);
  return Math.max(0, (admin ? HELP_CAP_ADMIN : HELP_CAP) - (helpUsed.get(k) || 0));
}
const squash = (s) => normS(s).replace(/ /g, '');
export async function helpHint({ id, admin, kind, fa, en, ans, q, opts }) {
  if (helpLeft(id, admin) <= 0) return { left: 0, error: 'cap' };
  const kd = dayOf() + '|' + id;
  let prompt;
  if (kind === 'tr') {
    const a = String(ans || '').slice(0, 300), ref = String(en || '').slice(0, 300);
    prompt = `A Persian-speaking learner (maybe a beginner) is translating a Persian sentence into English and is stuck.\nPersian: ${String(fa).slice(0, 300)}\nCorrect English (SECRET, never write it out): ${ref}\nLearner's attempt so far: ${a || '(nothing yet)'}\n\nWrite a SHORT hint in simple, friendly, colloquial Persian (max 3 short sentences, no emojis):\n1) Say which words/parts of the attempt are already right.\n2) Point to the FIRST problem (a word, tense, word order, missing article...) without writing the corrected sentence.\n3) Give ONE small nudge for the next step (for example the English word for a hard Persian word, or which tense to use). If the attempt is empty, only give the first word or the sentence structure.\nNever reveal the whole correct sentence. English words inside the hint are fine.`;
  } else {
    prompt = `A Persian-speaking learner (maybe a beginner) is stuck on this English multiple-choice question.\nQuestion: ${String(q || '').slice(0, 300)}\nOptions: ${(Array.isArray(opts) ? opts : []).slice(0, 4).map((x, i) => (i + 1) + ') ' + String(x).slice(0, 120)).join('  ')}\nCorrect meaning (SECRET): ${String(en || '').slice(0, 300)}\n\nWrite a SHORT hint in simple, friendly, colloquial Persian (max 3 short sentences, no emojis): explain what the question is really asking and which rule or clue to look at, and if possible cross out one clearly wrong option. Do NOT say which option is correct.`;
  }
  let hint = '';
  try {
    const out = await ai({ system: 'You are a patient, kind English teacher for Persian speakers. You give hints, never full answers. Plain text only.', contents: [{ role: 'user', parts: [{ text: prompt }] }], maxTokens: 350, temperature: 0.3, timeoutMs: 25000 });
    hint = String(out || '').replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim().slice(0, 600);
  } catch (e) { return { left: helpLeft(id, admin), error: 'unavailable' }; }
  if (!hint || !hasFa(hint)) return { left: helpLeft(id, admin), error: 'unavailable' };
  const ref = String(en || '');
  if (kind === 'tr' && ref && squash(hint).includes(squash(ref)) && squash(ref).length > 8) return { left: helpLeft(id, admin), error: 'unavailable' };
  helpUsed.set(kd, (helpUsed.get(kd) || 0) + 1);
  return { hint, left: helpLeft(id, admin) };
}
export const _helpReset = () => helpUsed.clear();

// ---------- عکس کلمه‌ها از ویکی‌پدیا (عکس واقعی؛ کش توی حافظه) ----------
const imgCache = new Map();
export const okTitle = (t) => typeof t === 'string' && /^[A-Za-z0-9][A-Za-z0-9 _()'.-]{1,59}$/.test(t);
const imgMiss = new Map(); // شکست‌ها ۱۰ دقیقه کش می‌شن تا ویکی‌پدیا بی‌خودی فشار نیاد
async function fetchThumb(src, H) {
  // اگه عکس بزرگ بود، نسخهٔ کوچیک‌تر همون تصویر رو امتحان می‌کنیم
  const tries = [src];
  if (/\/\d+px-/.test(src)) { tries.push(src.replace(/\/\d+px-/, '/260px-')); tries.push(src.replace(/\/\d+px-/, '/160px-')); }
  for (const u of tries) {
    try {
      const ir = await fetcher(u, { headers: { 'User-Agent': H['User-Agent'] }, signal: AbortSignal.timeout(10000) });
      const ct = (ir.headers.get('content-type') || '').split(';')[0];
      if (!ir.ok || !/^image\/(jpeg|png|webp)$/.test(ct)) continue;
      const buf = Buffer.from(await ir.arrayBuffer());
      if (buf.length > 800 && buf.length < 300e3) return 'data:' + ct + ';base64,' + buf.toString('base64');
    } catch (e) { /* بعدی */ }
  }
  return null;
}
export async function wikiImage(title) {
  if (!okTitle(title)) return null;
  const key = title.toLowerCase();
  if (imgCache.has(key)) return imgCache.get(key);
  if (imgMiss.has(key) && Date.now() - imgMiss.get(key) < 600000) return null;
  let res = null;
  const H = { 'User-Agent': 'Surpri3eFX/1.0 (english-learning; https://forexweb.onrender.com)', Accept: 'application/json' };
  const srcs = [];
  try {
    // ۱) خلاصهٔ صفحه با همین عنوان
    const r = await fetcher('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_')) + '?redirect=true', { headers: H, signal: AbortSignal.timeout(8000) });
    if (r.ok) { const j = await r.json(); const src = j && j.type !== 'disambiguation' && j.thumbnail && j.thumbnail.source; if (src) srcs.push(src); }
  } catch (e) { /* ادامه */ }
  if (!srcs.length) {
    try {
      // ۲) جستجوی ویکی‌پدیا: نزدیک‌ترین صفحه‌ای که عکس داره
      const u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=4&gsrnamespace=0&prop=pageimages&piprop=thumbnail&pithumbsize=360&origin=*&gsrsearch=' + encodeURIComponent(title);
      const r = await fetcher(u, { headers: H, signal: AbortSignal.timeout(8000) });
      if (r.ok) {
        const j = await r.json(), pages = Object.values((j && j.query && j.query.pages) || {}).sort((x, y) => (x.index || 9) - (y.index || 9));
        for (const pg of pages) { if (pg.thumbnail && pg.thumbnail.source) srcs.push(pg.thumbnail.source); }
      }
    } catch (e) { /* ادامه */ }
  }
  for (const src of srcs.slice(0, 2)) {
    if (!/^https:\/\/upload\.wikimedia\.org\//.test(src)) continue;
    res = await fetchThumb(src, H);
    if (res) break;
  }
  if (imgCache.size > 300) imgCache.delete(imgCache.keys().next().value);
  if (res) imgCache.set(key, res); else { if (imgMiss.size > 500) imgMiss.clear(); imgMiss.set(key, Date.now()); }
  return res;
}
export async function wikiImages(titles) {
  const list = [...new Set((titles || []).filter(okTitle))].slice(0, 12), out = {};
  let i = 0;
  const worker = async () => { while (i < list.length) { const t = list[i++]; const d = await wikiImage(t); if (d) out[t] = d; } };
  await Promise.all([worker(), worker(), worker()]);
  return out;
}
export function _clearImgCache() { imgCache.clear(); imgMiss.clear(); }
