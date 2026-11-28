// رنگ خودکار همهٔ دکمه‌های شیشه‌ای ربات: danger قرمز برای حذف/خاموش، success سبز برای تایید، و بقیه آبی یا سبز به‌صورت ثابت و متنوع.
// هر دکمه‌ای که خودش رنگ نداشته باشه اینجا رنگ می‌گیره؛ فقط دکمه‌های برچسب (noop) بی‌رنگ می‌مونن.
const GREEN = /^(t:save|t:r:TP|bt:go|nw:go|ac:new|su:add|b:[^:]+:tp:1|ad:aik|ad:kp:add|ad:aitest)(:|$)|:(save|add|on|ok|go|send|yes)(:|$)/;
const RED = /^(t:r:SL|x|rs|ac:rm|b:[^:]+:sl:1|ad:aikd)(:|$)|^rs|:del|:reset|:(off|no|stop)(:|$)/;
const NONE = /^(noop|t:noop|nop)$/;
function hash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0; return h; }
export function paintBtn(btn) {
  if (!btn || typeof btn !== 'object' || btn.style) return btn;
  const d = String(btn.callback_data || '');
  if (NONE.test(d)) return btn;
  if (btn.web_app || btn.url) return Object.assign({}, btn, { style: 'primary' });
  if (d === 'm') return Object.assign({}, btn, { style: 'primary' });
  if (RED.test(d)) return Object.assign({}, btn, { style: 'danger' });
  if (GREEN.test(d)) return Object.assign({}, btn, { style: 'success' });
  // بقیه: رنگ ثابت و متنوع از روی خود دکمه (آبی یا سبز؛ همه‌چیز رنگیه) تا همه‌چیز آبی نباشه
  const h = hash(d + '|' + String(btn.text || ''));
  return Object.assign({}, btn, { style: h % 2 ? 'primary' : 'success' });
}
export const paintKb = (kb) => (Array.isArray(kb) ? kb.map((row) => (Array.isArray(row) ? row.map(paintBtn) : row)) : kb);
// reply_markup کامل ({inline_keyboard}) را رنگی می‌کند؛ هر چیز دیگه‌ای (کیبورد معمولی، حذف) دست‌نخورده برمی‌گردد
export function paintMarkup(m) {
  if (m && Array.isArray(m.inline_keyboard)) return Object.assign({}, m, { inline_keyboard: paintKb(m.inline_keyboard) });
  return m;
}

// END-OF-FILE lib/paint.js
