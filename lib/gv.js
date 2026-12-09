// عضویت اجباری کانال + قرعه‌کشی (ثبت‌نام با شماره، اسم و ایمیل)
// تنظیمات (کانال، روشن/خاموش بودن، باز بودن برای همه) توی kv می‌مونه؛ ثبت‌نام‌ها توی دیتابیس سوم (یا اصلی اگه سوم نبود).
import { kvGet, kvSet } from './kv.js';
import { auxSql, ensureAux } from './auxdb.js';
import { coreSql } from './db.js';
import * as GVM from './gvmirror.js';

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
  GVM.touch(e.tg); // کپی پشتیبان روی دیتابیس اصلی
}
export async function delEntry(tgId) { await ensureAux(); await auxSql`DELETE FROM gv_entries WHERE tg_id=${String(tgId)}`; GVM.untouch(tgId); }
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
  if (r.length) GVM.touch(null, true);
  return r.length > 0;
}
// تأیید یک دعوت؛ اگه تازه تأیید شد { inviter, count } برمی‌گردونه
export async function refConfirm(invitee) {
  await ensureAux();
  const r = await auxSql`UPDATE gv_refs SET ok=TRUE WHERE invitee=${String(invitee)} AND ok=FALSE RETURNING inviter`;
  if (!r.length) return null;
  GVM.touch(null, true);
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

// ---- تایمر قرعه‌کشی و برنده‌ها (تنظیم از پنل لوموس توی ربات) ----
const TM_DEF = { mode: 'off', startAt: 0, since: 0, sub: 'تا شروع قرعه‌کشی', doneSub: 'نتایج به‌زودی اعلام می‌شه', prize: '' };
let tmC = null;
const txt = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export async function getTimer() {
  if (tmC && Date.now() - tmC.at < 30e3) return tmC.v;
  let v = null;
  try { v = (await kvGet('gvtimer', {})) || {}; } catch (e) { if (tmC) return tmC.v; v = {}; }
  const c = Object.assign({}, TM_DEF, v);
  if (!['off', 'trial', 'open'].includes(c.mode)) c.mode = 'off';
  tmC = { v: c, at: Date.now() };
  return c;
}
export async function setTimer(p) {
  const c = Object.assign({}, await getTimer());
  if ('mode' in p && ['off', 'trial', 'open'].includes(p.mode)) c.mode = p.mode;
  if ('startAt' in p) { const t = Math.floor(+p.startAt); c.startAt = t > 0 && t < 4e12 ? t : 0; c.since = c.startAt ? Date.now() : 0; }
  for (const [k, n] of [['sub', 60], ['doneSub', 60], ['prize', 80]]) if (k in p) c[k] = txt(p[k], n) || TM_DEF[k];
  tmC = { v: c, at: Date.now() };
  await kvSet('gvtimer', c);
  return c;
}
// «۲۰ روز ساعت ۱۸:۳۰» یا «۲۰۲۶-۱۲-۳۰ ۱۸:۳۰» (ساعت تهران) ← میلی‌ثانیه؛ اگه نفهمید null
const FA_D = '۰۱۲۳۴۵۶۷۸۹', AR_D = '٠١٢٣٤٥٦٧٨٩';
export function parseWhen(text, nowMs) {
  const s = String(text || '').replace(/[۰-۹]/g, (d) => FA_D.indexOf(d)).replace(/[٠-٩]/g, (d) => AR_D.indexOf(d)).replace(/[٫.،]/g, ':').trim();
  const TZ = 3.5 * 3600e3;
  let hh = null, mm = 0;
  const tm = /(\d{1,2}):(\d{2})/.exec(s) || /ساعت\s*(\d{1,2})(?!\d)/.exec(s);
  if (tm) { hh = +tm[1]; mm = tm[2] != null && tm[2].length === 2 && /:/.test(tm[0]) ? +tm[2] : 0; if (hh > 23 || mm > 59) return null; }
  const dm = /(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/.exec(s);
  if (dm) {
    const y = +dm[1], mo = +dm[2], d = +dm[3];
    if (y < 1700 || mo < 1 || mo > 12 || d < 1 || d > 31) return null; // فقط میلادی
    const t = Date.UTC(y, mo - 1, d, hh == null ? 20 : hh, mm) - TZ;
    return t > nowMs ? t : null;
  }
  const dd = /(\d+)\s*روز/.exec(s), hr = /(\d+)\s*ساعت(?!\s*\d)/.exec(s);
  if (!dd && !hr) return null;
  let base = nowMs + ((dd ? +dd[1] : 0) * 86400e3) + (hr ? +hr[1] * 3600e3 : 0);
  if (hh != null) { // ساعت دقیق همون روز به وقت تهران
    const loc = new Date(base + TZ), t = Date.UTC(loc.getUTCFullYear(), loc.getUTCMonth(), loc.getUTCDate(), hh, mm) - TZ;
    base = t;
  }
  return base > nowMs ? base : null;
}
// برنده‌ها: هر خط یک نفر (اسم، ایمیل، شماره)؛ جداکننده ویرگول، تب، | یا فاصله
export function parseWinners(text) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue;
    const parts = line.split(/\s*[,،;|\t]\s*/).map((x) => x.trim()).filter(Boolean);
    let email = '', phone = '', names = [];
    for (const p of parts.length > 1 ? parts : line.split(/\s+/)) {
      if (!email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(p)) email = p.toLowerCase();
      else if (!phone && /^\+?[\d۰-۹٠-٩][\d۰-۹٠-٩\s-]{6,}$/.test(p)) phone = cleanPhoneAny(p);
      else names.push(p);
    }
    const name = txt(names.join(' '), 40);
    if (!name && !email && !phone) continue;
    out.push({ name, email: email.slice(0, 80), phone });
    if (out.length >= 200) break;
  }
  return out;
}
const cleanPhoneAny = (p) => { const d = String(p).replace(/[۰-۹]/g, (x) => FA_D.indexOf(x)).replace(/[٠-٩]/g, (x) => AR_D.indexOf(x)).replace(/\D/g, ''); return d.length >= 8 && d.length <= 15 ? d : ''; };
const tail10 = (p) => String(p || '').replace(/\D/g, '').slice(-10);
let wnC = null; // کش کوتاه تا وقتی برنده‌ای ثبت نشده، هر بار به دیتابیس نریم
export async function getWinners() {
  if (wnC && Date.now() - wnC.at < 20e3) return wnC.v;
  let v = null;
  try { v = (await kvGet('gvwin', {})) || {}; } catch (e) { if (wnC) return wnC.v; v = {}; }
  const r = { list: Array.isArray(v.list) ? v.list : [], pub: !!v.pub, pubAt: +v.pubAt || 0 };
  wnC = { v: r, at: Date.now() };
  return r;
}
export async function setWinners(p) {
  const c = Object.assign({}, await getWinners());
  if ('list' in p) c.list = (p.list || []).slice(0, 200);
  if ('pub' in p) { const np = !!p.pub; if (np && !c.pub) c.pubAt = Date.now(); c.pub = np; }
  wnC = { v: c, at: Date.now() };
  await kvSet('gvwin', c);
  return c;
}
// اسم و شمارهٔ ماسک‌شده برای نمایش به همه (ایمیل و شماره کامل فقط برای ادمینه)
// شمارهٔ ماسک‌شده: بدون کد کشور و صفر اول؛ سه رقم اول، سه رقم وسط پنهان، چهار رقم آخر (912***6789)
export const maskPhone = (p) => { const d = String(p || '').replace(/\D/g, ''); if (d.length >= 10) { const t = d.slice(-10); return t.slice(0, 3) + '***' + t.slice(-4); } return d.length >= 7 ? d.slice(0, 3) + '***' + d.slice(-3) : ''; };
export const maskEmail = (e) => { const m = /^([^@]+)@(.+)$/.exec(String(e || '')); return m ? m[1].slice(0, 2) + '***@' + m[2] : ''; };
// برنده‌هایی که توی ثبت‌نامی‌های ربات هستن (با ایمیل یا شماره) تا بشه بهشون پیام داد
export async function matchWinners(list) {
  await ensureAux();
  const rows = await auxSql`SELECT tg_id, phone, email, name FROM gv_entries`;
  const byE = new Map(), byP = new Map();
  for (const r of rows) { byE.set(String(r.email || '').toLowerCase(), r); byP.set(tail10(r.phone), r); }
  return list.map((w) => (w.email && byE.get(w.email)) || (w.phone && byP.get(tail10(w.phone))) || null);
}
// چند ثبت‌نامی تصادفی برای تست رولت (فقط اسم و شماره)
export async function sampleEntries(n) {
  await ensureAux();
  return (await auxSql`SELECT name, phone FROM gv_entries ORDER BY random() LIMIT ${Math.max(1, Math.min(60, n | 0))}`).map((x) => ({ name: x.name, phone: x.phone }));
}
// همهٔ اسم‌های ثبت‌نامی (برای رولت)
export async function allNames() {
  await ensureAux();
  return (await auxSql`SELECT name FROM gv_entries ORDER BY created_at LIMIT 5000`).map((x) => String(x.name || '').trim()).filter(Boolean);
}
// تنظیم رولت قرعه‌کشی: mode خاموش|آزمایشی|باز، done: آخرین اجرای خودکار (تا دوبار اجرا نشه)
let drC = null;
export async function getDraw() {
  if (drC && Date.now() - drC.at < 600e3) return drC.v; // فقط همین سرور عوضش می‌کنه؛ پس کش طولانی بی‌خطره و رولت بیکار دیتابیس رو بیدار نگه نمی‌داره
  let v = {}; try { v = (await kvGet('gvdraw', {})) || {}; } catch (e) { if (drC) return drC.v; }
  const c = { mode: ['off', 'trial', 'open'].includes(v.mode) ? v.mode : 'off', done: v.done && v.done.mode ? { mode: String(v.done.mode), at: +v.done.at || 0 } : null };
  drC = { v: c, at: Date.now() };
  return c;
}
export async function setDraw(p) {
  const c = Object.assign({}, await getDraw());
  if ('mode' in p && ['off', 'trial', 'open'].includes(p.mode)) c.mode = p.mode;
  if ('done' in p) c.done = p.done;
  drC = { v: c, at: Date.now() };
  await kvSet('gvdraw', c);
  return c;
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

// ---- بخش قرعه‌کشی روی سایت (تب «قرعه‌کشی» توی آمار) ----
// برنده‌ها فقط دستی توسط ادمین وارد می‌شن (همون فهرست برندهٔ ربات)؛ رولت سایت فقط روی همون‌ها می‌ایسته و هیچ قرعهٔ تصادفی‌ای انجام نمی‌ده.
export const SITE_DEF = {
  vis: 'off', pos: 'last', label: 'قرعه‌کشی', title: 'قرعه‌کشی حساب پراپ', prize: '', sub: 'تا شروع قرعه‌کشی', doneSub: 'نتایج به‌زودی اعلام می‌شه', note: '',
  drawLabel: 'تماشای قرعه‌کشی', accent: 'blue', speed: 'normal', units: 4, sync: true, startAt: 0,
  showTimer: true, showDraw: true, showCount: true, showList: true, namesOn: true, forcePlay: true, countManual: 0
};
const ACCENTS = ['blue', 'gold', 'green', 'violet', 'rose'];
let siC = null;
function normSite(v) {
  const c = Object.assign({}, SITE_DEF, v || {});
  if (!['off', 'me', 'all'].includes(c.vis)) c.vis = 'off';
  if (!['first', 'last'].includes(c.pos)) c.pos = 'last';
  if (!ACCENTS.includes(c.accent)) c.accent = 'blue';
  if (!['fast', 'normal', 'slow'].includes(c.speed)) c.speed = 'normal';
  c.units = c.units === 3 ? 3 : 4;
  for (const k of ['sync', 'showTimer', 'showDraw', 'showCount', 'showList', 'namesOn', 'forcePlay']) c[k] = !!c[k];
  for (const [k, n] of [['label', 16], ['title', 60], ['prize', 80], ['sub', 60], ['doneSub', 80], ['drawLabel', 30]]) c[k] = txt(c[k], n) || SITE_DEF[k];
  c.note = String(c.note || '').replace(/[\u0000-\u0008<>]/g, ' ').slice(0, 400).trim();
  const t = Math.floor(+c.startAt); c.startAt = t > 0 && t < 4e12 ? t : 0;
  const cm = Math.floor(+c.countManual); c.countManual = cm > 0 && cm < 1e7 ? cm : 0;
  return c;
}
export async function getSite() {
  if (siC && Date.now() - siC.at < 60e3) return siC.v;
  let v = null;
  try { v = (await kvGet('gvsite', {})) || {}; } catch (e) { if (siC) return siC.v; v = {}; }
  const c = normSite(v); siC = { v: c, at: Date.now() };
  return c;
}
export async function setSite(p) {
  const c = normSite(Object.assign({}, await getSite(), p || {}));
  siC = { v: c, at: Date.now() };
  await kvSet('gvsite', c);
  return c;
}
let cntC = null;
async function cachedCount() {
  if (cntC && Date.now() - cntC.at < 300e3) return cntC.v;
  let n = cntC ? cntC.v : 0; try { n = await countEntries(); } catch (e) { /* همون عدد قبلی */ }
  cntC = { v: n, at: Date.now() }; return n;
}
let nmC = null;
// فهرست اسم‌ها؛ هر ۱۰ دقیقه از دیتابیس، و یک نسخهٔ ذخیره‌شده (kv) برای وقتی دیتابیس قطعه
export async function publicNames() {
  if (!nmC || Date.now() - nmC.at > 600e3) {
    let l = null;
    try { l = await allNames(); } catch (e) { l = null; }
    if (l && l.length) {
      if (!nmC || nmC.l.length !== l.length) { try { await kvSet('gvnames', { l: l.slice(0, 2500), n: l.length }); } catch (e) { /* ignore */ } }
      nmC = { l, at: Date.now() };
    } else {
      let snap = null; try { snap = await kvGet('gvnames', null); } catch (e) { snap = null; }
      nmC = { l: nmC ? nmC.l : (snap && Array.isArray(snap.l) ? snap.l : []), at: Date.now() - 540e3 }; // دیتابیس نبود: همون قبلی، یک دقیقهٔ دیگه دوباره تلاش
    }
  }
  return nmC.l;
}
// آنچه به بیننده نشون داده می‌شه؛ شمارهٔ کامل و ایمیل هیچ‌وقت برای عموم نمی‌ره
export async function siteView(admin) {
  const c = await getSite();
  if (c.vis === 'off' || (c.vis === 'me' && !admin)) return { on: false };
  const wn = await getWinners();
  let startAt = c.startAt;
  if (c.sync) { try { startAt = (await getTimer()).startAt || 0; } catch (e) { startAt = c.startAt; } }
  const show = wn.pub || admin;
  const winners = show ? wn.list.map((w) => ({ name: w.name || '', phone: w.phone ? maskPhone(w.phone) : '' })) : [];
  const real = c.countManual || !c.showCount ? 0 : await cachedCount();
  const total = c.countManual || real || (await cachedCount());
  const count = c.showCount ? total : 0;
  const rev = wn.pub && winners.length ? String(wn.pubAt || 0) + ':' + winners.length : '';
  const { vis, ...pub } = c; delete pub.startAt; delete pub.sync; delete pub.countManual;
  return { on: true, trial: c.vis === 'me', admin: !!admin, now: Date.now(), startAt, pub: !!wn.pub, winners, count, total, rev, cfg: pub };
}
