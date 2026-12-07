// عضویت اجباری کانال + قرعه‌کشی (ثبت‌نام با شماره، اسم و ایمیل)
// تنظیمات (کانال، روشن/خاموش بودن، باز بودن برای همه) توی kv می‌مونه؛ ثبت‌نام‌ها توی دیتابیس سوم (یا اصلی اگه سوم نبود).
import { kvGet, kvSet } from './kv.js';
import { auxSql, ensureAux } from './auxdb.js';
import { coreSql } from './db.js';

const CFG_DEF = { chan: '', force: false, open: false, refOpen: false, title: 'قرعه‌کشی حساب پراپ' };
let cfgC = null;
export async function getCfg() {
  if (cfgC && Date.now() - cfgC.at < 60e3) return cfgC.v;
  let v = null;
  try { v = (await kvGet('gvcfg', {})) || {}; } catch (e) { console.error('gv cfg read failed:', e && e.message); }
  // اگه خوندن تنظیمات نشد، نباید «پیش‌فرض خاموش» رو درست فرض کنیم و قفل بیفته؛ آخرین تنظیم سالم نگه داشته می‌شه و دفعهٔ بعد دوباره تلاش می‌کنیم
  if (v === null) {
    if (cfgC) { cfgC = { v: cfgC.v, at: Date.now() - 55e3 }; return cfgC.v; }
    const envOnly = String(process.env.FORCE_CHANNEL || '').trim();
    return Object.assign({}, CFG_DEF, envOnly ? { chan: envOnly, force: true } : {});
  }
  const env = String(process.env.FORCE_CHANNEL || '').trim();
  const c = Object.assign({}, CFG_DEF, env ? { chan: env, force: true } : {}, v);
  cfgC = { v: c, at: Date.now() };
  return c;
}
export async function setCfg(patch) {
  const c = Object.assign({}, await getCfg(), patch);
  cfgC = { v: c, at: Date.now() };
  await kvSet('gvcfg', { chan: c.chan, force: !!c.force, open: !!c.open, refOpen: !!c.refOpen, title: c.title });
  return c;
}
// @username یا لینک t.me یا آیدی عددی منفی ← شناسهٔ قابل استفاده برای API
export function normChan(x) {
  let s = String(x || '').trim();
  s = s.replace(/^https?:\/\/t\.me\//i, '').replace(/^t\.me\//i, '');
  if (/^-?\d{6,}$/.test(s)) return s;
  s = s.replace(/^@/, '').split(/[/?]/)[0];
  return /^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(s) ? '@' + s : '';
}
export const chanUrl = (c) => (/^@/.test(c) ? 'https://t.me/' + c.slice(1) : '');

// ---- عضویت ----
const memC = new Map(); // tgId -> { ok, at }
const MEMBER = new Set(['member', 'administrator', 'creator']);
const gate = { err: '', errAt: 0, fails: 0, okAt: 0 };
export const gateStatus = () => Object.assign({}, gate);
// true/false؛ اگه نشه چک کرد (ربات توی کانال ادمین نیست، اینترنت و...) null می‌دیم تا کاربرها بی‌دلیل قفل نشن
// عضو بودن فقط یک دقیقه از حافظه جواب می‌ده تا کسی که از کانال خارج می‌شه سریع قفل بشه؛ خروج‌ها هم از تلگرام (chat_member) فوری می‌رسه
export async function isMember(tg, tgId) {
  const c = await getCfg();
  if (!c.force || !c.chan) return true;
  const k = String(tgId), m = memC.get(k);
  if (m && Date.now() - m.at < (m.ok ? 60e3 : 10e3)) return m.ok;
  try {
    const r = await tg.member(c.chan, tgId);
    const ok = MEMBER.has(r && r.status) || (r && r.status === 'restricted' && r.is_member === true);
    if (memC.size > 8000) memC.clear();
    memC.set(k, { ok, at: Date.now() });
    gate.okAt = Date.now();
    return ok;
  } catch (e) {
    gate.err = String(e && e.message || e).slice(0, 160); gate.errAt = Date.now(); gate.fails++;
    console.error('force-join check:', gate.err);
    // اگه قبلاً عضو نبودنش مشخص شده بود، با یک خطای موقتی از تلگرام آزادش نمی‌کنیم
    if (m && !m.ok && Date.now() - m.at < 30 * 60e3) return false;
    return null;
  }
}
// خبر فوری تلگرام دربارهٔ ورود یا خروج یک نفر از کانال
export function onChatMember(u, chanCfg) {
  try {
    const cm = u && u.chat_member; if (!cm || !cm.new_chat_member || !cm.new_chat_member.user) return false;
    const ch = String(chanCfg || '').toLowerCase(); const chat = cm.chat || {};
    const same = ch && (ch === String(chat.id).toLowerCase() || ch === '@' + String(chat.username || '').toLowerCase());
    if (!same) return false;
    const st = cm.new_chat_member.status, ok = MEMBER.has(st) || (st === 'restricted' && cm.new_chat_member.is_member === true);
    memC.set(String(cm.new_chat_member.user.id), { ok, at: Date.now() });
    return true;
  } catch (e) { return false; }
}
export const forgetMember = (tgId) => memC.delete(String(tgId));

// ---- ثبت‌نام ----
export const validEmail = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e) && e.length <= 254;
export const cleanName = (n) => String(n || '').replace(/[<>&\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
export const cleanPhone = (p) => { const s = String(p || '').replace(/[^\d+]/g, ''); const d = s.replace(/\D/g, ''); return d.length >= 8 && d.length <= 15 ? '+' + d : ''; };
export async function getEntry(tgId) {
  await ensureAux();
  const r = await auxSql`SELECT tg_id, phone, name, email, username, created_at FROM gv_entries WHERE tg_id=${String(tgId)}`;
  return r[0] || null;
}
export async function saveEntry(e) {
  await ensureAux();
  await auxSql`INSERT INTO gv_entries (tg_id, phone, name, email, username) VALUES (${String(e.tg)}, ${e.phone}, ${e.name}, ${e.email}, ${e.username || null})
    ON CONFLICT (tg_id) DO UPDATE SET phone = EXCLUDED.phone, name = EXCLUDED.name, email = EXCLUDED.email, username = EXCLUDED.username`;
}
export async function delEntry(tgId) { await ensureAux(); await auxSql`DELETE FROM gv_entries WHERE tg_id=${String(tgId)}`; }
// آمار: کل، امروز، ۲۴ ساعت، هفت روز اخیر (برای نمودار کوچیک)
let stC = null;
export async function stats(force) {
  if (!force && stC && Date.now() - stC.at < 20e3) return stC.v;
  await ensureAux();
  const [a] = await auxSql`SELECT COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours')::int AS h24,
      COUNT(*) FILTER (WHERE (created_at AT TIME ZONE 'Asia/Tehran')::date = (NOW() AT TIME ZONE 'Asia/Tehran')::date)::int AS today FROM gv_entries`;
  const d = await auxSql`SELECT to_char((created_at AT TIME ZONE 'Asia/Tehran')::date, 'MM-DD') AS d, COUNT(*)::int AS n FROM gv_entries WHERE created_at > NOW() - INTERVAL '7 days' GROUP BY 1 ORDER BY 1`;
  const v = { total: a.total, h24: a.h24, today: a.today, days: d };
  stC = { v, at: Date.now() };
  return v;
}
export async function list(page, size = 8) {
  await ensureAux();
  const r = await auxSql`SELECT tg_id, phone, name, email, username, created_at FROM gv_entries ORDER BY created_at DESC LIMIT ${size + 1} OFFSET ${page * size}`;
  return { rows: r.slice(0, size), more: r.length > size };
}
export async function randomWinner() {
  await ensureAux();
  const r = await auxSql`SELECT tg_id, phone, name, email, username FROM gv_entries ORDER BY random() LIMIT 1`;
  return r[0] || null;
}
export async function allTgIds() { await ensureAux(); return (await auxSql`SELECT tg_id FROM gv_entries`).map((x) => String(x.tg_id)); }

// ---- افزایش شانس (رفرال) ----
// دعوت وقتی «معتبر» حساب می‌شه که دعوت‌شده کاربر تازهٔ ربات باشه و (اگه عضویت اجباری روشنه) عضو کانال هم شده باشه.
export const REF_GOAL = 5;
export const refCode = (id) => 'ref_' + String(id);
export const parseRef = (text) => { const m = /^\/start(?:@\w+)?\s+ref_(\d{5,15})$/i.exec(String(text || '').trim()); return m ? m[1] : null; };
// قبل از ساخته شدن حساب کاربر صدا زده می‌شه؛ اگه قبلاً توی ربات بوده تازه حساب نمی‌شه. اگه دیتابیس جواب نداد null (شمرده نمی‌شه).
export async function refIsNew(tgId) {
  try { const r = await coreSql`SELECT 1 FROM tg_links WHERE tg_id=${String(tgId)} LIMIT 1`; return r.length === 0; } catch (e) { return null; }
}
export async function refAdd(inviter, invitee, ok) {
  if (String(inviter) === String(invitee)) return false;
  await ensureAux();
  const r = await auxSql`INSERT INTO gv_refs (invitee, inviter, ok) VALUES (${String(invitee)}, ${String(inviter)}, ${!!ok}) ON CONFLICT (invitee) DO NOTHING RETURNING invitee`;
  return r.length > 0;
}
// تأیید یک دعوت؛ اگه تازه تأیید شد { inviter, count } برمی‌گردونه
export async function refConfirm(invitee) {
  await ensureAux();
  const r = await auxSql`UPDATE gv_refs SET ok=TRUE WHERE invitee=${String(invitee)} AND ok=FALSE RETURNING inviter`;
  if (!r.length) return null;
  return { inviter: String(r[0].inviter), count: await refCount(r[0].inviter) };
}
export async function refCount(inviter) {
  await ensureAux();
  const [r] = await auxSql`SELECT COUNT(*)::int AS n FROM gv_refs WHERE inviter=${String(inviter)} AND ok`;
  return r ? r.n : 0;
}
export async function refStats(goal = REF_GOAL) {
  await ensureAux();
  const [a] = await auxSql`SELECT COUNT(*) FILTER (WHERE ok)::int AS total, COUNT(DISTINCT inviter) FILTER (WHERE ok)::int AS inviters FROM gv_refs`;
  const [b] = await auxSql`SELECT COUNT(*)::int AS n FROM (SELECT inviter FROM gv_refs WHERE ok GROUP BY inviter HAVING COUNT(*) >= ${goal}) x`;
  const top = await auxSql`SELECT inviter, COUNT(*)::int AS n FROM gv_refs WHERE ok GROUP BY inviter ORDER BY n DESC LIMIT 5`;
  return { total: a.total, inviters: a.inviters, reached: b.n, top };
}

// ---- سایت: روزشمار، گردونه و نتایج (تنظیمات از پنل مدیریت سایت) ----
const SITE_DEF = { on: false, vis: 'admin', title: 'قرعه‌کشی حساب پراپ', sub: 'تا شروع قرعه‌کشی', btn: 'دیدن نتایج برندگان', doneSub: 'نتایج به‌زودی اعلام می‌شه', prize: '', startAt: 0, total: 0, winners: [] };
let siteC = null;
const txt = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export function cleanWinners(a) {
  const out = [];
  for (const w of Array.isArray(a) ? a : []) {
    const n = Math.floor(+(w && w.n));
    if (!(n >= 1 && n <= 9999999)) continue;
    out.push({ n, name: txt(w.name, 40), prize: txt(w.prize, 40) });
    if (out.length >= 100) break;
  }
  return out;
}
export async function getSite() {
  if (siteC && Date.now() - siteC.at < 30e3) return siteC.v;
  let v = null;
  try { v = (await kvGet('gvsite', {})) || {}; } catch (e) { if (siteC) return siteC.v; v = {}; }
  const c = Object.assign({}, SITE_DEF, v); c.winners = cleanWinners(c.winners);
  siteC = { v: c, at: Date.now() };
  return c;
}
export async function setSite(p) {
  const c = Object.assign({}, await getSite());
  if ('on' in p) c.on = !!p.on;
  if ('vis' in p) c.vis = p.vis === 'all' ? 'all' : 'admin';
  for (const [k, n] of [['title', 60], ['sub', 60], ['btn', 40], ['doneSub', 60], ['prize', 80]]) if (k in p) c[k] = txt(p[k], n) || SITE_DEF[k];
  if ('startAt' in p) { const t = Math.floor(+p.startAt); c.startAt = t > 0 && t < 4e12 ? t : 0; }
  if ('total' in p) c.total = Math.max(0, Math.min(9999999, Math.floor(+p.total) || 0));
  if ('winners' in p) c.winners = cleanWinners(p.winners);
  siteC = { v: c, at: Date.now() };
  await kvSet('gvsite', c);
  return c;
}
export async function siteView(isAdmin) {
  const c = await getSite();
  if (!c.on || (c.vis !== 'all' && !isAdmin)) return { on: false };
  const now = Date.now(), started = c.startAt > 0 && now >= c.startAt;
  const o = { on: true, admin: !!isAdmin, title: c.title, sub: c.sub, btn: c.btn, doneSub: c.doneSub, prize: c.prize, startAt: c.startAt, now, started, total: c.total, count: c.winners.length };
  if (started || isAdmin) o.winners = c.winners;
  return o;
}
// ثبت‌نامی‌ها به ترتیب ثبت‌نام شماره می‌گیرن (۱ تا N)؛ k نفر تصادفی انتخاب می‌شن
export async function pickRandom(k) {
  await ensureAux();
  const [t] = await auxSql`SELECT COUNT(*)::int AS n FROM gv_entries`;
  const rows = await auxSql`SELECT n, name FROM (SELECT ROW_NUMBER() OVER (ORDER BY created_at, tg_id)::int AS n, name FROM gv_entries) x ORDER BY random() LIMIT ${Math.max(1, Math.min(100, k | 0))}`;
  return { total: t.n, winners: rows.map((r) => ({ n: r.n, name: txt(r.name, 40) })) };
}
export async function countEntries() { await ensureAux(); const [t] = await auxSql`SELECT COUNT(*)::int AS n FROM gv_entries`; return t.n; }

// ---- متن‌ها و نام دکمه‌های بخش قرعه‌کشی و افزایش شانس توی ربات ----
export const UI_DEF = {
  menuBtn: 'قرعه‌کشی؛ برنده حساب پراپ شو',
  intro: 'با ثبت‌نام توی قرعه‌کشی، شانس برنده شدن حساب پراپ فرم رو داری.\nفقط سه مرحله‌ست: شماره‌ت، اسمت و ایمیلت.',
  startBtn: 'شروع ثبت‌نام',
  doneText: 'نتیجهٔ قرعه‌کشی همین‌جا از ربات اعلام می‌شه.',
  winMsg: '🎉 تبریک! تو برندهٔ قرعه‌کشی شدی. برای هماهنگی دریافت جایزه، به پشتیبانی پیام بده.',
  refBtn: 'افزایش شانس',
  refBanner: '🔥 فقط با دعوت ۵ نفر از دوستات، ۱۵ شانس اضافه برای برنده شدن ۱۰ اکانت پراپ بگیر!\n⏳ این فرصت محدوده و آفر به‌زودی تموم میشه!\n\n🎯 همین الان دعوت‌هات رو شروع کن\n\nشانس بیشتر یعنی احتمال برنده شدن بیشتر 🚀',
  refShareTop: 'قراره بین شرکت‌کننده‌ها ۱۰ اکانت پراپ قرعه‌کشی بشه!\n\nمنم گفتم تو رو دعوت کنم که تو هم شانست رو امتحان کنی 🎁\n\n👇 از این لینک وارد شو و ثبت‌نام کن:',
  refLinkText: 'وارد قرعه‌کشی شو',
  refShareEnd: '⏳ فرصت محدوده قرعه کشی بزودی انجام میشه جا نمونی',
  refCongrats: '🎉 تبریک!\n\nدعوت‌هات به هدف رسید و شانس تو نسبت به بقیه بیشتر شد 🚀\n\nهرچی بیشتر دعوت کنی، بیشتر جلو می‌افتی.',
  refGoal: 5
};
const LONG = new Set(['intro', 'doneText', 'winMsg', 'refBanner', 'refShareTop', 'refShareEnd', 'refCongrats']);
let uiC = null;
export async function getUi() {
  if (uiC && Date.now() - uiC.at < 30e3) return uiC.v;
  let v = null;
  try { v = (await kvGet('gvui', {})) || {}; } catch (e) { if (uiC) return uiC.v; v = {}; }
  const c = Object.assign({}, UI_DEF);
  for (const k of Object.keys(UI_DEF)) if (k !== 'refGoal' && typeof v[k] === 'string' && v[k].trim()) c[k] = v[k];
  c.refGoal = Math.max(1, Math.min(50, Math.floor(+v.refGoal) || UI_DEF.refGoal));
  uiC = { v: c, at: Date.now() };
  return c;
}
export async function setUi(p) {
  const cur = await getUi(), c = Object.assign({}, cur);
  for (const k of Object.keys(UI_DEF)) {
    if (!(k in p)) continue;
    if (k === 'refGoal') { c.refGoal = Math.max(1, Math.min(50, Math.floor(+p.refGoal) || cur.refGoal)); continue; }
    const s = String(p[k] == null ? '' : p[k]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/g, '').trim().slice(0, LONG.has(k) ? 700 : 60);
    c[k] = s || UI_DEF[k];
  }
  uiC = { v: c, at: Date.now() };
  await kvSet('gvui', c);
  return c;
}
