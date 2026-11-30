// ورود به سایت با تلگرام: سایت یک کد یک‌بارمصرف می‌سازه، کاربر توی ربات «Start» می‌زنه، ربات کد رو تأیید می‌کنه
// و سایت با poll کردن توکن می‌گیره. کدها فقط توی حافظه‌ان (۵ دقیقه) و هیچ فشاری به دیتابیس نمی‌آد.
import crypto from 'crypto';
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
