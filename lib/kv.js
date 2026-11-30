// حافظهٔ مستقل از دیتابیس برای تنظیمات و «آخرین آمار»:
//  - هر مقدار همیشه توی حافظه و فایل موقت (/tmp) نگه داشته می‌شه؛ پس با قطع شدن دیتابیس هم خونده و نوشته می‌شه.
//  - توی دیتابیس (bot_settings با پیشوند kv:) هم ذخیره می‌شه تا بعد از ری‌استارت برگرده؛ اگه دیتابیس اصلی نبود،
//    تا وقتی دیتابیس یدک «آماده» (seeded) نشده مستقیم روی یدک می‌نویسه و نوشتن روی اصلی رو تا برگشتنش تکرار می‌کنه.
//  - stale(): نتیجهٔ آخرین کوئری موفق رو نگه می‌داره و وقتی دیتابیس قطع بود همون رو (با برچسب _stale) برمی‌گردونه.
import fs from 'fs';
import { sql, dbx, dbState, isConnErr } from './db.js';

const FILE = process.env.SFX_KV_FILE || '/tmp/sfx_kv.json';
const mem = new Map(); // key -> { v, t }
const dirty = new Set();
let loaded = false, saveT = null, retryT = null;

function loadFile() {
  if (loaded) return; loaded = true;
  try {
    const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    for (const [k, o] of Object.entries(j || {})) if (o && typeof o === 'object' && 't' in o) mem.set(k, o);
  } catch (e) { /* فایل نیست یا خراب است؛ مهم نیست */ }
}
function saveFile() {
  if (saveT) return;
  saveT = setTimeout(() => {
    saveT = null;
    try { fs.writeFileSync(FILE, JSON.stringify(Object.fromEntries(mem))); } catch (e) { /* ignore */ }
  }, 400);
  if (saveT.unref) saveT.unref();
}
const tmo = (p, ms = 3500) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('kv timeout')), ms))]);

async function writeDb(k, s) {
  await tmo(sql`INSERT INTO bot_settings (k, v) VALUES (${'kv:' + k}, ${s}) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v`);
}
async function writeStandbyDirect(k, s) {
  const st = dbx.s;
  if (!st || dbState.seeded) return false; // بعد از seeded، sql() خودش سوییچ می‌کنه
  try { await tmo(st`INSERT INTO bot_settings (k, v) VALUES (${'kv:' + k}, ${s}) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v`); return true; } catch (e) { return false; }
}
async function flushKey(k) {
  const o = mem.get(k); if (!o) { dirty.delete(k); return; }
  const s = JSON.stringify(o.v);
  try { await writeDb(k, s); dirty.delete(k); }
  catch (e) { await writeStandbyDirect(k, s); /* روی اصلی بعداً تکرار می‌شه */ }
}
function scheduleRetry() {
  if (retryT || !dirty.size) return;
  retryT = setTimeout(async () => {
    retryT = null;
    for (const k of [...dirty]) { try { await flushKey(k); } catch (e) { /* ignore */ } }
    scheduleRetry();
  }, 60e3);
  if (retryT.unref) retryT.unref();
}

export async function kvGet(k, def = null) {
  loadFile();
  if (mem.has(k)) return mem.get(k).v;
  try {
    const r = await tmo(sql`SELECT v FROM bot_settings WHERE k = ${'kv:' + k}`);
    if (r[0] && r[0].v != null) { const v = JSON.parse(r[0].v); mem.set(k, { v, t: Date.now() }); saveFile(); return v; }
  } catch (e) { /* دیتابیس نبود: جواب پیش‌فرض */ }
  return def;
}
export async function kvSet(k, v) {
  loadFile();
  mem.set(k, { v, t: Date.now() }); saveFile(); dirty.add(k);
  await flushKey(k).catch(() => {});
  scheduleRetry();
}

// نتیجهٔ آخرین اجرای موفق fn رو نگه می‌داره؛ اگه اتصال به دیتابیس قطع بود همون رو (با _stale = زمان آن) برمی‌گردونه
export async function stale(key, fn) {
  loadFile();
  try {
    const v = await fn();
    if (v && typeof v === 'object') { mem.set('st:' + key, { v, t: Date.now() }); saveFile(); }
    return v;
  } catch (e) {
    const c = mem.get('st:' + key);
    if (c && isConnErr(e)) return Array.isArray(c.v) ? c.v : Object.assign({}, c.v, { _stale: c.t });
    throw e;
  }
}
export const _kv = { mem, dirty, FILE };
