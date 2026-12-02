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

// عدد نمایشی (به درخواست مالک): بین ۲۰۰ تا ۵۰۰، شب‌ها کمتر، با نوسان نرم؛ برای همهٔ بازدیدکننده‌ها یک مقدار یکسان در هر لحظه
const CURVE = [258, 240, 228, 222, 224, 232, 250, 290, 335, 365, 385, 398, 405, 402, 395, 400, 412, 425, 442, 462, 476, 470, 415, 330]; // ساعت ۰ تا ۲۳ به وقت تهران
export function simCount(now = Date.now()) {
  const th = new Date(now + 3.5 * 3600e3), h = th.getUTCHours() + th.getUTCMinutes() / 60;
  const i = Math.floor(h), f = h - i, base = CURVE[i] + (CURVE[(i + 1) % 24] - CURVE[i]) * f;
  const t = now / 1000;
  const wob = 16 * Math.sin(t / 97) + 11 * Math.sin(t / 41 + 1.3) + 6 * Math.sin(t / 17 + 0.4);
  return Math.max(200, Math.min(500, Math.round(base + wob)));
}
