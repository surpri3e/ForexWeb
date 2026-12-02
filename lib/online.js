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

// عدد نمایشی (به درخواست مالک): بین ۲ تا ۵۰؛ نصفه‌شب و سحر کم‌تر از ۱۰ و اوج روز حدود ۵۰، با نوسان نرم؛ برای همهٔ بازدیدکننده‌ها یک مقدار یکسان در هر لحظه
const CURVE = [13,8,5,3,3,5,9,18,27,34,38,41,42,40,37,38,41,43,45,46,45,41,31,21]; // ساعت ۰ تا ۲۳ به وقت تهران؛ نصفه‌شب و سحر ۲ تا ۸، اوج روز حدود ۵۰
export function simCount(now = Date.now()) {
  const th = new Date(now + 3.5 * 3600e3), h = th.getUTCHours() + th.getUTCMinutes() / 60;
  const i = Math.floor(h), f = h - i, base = CURVE[i] + (CURVE[(i + 1) % 24] - CURVE[i]) * f;
  const t = now / 1000;
  const wob = 2.6 * Math.sin(t / 97) + 1.8 * Math.sin(t / 41 + 1.3) + 0.9 * Math.sin(t / 17 + 0.4);
  return Math.max(2, Math.min(50, Math.round(base + wob * Math.min(1, 0.25 + base / 40))));
}
