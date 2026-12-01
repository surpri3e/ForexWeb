// آینهٔ دیتابیس: کپی یک‌طرفهٔ «دیتابیس فعال» روی «دیتابیس یدک».
// - بعد از هر نوشتن (با ۸ دقیقه تأخیر)، هنگام شروع، و هر ۶ ساعت یک‌بار اجرا می‌شه.
// - فقط جدول‌هایی که تغییر کردن (امضای تعداد + هش) کپی می‌شن؛ ردیف‌های حذف‌شده هم از یدک پاک می‌شن.
// - بعد از اولین کپی موفق، «seeded» روشن می‌شه و از اون به بعد قطع شدن دیتابیس فعال به یدک سوییچ می‌کنه.
// - هر خطایی فقط لاگ می‌شه؛ این فایل هیچ‌وقت کار اصلی سایت رو خراب نمی‌کنه.

const q = (n) => '"' + String(n).replace(/"/g, '""') + '"';
// اجرای متن SQL با پارامترهای $1..$n (هر پارامتر فقط یک‌بار و به ترتیب) روی تابع tagged
function run(tag, text, params = []) {
  const parts = text.split(/\$\d+/);
  if (parts.length - 1 !== params.length) throw new Error('param mismatch');
  Object.defineProperty(parts, 'raw', { value: parts.slice() });
  return tag(parts, ...params);
}

let running = false, timer = null, T = null;

export async function listTables(src) {
  const r = await run(src, `SELECT table_name AS t FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name <> '_sfx_meta' ORDER BY 1`);
  return r.map((x) => x.t);
}
async function fkOrder(src, tables) {
  const r = await run(src, `SELECT c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent FROM pg_constraint c WHERE c.contype='f' AND c.connamespace='public'::regnamespace`);
  const dep = new Map(tables.map((t) => [t, new Set()]));
  for (const x of r) { const c = x.child.replace(/"/g, ''), p = x.parent.replace(/"/g, ''); if (c !== p && dep.has(c) && dep.has(p)) dep.get(c).add(p); }
  const out = [], seen = new Set();
  const visit = (t, stack = []) => { if (seen.has(t) || stack.includes(t)) return; for (const p of dep.get(t)) visit(p, [...stack, t]); seen.add(t); out.push(t); };
  tables.forEach((t) => visit(t));
  return out;
}
export async function tableInfo(src, t) {
  const cols = (await run(src, `SELECT column_name AS c FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`, [t])).map((x) => x.c);
  const pk = (await run(src, `SELECT a.attname AS c FROM pg_index i JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum = ANY(i.indkey) WHERE i.indrelid = ('public.' || quote_ident($1))::regclass AND i.indisprimary ORDER BY array_position(i.indkey::int2[], a.attnum)`, [t])).map((x) => x.c);
  return { cols, pk, heavy: cols.includes('b64') };
}
const pkExpr = (pk) => (pk.length === 1 ? `${q(pk[0])}::text` : `concat_ws(chr(31), ${pk.map((c) => q(c) + '::text').join(', ')})`);
async function sig(tag, t, info) {
  const text = info.pk.length && info.heavy
    ? `SELECT count(*)::int AS c, md5(coalesce(string_agg(${pkExpr(info.pk)}, ',' ORDER BY ${pkExpr(info.pk)}), '')) AS h FROM ${q(t)}`
    : `SELECT count(*)::int AS c, md5(coalesce(string_agg(md5(to_jsonb(x)::text), '' ORDER BY to_jsonb(x)::text), '')) AS h FROM ${q(t)} x`;
  const [r] = await run(tag, text);
  return r.c + ':' + r.h;
}
export async function copyTable(src, dst, t, info, opts = {}) {
  const { cols, pk, heavy } = info, batch = heavy ? 3 : 200, order = pk.length ? pk.map(q).join(', ') : 'ctid';
  const upd = cols.filter((c) => !pk.includes(c));
  const ins = (n) => `INSERT INTO ${q(t)} SELECT * FROM jsonb_populate_recordset(null::${q(t)}, $1::jsonb)` + (pk.length ? ` ON CONFLICT (${pk.map(q).join(', ')}) ` + (upd.length && !opts.keepDst ? `DO UPDATE SET ${upd.map((c) => `${q(c)} = EXCLUDED.${q(c)}`).join(', ')}` : 'DO NOTHING') : '');
  if (!pk.length && !opts.keepDst) await run(dst, `DELETE FROM ${q(t)}`);
  let off = 0, total = 0;
  for (;;) {
    const [r] = await run(src, `SELECT coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) AS j FROM (SELECT * FROM ${q(t)} ORDER BY ${order} LIMIT ${batch} OFFSET ${off}) r`);
    const rows = typeof r.j === 'string' ? JSON.parse(r.j) : r.j;
    if (!rows.length) break;
    try { await run(dst, ins(), [JSON.stringify(rows)]); }
    catch (e) { // یک ردیف مشکل‌دار کل کپی رو نخوابونه
      for (const row of rows) { try { await run(dst, ins(), [JSON.stringify([row])]); } catch (e2) { console.error('mirror row skipped in', t, '-', e2 && e2.message); } }
    }
    total += rows.length; off += batch;
    if (rows.length < batch) break;
  }
  if (pk.length && !opts.keepDst) { // ردیف‌هایی که توی منبع نیستن از مقصد پاک بشن
    const [k] = await run(src, `SELECT coalesce(jsonb_agg(${pkExpr(pk)}), '[]'::jsonb) AS j FROM ${q(t)}`);
    const keep = typeof k.j === 'string' ? k.j : JSON.stringify(k.j);
    await run(dst, `DELETE FROM ${q(t)} WHERE ${pkExpr(pk)} <> ALL (ARRAY(SELECT jsonb_array_elements_text($1::jsonb)))`, [keep]);
  }
  return total;
}
export async function fixSeqs(dst, tables, infos) {
  for (const t of tables) {
    if (!infos.get(t).cols.includes('id')) continue;
    try {
      const [r] = await run(dst, `SELECT pg_get_serial_sequence($1, 'id') AS sq`, [q(t)]);
      if (!r || !r.sq) continue;
      await run(dst, `SELECT setval($1::regclass, m, m > 0) AS v FROM (SELECT GREATEST(coalesce(max(id), 0), 1) AS m FROM ${q(t)}) z`, [r.sq]);
    } catch (e) { console.error('mirror seq', t, e && e.message); }
  }
}

export async function syncOnce(dbx) {
  if (running) return { skipped: 'running' };
  const st = dbx.state, w = st.active, o = dbx.other(w), src = dbx.pick(w), dst = dbx.pick(o);
  if (!src || !dst) return { skipped: 'no standby' };
  running = true;
  try {
    const tables = await fkOrder(src, await listTables(src));
    const infos = new Map(), changed = [];
    for (const t of tables) {
      const info = await tableInfo(src, t); infos.set(t, info);
      let same = false;
      try { same = (await sig(src, t, info)) === (await sig(dst, t, info)); } catch (e) { same = false; }
      if (!same) changed.push(t);
    }
    let rows = 0;
    for (const t of changed) rows += await copyTable(src, dst, t, infos.get(t));
    if (changed.length) await fixSeqs(dst, changed, infos);
    // حذف ردیف‌های جدول‌هایی که کلاً از منبع پاک شدن لازم نیست؛ جدول‌ها همیشه هستن
    st.lastSync = Date.now(); st.lastErr = '';
    if (o === 's' || w === 's') { // کپیِ سالم یعنی هر دو دیتابیس هم‌ارزن
      if (!st.seeded) { st.seeded = true; console.log('DB mirror seeded (failover enabled)'); }
      try { const s = dbx.s; await s`INSERT INTO _sfx_meta (k, v) VALUES ('seeded', ${String(Date.now())}) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v`; } catch (e) { /* ignore */ }
    }
    return { tables: tables.length, changed, rows };
  } catch (e) {
    st.lastErr = String((e && e.message) || e);
    console.error('mirror sync failed:', st.lastErr);
    return { error: st.lastErr };
  } finally { running = false; }
}

function schedule(dbx, ms) {
  if (timer) return;
  timer = setTimeout(async () => { timer = null; await syncOnce(dbx); }, ms);
  if (timer.unref) timer.unref();
}

export async function start(dbx) {
  T = dbx;
  const s = dbx.s;
  if (!s) return;
  try {
    await s`CREATE TABLE IF NOT EXISTS _sfx_meta (k TEXT PRIMARY KEY, v TEXT)`;
    const rows = await s`SELECT k, v FROM _sfx_meta`;
    const m = Object.fromEntries(rows.map((r) => [r.k, r.v]));
    if (m.seeded) dbx.state.seeded = true;
    if (m.active === 's' && dbx.state.seeded) dbx.state.active = 's';
    console.log('DB standby ready; active =', dbx.state.active, '; seeded =', dbx.state.seeded);
  } catch (e) { console.error('standby meta:', e && e.message); }
  dbx.onWrite = () => schedule(dbx, 8 * 60e3);
  setTimeout(() => { syncOnce(dbx); }, 60e3).unref?.();
  const iv = setInterval(() => { syncOnce(dbx); }, 6 * 3600e3); if (iv.unref) iv.unref();
  // تا وقتی اولین کپی کامل نشده (مثلاً سهمیهٔ دیتابیس اصلی تموم بوده) هر ۱۰ دقیقه دوباره تلاش می‌کنه
  const seedIv = setInterval(() => { if (!dbx.state.seeded) syncOnce(dbx); }, 10 * 60e3); if (seedIv.unref) seedIv.unref();
  // سوپابیس رایگان بعد از چند روز بی‌کاری می‌خوابه؛ هر ۶ ساعت یه پینگ سبک می‌زنیم تا بیدار و آماده بمونه
  const ping = () => { try { s`SELECT 1`.catch(() => {}); } catch (e) { /* ignore */ } };
  ping(); const pingIv = setInterval(ping, 6 * 3600e3); if (pingIv.unref) pingIv.unref();
}
export const _internals = { run, fkOrder, tableInfo };
