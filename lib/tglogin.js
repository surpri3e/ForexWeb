// ورود به سایت با تلگرام: سایت یک کد یک‌بارمصرف می‌سازه، کاربر توی ربات «Start» می‌زنه، ربات کد رو تأیید می‌کنه
// و سایت با poll کردن توکن می‌گیره. کدها فقط توی حافظه‌ان (۵ دقیقه) و هیچ فشاری به دیتابیس نمی‌آد.
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
const codes = new Map(); // code -> { at, tg: null | string }
const TTL = 5 * 60e3;
const sweep = () => { const t = Date.now() - TTL; for (const [k, v] of codes) if (v.at < t) codes.delete(k); };
export function startLogin() {
  sweep(); if (codes.size > 2000) return null;
  const code = crypto.randomBytes(9).toString('base64url').replace(/[^A-Za-z0-9]/g, 'x').slice(0, 12);
  codes.set(code, { at: Date.now(), tg: null });
  return code;
}
export function confirmLogin(code, tgId) {
  const c = codes.get(String(code)); if (!c || Date.now() - c.at > TTL) return false;
  c.tg = String(tgId); return true;
}
// فقط یک بار می‌شه گرفت
export function takeLogin(code) {
  const c = codes.get(String(code)); if (!c) return { gone: true };
  if (Date.now() - c.at > TTL) { codes.delete(String(code)); return { gone: true }; }
  if (!c.tg) return { wait: true };
  codes.delete(String(code)); return { tg: c.tg };
}
export const _codes = codes;

// ---- توکن موقتِ تلگرامی: بدون هیچ دسترسی به دیتابیس ----
// ورود فقط «این آدم صاحب این آیدی تلگرامه» رو ثابت می‌کنه (ربات تأیید کرده). نگاشت آیدی تلگرام به حساب سایت
// (و ساخت حساب) تا اولین درخواستی که واقعاً دیتابیس می‌خواد عقب می‌افته؛ پس خود ورود هیچ‌وقت به دیتابیس نیاز نداره.
const SEC = () => process.env.JWT_SECRET;
export const tgEmail = (id) => 'tg_' + String(id) + '@telegram.local';
export const signTg = (tg) => jwt.sign({ tg: String(tg), p: 1 }, SEC(), { expiresIn: '30d', algorithm: 'HS256' });
export const signUid = (uid) => jwt.sign({ uid }, SEC(), { expiresIn: '30d', algorithm: 'HS256' });
const known = new Map(); // tg -> { id, email, at }
const failed = new Map(); // tg -> زمان آخرین شکست (تا وقتی دیتابیس قطعه هر درخواست دوباره سراغش نره)
export async function resolveTgUser(tg, userForTg) {
  tg = String(tg);
  const k = known.get(tg); if (k) return k;
  const f = failed.get(tg); if (f && Date.now() - f < 20e3) throw new Error('db_down');
  try {
    const u = await userForTg(tg);
    const r = { id: u.id, email: u.email || tgEmail(tg), at: Date.now() };
    if (known.size > 5000) known.delete(known.keys().next().value);
    known.set(tg, r); failed.delete(tg); return r;
  } catch (e) { failed.set(tg, Date.now()); throw e; }
}
