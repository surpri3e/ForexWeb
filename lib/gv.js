// عضویت اجباری کانال + قرعه‌کشی (ثبت‌نام با شماره، اسم و ایمیل)
// تنظیمات (کانال، روشن/خاموش بودن، باز بودن برای همه) توی kv می‌مونه؛ ثبت‌نام‌ها توی دیتابیس سوم (یا اصلی اگه سوم نبود).
import { kvGet, kvSet } from './kv.js';
import { auxSql, ensureAux } from './auxdb.js';

const CFG_DEF = { chan: '', force: false, open: false, title: 'قرعه‌کشی حساب پراپ' };
let cfgC = null;
export async function getCfg() {
  if (cfgC && Date.now() - cfgC.at < 60e3) return cfgC.v;
  let v = {};
  try { v = (await kvGet('gvcfg', {})) || {}; } catch (e) { v = cfgC ? cfgC.v : {}; }
  const env = String(process.env.FORCE_CHANNEL || '').trim();
  const c = Object.assign({}, CFG_DEF, env ? { chan: env, force: true } : {}, v);
  cfgC = { v: c, at: Date.now() };
  return c;
}
export async function setCfg(patch) {
  const c = Object.assign({}, await getCfg(), patch);
  cfgC = { v: c, at: Date.now() };
  await kvSet('gvcfg', { chan: c.chan, force: !!c.force, open: !!c.open, title: c.title });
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
// true/false؛ اگه نشه چک کرد (ربات توی کانال ادمین نیست، اینترنت و...) null می‌دیم تا کاربرها بی‌دلیل قفل نشن
export async function isMember(tg, tgId) {
  const c = await getCfg();
  if (!c.force || !c.chan) return true;
  const k = String(tgId), m = memC.get(k);
  if (m && Date.now() - m.at < (m.ok ? 10 * 60e3 : 15e3)) return m.ok;
  try {
    const r = await tg.member(c.chan, tgId);
    const ok = MEMBER.has(r && r.status) || (r && r.status === 'restricted' && r.is_member === true);
    if (memC.size > 8000) memC.clear();
    memC.set(k, { ok, at: Date.now() });
    return ok;
  } catch (e) {
    console.error('force-join check:', e && e.message);
    return null;
  }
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
