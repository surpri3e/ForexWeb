// ربات تلگرام Surpri3eFX: همهٔ کارهای ژورنال بدون باز کردن مینی‌اپ.
// منطق ربات توی lib/bot.js هست؛ اینجا فقط اتصال به API تلگرام و وب‌هوکه.
// فقط وقتی TELEGRAM_BOT_TOKEN ست باشه فعال می‌شه.
import express from 'express';
import crypto from 'crypto';
import { createBot } from '../lib/bot.js';
import { botStore, MAX_IMG, startOfflineSync } from '../lib/store.js';
import adminDep from '../lib/botadmin.js';
import { renderGrammar, renderWords } from '../lib/englishimg.js';
import { renderNews, renderSessions, renderRates, engineInfo, setBrand } from '../lib/render.js';
import { getRates, getRatesConfig, ratesStatus, startRatesWarmer } from '../lib/rates.js';
import { renderCard, renderGvTimer } from '../lib/render.js';
import { sql } from '../lib/db.js';
import { loadDoc } from '../lib/store.js';
import { statsFor, cardText } from '../lib/card.js';
import { createReminders } from '../lib/reminders.js';
import * as newsAlert from '../lib/newsalert.js';
import * as english from '../lib/english.js';
import { paintMarkup } from '../lib/paint.js';
import { loadWords, getWords } from '../lib/words.js';
import { loadLimits, getLimits } from '../lib/limits.js';
import { setContextProvider } from '../lib/aicore.js';
import { buildContext } from '../lib/livectx.js';
import { createGroups } from '../lib/groups.js';
import { createMemory } from '../lib/memory.js';
import { createTools } from '../lib/tools.js';
import { newsEvents, newsStatus, refresh as refreshNews } from './news.js';

const router = express.Router();
const token = () => process.env.TELEGRAM_BOT_TOKEN || '';
const baseUrl = () => String(process.env.PUBLIC_URL || 'https://forexweb.onrender.com').replace(/\/+$/, '');
const secret = () => crypto.createHash('sha256').update('wh:' + token()).digest('hex').slice(0, 32);
let BOT_USER = process.env.TELEGRAM_BOT_USERNAME || '';
export const botUsername = () => BOT_USER;

const ALLOWED = ['message', 'callback_query', 'my_chat_member', 'chat_member'];
async function api(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${token()}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(25000) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) { const e = new Error(method + ': ' + (j.description || r.status)); e.code = j.error_code; throw e; }
  return j.result;
}
const base = { parse_mode: 'HTML', disable_web_page_preview: true };

// بریدن امن متن HTML: وسط تگ یا موجودیت (&amp;) نمی‌بُره و تگ‌های باز رو می‌بنده؛
// قبلاً slice ساده ممکن بود تگ رو نصفه بذاره و تلگرام کل پیام رو با «can't parse entities» رد کنه.
export function clipHtml(text, max) {
  let t = String(text == null ? '' : text);
  if (t.length <= max) return t;
  t = t.slice(0, max);
  const lt = t.lastIndexOf('<'), gt = t.lastIndexOf('>');
  if (lt > gt) t = t.slice(0, lt);
  const amp = t.lastIndexOf('&');
  if (amp > -1 && t.indexOf(';', amp) === -1 && t.length - amp < 10) t = t.slice(0, amp);
  const stack = []; const re = /<(\/?)([a-z][a-z0-9-]*)\b[^>]*>/gi; let m;
  while ((m = re.exec(t))) {
    const name = m[2].toLowerCase();
    if (m[1]) { const i = stack.lastIndexOf(name); if (i >= 0) stack.length = i; } else stack.push(name);
  }
  return t + stack.reverse().map((x) => '</' + x + '>').join('');
}
const plain = (s) => String(s == null ? '' : s).replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const isParseErr = (e) => /parse entities|can't find end|unsupported start tag/i.test(String((e && e.message) || ''));
// اگه با HTML نشد، همون متن بدون قالب‌بندی می‌ره تا پیام گم نشه
async function apiHtml(method, body) {
  try { return await api(method, body); }
  catch (e) {
    if (!isParseErr(e)) throw e;
    const b = Object.assign({}, body); delete b.parse_mode;
    if (b.text != null) b.text = plain(b.text);
    if (b.caption != null) b.caption = plain(b.caption);
    return api(method, b);
  }
}
export const tgApi = {
  send: (chat, text, kb, extra) => apiHtml('sendMessage', Object.assign({ chat_id: chat, text: clipHtml(text, 4000) }, base, kb ? { reply_markup: paintMarkup(kb) } : {}, extra || {})),
  action: (chat, act) => api('sendChatAction', { chat_id: chat, action: act }),
  edit: (chat, id, text, kb) => apiHtml('editMessageText', Object.assign({ chat_id: chat, message_id: id, text: clipHtml(text, 4000) }, base, kb ? { reply_markup: paintMarkup(kb) } : {})),
  del: (chat, id) => api('deleteMessage', { chat_id: chat, message_id: id }),
  member: (chat, userId) => api('getChatMember', { chat_id: chat, user_id: userId }), // عضویت اجباری کانال
  chatInfo: (chat) => api('getChat', { chat_id: chat }),
  async botId() { const r = await api('getMe', {}); return r && r.id; },
  answer: (id, text) => api('answerCallbackQuery', Object.assign({ callback_query_id: id }, text ? { text: String(text).slice(0, 190) } : {})),
  async getFile(fileId) {
    const f = await api('getFile', { file_id: fileId });
    if (f.file_size && f.file_size > MAX_IMG) return { buf: null };
    const r = await fetch(`https://api.telegram.org/file/bot${token()}/${f.file_path}`);
    if (!r.ok) throw new Error('download ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    const ext = String(f.file_path || '').split('.').pop().toLowerCase();
    return { buf, mime: ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg' };
  },
  async sendPhoto(chat, buf, caption, kb, extra) {
    const build = (cap, html) => {
      const f = new FormData();
      f.append('chat_id', String(chat));
      if (extra && extra.reply_to_message_id) { f.append('reply_parameters', JSON.stringify({ message_id: extra.reply_to_message_id, allow_sending_without_reply: true })); }
      if (cap) { f.append('caption', html ? clipHtml(cap, 1000) : plain(cap).slice(0, 1000)); if (html) f.append('parse_mode', 'HTML'); }
      if (kb) f.append('reply_markup', JSON.stringify(paintMarkup(kb)));
      f.append('photo', new Blob([buf], { type: 'image/png' }), 'surpri3efx.png');
      return f;
    };
    const go = async (html) => {
      const r = await fetch(`https://api.telegram.org/bot${token()}/sendPhoto`, { method: 'POST', body: build(caption, html) });
      const j = await r.json().catch(() => ({}));
      if (!j.ok) throw new Error('sendPhoto: ' + (j.description || r.status));
      return j.result;
    };
    try { return await go(true); } catch (e) { if (!isParseErr(e) || !caption) throw e; return go(false); }
  },
  leave: (chat) => api('leaveChat', { chat_id: chat }),
  getMember: (chat, user) => api('getChatMember', { chat_id: chat, user_id: user }),
  memberCount: (chat) => api('getChatMemberCount', { chat_id: chat }),
  admins: (chat) => api('getChatAdministrators', { chat_id: chat }),
  editMarkup: (chat, id, kb) => api('editMessageReplyMarkup', { chat_id: chat, message_id: id, reply_markup: paintMarkup(kb) }),
  editCaption: (chat, id, caption, kb) => apiHtml('editMessageCaption', Object.assign({ chat_id: chat, message_id: id, caption: clipHtml(caption, 1000), parse_mode: 'HTML' }, kb ? { reply_markup: paintMarkup(kb) } : {})),
  async editPhoto(chat, id, buf, caption, kb) {
    const f = new FormData();
    f.append('chat_id', String(chat)); f.append('message_id', String(id));
    f.append('media', JSON.stringify({ type: 'photo', media: 'attach://photo', caption: String(caption || '').slice(0, 1000), parse_mode: 'HTML' }));
    if (kb) f.append('reply_markup', JSON.stringify(paintMarkup(kb)));
    f.append('photo', new Blob([buf], { type: 'image/png' }), 'surpri3efx.png');
    const r = await fetch(`https://api.telegram.org/bot${token()}/editMessageMedia`, { method: 'POST', body: f });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) { const e = new Error('editMessageMedia: ' + (j.description || r.status)); e.code = j.error_code; throw e; }
    return j.result;
  },
  // دانلود فایل صدا/ویدیو کاربر (سقف دانلود ربات‌های تلگرام ۲۰ مگابایته)
  async getBuf(fileId, max = 19 * 1024 * 1024) {
    const f = await api('getFile', { file_id: fileId });
    if (f.file_size && f.file_size > max) return { buf: null, big: true };
    const r = await fetch(`https://api.telegram.org/file/bot${token()}/${f.file_path}`, { signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error('download ' + r.status);
    return { buf: Buffer.from(await r.arrayBuffer()), name: String(f.file_path || '').split('/').pop() };
  },
  async sendVideo(chat, buf, name, caption, extra) {
    const f = new FormData();
    f.append('chat_id', String(chat));
    if (extra && extra.reply_to_message_id) f.append('reply_parameters', JSON.stringify({ message_id: extra.reply_to_message_id, allow_sending_without_reply: true }));
    if (caption) { f.append('caption', String(caption).slice(0, 1000)); f.append('parse_mode', 'HTML'); }
    f.append('supports_streaming', 'true');
    f.append('video', new Blob([buf], { type: 'video/mp4' }), name || 'video.mp4');
    const r = await fetch(`https://api.telegram.org/bot${token()}/sendVideo`, { method: 'POST', body: f, signal: AbortSignal.timeout(180000) });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error('sendVideo: ' + (j.description || r.status));
    return j.result;
  },
  async sendAudio(chat, buf, name, o = {}, extra) {
    const f = new FormData();
    f.append('chat_id', String(chat));
    if (extra && extra.reply_to_message_id) f.append('reply_parameters', JSON.stringify({ message_id: extra.reply_to_message_id, allow_sending_without_reply: true }));
    if (o.caption) { f.append('caption', String(o.caption).slice(0, 1000)); f.append('parse_mode', 'HTML'); }
    if (o.title) f.append('title', String(o.title).slice(0, 80));
    if (o.performer) f.append('performer', String(o.performer).slice(0, 80));
    f.append('audio', new Blob([buf], { type: o.mime || 'audio/mp4' }), name || 'audio.m4a');
    const r = await fetch(`https://api.telegram.org/bot${token()}/sendAudio`, { method: 'POST', body: f, signal: AbortSignal.timeout(180000) });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error('sendAudio: ' + (j.description || r.status));
    return j.result;
  },
  // پیام صوتی (ویس) تلگرام؛ mp3 هم قبول می‌شه و مثل ویس نمایش داده می‌شه
  async sendVoice(chat, buf, name, o = {}) {
    const f = new FormData();
    f.append('chat_id', String(chat));
    if (o.caption) { f.append('caption', String(o.caption).slice(0, 1000)); f.append('parse_mode', 'HTML'); }
    if (o.duration) f.append('duration', String(Math.round(o.duration)));
    f.append('voice', new Blob([buf], { type: o.mime || 'audio/mpeg' }), name || 'voice.mp3');
    const r = await fetch(`https://api.telegram.org/bot${token()}/sendVoice`, { method: 'POST', body: f, signal: AbortSignal.timeout(180000) });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error('sendVoice: ' + (j.description || r.status));
    return j.result;
  },
  // فایل با کیفیت کامل (مثلاً عکس بدون فشرده‌سازی تلگرام)
  async sendFile(chat, buf, name, mime, caption) {
    const f = new FormData();
    f.append('chat_id', String(chat));
    if (caption) f.append('caption', String(caption).slice(0, 1000));
    f.append('document', new Blob([buf], { type: mime || 'application/octet-stream' }), name);
    const r = await fetch(`https://api.telegram.org/bot${token()}/sendDocument`, { method: 'POST', body: f, signal: AbortSignal.timeout(120000) });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error('sendDocument: ' + (j.description || r.status));
    return j.result;
  },
  async sendDoc(chat, filename, buf, caption) {
    const f = new FormData();
    f.append('chat_id', String(chat));
    if (caption) f.append('caption', caption);
    f.append('document', new Blob([buf], { type: 'text/csv' }), filename);
    const r = await fetch(`https://api.telegram.org/bot${token()}/sendDocument`, { method: 'POST', body: f });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error('sendDocument: ' + (j.description || r.status));
    return j.result;
  }
};

let bot = null;
// اخبار: داده‌ای که از ۳ روز قدیمی‌تره نشون داده نمی‌شه؛ اگه کهنه بود توی پس‌زمینه بروز می‌شه
const newsDep = {
  events: () => { const st = newsStatus(); return st.ageMin != null && st.ageMin > 72 * 60 ? [] : newsEvents(); },
  status: newsStatus,
  async ensure() {
    const st = newsStatus();
    if (!st.count) await Promise.race([refreshNews(), new Promise((r) => setTimeout(r, 8000))]);
    else if (st.ageMin != null && st.ageMin > 30) refreshNews();
  }
};
// خروجی عکس/متن طبق تنظیم ادمین: اگه عکس خاموش باشه null برمی‌گرده و همه‌جا متن فرستاده می‌شه (سریع‌تر)
const renderDep = {
  rates: () => Promise.resolve(null), // نرخ‌ها توی ربات و گروه‌ها فقط متنه
  englishCard: (page, o) => (page === 'w' ? renderWords(o) : renderGrammar(o)),
  ratesCard: (o) => renderRates(Object.assign({ bot: BOT_USER }, o)), // کارت تصویری دلخواه: فقط برای ادمین
  news: (o) => (getRatesConfig().newsImage === false ? Promise.resolve(null) : renderNews(o)),
  sessions: (o) => (getRatesConfig().newsImage === false ? Promise.resolve(null) : renderSessions(o)),
  card: renderCard,
  gvTimer: renderGvTimer,
  info: engineInfo
};
const reminderSvc = createReminders({ tg: tgApi, max: () => getLimits().remindersMax, after: (tgId, chat) => getBot().pushMenu(tgId, chat) });
// کارت نتیجهٔ ژورنال هر نفر (فقط می‌خونه؛ برای کسی که ژورنال نداره حساب نمی‌سازه)
async function cardFor(tgId, per) {
  const r = await sql`SELECT user_id, tz FROM tg_links WHERE tg_id = ${tgId}`;
  if (!r.length) return { state: 'none' };
  const tz = r[0].tz || 'Asia/Tehran';
  const { doc } = await loadDoc(r[0].user_id);
  const o = statsFor(doc, per, tz);
  if (!o) return { state: 'none' };
  if (!o.hasData) return { state: 'nodata', o, text: cardText(o) };
  let buf = null; try { buf = await renderCard(Object.assign({ foot: BOT_USER ? '@' + BOT_USER : 'Surpri3eFX' }, o)); } catch (e) { buf = null; }
  return { state: 'ok', o, buf, text: cardText(o) };
}
const isBotAdmin = (id) => botStore.isAdmin(id);
export const toolsSvc = createTools();
engineInfo().then((i) => console.log('image engine:', i.name || 'NONE', i.error || '')).catch(() => {});
// گروه‌ها: جواب به نرخ ارز + ارسال خودکار (تنظیمش از پنل ادمین)
export const memorySvc = createMemory({ db: sql });
export const groupsSvc = createGroups({ memory: memorySvc, tg: tgApi, render: renderDep, news: newsDep, botName: () => BOT_USER, reminders: reminderSvc, cardFor, isBotAdmin });
const getBot = () => bot || (bot = createBot({ memory: memorySvc, groups: groupsSvc, store: botStore, tg: tgApi, appUrl: baseUrl(), botName: BOT_USER, admin: adminDep, news: newsDep, rates: { get: getRates, cfg: getRatesConfig, set: (p) => groupsSvc.saveRatesConfig(p), status: ratesStatus, setUsd: (v) => groupsSvc.saveManualUsd(v) }, render: renderDep, reminders: reminderSvc, tools: toolsSvc, isBotAdmin }));

export async function setupTelegram() {
  if (!token()) return;
  // اول وب‌هوک ثبت می‌شه (تا اگه چیز دیگه‌ای گیر کرد، ربات بی‌جواب نمونه)؛ خطا توی هر مرحله جلوی بقیه رو نمی‌گیره
  const step = async (name, fn) => { try { await fn(); } catch (e) { console.error('telegram setup ' + name + ' failed:', e && e.message); } };
  await step('getMe', async () => { const me = await api('getMe', {}); if (me && me.username) { BOT_USER = me.username; setBrand(me.username); } });
  try { startRatesWarmer(); } catch (e) { /* ignore */ }
  try { startOfflineSync(); } catch (e) { /* ignore */ }
  await step('setWebhook', () => api('setWebhook', { url: baseUrl() + '/api/telegram/webhook', secret_token: secret(), allowed_updates: ALLOWED }));
  if (!healTimer) { healTimer = setInterval(healWebhook, 10 * 60 * 1000); if (healTimer.unref) healTimer.unref(); }
  try { await Promise.race([groupsSvc.loadSettings(), new Promise((r) => setTimeout(r, 15000))]); } catch (e) { console.error('groups settings load failed:', e && e.message); }
  try { await loadWords(); await loadLimits(); } catch (e) { console.error('words/limits load failed:', e && e.message); }
  setContextProvider(() => buildContext({ getRates: () => getRates(), news: newsDep }));
  reminderSvc.start();
  newsAlert.start({ events: () => newsDep.events(), send: (chat, text, kb) => tgApi.send(chat, text, kb) });
  english.start({
    appUrl: baseUrl(),
    send: (chat, v) => tgApi.send(chat, v.text, { inline_keyboard: v.kb })
  });
  groupsSvc.start();
  await step('menuButton', () => api('setChatMenuButton', { menu_button: { type: 'web_app', text: 'ژورنال', web_app: { url: baseUrl() } } }));
  await step('commands', () => api('setMyCommands', {
    commands: [
      { command: 'menu', description: 'منوی اصلی' },
      { command: 'news', description: 'اخبار و سشن (تصویر)' },
      { command: 'rates', description: 'نرخ ارز و طلا' },
      { command: 'crypto', description: 'تاپ ۱۰ ارز دیجیتال' },
      { command: 'today', description: 'وضعیت و ثبت امروز' },
      { command: 'week', description: 'هفتهٔ جاری' },
      { command: 'stats', description: 'آمار' },
      { command: 'review', description: 'مرور پایان هفته' },
      { command: 'lot', description: 'محاسبهٔ حجم (لات)' },
      { command: 'newweek', description: 'هفتهٔ جدید' },
      { command: 'backtest', description: 'ساخت بکتست' },
      { command: 'accounts', description: 'حساب‌های ژورنال' },
      { command: 'csv', description: 'خروجی CSV' },
      { command: 'ai', description: 'مایکی؛ دستیار هوش مصنوعی' },
      { command: 'reminders', description: 'یادآوری‌های من' },
      { command: 'settings', description: 'تنظیمات' },
      { command: 'link', description: 'اتصال به حساب سایت' },
      { command: 'id', description: 'شناسهٔ عددی تلگرام من' },
      { command: 'help', description: 'راهنما' }
    ]
  })).catch(() => {});
  await step('groupCommands', () => api('setMyCommands', { scope: { type: 'all_group_chats' }, commands: [{ command: 'rates', description: 'نرخ ارز، طلا و ارز دیجیتال' }, { command: 'crypto', description: 'تاپ ۱۰ ارز دیجیتال' }, { command: 'ai', description: 'پرسش از هوش مصنوعی' }] }));
  console.log('telegram bot ready' + (BOT_USER ? ' @' + BOT_USER : ''));
}

// پردازش پشت‌سرهمِ آپدیت‌های هر چت (جلوگیری از رقابت دو دکمهٔ پشت‌سرهم)
const queues = new Map();
function enqueue(key, fn) {
  const prev = queues.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(() => Promise.race([fn(), new Promise((r) => setTimeout(() => { console.error('bot update timed out (90s) for', key); r(); }, 90000))]));
  queues.set(key, next);
  next.finally(() => { if (queues.get(key) === next) queues.delete(key); });
  return next;
}

const hook = { hits: 0, rejected: 0, lastAt: 0, lastErr: '', lastErrAt: 0, started: Date.now() };
async function handle(u) {
  try { await getBot().handleUpdate(u); }
  catch (e) {
    hook.lastErr = String((e && e.stack) || e).slice(0, 600); hook.lastErrAt = Date.now();
    console.error('bot error:', e && e.stack || e);
    const chat = (u.message && u.message.chat && u.message.chat.type === 'private' && u.message.chat.id) || (u.callback_query && u.callback_query.message && u.callback_query.message.chat.id);
    if (chat) tgApi.send(chat, 'مشکلی پیش اومد؛ چند لحظه بعد دوباره امتحان کن.', { inline_keyboard: [[{ text: 'منو', callback_data: 'm' }]] }).catch(() => {});
  }
}

const seenUpd = new Set();
router.post('/webhook', express.json({ limit: '200kb' }), (req, res) => {
  if (!token() || req.get('x-telegram-bot-api-secret-token') !== secret()) { hook.rejected++; console.error('telegram webhook rejected (secret mismatch or no token); token set:', !!token()); forceWebhook(); return res.sendStatus(401); }
  res.sendStatus(200);
  const u = req.body || {};
  if (u.update_id != null) { if (seenUpd.has(u.update_id)) return; seenUpd.add(u.update_id); if (seenUpd.size > 600) seenUpd.delete(seenUpd.values().next().value); } // تلگرام گاهی یک آپدیت رو دوباره می‌فرسته
  const from = (u.message && u.message.from) || (u.callback_query && u.callback_query.from) || (u.my_chat_member && u.my_chat_member.from) || (u.chat_member && u.chat_member.from);
  if (!from) return;
  hook.hits++; hook.lastAt = Date.now();
  console.log('tg update', Object.keys(u).filter((k) => k !== 'update_id').join(','), 'from', from.id, u.message && u.message.chat ? u.message.chat.type : '');
  enqueue(String(from.id), () => handle(u));
});

// عیب‌یابی ربات (فقط با ADMIN_KEY): وضعیت وب‌هوک و آخرین خطا. با fix=1 وب‌هوک دوباره ثبت می‌شه.
// باز کردن توی مرورگر:  /api/telegram/diag?key=ADMIN_KEY   یا   /api/telegram/diag?key=ADMIN_KEY&fix=1
router.get('/diag', async (req, res) => {
  const exp = process.env.ADMIN_KEY || '';
  const given = String(req.query.key || '');
  const sha = (x) => crypto.createHash('sha256').update(String(x)).digest();
  if (!exp || !crypto.timingSafeEqual(sha(given), sha(exp))) return res.status(401).json({ error: 'unauthorized' });
  const out = { tokenSet: !!token(), username: BOT_USER || null, expectedUrl: baseUrl() + '/api/telegram/webhook', server: { hits: hook.hits, rejected401: hook.rejected, lastHitSecondsAgo: hook.lastAt ? Math.round((Date.now() - hook.lastAt) / 1000) : null, lastError: hook.lastErr || null, lastErrorSecondsAgo: hook.lastErrAt ? Math.round((Date.now() - hook.lastErrAt) / 1000) : null, uptimeSeconds: Math.round((Date.now() - hook.started) / 1000) } };
  if (!token()) return res.json(out);
  try { const me = await api('getMe', {}); out.getMe = { ok: true, username: me.username }; } catch (e) { out.getMe = { ok: false, error: String(e.message) }; }
  try {
    if (req.query.fix === '1') { await api('setWebhook', { url: out.expectedUrl, secret_token: secret(), allowed_updates: ALLOWED }); out.fixed = true; }
    const w = await api('getWebhookInfo', {});
    out.webhook = { url: w.url, urlMatches: w.url === out.expectedUrl, pending: w.pending_update_count, lastErrorMessage: w.last_error_message || null, lastErrorSecondsAgo: w.last_error_date ? Math.round(Date.now() / 1000 - w.last_error_date) : null, maxConnections: w.max_connections };
  } catch (e) { out.webhook = { error: String(e.message) }; }
  res.json(out);
});

// اگه تلگرام با سکرت قدیمی/اشتباه درخواست بفرسته، وب‌هوک فوراً با سکرت درست دوباره ثبت می‌شه (حداکثر هر ۳۰ ثانیه یک بار)
let lastForce = 0;
async function forceWebhook() {
  if (!token() || Date.now() - lastForce < 30000) return;
  lastForce = Date.now();
  try { await api('setWebhook', { url: baseUrl() + '/api/telegram/webhook', secret_token: secret(), allowed_updates: ALLOWED }); console.log('webhook re-registered after rejected request'); }
  catch (e) { console.error('webhook re-register failed:', e && e.message); }
}
// اگه وب‌هوک یه جای دیگه افتاد یا پاک شد، خودش دوباره ثبتش می‌کنه
let healTimer = null;
async function healWebhook() {
  if (!token()) return;
  try {
    const w = await api('getWebhookInfo', {});
    const want = baseUrl() + '/api/telegram/webhook';
    const haveAu = Array.isArray(w.allowed_updates) ? w.allowed_updates : [];
    const auOk = ALLOWED.every((x) => haveAu.includes(x));
    if (w.url !== want || !auOk || /401|Unauthorized/i.test(String(w.last_error_message || ''))) {
      console.error('webhook heal: was', w.url || '(none)', 'err:', w.last_error_message || '-');
      await api('setWebhook', { url: want, secret_token: secret(), allowed_updates: ALLOWED });
    }
  } catch (e) { console.error('webhook heal failed:', e && e.message); }
}

export default router;

// END-OF-FILE routes/telegram.js
