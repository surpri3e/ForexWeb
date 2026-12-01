// دیتابیس سوم (DATABASE_URL_3؛ مثلاً یک Neon جدا) برای کارهای «ربات و یادگیری» تا فشار از دیتابیس اصلی (ژورنال/کاربرها) برداشته شه:
//   Neon اصلی  ← کاربرها، ژورنال، بکاپ، پیام‌ها (به‌علاوهٔ آینه روی Supabase)
//   دیتابیس سوم ← پیشرفت آموزش انگلیسی، ثبت‌نام قرعه‌کشی، آمار ربات
// اگه DATABASE_URL_3 تنظیم نباشه یا قطع باشه، همه‌چیز مثل قبل روی دیتابیس اصلی می‌ره و چیزی خراب نمی‌شه.
import { neon } from '@neondatabase/serverless';
import { sql as mainSql } from './db.js';

const url = process.env.DATABASE_URL_3 || '';
let aux = null;
if (url) {
  try {
    if (/neon\.tech/i.test(url)) aux = neon(url);
    else {
      const m = await import('pg');
      const Pool = (m.default || m).Pool;
      const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false }, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 8000, statement_timeout: 25000 });
      pool.on('error', () => {});
      aux = (strings, ...values) => pool.query(strings.reduce((a, t, i) => a + '$' + i + t), values).then((r) => r.rows);
    }
  } catch (e) { console.error('DATABASE_URL_3 set but unusable:', e && e.message); aux = null; }
}
export const hasAux = !!aux;
// جدول‌ها فقط یک‌بار (و فقط روی دیتابیسی که واقعاً استفاده می‌شه) ساخته می‌شن
let ready = null;
export const auxSql = (strings, ...values) => (aux || mainSql)(strings, ...values);
export function ensureAux() {
  if (ready) return ready;
  ready = (async () => {
    await auxSql`CREATE TABLE IF NOT EXISTS bot_settings (k TEXT PRIMARY KEY, v TEXT)`;
    await auxSql`CREATE TABLE IF NOT EXISTS gv_entries (tg_id BIGINT PRIMARY KEY, phone TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, username TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
  })().catch((e) => { ready = null; throw e; });
  return ready;
}
