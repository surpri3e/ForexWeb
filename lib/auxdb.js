// جدول‌های ربات (انگلیسی، قرعه‌کشی و...) توی lib/db.js بر اساس اسم جدول به دیتابیس سوم (DATABASE_URL_3) می‌رن.
// این فایل فقط یک نام مستعار و ساخت جدول‌های اختصاصیه.
import { sql, hasAuxDb } from './db.js';

export const hasAux = hasAuxDb;
export const auxSql = sql;
let ready = null;
export function ensureAux() {
  if (ready) return ready;
  ready = (async () => {
    await sql`CREATE TABLE IF NOT EXISTS bot_settings (k TEXT PRIMARY KEY, v TEXT)`;
    await sql`CREATE TABLE IF NOT EXISTS gv_entries (tg_id BIGINT PRIMARY KEY, phone TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, username TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
  })().catch((e) => { ready = null; throw e; });
  return ready;
}
