// پشتیبان زندهٔ ثبت‌نامی‌های قرعه‌کشی (gv_entries و gv_refs).
// این جدول‌ها روی دیتابیس سوم‌ان. اینجا یک کپی روی دیتابیس اصلی نگه داشته می‌شه و آینهٔ دیتابیس (lib/dbmirror.js) از اونجا به یدک (Supabase) می‌بره.
// اگه دیتابیس سوم قطع شد، lib/db.js خودش کوئری‌ها رو روی دیتابیس اصلی (و بعد یدک) می‌بره و همین کپی جواب می‌ده.
// ردیف‌هایی که توی قطعی روی اصلی ثبت شدن، موقع همگام‌سازی بعدی به دیتابیس سوم برمی‌گردن (ادغام دوطرفه، بدون حذف).
import { auxRaw, auxState, dbx, hasAuxDb } from './db.js';

export const GVM = { last: 0, ok: false, err: '', entries: 0, refs: 0, running: false };
const dirty = new Set();
let dirtyRefs = false, t = null;

const COLS = {
  gv_entries: { pk: 'tg_id', cols: ['tg_id', 'phone', 'name', 'email', 'username', 'created_at'] },
  gv_refs: { pk: 'invitee', cols: ['invitee', 'inviter', 'ok', 'created_at'] }
};
async function ensureTables(db) {
  await db`CREATE TABLE IF NOT EXISTS gv_entries (tg_id BIGINT PRIMARY KEY, phone TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, username TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
  await db`CREATE TABLE IF NOT EXISTS gv_refs (invitee BIGINT PRIMARY KEY, inviter BIGINT NOT NULL, ok BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
}
const toJson = (rows) => JSON.stringify(rows.map((r) => { const o = {}; for (const k in r) o[k] = r[k] instanceof Date ? r[k].toISOString() : (typeof r[k] === 'bigint' ? String(r[k]) : r[k]); return o; }));
async function upsert(db, table, rows, mode) {
  if (!rows.length) return;
  const { pk, cols } = COLS[table], set = cols.filter((c) => c !== pk).map((c) => `${c} = EXCLUDED.${c}`).join(', ');
  for (let i = 0; i < rows.length; i += 400) {
    const js = toJson(rows.slice(i, i + 400));
    if (table === 'gv_entries') {
      if (mode === 'keep') await db`INSERT INTO gv_entries SELECT * FROM jsonb_populate_recordset(null::gv_entries, ${js}::jsonb) ON CONFLICT (tg_id) DO NOTHING`;
      else await db`INSERT INTO gv_entries SELECT * FROM jsonb_populate_recordset(null::gv_entries, ${js}::jsonb) ON CONFLICT (tg_id) DO UPDATE SET phone = EXCLUDED.phone, name = EXCLUDED.name, email = EXCLUDED.email, username = EXCLUDED.username`;
    } else {
      if (mode === 'keep') await db`INSERT INTO gv_refs SELECT * FROM jsonb_populate_recordset(null::gv_refs, ${js}::jsonb) ON CONFLICT (invitee) DO NOTHING`;
      else await db`INSERT INTO gv_refs SELECT * FROM jsonb_populate_recordset(null::gv_refs, ${js}::jsonb) ON CONFLICT (invitee) DO UPDATE SET inviter = EXCLUDED.inviter, ok = gv_refs.ok OR EXCLUDED.ok`;
    }
  }
}
// همگام‌سازی کامل: دیتابیس سوم ← اصلی (به‌روزرسانی)، و ردیف‌های فقط‌اصلی ← سوم (بدون بازنویسی)
export async function syncFull(opts = {}) {
  if (!hasAuxDb) return { skipped: 'no aux' };
  if (GVM.running) return { skipped: 'running' };
  const x = auxRaw(), p = dbx.p; if (!x || !p) return { skipped: 'no db' };
  GVM.running = true;
  try {
    await ensureTables(p);
    const e3 = await x`SELECT tg_id::text AS tg_id, phone, name, email, username, created_at FROM gv_entries`;
    const r3 = await x`SELECT invitee::text AS invitee, inviter::text AS inviter, ok, created_at FROM gv_refs`;
    const eP = await p`SELECT tg_id::text AS tg_id, phone, name, email, username, created_at FROM gv_entries`;
    const rP = await p`SELECT invitee::text AS invitee, inviter::text AS inviter, ok, created_at FROM gv_refs`;
    const have3 = new Set(e3.map((r) => r.tg_id)), haveR3 = new Set(r3.map((r) => r.invitee));
    const only = eP.filter((r) => !have3.has(r.tg_id)), onlyR = rP.filter((r) => !haveR3.has(r.invitee));
    if (only.length) await upsert(x, 'gv_entries', only, 'keep');
    if (onlyR.length) await upsert(x, 'gv_refs', onlyR, 'keep');
    await upsert(p, 'gv_entries', e3, 'update'); await upsert(p, 'gv_refs', r3, 'update');
    GVM.entries = e3.length + only.length; GVM.refs = r3.length + onlyR.length;
    GVM.last = Date.now(); GVM.ok = true; GVM.err = '';
    if (dbx.onWrite) dbx.onWrite();
    let mirrored = false;
    if (opts.standby && dbx.s) { try { const M = await import('./dbmirror.js'); const r = await M.syncOnce(dbx); mirrored = !r.error && !r.skipped; } catch (e) { /* ignore */ } }
    return { ok: true, entries: GVM.entries, refs: GVM.refs, backToAux: only.length, mirrored };
  } catch (e) {
    GVM.ok = false; GVM.err = String((e && e.message) || e).slice(0, 160);
    console.error('gv mirror:', GVM.err);
    return { error: GVM.err };
  } finally { GVM.running = false; }
}
// فقط ردیف‌های تازه (ثبت‌نام‌های جدید) با تأخیر کوتاه
export function touch(tgId, refs) {
  if (!hasAuxDb) return;
  if (tgId != null) dirty.add(String(tgId));
  if (refs) dirtyRefs = true;
  if (t) return;
  t = setTimeout(async () => {
    t = null;
    const ids = [...dirty]; dirty.clear(); const dr = dirtyRefs; dirtyRefs = false;
    try {
      const x = auxRaw(), p = dbx.p; if (!x || !p) return;
      await ensureTables(p);
      if (ids.length) {
        const rows = await x`SELECT tg_id::text AS tg_id, phone, name, email, username, created_at FROM gv_entries WHERE tg_id::text IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))`;
        await upsert(p, 'gv_entries', rows, 'update');
      }
      if (dr) { const r3 = await x`SELECT invitee::text AS invitee, inviter::text AS inviter, ok, created_at FROM gv_refs`; await upsert(p, 'gv_refs', r3, 'update'); }
      GVM.last = Date.now(); GVM.ok = true; GVM.err = '';
      if (dbx.onWrite) dbx.onWrite();
    } catch (e) { GVM.ok = false; GVM.err = String((e && e.message) || e).slice(0, 160); ids.forEach((i) => dirty.add(i)); if (dr) dirtyRefs = true; }
  }, 90e3);
  if (t.unref) t.unref();
}
export async function untouch(tgId) {
  if (!hasAuxDb) return;
  dirty.delete(String(tgId));
  try { if (dbx.p) await dbx.p`DELETE FROM gv_entries WHERE tg_id = ${String(tgId)}`; } catch (e) { /* ignore */ }
}
// وضعیت سه دیتابیس (فقط وقتی ادمین بخواد)
export async function status() {
  const cnt = async (db, tbl) => { if (!db) return null; try { const r = tbl === 'e' ? await db`SELECT COUNT(*)::int AS n FROM gv_entries` : await db`SELECT COUNT(*)::int AS n FROM gv_refs`; return r[0].n; } catch (e) { return null; } };
  const [a3, m, s] = await Promise.all([cnt(auxRaw(), 'e'), cnt(dbx.p, 'e'), cnt(dbx.s, 'e')]);
  return { aux: hasAuxDb, auxOn: !!auxState.on, auxErr: auxState.err || '', db3: a3, main: m, standby: s, last: GVM.last, ok: GVM.ok, err: GVM.err, active: dbx.state.active, seeded: !!dbx.state.seeded };
}
export function start() {
  if (!hasAuxDb) return;
  const a = setTimeout(() => { syncFull(); }, 150e3); if (a.unref) a.unref();
  const iv = setInterval(() => { syncFull(); }, 12 * 3600e3); if (iv.unref) iv.unref();
}
