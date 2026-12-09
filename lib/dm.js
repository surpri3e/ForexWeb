// پنل دایرکت اینستاگرام (فقط مدیر): توکن کوتاه‌مدت امضاشده + ذخیرهٔ رمزشدهٔ کلیدهای Zernio روی سرور.
// توکن فقط برای همین پنل کار می‌کنه و به هیچ بخش دیگه‌ای دسترسی نمی‌ده.
import crypto from 'crypto';
import { kvGet, kvSet } from './kv.js';

const TTL = 12 * 3600 * 1000;
const secret = (tag) => {
  const k = process.env.ADMIN_KEY;
  if (!k) return null;
  return crypto.createHmac('sha256', k).update('surpri3e-dm:' + tag).digest();
};
const b64 = (b) => Buffer.from(b).toString('base64url');

export function sign(ttl = TTL) {
  const s = secret('sig');
  if (!s) return null;
  const p = b64(JSON.stringify({ s: 'dm', exp: Date.now() + ttl, n: crypto.randomBytes(6).toString('hex') }));
  return p + '.' + b64(crypto.createHmac('sha256', s).update(p).digest());
}
export function verify(tok) {
  const s = secret('sig');
  if (!s || typeof tok !== 'string' || tok.length > 400) return false;
  const [p, sig] = tok.split('.');
  if (!p || !sig) return false;
  const want = crypto.createHmac('sha256', s).update(p).digest();
  let got;
  try { got = Buffer.from(sig, 'base64url'); } catch (e) { return false; }
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return false;
  try { const d = JSON.parse(Buffer.from(p, 'base64url').toString()); return d.s === 'dm' && d.exp > Date.now(); } catch (e) { return false; }
}

// رمزگذاری AES-256-GCM با کلیدی که از ADMIN_KEY ساخته می‌شه (توی دیتابیس چیزی خوانا نمی‌مونه)
function encKey() { return secret('enc'); }
export function enc(obj) {
  const k = encKey();
  if (!k) throw new Error('no_key');
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return b64(Buffer.concat([iv, c.getAuthTag(), ct]));
}
export function dec(s) {
  const k = encKey();
  if (!k || !s) return null;
  try {
    const raw = Buffer.from(String(s), 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', k, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8'));
  } catch (e) { return null; }
}

const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001F\u007F]/g, '').slice(0, n);
export function clean(c) {
  c = c && typeof c === 'object' ? c : {};
  const keys = (Array.isArray(c.keys) ? c.keys : []).slice(0, 12).map((x) => {
    x = x && typeof x === 'object' ? x : {};
    const k = str(x.k, 200).trim();
    if (!k) return null;
    const o = { k };
    if (x.n) o.n = str(x.n, 40);
    if (Array.isArray(x.ids)) o.ids = x.ids.slice(0, 20).map((i) => str(i, 80));
    if (+x.bad > 0) o.bad = Math.floor(+x.bad);
    if (x.why) o.why = str(x.why, 120);
    return o;
  }).filter(Boolean);
  let base = str(c.base, 200).trim();
  if (!/^https:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/.test(base)) base = '';
  return { keys, key: str(c.key, 200).trim(), base };
}
export async function getCfg() {
  const raw = await kvGet('dmcfg', null);
  const d = raw ? dec(raw) : null;
  return d ? clean(d) : { keys: [], key: '', base: '' };
}
export async function setCfg(c) {
  const v = clean(c);
  await kvSet('dmcfg', enc(v));
  return v;
}
