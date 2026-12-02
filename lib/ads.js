// نوار تبلیغات سایت: چند بنر چرخشی (عکس، متن، لینک، مدت نمایش) + نوار «جای تبلیغ شما» وقتی بنری نیست.
// تنظیمات توی kv می‌مونه؛ عکس‌ها فقط با file_id تلگرام ذخیره می‌شن و از سرور با کش حافظه داده می‌شن (بدون فشار روی دیتابیس).
import { kvGet, kvSet } from './kv.js';

const DEF = { on: true, sellOn: true, sellText: 'تبلیغات کسب‌وکارت رو اینجا ببین؛ هزاران معامله‌گر هر روز اینجان', sellBtn: 'رزرو تبلیغ', contact: '', rot: 6, online: 'sim', items: [] };
let cfgC = null; const stats = new Map(); let statsDirty = false, flushT = null;
const MAX_ITEMS = 8;

export async function getCfg() {
  if (cfgC && Date.now() - cfgC.at < 60e3) return cfgC.v;
  let v = {};
  try { v = (await kvGet('adsbanner', {})) || {}; } catch (e) { v = cfgC ? cfgC.v : {}; }
  const c = Object.assign({}, DEF, v); c.items = Array.isArray(c.items) ? c.items : [];
  cfgC = { v: c, at: Date.now() };
  return c;
}
async function save(c) {
  cfgC = { v: c, at: Date.now() };
  await kvSet('adsbanner', { on: !!c.on, sellOn: !!c.sellOn, sellText: c.sellText, sellBtn: c.sellBtn, contact: c.contact, rot: c.rot, online: c.online, items: c.items });
}
export async function setCfg(patch) { const c = Object.assign({}, await getCfg(), patch); await save(c); return c; }

// فقط لینک https (یا t.me)؛ جلوی javascript: و بقیهٔ پروتکل‌ها
export function normLink(s) {
  s = String(s || '').trim();
  if (/^@[A-Za-z0-9_]{4,32}$/.test(s)) return 'https://t.me/' + s.slice(1);
  if (/^(t\.me|instagram\.com|www\.instagram\.com)\//i.test(s)) s = 'https://' + s;
  try { const u = new URL(s); return u.protocol === 'https:' && u.hostname.includes('.') ? u.toString().slice(0, 400) : ''; } catch (e) { return ''; }
}
export async function addItem({ fid, text, sub, link, days }) {
  const c = await getCfg();
  if (c.items.length >= MAX_ITEMS) throw new Error('max');
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const now = Date.now();
  c.items = c.items.concat([{ id, fid: fid || '', text: String(text || '').slice(0, 90), sub: String(sub || '').slice(0, 120), link: link || '', from: now, until: days > 0 ? now + days * 864e5 : 0, off: false }]);
  await save(c); return id;
}
export async function delItem(id) { const c = await getCfg(); c.items = c.items.filter((x) => x.id !== id); await save(c); }
export async function toggleItem(id) { const c = await getCfg(); const x = c.items.find((i) => i.id === id); if (x) x.off = !x.off; await save(c); return x; }
export async function extend(id, days) { const c = await getCfg(); const x = c.items.find((i) => i.id === id); if (x) { x.until = Math.max(Date.now(), x.until || 0) + days * 864e5; x.off = false; } await save(c); return x; }
export const isLive = (x, now = Date.now()) => !x.off && x.from <= now && (!x.until || x.until > now);

// خروجی عمومی برای سایت
export async function publicView() {
  const c = await getCfg();
  if (!c.on) return { on: false };
  const now = Date.now(), live = c.items.filter((x) => isLive(x, now));
  const out = { on: true, rot: Math.min(15, Math.max(3, c.rot | 0)), items: live.map((x) => ({ id: x.id, img: x.fid ? '/api/ads/img/' + x.id : '', text: x.text, sub: x.sub, go: x.link ? '/api/ads/go/' + x.id : '' })) };
  if (!live.length && c.sellOn) out.sell = { text: c.sellText, btn: c.sellBtn, go: c.contact ? '/api/ads/go/sell' : '' };
  return out;
}
export async function itemFor(id) { const c = await getCfg(); if (id === 'sell') return c.contact ? { link: c.contact } : null; return c.items.find((x) => x.id === id) || null; }

// شمارش بازدید/کلیک: توی حافظه و هر چند دقیقه یک‌بار توی kv
const SK = 'adsstats';
let loaded = false;
async function loadStats() { if (loaded) return; loaded = true; try { const o = (await kvGet(SK, {})) || {}; for (const k of Object.keys(o)) stats.set(k, o[k]); } catch (e) { /* ignore */ } }
export async function hit(id, kind) {
  await loadStats();
  const s = stats.get(id) || { v: 0, c: 0 }; s[kind] = (s[kind] || 0) + 1; stats.set(id, s); statsDirty = true;
  if (!flushT) { flushT = setTimeout(async () => { flushT = null; if (!statsDirty) return; statsDirty = false; try { await kvSet(SK, Object.fromEntries(stats)); } catch (e) { statsDirty = true; } }, 5 * 60e3); if (flushT.unref) flushT.unref(); }
}
export async function statOf(id) { await loadStats(); return stats.get(id) || { v: 0, c: 0 }; }
export const leftText = (x, now = Date.now()) => { if (!x.until) return 'بدون محدودیت'; const m = Math.floor((x.until - now) / 6e4); if (m <= 0) return 'تموم شده'; const d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60); return d ? d + ' روز و ' + h + ' ساعت' : h ? h + ' ساعت و ' + (m % 60) + ' دقیقه' : m + ' دقیقه'; };
