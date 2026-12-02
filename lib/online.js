// شمارندهٔ کاربران آنلاین (واقعی و بدون دیتابیس): هر بازدیدکننده هر ~۴۵ ثانیه یک پینگ با شناسهٔ تصادفی بی‌نام می‌فرسته
export const online = new Map();
export const WINDOW = 100e3;
let peak = { day: '', n: 0 };
setInterval(() => { const t = Date.now() - WINDOW * 3; for (const [k, v] of online) if (v < t) online.delete(k); }, 60e3).unref();
export function onlineNow() {
  const t = Date.now() - WINDOW; let n = 0;
  for (const v of online.values()) if (v > t) n++;
  const d = new Date().toISOString().slice(0, 10);
  if (peak.day !== d) peak = { day: d, n: 0 };
  if (n > peak.n) peak.n = n;
  return n;
}
export const onlinePeak = () => peak;
