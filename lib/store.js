import fs from 'fs';
// ذخیره‌سازی مشترک: ژورنال (یک سند برای هر کاربر)، اتصال تلگرام، عکس چارت.
// سایت (routes/sync.js) و ربات (routes/telegram.js) هر دو از همین‌جا می‌خونن و می‌نویسن.
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { sql, forgetAuth } from './db.js';
import * as J from './journal.js';
import { mergeDocs } from './merge.js';

export const MAX_DOC = 4_500_000;
export const MAX_IMG = 900_000;   // بایت
export const MAX_IMGS = 150;      // برای هر کاربر
const KINDS = ['live', 'demo', 'bt', 'prop'];

/* ---------- سند ---------- */
export function emptyDoc(now) {
  return { v: 3, act: 'a1', actAt: 0, list: [{ id: 'a1', name: 'حساب اصلی', color: '#1F7A4D', kind: 'live' }], j: { a1: J.defaultJournal(now) } };
}
// هر چی از بیرون میاد (سایت) قبل از ذخیره تمیز می‌شه
export function sanitizeDoc(doc) {
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.list)) return null;
  const ids = new Set(), list = [];
  for (const a of doc.list.slice(0, 12)) {
    const id = String((a && a.id) || '').replace(/[^\w-]/g, '').slice(0, 24);
    if (!id || ids.has(id) || (doc.del && Object.prototype.hasOwnProperty.call(doc.del, id))) continue;
    ids.add(id);
    list.push({ id, name: String(a.name || 'حساب').slice(0, 24), color: /^#[0-9a-f]{6}$/i.test(a.color) ? a.color : '#1F7A4D', kind: KINDS.includes(a.kind) ? a.kind : 'live', ...(typeof a.mh === 'string' && /^[a-z0-9]{3,24}$/.test(a.mh) ? { mh: a.mh } : {}) });
  }
  if (!list.length) return null;
  const j = {};
  for (const a of list) j[a.id] = J.normalizeJournal(doc.j && doc.j[a.id]);
  let act = String(doc.act || '');
  if (!ids.has(act)) act = list[0].id;
  const out = { v: 3, act, actAt: Math.max(0, Math.floor(+doc.actAt) || 0), list, j };
  // سنگ قبر حساب‌های پاک‌شده (شناسه ← زمان پاک‌شدن)
  const del = {};
  if (doc.del && typeof doc.del === 'object') {
    for (const k of Object.keys(doc.del).slice(0, 60)) {
      const id = String(k).replace(/[^\w-]/g, '').slice(0, 24);
      if (id) del[id] = Math.max(0, Math.floor(+doc.del[k]) || 0);
    }
  }
  if (Object.keys(del).length) out.del = del;
  return out;
}

// نسخهٔ ژورنال هر کاربر توی حافظه نگه داشته می‌شه: سایت هر ۲۵ ثانیه فقط «نسخه» رو می‌پرسه و این پرسش دیگه به دیتابیس نمی‌رسه.
// همهٔ نوشتن‌ها (سایت و ربات) از saveDoc می‌گذرن، پس کش همیشه درسته.
const revCache = new Map();
const REV_TTL = 6 * 3600e3;
const setRev = (uid, rev) => { if (revCache.size > 20000) revCache.clear(); revCache.set(uid, { rev, at: Date.now() }); };

// کش حافظهٔ خودِ ژورنال (فقط چند کاربر آخر): ربات با هر دکمه ژورنال رو می‌خونه؛ از این کش خونده می‌شه تا به Neon نرسه.
// متن JSON نگه داشته می‌شه و هر بار تازه parse می‌شه، پس تغییر دادنِ نتیجه هیچ‌وقت کش رو خراب نمی‌کنه.
// همهٔ نوشتن‌ها از saveDoc می‌گذرن (کش همیشه درسته). اگه دیتابیس در دسترس نباشه، آخرین نسخهٔ کش‌شده برگردونده می‌شه.
// دیتابیس معطل یا خراب (Neon در حال بیدار شدن، سهمیه تموم): بعد از مهلت قطع می‌کنیم تا ربات منتظر نمونه،
// و تا ۲۰ ثانیه بعد از یک قطعی، خوندن‌های ربات اصلاً سراغ دیتابیس نمی‌رن (جواب فوری از حافظه).
let dbBadUntil = 0;
const NETERR = /timeout|quota|402|fetch|network|ECONN|ENOTFOUND|compute|suspend|connect|exceeded|terminated/i;
export const dbTmo = (p, ms = 3500) => new Promise((resolve, reject) => {
  const t = setTimeout(() => { dbBadUntil = Date.now() + 20000; reject(new Error('db_timeout')); }, ms);
  Promise.resolve(p).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); if (NETERR.test(String(e && e.message))) dbBadUntil = Date.now() + 20000; reject(e); });
});
const dbOpen = () => Date.now() >= dbBadUntil;
const docCache = new Map();
const DOC_TTL = 30 * 60e3, DOC_MAX = 40, DOC_BYTES = 1_500_000;
const putDoc = (uid, json, rev) => {
  if (json.length > DOC_BYTES) { docCache.delete(uid); return; }
  docCache.delete(uid);
  docCache.set(uid, { json, rev, at: Date.now() });
  while (docCache.size > DOC_MAX) docCache.delete(docCache.keys().next().value);
};
export const dropDoc = (uid) => { docCache.delete(uid); revCache.delete(uid); };
const fromCache = (c) => ({ doc: sanitizeDoc(JSON.parse(c.json)), rev: c.rev });

export async function loadDoc(uid, opt) {
  const c = docCache.get(uid);
  if (c && Date.now() - c.at < DOC_TTL) return fromCache(c);
  const fast = !!(opt && opt.fast); // ربات: اگه دیتابیس تازه خراب شده، معطل نمی‌شه
  let rows;
  try { if (fast && !dbOpen()) throw new Error('db_cooldown'); rows = await dbTmo(sql`SELECT doc, rev FROM journals WHERE user_id=${uid}`, fast ? 4500 : 9000); }
  catch (e) { if (c) return fromCache(c); throw e; }
  setRev(uid, rows.length ? rows[0].rev : 0);
  if (rows.length) {
    let d = rows[0].doc;
    if (typeof d === 'string') d = JSON.parse(d);
    const doc = sanitizeDoc(d);
    try { putDoc(uid, JSON.stringify(doc), rows[0].rev); } catch { /* ignore */ }
    return { doc, rev: rows[0].rev };
  }
  docCache.delete(uid);
  return { doc: null, rev: 0 };
}
export async function saveDoc(uid, doc, baseRev) {
  const clean = sanitizeDoc(doc);
  if (!clean) return { ok: false, error: 'bad_doc' };
  const json = JSON.stringify(clean);
  if (json.length > MAX_DOC) return { ok: false, error: 'bad_size' };
  if (!baseRev) {
    const r = await sql`INSERT INTO journals (user_id, doc, rev) VALUES (${uid}, ${json}::jsonb, 1) ON CONFLICT (user_id) DO NOTHING RETURNING rev`;
    if (r.length) { setRev(uid, r[0].rev); putDoc(uid, json, r[0].rev); return { ok: true, rev: r[0].rev, doc: clean }; }
  } else {
    const r = await sql`UPDATE journals SET doc=${json}::jsonb, rev=rev+1, updated_at=NOW() WHERE user_id=${uid} AND rev=${baseRev} RETURNING rev`;
    if (r.length) { setRev(uid, r[0].rev); putDoc(uid, json, r[0].rev); return { ok: true, rev: r[0].rev, doc: clean }; }
  }
  dropDoc(uid);
  return { ok: false, conflict: true };
}
export async function getRev(uid) {
  const c = revCache.get(uid);
  if (c && Date.now() - c.at < REV_TTL) return c.rev;
  const r = await sql`SELECT rev FROM journals WHERE user_id=${uid}`;
  const rev = r.length ? r[0].rev : 0;
  setRev(uid, rev);
  return rev;
}

/* ---------- کاربر تلگرام ---------- */
const tgEmail = (id) => `tg_${id}@telegram.local`;
// تلگرام → کاربر: بعد از اولین بار توی حافظه می‌مونه (دیگه هر پیام یک پرسش نمی‌ره سمت Neon)
const tgUid = new Map();
const TGU_TTL = 6 * 3600e3;
export const forgetTg = (tgId) => { tgUid.delete(String(tgId)); };
export async function ensureTgUser(tgId) {
  const k = String(tgId), c = tgUid.get(k);
  if (c && Date.now() - c.at < TGU_TTL) return c.uid;
  const uid = await ensureTgUser0(tgId);
  if (tgUid.size > 20000) tgUid.clear();
  tgUid.set(k, { uid, at: Date.now() });
  return uid;
}
async function ensureTgUser0(tgId) {
  const l = await sql`SELECT user_id FROM tg_links WHERE tg_id=${tgId}`;
  if (l.length) return l[0].user_id;
  const email = tgEmail(tgId);
  let [u] = await sql`SELECT id FROM users WHERE LOWER(email)=${email} LIMIT 1`;
  if (u) {
    // حسابی با این ایمیل هست ولی به هیچ تلگرامی وصل نیست: یا ثبت‌نام ساختگیِ یک مهاجم (قبل از ورود واقعی صاحب تلگرام) یا نیمه‌کاره مونده.
    // رمزش رو به یک مقدار تصادفی عوض می‌کنیم و توکن‌های قبلی رو باطل می‌کنیم تا کسی که رمزش رو می‌دونسته راه ورود نداشته باشه.
    const rnd = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
    await sql`UPDATE users SET password_hash=${rnd}, pw_changed_at=NOW() WHERE id=${u.id}`;
    forgetAuth(u.id);
  }
  if (!u) {
    const hash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
    [u] = await sql`INSERT INTO users (email, password_hash) VALUES (${email}, ${hash}) ON CONFLICT DO NOTHING RETURNING id`;
    if (!u) [u] = await sql`SELECT id FROM users WHERE LOWER(email)=${email} LIMIT 1`;
  }
  await sql`INSERT INTO tg_links (tg_id, user_id) VALUES (${tgId}, ${u.id}) ON CONFLICT (tg_id) DO NOTHING`;
  const l2 = await sql`SELECT user_id FROM tg_links WHERE tg_id=${tgId}`;
  return l2.length ? l2[0].user_id : u.id;
}
export async function userForTg(tgId) {
  const uid = await ensureTgUser(tgId);
  const [u] = await sql`SELECT id, email FROM users WHERE id=${uid}`;
  return u;
}

/* ---------- رابط ربات (store) ---------- */
// وضعیت ربات (کاربر، پنل، حالت گفتگو، ادمین) اول توی حافظه نگه داشته می‌شه و فقط در صورت نیاز از دیتابیس خونده می‌شه.
// اگه دیتابیس در دسترس نباشه (مثلاً سهمیهٔ Neon تموم بشه)، منو و نرخ ارز ربات همچنان جواب می‌دن.
const bUser = new Map(), bPanel = new Map(), bState = new Map(), bAdm = new Map();
// صاحب پروژه (آیدی عددی تلگرام)؛ با TG_OWNER_IDS هم می‌شه عوضش کرد (چندتا با کاما)
const OWNER_IDS = new Set(String(process.env.TG_OWNER_IDS || '816822644').split(',').map((x) => x.trim()).filter(Boolean));
const B_TTL = 6 * 3600e3, S_TTL = 30 * 60e3, A_TTL = 10 * 60e3;
const cap = (m) => { if (m.size > 20000) m.clear(); };
const fresh = (e, ttl) => e && Date.now() - e.at < ttl;
const bg = (p) => { Promise.resolve(p).catch((e) => console.error('db(bg):', e && e.message)); };

/* ---------- حالت آفلاین ژورنال ربات ----------
   وقتی دیتابیس قطعه (مثلاً سهمیهٔ Neon تموم شده)، ثبت‌ها توی حافظه (و یک فایل موقت) نگه داشته می‌شن و ربات مثل همیشه کار می‌کنه.
   وقتی دیتابیس برگشت، خودکار با ادغام سه‌طرفه توی دیتابیس می‌رن (چیزی که از سایت ثبت شده پاک نمی‌شه).
   محدودیت: اگه سرور قبل از وصل شدن دیتابیس خاموش و روشن بشه (دیپلوی/خواب Render)، ثبت‌های موقتِ اون مدت از بین می‌رن. */
const OFF_FILE = process.env.SFX_OFFLINE_FILE || '/tmp/sfx_offline.json';
const offline = new Map();   // کلید (uid یا off:<tgId>) -> { doc, base, rev, tg }
const lastGood = new Map();  // uid -> { json, rev } آخرین سند سالم از دیتابیس
const isOff = (u) => typeof u === 'string' && u.startsWith('off:');
let offT = null;
const offSave = () => { clearTimeout(offT); offT = setTimeout(() => { try { fs.writeFileSync(OFF_FILE, JSON.stringify([...offline])); } catch (e) { /* ignore */ } }, 400); };
try { for (const [k, v] of JSON.parse(fs.readFileSync(OFF_FILE, 'utf8'))) if (v && v.doc) offline.set(k, v); } catch (e) { /* ignore */ }
const remember = (uid, doc, rev) => { try { if (lastGood.size > 300) lastGood.clear(); lastGood.set(uid, { json: JSON.stringify(doc), rev }); } catch (e) { /* ignore */ } };
async function syncOne(key, ent) {
  let uid = key;
  if (isOff(key)) uid = await dbTmo(ensureTgUser(ent.tg || key.slice(4)), 8000);
  for (let i = 0; i < 4; i++) {
    dropDoc(uid);
    const cur = await loadDoc(uid);
    const out = cur.doc ? mergeDocs(ent.base || null, ent.doc, cur.doc) : ent.doc;
    const r = await dbTmo(saveDoc(uid, out, cur.rev), 9000);
    if (r.ok) {
      remember(uid, r.doc, r.rev);
      offline.delete(key); offSave();
      if (isOff(key)) { cap(bUser); bUser.set(String(ent.tg || key.slice(4)), { uid, tz: 'Asia/Tehran', at: Date.now() }); }
      return true;
    }
  }
  throw new Error('sync_conflict');
}
export function startOfflineSync() {
  const t = setInterval(async () => {
    if (!offline.size) return;
    try { await dbTmo(sql`SELECT 1`, 6000); } catch (e) { return; }
    for (const [k, e] of [...offline]) { try { await syncOne(k, e); console.log('offline journal synced:', k); } catch (err) { console.error('offline sync:', err && err.message); } }
  }, 60000);
  if (t.unref) t.unref();
}
async function loadDocB(uid, opt) {
  let ent = offline.get(uid);
  if (ent && !isOff(uid) && dbOpen()) { try { await syncOne(uid, ent); ent = null; } catch (e) { ent = offline.get(uid); } }
  if (ent) return { doc: sanitizeDoc(JSON.parse(JSON.stringify(ent.doc))), rev: ent.rev, offline: true };
  if (isOff(uid)) return { doc: null, rev: 0, offline: true };
  try { const r = await loadDoc(uid, opt); if (r.doc) remember(uid, r.doc, r.rev); return r; }
  catch (e) {
    const lg = lastGood.get(uid);
    if (lg) return { doc: sanitizeDoc(JSON.parse(lg.json)), rev: lg.rev, offline: true };
    console.error('journal load (db down, empty start):', e && e.message);
    return { doc: null, rev: 0, offline: true };
  }
}
async function saveDocB(uid, doc, baseRev) {
  const clean = sanitizeDoc(doc);
  if (!clean) return { ok: false, error: 'bad_doc' };
  const ent = offline.get(uid);
  if (!isOff(uid) && !ent && dbOpen()) {
    try { const r = await dbTmo(saveDoc(uid, doc, baseRev), 8000); if (r.ok) remember(uid, r.doc, r.rev); return r; }
    catch (e) { console.error('journal save -> offline:', e && e.message); }
  }
  let base = ent ? ent.base : null;
  if (!ent) { const lg = lastGood.get(uid); if (lg) { try { base = JSON.parse(lg.json); } catch (e) { base = null; } } }
  const rev = (ent ? ent.rev : (baseRev || 0)) + 1;
  offline.set(uid, { doc: clean, base, rev, tg: ent ? ent.tg : (isOff(uid) ? uid.slice(4) : undefined) });
  offSave();
  return { ok: true, rev, doc: clean, offline: true };
}
export const botStore = {
  async resolveUser(tgId) {
    const k = String(tgId), c = bUser.get(k);
    if (fresh(c, B_TTL)) return { uid: c.uid, prefs: { tz: c.tz } };
    try {
      if (!dbOpen()) throw new Error('db_cooldown');
      const uid = await dbTmo(ensureTgUser(tgId));
      const r = await dbTmo(sql`SELECT tz FROM tg_links WHERE tg_id=${tgId}`);
      const tz = (r[0] && r[0].tz) || 'Asia/Tehran';
      const ok = offline.has('off:' + k) ? await syncOne('off:' + k, offline.get('off:' + k)).then(() => true, () => false) : true;
      if (!ok) return { uid: 'off:' + k, prefs: { tz }, degraded: true };
      cap(bUser); bUser.set(k, { uid, tz, at: Date.now() });
      return { uid, prefs: { tz } };
    } catch (e) {
      if (c) return { uid: c.uid, prefs: { tz: c.tz } };
      console.error('resolveUser (db down):', e && e.message);
      return { uid: 'off:' + k, prefs: { tz: 'Asia/Tehran' }, degraded: true };
    }
  },
  loadDoc: loadDocB,
  saveDoc: saveDocB,
  isOffline: (uid) => isOff(uid) || offline.has(uid),
  // حالت گفتگو (منتظر متن/عکس بودن) فقط توی حافظه می‌مونه؛ با خاموش‌شدن سرور یک مرحلهٔ نیمه‌کاره از دست می‌ره که اشکالی نداره
  async getState(tgId) {
    const c = bState.get(String(tgId));
    if (fresh(c, S_TTL)) return c.st;
    return null;
  },
  async setState(tgId, st) { cap(bState); bState.set(String(tgId), { st: st || null, at: Date.now() }); },
  async clearState(tgId) { bState.delete(String(tgId)); },
  async getPanel(tgId) {
    const k = String(tgId), c = bPanel.get(k);
    if (c) return c.id;
    let id = null;
    let ok = true;
    try { if (!dbOpen()) throw new Error('db_cooldown'); const r = await dbTmo(sql`SELECT panel FROM tg_links WHERE tg_id=${tgId}`); id = r[0] && r[0].panel ? Number(r[0].panel) : null; } catch (e) { id = null; ok = false; }
    if (ok) { cap(bPanel); bPanel.set(k, { id }); }
    return id;
  },
  async setPanel(tgId, id) {
    const k = String(tgId), c = bPanel.get(k);
    if (c && c.id === (id || null)) return;
    cap(bPanel); bPanel.set(k, { id: id || null });
    bg(sql`UPDATE tg_links SET panel=${id || null} WHERE tg_id=${tgId}`);
  },
  isOwner(tgId) { return OWNER_IDS.has(String(tgId)); },
  async isAdmin(tgId) {
    const k = String(tgId), c = bAdm.get(k);
    if (OWNER_IDS.has(k)) return true; // صاحب پروژه حتی وقتی دیتابیس قطعه ادمینه
    if (fresh(c, A_TTL)) return c.v;
    let v = c ? c.v : false;
    let ok = true;
    try { if (!dbOpen()) throw new Error('db_cooldown'); const r = await dbTmo(sql`SELECT adm FROM tg_links WHERE tg_id=${tgId}`); v = !!(r[0] && r[0].adm); } catch (e) { ok = false; /* همون مقدار قبلی */ }
    if (ok || c) { cap(bAdm); bAdm.set(k, { v, at: Date.now() - (ok ? 0 : A_TTL - 30000) }); }
    return v;
  },
  async adminIds() {
    const set = new Set(OWNER_IDS);
    try { for (const r of await dbTmo(sql`SELECT tg_id FROM tg_links WHERE adm`)) set.add(String(r.tg_id)); } catch (e) { /* فقط صاحب پروژه */ }
    return Array.from(set);
  },
  async setAdmin(tgId, on) { await sql`UPDATE tg_links SET adm=${!!on} WHERE tg_id=${tgId}`; bAdm.set(String(tgId), { v: !!on, at: Date.now() }); },
  async setPrefs(tgId, p) {
    if (p && p.tz) { await sql`UPDATE tg_links SET tz=${String(p.tz).slice(0, 40)} WHERE tg_id=${tgId}`; bUser.delete(String(tgId)); }
  },
  async putImage(uid, mime, buf) {
    if (isOff(uid)) return null;
    const r = await saveImage(uid, mime, buf);
    return r.id || null;
  },
  // کد اتصال که از سایت ساخته شده؛ داده‌های قبلیِ حساب تلگرامی با ژورنال سایت ادغام می‌شه
  async consumeLinkCode(code, tgId) {
    const rows = await sql`SELECT user_id FROM tg_link_codes WHERE code=${code} AND expires_at > NOW()`;
    if (!rows.length) return { ok: false };
    const target = rows[0].user_id;
    await sql`DELETE FROM tg_link_codes WHERE code=${code}`;
    const cur = await sql`SELECT user_id FROM tg_links WHERE tg_id=${tgId}`;
    const prev = cur.length ? cur[0].user_id : null;
    let merged = false;
    if (prev && prev !== target) {
      const a = await loadDoc(prev), b = await loadDoc(target);
      if (a.doc) {
        const hasData = Object.values(a.doc.j).some((j) => j.weeks.some((w) => w.d.some((d) => d.tp || d.sl || d.be || d.t.length || d.note || d.m !== 'a')));
        if (hasData) {
          const out = mergeDocs(null, b.doc || emptyDoc(), a.doc);
          const s = await saveDoc(target, out, b.rev);
          if (s.ok) merged = true;
          else if (s.conflict) { const b2 = await loadDoc(target); const s2 = await saveDoc(target, mergeDocs(null, b2.doc || emptyDoc(), a.doc), b2.rev); merged = !!s2.ok; }
        }
      }
    }
    if (cur.length) await sql`UPDATE tg_links SET user_id=${target}, state=NULL WHERE tg_id=${tgId}`;
    else await sql`INSERT INTO tg_links (tg_id, user_id) VALUES (${tgId}, ${target})`;
    forgetTg(tgId); bUser.delete(String(tgId)); bState.delete(String(tgId));
    const [u] = await sql`SELECT email FROM users WHERE id=${target}`;
    return { ok: true, email: u ? u.email : '', merged };
  },
  async unlink(tgId) {
    const cur = await sql`SELECT user_id FROM tg_links WHERE tg_id=${tgId}`;
    if (!cur.length) return false;
    const [u] = await sql`SELECT email FROM users WHERE id=${cur[0].user_id}`;
    if (u && u.email === tgEmail(tgId)) return false; // خودش حساب مخصوص تلگرامه
    await sql`DELETE FROM tg_links WHERE tg_id=${tgId}`;
    forgetTg(tgId); bUser.delete(String(tgId)); bState.delete(String(tgId));
    return true;
  }
};

export async function makeLinkCode(uid) {
  await sql`DELETE FROM tg_link_codes WHERE user_id=${uid}`;
  const code = crypto.randomBytes(9).toString('base64url').replace(/[^A-Za-z0-9]/g, 'x').slice(0, 12);
  await sql`INSERT INTO tg_link_codes (code, user_id, expires_at) VALUES (${code}, ${uid}, NOW() + INTERVAL '15 minutes')`;
  return code;
}
export async function linkInfo(uid) {
  const r = await sql`SELECT tg_id FROM tg_links WHERE user_id=${uid}`;
  return { linked: r.length > 0, count: r.length };
}
export async function unlinkAllForUser(uid) {
  await sql`DELETE FROM tg_links WHERE user_id=${uid}`;
  for (const [k, v] of [...tgUid]) if (v.uid === uid) { tgUid.delete(k); bUser.delete(k); bState.delete(k); bPanel.delete(k); }
}

/* ---------- عکس چارت ---------- */
export async function saveImage(uid, mime, buf) {
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) return { error: 'bad_type' };
  if (!buf || !buf.length || buf.length > MAX_IMG) return { error: 'bad_size' };
  const cnt = await sql`SELECT COUNT(*)::int AS n FROM trade_images WHERE user_id=${uid}`;
  if (cnt[0].n >= MAX_IMGS) return { error: 'too_many' };
  const id = crypto.randomBytes(16).toString('hex');
  await sql`INSERT INTO trade_images (id, user_id, mime, b64) VALUES (${id}, ${uid}, ${mime}, ${buf.toString('base64')})`;
  return { id };
}
export async function getImage(id) {
  const r = await sql`SELECT mime, b64 FROM trade_images WHERE id=${id}`;
  return r.length ? { mime: r[0].mime, buf: Buffer.from(r[0].b64, 'base64') } : null;
}
export async function deleteImage(uid, id) {
  await sql`DELETE FROM trade_images WHERE id=${id} AND user_id=${uid}`;
}

// END-OF-FILE lib/store.js
