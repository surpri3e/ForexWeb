// تبدیل متن انگلیسی به صدا (mp3) برای تلفظ کلمه‌ها و جمله‌های درس.
// از سرویس رایگان ترجمهٔ گوگل استفاده می‌کنه (بدون کلید). اگه در دسترس نبود، فقط درس بدون صدا می‌ره.
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
let fetcher = (url, o) => fetch(url, o);
export function _setFetch(f) { fetcher = f; }

export async function speakOne(text, { lang = 'en', slow = false } = {}) {
  const q = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 190);
  if (!q) return null;
  const url = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=' + encodeURIComponent(lang) + '&ttsspeed=' + (slow ? '0.4' : '1') + '&q=' + encodeURIComponent(q);
  const r = await fetcher(url, { headers: { 'User-Agent': UA, Referer: 'https://translate.google.com/' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('tts_http_' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 500) throw new Error('tts_empty');
  return buf;
}

// چند تکه متن → یک فایل mp3 (به‌ترتیب؛ حداکثر ۴ درخواست هم‌زمان)
export async function speakMany(parts, o = {}) {
  const list = (parts || []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 16);
  const out = new Array(list.length).fill(null);
  let i = 0;
  const worker = async () => { while (i < list.length) { const k = i++; try { out[k] = await speakOne(list[k], o); } catch (e) { out[k] = null; } } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const ok = out.filter(Boolean);
  if (ok.length < Math.ceil(list.length / 2)) return null;
  return Buffer.concat(ok);
}

// END-OF-FILE lib/tts.js
