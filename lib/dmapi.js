// صحبت مستقیم سرور با Zernio برای بخش دایرکت لوموس (کلیدها از همون ذخیرهٔ رمزشدهٔ پنل خونده می‌شن).
import * as DM from './dm.js';

const BASE = 'https://zernio.com/api';
const BAD_MS = { 429: 15 * 60e3, 402: 6 * 3600e3, 401: 24 * 3600e3, 403: 24 * 3600e3 };

async function raw(base, key, path, method, body) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000);
  try {
    const r = await fetch(base.replace(/\/+$/, '') + path, {
      method, signal: ac.signal,
      headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    let data = {};
    try { data = await r.json(); } catch (e) { /* خالی */ }
    return { status: r.status, data };
  } finally { clearTimeout(t); }
}

// با کلیدهای سالم به ترتیب امتحان می‌کنه؛ کلیدی که ۴۰۱/۴۰۲/۴۰۳/۴۲۹ بده کنار گذاشته می‌شه
export async function call(path, method = 'GET', body = null) {
  const cfg = await DM.getCfg(), base = cfg.base || BASE, now = Date.now();
  const list = cfg.keys.filter((x) => !(x.bad > now));
  if (!cfg.keys.length) throw new Error('nokey');
  if (!list.length) throw new Error('allbad');
  list.sort((a, b) => (b.k === cfg.key) - (a.k === cfg.key));
  let last = null;
  for (const x of list) {
    let r;
    try { r = await raw(base, x.k, path, method, body); } catch (e) { throw new Error('net'); }
    if (BAD_MS[r.status]) {
      x.bad = now + BAD_MS[r.status]; x.why = String(r.status);
      await DM.setCfg(cfg).catch(() => {});
      last = r; continue;
    }
    if (cfg.key !== x.k) { cfg.key = x.k; await DM.setCfg(cfg).catch(() => {}); }
    return r;
  }
  throw new Error('allbad' + (last ? ':' + last.status : ''));
}

export async function addKey(key, label) {
  const cfg = await DM.getCfg();
  key = String(key || '').trim();
  if (!key || /\s/.test(key) || key.length < 8) throw new Error('badkey');
  if (cfg.keys.some((x) => x.k === key)) throw new Error('dup');
  let r;
  try { r = await raw(cfg.base || BASE, key, '/v1/accounts?platform=instagram', 'GET'); } catch (e) { throw new Error('net'); }
  if (r.status < 200 || r.status > 299) throw new Error('rejected:' + r.status);
  cfg.keys.push({ k: key, ...(label ? { n: String(label).slice(0, 40) } : {}), ids: (r.data.accounts || []).map((a) => a.id || a._id).filter(Boolean) });
  if (!cfg.key) cfg.key = key;
  await DM.setCfg(cfg);
  return (r.data.accounts || []).filter((a) => a.platform === 'instagram');
}
export async function removeKey(i) {
  const cfg = await DM.getCfg();
  const x = cfg.keys[i];
  if (!x) return;
  cfg.keys.splice(i, 1);
  if (cfg.key === x.k) cfg.key = (cfg.keys[0] && cfg.keys[0].k) || '';
  await DM.setCfg(cfg);
}
export async function keysInfo() {
  const cfg = await DM.getCfg(), now = Date.now();
  return cfg.keys.map((x, i) => ({ i, name: x.n || x.k.slice(0, 6) + '…', bad: x.bad > now ? (x.why || 'خطا') : '', active: x.k === cfg.key }));
}
export async function overview() {
  const a = await call('/v1/accounts?platform=instagram');
  if (a.status !== 200) throw new Error('http' + a.status);
  const accs = (a.data.accounts || []).filter((x) => x.platform === 'instagram');
  const out = [];
  for (const acc of accs.slice(0, 3)) {
    const pid = (acc.profileId && acc.profileId._id) || acc.profileId, accId = acc._id || acc.id;
    const l = await call('/v1/comment-automations?profileId=' + encodeURIComponent(pid));
    const autos = ((l.data && l.data.automations) || []).filter((x) => !x.accountId || (x.accountId._id || x.accountId) === accId);
    out.push({ user: acc.username || acc.displayName || String(accId), autos: autos.map((x) => ({ id: x.id || x._id, name: x.name || '—', on: !!x.isActive, sent: x.stats && x.stats.dmsSent || 0 })) });
  }
  return out;
}
export async function toggle(id, on) {
  const r = await call('/v1/comment-automations/' + encodeURIComponent(id), 'PATCH', { isActive: !!on });
  if (r.status < 200 || r.status > 299) throw new Error('http' + r.status);
}
export async function moveKey(i) {
  const cfg = await DM.getCfg();
  if (i < 1 || i >= cfg.keys.length) return;
  [cfg.keys[i - 1], cfg.keys[i]] = [cfg.keys[i], cfg.keys[i - 1]];
  await DM.setCfg(cfg);
}
export async function testKey(i) {
  const cfg = await DM.getCfg(), x = cfg.keys[i];
  if (!x) throw new Error('badkey');
  let r;
  try { r = await raw(cfg.base || BASE, x.k, '/v1/accounts?platform=instagram', 'GET'); } catch (e) { throw new Error('net'); }
  if (r.status < 200 || r.status > 299) { x.bad = Date.now() + 864e5; x.why = String(r.status); await DM.setCfg(cfg); throw new Error('rejected:' + r.status); }
  x.bad = 0; x.why = ''; x.ids = (r.data.accounts || []).map((a) => a.id || a._id).filter(Boolean);
  await DM.setCfg(cfg);
}
