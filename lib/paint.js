// رنگ خودکار دکمه‌های شیشه‌ای ربات؛ منطق ثابت و ساده (هر رنگ یک معنی داره):
//   قرمز  = کار خطرناک: حذف، خاموش کردن، ریست، توقف
//   سبز   = کار مثبت: ذخیره، تایید، ساخت، ارسال، شروع، روشن، گزینهٔ انتخاب‌شده
//   آبی   = رفتن به یک بخش یا صفحه (پیش‌فرض همهٔ دکمه‌ها)
//   قرمز  = دکمهٔ «برگشت» (بدون ایموجی) و «منو» با نقطهٔ زرد (تلگرام فقط آبی/سبز/قرمز می‌ده؛ زرد فقط با ایموجی ممکنه)
//   بی‌رنگ = انصراف و دکمه‌های کم‌اهمیت
// دکمه‌ای که خودش style داشته باشه دست نمی‌خوره؛ دکمه‌های برچسب (noop) هم بی‌رنگ می‌مونن.
const GREEN = /^(t:save|t:r:TP|bt:go|nw:go|ac:new|su:add|b:[^:]+:tp:1|ad:aik|ad:kp:add|ad:aitest)(:|$)|:(save|add|on|ok|go|send|yes)(:|$)/;
const RED = /^(t:r:SL|rs|ac:rm|b:[^:]+:sl:1|ad:aikd)(:|$)|^rs|:del|:reset|:(off|no|stop)(:|$)/;
const NONE = /^(noop|t:noop|nop)$/;
const PLAIN_DATA = /^(m|x|bk)$/;
const PLAIN_TEXT = /^[\s◀‹←►▶⬅➡️🔙🏠]*(بازگشت|برگشت|منو|انصراف|لغو|بستن)(\s|$)/;
const BACK_TEXT = /^[\s◀‹←⬅️]*(بازگشت|برگشت)(\s|$)/;
const MENU_TEXT = /^[\s🏠🟡]*منو\s*$/;
export function paintBtn(btn) {
  if (!btn || typeof btn !== 'object' || btn.style) return btn;
  const d = String(btn.callback_data || ''), tx = String(btn.text || '');
  if (NONE.test(d)) return btn;
  if (!btn.web_app && !btn.url) {
    if (d === 'bk' || BACK_TEXT.test(tx)) return Object.assign({}, btn, { text: tx.replace(/^[\s◀‹←⬅️]+/, ''), style: 'danger' });
    if (d === 'm' && MENU_TEXT.test(tx)) return Object.assign({}, btn, { text: '🟡 منو' });
  }
  if (btn.web_app || btn.url) return Object.assign({}, btn, { style: 'primary' });
  if (PLAIN_DATA.test(d) || PLAIN_TEXT.test(String(btn.text || ''))) return btn;
  if (RED.test(d)) return Object.assign({}, btn, { style: 'danger' });
  if (GREEN.test(d)) return Object.assign({}, btn, { style: 'success' });
  return Object.assign({}, btn, { style: 'primary' });
}
export const paintKb = (kb) => (Array.isArray(kb) ? kb.map((row) => (Array.isArray(row) ? row.map(paintBtn) : row)) : kb);
// reply_markup کامل ({inline_keyboard}) را رنگی می‌کند؛ هر چیز دیگه‌ای (کیبورد معمولی، حذف) دست‌نخورده برمی‌گردد
export function paintMarkup(m) {
  if (m && Array.isArray(m.inline_keyboard)) return Object.assign({}, m, { inline_keyboard: paintKb(m.inline_keyboard) });
  return m;
}

// END-OF-FILE lib/paint.js
