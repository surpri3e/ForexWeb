// منطق ربات تلگرام Surpri3eFX. همهٔ کارهای ژورنال بدون باز کردن مینی‌اپ.
// به دیتابیس و تلگرام مستقیم وصل نیست؛ store و tg تزریق می‌شن (برای تست و تعویض آسان).
import * as J from './journal.js';
import * as NA from './newsalert.js';
import * as EN from './english.js';
import * as TGL from './tglogin.js';
import * as GV from './gv.js';
import * as ADS from './ads.js';
import { onlineNow, onlinePeak, simCount } from './online.js';
import { auxState, hasAuxDb } from './db.js';
import * as TTS from './tts.js';
import { faStamp, fmtInt, fmtUsd, hasAnyRates, composeRates, matchRatesWord, cryptoRows, coinText, getRatesConfig, setRatesConfig, ratesStatus, CATALOG, FIAT_LIST, GOLD_LIST, CRYPTO_SOURCES, TETHER_SOURCES, TETHER_POS } from './rates.js';
import * as AIM from './aicore.js';
import * as ENVS from './envsync.js';
import * as W from './words.js';
import * as LIM from './limits.js';
import * as CARD from './card.js';
import * as RM from './reminders.js';
import * as CAL from './calendar.js';
import { parseTimes } from './groups.js';
import { TOOL_ERR } from './tools.js';
import * as FILES from './files.js';
import { applyMemOps, memCommand, memListText, MEM_ERR } from './memory.js';
import { skillName } from './skills.js';
import { paintKb as paintKbAll } from './paint.js';
import { kvGet, kvSet } from './kv.js';
import * as DM from './dm.js';
import { createDmBot } from './dmbot.js';
import { RATE_THEMES, RATE_SIZES, pickNews, sessionWindows, partsIn, dateEn, MODE_TITLE, IMPACT_LABEL, outlookFor } from './render.js';

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const b = (text, data) => ({ text, callback_data: data });
// دکمهٔ رنگی (primary آبی | success سبز | danger قرمز)؛ کلاینت‌های قدیمی‌تر خودشون نادیده می‌گیرن
const bs = (text, data, style) => ({ text, callback_data: data, style });
const paintKb = paintKbAll;
// ویرگول هزارگان («10,250» یا «1,200,000») حذف می‌شه؛ قبلاً به نقطهٔ اعشار تبدیل می‌شد و 10,250 می‌شد 10.25
export const noThousands = (x) => String(x).replace(/(^|[^\d.,٫،])([1-9]\d{0,2}(?:[,،]\d{3})+)(?![\d,،])/g, (m, a, g) => a + g.replace(/[,،]/g, ''));
const num = (s) => {
  const v = parseFloat(noThousands(String(s).replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 1776).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 1632)).replace(/[٫,،]/g, '.'));
  return Number.isFinite(v) ? v : NaN;
};
// «سود 120 ضرر 45» یا «120 45» یا «+75» یا «-30» -> { w, l } (دلار)
export function parsePL(s) {
  const x = noThousands(String(s || '').replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 1776).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 1632)).replace(/[٫,،]/g, '.').replace(/[−–—]/g, '-').replace(/\$/g, ' ').trim();
  const N = '(\\d+(?:\\.\\d+)?)';
  const mw = new RegExp('(?:سود|profit|win|p)\\s*[:=]?\\s*\\+?' + N, 'i').exec(x), ml = new RegExp('(?:ضرر|زیان|loss|lose|l)\\s*[:=]?\\s*-?' + N, 'i').exec(x);
  if (mw || ml) return { w: mw ? +mw[1] : 0, l: ml ? +ml[1] : 0 };
  const nums = (x.match(/[-+]?\d+(?:\.\d+)?/g) || []).map(Number);
  if (nums.length === 1) return nums[0] < 0 || /^\s*-/.test(x) ? { w: 0, l: Math.abs(nums[0]) } : { w: nums[0], l: 0 };
  if (nums.length === 2 && nums.every((n) => n >= 0)) return { w: nums[0], l: nums[1] };
  return null;
}
const d8 = (t) => String(t.y) + String(t.m + 1).padStart(2, '0') + String(t.d).padStart(2, '0');
const fromD8 = (s) => /^\d{8}$/.test(s) ? { y: +s.slice(0, 4), m: +s.slice(4, 6) - 1, d: +s.slice(6, 8) } : null;
const addDays = (t, n) => J.dayToYmd(J.ymdToDay(t.y, t.m, t.d) + n);
const TZS = { teh: ['Asia/Tehran', 'تهران'], utc: ['UTC', 'UTC'], dub: ['Asia/Dubai', 'دبی'], ist: ['Europe/Istanbul', 'استانبول'], lon: ['Europe/London', 'لندن'] };
const PAIRS = ['XAUUSD', 'EURUSD', 'GBPUSD', 'BTCUSD', 'US30'];
const KINDS = { live: 'ریل', demo: 'دمو', bt: 'بکتست', prop: 'پراپ' };
const COLORS = ['#1F7A4D', '#3AB8FF', '#FFB534', '#FF5A64', '#B574FF', '#FF6FB5'];

const emptyDoc = (now) => ({ v: 3, act: 'a1', actAt: 0, list: [{ id: 'a1', name: 'حساب اصلی', color: '#1F7A4D', kind: 'live' }], j: { a1: J.defaultJournal(now) } });
const actId = (doc) => (doc.list.some((x) => x.id === doc.act) ? doc.act : doc.list[0].id);

export function createBot({ store, tg, appUrl, now = () => new Date(), botName = '', admin = null, news = null, render = null, rates = null, groups = null, ai = null, envsync = null, quickEntry = false, reminders = null, memory = null, tools = null }) {
  const AI = Object.assign({ kind: AIM.keyKind, envName: AIM.envNameFor, cfg: AIM.getAiConfig, set: AIM.setAiConfig, status: AIM.aiStatus, ask: AIM.askAi, kp: AIM.keyProvider, dk: AIM.detectKey, pname: AIM.providerName, verifyKey: AIM.verifyKey, pool: AIM.groqPoolInfo, extra: AIM.groqExtraKeys, mask: AIM.maskKey, ping: AIM.pingModel, model: AIM.currentModel, md: AIM.mdToTg, pref: AIM.getAiPref, setPref: AIM.setAiPref, chunk: AIM.chunkText, detect: AIM.detectSkillsFor, skills: AIM.SKILLS_META }, ai || {});
  const ENV = Object.assign({ set: ENVS.setEnv, render: ENVS.renderConfigured }, envsync || {});
  const aiHist = new Map();
  const RT = Object.assign({ cfg: getRatesConfig, set: async (p) => setRatesConfig(p), status: ratesStatus, setUsd: async () => null }, rates || {}); // tgId -> { at, msgs }
  /* ---------- دسترسی به سند ---------- */
  async function mutate(uid, tz, fn) {
    for (let i = 0; i < 6; i++) {
      const cur = await store.loadDoc(uid);
      const doc = cur.doc ? JSON.parse(JSON.stringify(cur.doc)) : emptyDoc(J.nowInTz(tz, now()));
      const aid = actId(doc);
      const c = doc.j[aid] = J.normalizeJournal(doc.j[aid], J.nowInTz(tz, now()));
      const out = await fn(c, doc, aid);
      if (out && out.abort) return out;
      const r = await store.saveDoc(uid, doc, cur.rev);
      if (r.ok) return out;
    }
    throw new Error('conflict');
  }
  async function view(uid, tz) {
    if (!uid) throw new Error('no_user');
    const cur = await store.loadDoc(uid, { fast: true });
    const doc = cur.doc || emptyDoc(J.nowInTz(tz, now()));
    const aid = actId(doc);
    const c = J.normalizeJournal(doc.j[aid], J.nowInTz(tz, now()));
    return { doc, aid, c, acct: doc.list.find((x) => x.id === aid), a: J.compute(c), offline: !!(store.isOffline && store.isOffline(uid)) };
  }

  /* ---------- نمایش ---------- */
  const lab = (c, t, short) => J.dateLabel(t, c.cal, short);
  function tradeLine(t, pnl, i) {
    const bits = [t.r, t.p || '-'];
    if (t.rr !== '') bits.push('RR ' + t.rr);
    if (t.y) bits.push(t.y);
    if (t.h) bits.push(t.h);
    if (t.g) bits.push('#' + t.g);
    if (t.i) bits.push('[عکس]');
    return (i + 1) + '. ' + esc(bits.join(' | ')) + '  <code>' + J.money(pnl, 1) + '</code>';
  }
  function dayView(V, ymd, today) {
    const { c, a } = V;
    const hit = J.findDay(c, ymd);
    const isToday = J.sameYmd(ymd, today);
    const wd = J.weekdayOf(J.ymdToDay(ymd.y, ymd.m, ymd.d));
    let head = '<b>' + J.DN[wd] + ' · ' + lab(c, ymd) + '</b>' + (isToday ? '  (امروز)' : '');
    let body = '';
    if (!hit) body = '\nبرای این روز هنوز هفته‌ای ساخته نشده؛ با اولین ثبت ساخته می‌شه.';
    else {
      const dd = a.days.find((x) => x.wi === hit.wi && x.di === hit.di), dr = c.weeks[hit.wi].d[hit.di];
      const p = dd.before > 0 ? dd.pnl / dd.before * 100 : 0;
      body = '\nنتیجه: <code>' + (dd.traded ? J.money(dd.pnl, 1) + ' (' + J.pct(p, 2) + ')' : '-') + '</code>' + (dd.traded ? '\nبالانس: <code>' + J.money(dd.before) + '</code> ← <code>' + J.money(dd.bal) + '</code>' : '') + '\nTP <b>' + dd.tp + '</b>  |  SL <b>' + dd.sl + '</b>  |  BE <b>' + dd.be + '</b>';
      if (dr.m && dr.m !== 'a') body += '\nنتیجهٔ این روز دستی ثبت شده' + (dr.m === 'b' ? ' (بالانس پایان روز: ' + J.money(+dr.v) + ')' : dr.m === 'd' ? ' (سود ' + J.money(+dr.dw || 0) + ' | زیان ' + J.money(+dr.dl || 0) + ')' : ' (' + dr.v + '٪)') + '؛ با «ثبت بالانس روز» یا «ثبت سود/زیان دلار» عوضش کن.';
      if (dd.lim === 2) body += '\nحد ضرر روزانه رسید.'; else if (dd.lim === 1) body += '\nنزدیک حد ضرر روزانه.';
      const rows = a.trades.filter((x) => x.wi === hit.wi && x.di === hit.di);
      if (rows.length) body += '\n\n' + rows.map((x, i) => tradeLine(x.t, x.pnl, i)).join('\n');
      if (dr.note) body += '\n\nیادداشت: ' + esc(dr.note.slice(0, 300));
    }
    const k = d8(ymd);
    const kb = [
      [b('+ TP', `b:${k}:tp:1`), b('+ SL', `b:${k}:sl:1`), b('+ BE', `b:${k}:be:1`)],
      [b('- TP', `b:${k}:tp:-1`), b('- SL', `b:${k}:sl:-1`), b('- BE', `b:${k}:be:-1`)],
      [b('ثبت با جزئیات', `t:new:${k}`), b('یادداشت روز', `n:${k}`)],
      [b('ثبت بالانس روز', `bd:${k}`), b('ثبت سود/زیان دلار', `dp:${k}`)],
      [b('روز قبل', `d:${d8(addDays(ymd, -1))}`), b('منو', 'm'), b('روز بعد', `d:${d8(addDays(ymd, 1))}`)]
    ];
    if (V.offline) body += '\n\nذخیرهٔ موقت: دیتابیس الان قطعه؛ ثبت‌هات نگه داشته می‌شن و بعد از وصل شدن خودکار ذخیره می‌شن.';
    return { text: head + body, kb };
  }
  function weekView(V, ymd, today) {
    const { c, a } = V;
    let hit = J.findDay(c, ymd);
    if (!hit) return { text: 'برای این تاریخ هفته‌ای نیست.', kb: [[b('ساخت هفته', `d:${d8(ymd)}`), b('منو', 'm')]] };
    const wi = hit.wi, w = c.weeks[wi], W = a.weeks[wi];
    const start = J.dayDate(w, 0), end = J.dayDate(w, w.d.length - 1);
    let t = '<b>هفته ' + (wi + 1) + '</b>  ' + lab(c, start, true) + ' تا ' + lab(c, end, true) + '\n';
    t += 'سود هفته: <code>' + J.pct(W.start > 0 ? W.pnl / W.start * 100 : 0, 2) + ' (' + J.money(W.pnl, 1) + ')</code>   TP ' + W.tp + ' | SL ' + W.sl + ' | BE ' + W.be + '\n\n';
    const kb = [];
    let row = [];
    w.d.forEach((_, di) => {
      const dd = a.days.find((x) => x.wi === wi && x.di === di), dt = dd.dt;
      const p = dd.before > 0 ? dd.pnl / dd.before * 100 : 0;
      t += J.dnAt(c, di).padEnd(8, ' ') + ' ' + lab(c, dt, true) + '   ' + (dd.traded ? J.pct(p, 2) + '  (' + dd.tp + '/' + dd.sl + '/' + dd.be + ')' : '-') + '\n';
      row.push(b(J.dnAt(c, di), `d:${d8(dt)}`));
      if (row.length === 4) { kb.push(row); row = []; }
    });
    if (row.length) kb.push(row);
    const sd = J.dayToYmd(J.weekStartDay(w));
    const nav = [b('هفتهٔ قبل', `w:${d8(addDays(sd, -7))}`), b('هفتهٔ بعد', `w:${d8(addDays(sd, 7))}`)];
    kb.push(nav);
    kb.push(c.mk === 'cr' ? [b('مرور هفته', `r:${d8(sd)}`)] : [b('مرور هفته', `r:${d8(sd)}`), w.n === 7 ? b('هفته ۵ روزه', `wk:${d8(sd)}:5`) : b('افزودن شنبه و یکشنبه', `wk:${d8(sd)}:7`)]);
    kb.push([b('هفتهٔ جدید', 'nw'), b('منو', 'm')]);
    return { text: t, kb };
  }
  function statsView(V, per, today) {
    const { c, a, acct } = V;
    const days = J.periodDays(c, a, per, today), g = J.aggregate(c, a, days);
    const pl = { d: 'امروز', w: 'این هفته', m: 'این ماه', y: 'امسال', a: 'همه' };
    let t = '<b>آمار · ' + pl[per] + '</b>  (' + esc(acct.name) + ')\n';
    if (!g.count && !g.traded.length) t += '\nبرای این بازه هنوز داده‌ای نیست.';
    else {
      const netp = g.start > 0 ? g.net / g.start * 100 : 0;
      t += '\nسود خالص: <code>' + J.money(g.net, 1) + ' (' + J.pct(netp, 2) + ')</code>';
      t += '\nمعامله: ' + g.count + '   TP ' + g.tp + ' | SL ' + g.sl + ' | BE ' + g.be;
      t += '\nوین‌ریت: <code>' + (g.tp + g.sl ? Math.round(g.wr * 100) + '%' : '-') + '</code>   پرافیت فکتور: <code>' + (g.gl > 0 ? g.pf.toFixed(2) : (g.gp > 0 ? '∞' : '-')) + '</code>';
      t += '\nمیانگین RR: <code>1:' + (g.avgRR ? g.avgRR.toFixed(1) : '-') + '</code>   امید ریاضی: <code>' + (g.exp >= 0 ? '+' : '') + g.exp.toFixed(2) + 'R</code>';
      t += '\nحداکثر دراودان: <code>' + (g.dd ? g.dd.toFixed(1) + '%' : '0%') + '</code>';
      const tr = g.traded.slice().sort((x, y) => y.pnl - x.pnl), best = tr[0], worst = tr[tr.length - 1];
      if (best && best.pnl > 0) t += '\nبهترین روز: ' + J.dnAt(c, best.di) + ' ' + lab(c, best.dt, true) + ' <code>' + J.money(best.pnl, 1) + '</code>';
      if (worst && worst.pnl < 0) t += '\nبدترین روز: ' + J.dnAt(c, worst.di) + ' ' + lab(c, worst.dt, true) + ' <code>' + J.money(worst.pnl, 1) + '</code>';
      const su = J.groupBy(a, g.trades, (x) => x.t.y).slice(0, 4);
      if (su.length) t += '\n\n<b>استراتژی‌ها</b>\n' + su.map((x) => esc(x.k) + ': ' + x.n + ' معامله، وین‌ریت ' + Math.round(x.wr * 100) + '%، <code>' + J.money(x.net, 1) + '</code>').join('\n');
      const sy = J.groupBy(a, g.trades, (x) => x.t.p).slice(0, 4);
      if (sy.length) t += '\n\n<b>نمادها</b>\n' + sy.map((x) => esc(x.k) + ': ' + x.n + ' معامله، <code>' + J.money(x.net, 1) + '</code>').join('\n');
      const wdm = {};
      g.traded.forEach((d) => { wdm[d.di] = (wdm[d.di] || 0) + d.pnl; });
      const wk = Object.keys(wdm).map((k) => J.dnAt(c, +k) + ' ' + J.money(wdm[k], 1));
      if (wk.length > 1) t += '\n\n<b>بر اساس روز هفته</b>\n' + wk.join('\n');
    }
    const pk = (k, lbl) => (per === k ? bs(lbl, 's:' + k, 'primary') : b(lbl, 's:' + k));
    const kb = [[pk('d', 'امروز'), pk('w', 'هفته'), pk('m', 'ماه'), pk('a', 'کل')], [b('منو', 'm')]];
    return { text: t, kb };
  }
  function reviewView(V, ymd) {
    const { c, a } = V;
    const hit = J.findDay(c, ymd);
    if (!hit) return { text: 'هفته پیدا نشد.', kb: [[b('منو', 'm')]] };
    const R = J.weekReview(c, a, hit.wi), w = c.weeks[hit.wi], g = R.g;
    const sd = J.dayToYmd(J.weekStartDay(w)), k = d8(sd);
    let t = '<b>مرور هفتهٔ ' + (hit.wi + 1) + '</b>\n';
    t += '\nسود هفته: <code>' + J.pct(R.pnlPct, 2) + ' (' + J.money(R.pnl, 1) + ')</code>\nمعامله: ' + g.count + '   TP ' + g.tp + ' | SL ' + g.sl + ' | BE ' + g.be;
    t += '\nوین‌ریت: <code>' + (g.tp + g.sl ? Math.round(g.wr * 100) + '%' : '-') + '</code>';
    t += '\nبهترین روز: ' + (R.best ? J.dnAt(c, R.best.di) + ' <code>' + J.money(R.best.pnl, 1) + '</code>' : '-');
    t += '\nبدترین روز: ' + (R.worst ? J.dnAt(c, R.worst.di) + ' <code>' + J.money(R.worst.pnl, 1) + '</code>' : '-');
    if (R.setups.length) t += '\n\nبهترین استراتژی: ' + esc(R.setups[0].k) + ' <code>' + J.money(R.setups[0].net, 1) + '</code>' + (R.setups.length > 1 && R.setups[R.setups.length - 1].net < 0 ? '\nضعیف‌ترین: ' + esc(R.setups[R.setups.length - 1].k) + ' <code>' + J.money(R.setups[R.setups.length - 1].net, 1) + '</code>' : '');
    if (R.tags.length) { const bad = R.tags.slice().sort((x, y) => x.net - y.net)[0]; if (bad.net < 0) t += '\nپرهزینه‌ترین رفتار: ' + esc(bad.k) + ' <code>' + J.money(bad.net, 1) + '</code>'; }
    const kb = [];
    if (c.rules.length) {
      t += '\n\n<b>کدوم قانون‌ها رو شکستی؟</b> (لمس کن)';
      c.rules.forEach((r, i) => { const on = R.rv.b.includes(r); kb.push([b((on ? '[x] ' : '[ ] ') + r, `rv:${k}:${i}`)]); });
    } else t += '\n\nقانونی تعریف نشده؛ از «ستاپ‌ها و قوانین» اضافه کن تا اینجا چک‌لیست بشه.';
    if (R.rv.t) t += '\n\nیادداشت مرور: ' + esc(R.rv.t.slice(0, 400));
    kb.push([b('نوشتن یادداشت مرور', `rn:${k}`)]);
    kb.push([b('هفته', `w:${k}`), b('منو', 'm')]);
    return { text: t, kb };
  }
  function menuView(V, today, isAdm, gvOn, ui, owner) {
    const { c, a, acct } = V;
    const hit = J.findDay(c, today);
    const wk = hit ? a.weeks[hit.wi] : a.weeks[a.weeks.length - 1];
    const dd = hit ? a.days.find((x) => x.wi === hit.wi && x.di === hit.di) : null;
    const todayP = dd && dd.traded ? J.pct(dd.before > 0 ? dd.pnl / dd.before * 100 : 0, 2) : '—';
    const weekP = J.pct(wk && wk.start > 0 ? wk.pnl / wk.start * 100 : 0, 2);
    const t = '<b>Surpri3eFX</b>\n' +
      'حساب   <b>' + esc(acct.name) + '</b>  ·  ' + (J.MARKETS[c.mk] || J.MARKETS.fx) + '\n' +
      'بالانس   <code>' + J.money(a.bal) + '</code>\n' +
      'امروز   <code>' + todayP + '</code>\n' +
      'هفته   <code>' + weekP + '</code>';
    const kb = [
      ...(gvOn ? [[bs(gvOn === 'trial' ? ((ui && ui.menuBtn) || 'قرعه‌کشی؛ برنده حساب پراپ شو') + ' (آزمایشی)' : ((ui && ui.menuBtn) || 'قرعه‌کشی؛ برنده حساب پراپ شو'), 'gv', 'success')]] : []),
      [{ text: 'سایت - ژورنال', web_app: { url: appUrl }, style: 'primary' }],
      [b('اخبار', 'nx'), b('نرخ ارز', 'rt'), b('تقویم', 'cal')],
      [b('یادآوری', 'rm'), b('افزودن ربات به گروه', 'ag')],
      ...(AI.status().on.private ? [[b('مایکی؛ دستیار هوش مصنوعی', 'ai')]] : []),
      [b('آموزش انگلیسی', 'en')],
      ...(owner ? [[bs('پنل مدیریت ربات', 'ad', 'danger')]] : [])
    ];
    return { text: t, kb };
  }
  function moreView(V) {
    const kb = [
      [b('مرور هفته', `r:${d8(J.nowInTz(V.tz || 'Asia/Tehran', now()))}`), b('هفتهٔ جدید', 'nw')],
      [b('بکتست', 'bt'), b('محاسبهٔ لات', 'lot')],
      [b('حساب‌ها', 'ac'), b('استراتژی‌ها', 'su')],
      [b('نوع بازار', 'mk'), b('کارت نتیجه', 'cd:w')],
      [b('خروجی CSV', 'csv'), b('تنظیمات', 'st')],
      [b('منو', 'm')]
    ];
    return { text: '<b>بیشتر</b>', kb };
  }
  function marketView(first, cur, back) {
    const t = '<b>' + (first ? 'بازارت کدومه؟' : 'نوع بازار') + '</b>\n' + (first ? 'قبل از شروع یکی رو انتخاب کن تا هفته‌ها درست ساخته بشن؛ بعداً از تنظیمات عوضش می‌کنی.' : 'با عوض کردن بازار، روزهای ثبت‌شده بر اساس تاریخ توی هفته‌های تازه می‌شینن و چیزی پاک نمی‌شه.') +
      '\n\nفارکس: هفته از دوشنبه تا جمعه\nکریپتو: کل هفته، از شنبه تا جمعه (۷ روز)';
    const kb = [[b((cur === 'fx' ? '[فارکس]' : 'فارکس') + '  دوشنبه تا جمعه', (back || 'mk:') + 'fx')], [b((cur === 'cr' ? '[کریپتو]' : 'کریپتو') + '  شنبه تا جمعه', (back || 'mk:') + 'cr')]];
    if (!first) kb.push([b('بازگشت', 'st')]);
    return { text: t, kb };
  }

  function btLenPanel(n, c) {
    const cr = c.mk === 'cr';
    return { text: n + ' هفته ' + (cr ? '(۷ روزه، شنبه تا جمعه)' : '(۵ روزه، دوشنبه تا جمعه)') + ' ساخته بشه؟', kb: [[b('ساخت هفته‌ها', 'bt:go:' + (cr ? 7 : 5))], [b('انصراف', 'x')]] };
  }
  /* ---------- ارسال/ویرایش: همیشه یک پنل ثابت ---------- */
  // کادر نقل‌قول (blockquote) توی بعضی کلاینت‌ها با متن راست‌به‌چپ قاطی می‌شد و متن بیرون کادر می‌زد؛ پس همه‌جا حذف می‌شه
  function glassify(panel) {
    const t = String(panel.text == null ? '' : panel.text);
    return t.replace(/<\/?blockquote>/g, '').replace(/\n{3,}/g, '\n\n');
  }
  async function remember(ctx, id) {
    if (!id) return;
    const old = ctx.panel;
    ctx.msgId = id;
    if (old && old !== id) { try { await tg.del(ctx.chat, old); } catch (e) { /* ignore */ } }
    if (old !== id) { ctx.panel = id; if (store.setPanel) { try { await store.setPanel(ctx.tgId, id); } catch (e) { /* ignore */ } } }
  }
  // ---------- دکمهٔ «برگشت»: مسیر صفحه‌هایی که کاربر دیده رو نگه می‌داریم تا از هر بخشی به صفحهٔ قبلی برگرده ----------
  const navStack = new Map(); // tgId -> [route data, ...]  (آخرین = صفحهٔ فعلی)
  // مسیرهایی که کار انجام می‌دن (جواب کوییز، تغییر تنظیم، درس تازه...) صفحهٔ جدا حساب نمی‌شن
  const NAV_SKIP = /^(m|x|bk|noop|t:noop|nop)$|^en:(d|o)(:|$)|^rc:(t|a|n|th|z|go|f)(:|$)|^rt:(r|rf|rc)$|^ai:n$/;
  // مسیرهای تغییر‌دهنده (روشن/خاموش، + و −، حذف...) به «صفحه‌ای که نتیجه‌شون رو نشون می‌ده» تبدیل می‌شن؛
  // وگرنه دکمهٔ برگشت همون تغییر رو دوباره اجرا می‌کرد (مثلاً گزینه‌های خاموش گروه رو روشن می‌کرد)
  const NAV_MAP = [
    [/^nx:al:[tl]$/, 'nx:al'], [/^ai:s:(as|at)$/, 'ai:s'], [/^ad:grt:([^:]+):/, 'ad:gr:$1'], [/^ad:gr[sx]:/, null], [/^ad:rt:(cs|ts|tp|chg|img|nimg|ttl|test)$/, 'ad:rt'], [/^ad:rtc:(?!add$)/, 'ad:rtc'], [/^ad:rt([fg]):/, 'ad:rt$1'],
    [/^ad:lm:/, 'ad:lim'], [/^ad:dm:(tg|tf):([^:]+):/, 'ad:dm:i:$2'], [/^ad:dm:fx:([^:]+)$/, 'ad:dm:i:$1'], [/^ad:dm:(x|ku|kt):/, 'ad:dm:k'], [/^ad:dm:dy:/, 'ad:dm:l'], [/^ad:dm:(ka|b)(:|$)/, null], [/^ad:dm:t:/, null], [/^ad:ai[tnp]:/, 'ad:ai'], [/^ad:aip$/, 'ad:ai'], [/^ad:sk:/, 'ad:sks'], [/^ad:kp:d:/, 'ad:kp'], [/^ad:ts:(\d+):/, 'ad:t:$1'], [/^ad:db:/, 'ad:db'],
    [/^ad:gv:(op|wm|csv|w)(:|$)/, 'ad:gv'], [/^ad:fj:t$/, 'ad:fj'], [/^ad:ads:(t|x|e|on|sl|rot|ol)(:|$)/, 'ad:ads'], [/^ad:ads:(n|st|sb|ct)$/, null], [/^ad:en:o$/, 'ad:en'], [/^ad:(nr|aitest)$/, null], [/^ad:wd:(r|bc)(:|$)/, null], [/^ad:bcs/, null]
  ];
  function navNorm(d) {
    for (const [re, to] of NAV_MAP) { const m = re.exec(d); if (m) return to === null ? null : to.replace(/\$(\d)/g, (_, i) => m[+i] || ''); }
    return d;
  }
  // صفحه‌هایی که «همون صفحه» حساب می‌شن (عوض کردن تب امروز/فردا/هفته، ماه تقویم...): جایگزین می‌شن و تاریخچه رو بلند نمی‌کنن
  const NAV_FAMILY = (d) => (/^nx:i:/.test(d) ? 'nx:i' : /^cal:[sg]:/.test(d) ? 'cal:sg' : /^rt:k:/.test(d) ? 'rt:k' : /^ad:u:/.test(d) ? 'ad:u' : /^ad:gv:l:/.test(d) ? 'ad:gv:l' : null);
  function navPush(ctx) {
    const id = String(ctx.tgId); let d = ctx.navData;
    if (!d) return;
    d = navNorm(d); if (d === null) return;
    let st = navStack.get(id) || [];
    if (d === 'm' || d === 'x') { st = []; }
    else if (!NAV_SKIP.test(d)) {
      const at = st.lastIndexOf(d);
      if (at >= 0) st = st.slice(0, at + 1); // صفحه‌ای که قبلاً دیده شده: همون‌جا برمی‌گردیم و جلوتری‌ها حذف می‌شن (برگشت نباید به «صفحهٔ جلو» ببره)
      else {
        const fam = NAV_FAMILY(d);
        if (fam && st.length && NAV_FAMILY(st[st.length - 1]) === fam) st[st.length - 1] = d; else st.push(d);
        if (st.length > 14) st.shift();
      }
    }
    navStack.set(id, st);
    return st;
  }
  const hasBack = (kb) => kb.some((r) => Array.isArray(r) && r.some((x) => x && (x.callback_data === 'bk' || /^[◀‹←⬅️\s]*(بازگشت|برگشت)/.test(String(x.text || '')))));
  function withBack(ctx, kb) {
    if (!Array.isArray(kb) || !kb.length || ctx.noBack) return kb;
    const st = navStack.get(String(ctx.tgId)) || [];
    if (st.length < 2 || hasBack(kb)) return kb;
    const out = kb.map((r) => (Array.isArray(r) ? r.slice() : r)), last = out[out.length - 1], btn = b('برگشت', 'bk');
    // فقط کنار ردیف «منو» می‌شینه؛ زیر گزینه‌های کوییز و بقیه همیشه ردیف جدا می‌گیره تا شبیه یک گزینه نباشه
    // «منو» و «برگشت» با هم تناقض داشتن: توی صفحه‌های عمیق‌تر فقط یک دکمهٔ برگشت می‌مونه (جای دکمهٔ منو)
    const mi = Array.isArray(last) ? last.findIndex((x) => x && x.callback_data === 'm') : -1;
    if (mi >= 0) last[mi] = btn; else out.push([btn]);
    return out;
  }
  async function show(ctx, panel) {
    const text = glassify(panel);
    navPush(ctx);
    const kb = { inline_keyboard: paintKb(withBack(ctx, panel.kb)) };
    ctx.lastKb = kb;
    const target = ctx.msgId || ctx.panel || null;
    if (panel.photo) {
      if (target) { try { await tg.del(ctx.chat, target); } catch (e) { /* ignore */ } if (target === ctx.panel) ctx.panel = null; }
      const m = await tg.sendPhoto(ctx.chat, panel.photo, text, kb);
      ctx.msgId = null;
      await remember(ctx, m && m.message_id);
      return m && m.message_id;
    }
    let id = null;
    if (target && !ctx.fresh) {
      try { await tg.edit(ctx.chat, target, text, kb); id = target; }
      catch (e) {
        if (/not modified/i.test(String(e.message))) id = target;
        else { try { await tg.del(ctx.chat, target); } catch (e2) { /* ignore */ } }
      }
    } else if (target) { try { await tg.del(ctx.chat, target); } catch (e) { /* ignore */ } }
    if (!id) { const m = await tg.send(ctx.chat, text, kb); id = m && m.message_id; ctx.msgId = null; if (target && target === ctx.panel) ctx.panel = null; }
    await remember(ctx, id);
    return id;
  }
  const note = (text) => ({ text, kb: [[b('منو', 'm')]] });
  // پیام کوتاه و گذرا (خطای ورودی) که خودش پاک می‌شه تا چت شلوغ نشه
  async function flash(ctx, text) {
    try {
      const r = await tg.send(ctx.chat, text);
      const t = setTimeout(() => { Promise.resolve(tg.del(ctx.chat, r && r.message_id)).catch(() => {}); }, 6000);
      if (t.unref) t.unref();
    } catch (e) { /* ignore */ }
  }
  // say: اگه دکمه داشته باشه پنل می‌شه؛ وگرنه پیام گذرا
  const say = (ctx, text, kbObj) => (kbObj && kbObj.inline_keyboard ? show(ctx, { text, kb: kbObj.inline_keyboard }) : flash(ctx, text));

  /* ---------- گفتگو (ورودی متنی) ---------- */
  const setState = (ctx, st) => store.setState(ctx.tgId, st);
  async function askText(ctx, st, prompt, kb) {
    await setState(ctx, Object.assign({}, st, { chat: ctx.chat }));
    await show(ctx, { text: prompt, kb: kb || [[b('انصراف', 'x')]] });
  }

  /* ---------- ویزارد ثبت معامله ---------- */
  function wizView(V, st) {
    const { c } = V;
    const ymd = fromD8(st.date), defRR = c.risk > 0 ? Math.round(c.tpPct / c.risk * 100) / 100 : '';
    let t = '<b>ثبت معامله</b>  ' + J.DN[J.weekdayOf(J.ymdToDay(ymd.y, ymd.m, ymd.d))] + ' ' + lab(c, ymd, true) + '\n\n';
    t += 'نتیجه: <b>' + (st.r || '-') + '</b>\nنماد: <b>' + esc(st.p || '-') + '</b>\n';
    if (st.r === 'TP') t += 'RR: <b>' + (st.rr !== '' && st.rr != null ? st.rr : (defRR ? 'پیش‌فرض (' + defRR + ')' : '-')) + '</b>\n';
    t += 'استراتژی: <b>' + esc(st.y || '-') + '</b>\n';
    if (st.g) t += 'برچسب رفتاری: <b>' + esc(st.g) + '</b>\n';
    if (st.f !== '' && st.f != null) t += 'کارمزد: <b>' + st.f + '</b>\n';
    if (st.z !== '' && st.z != null) t += 'لات: <b>' + st.z + '</b>\n';
    t += 'ساعت: <b>' + (st.h || '-') + '</b>' + (st.s ? '  سشن: <b>' + J.SES[st.s] + '</b>' : '') + '\n';
    if (st.i) t += 'عکس چارت: <b>پیوست شد</b>\n';
    if (st.bal !== '' && st.bal != null) t += 'بالانس پایان روز: <b>' + J.money(+st.bal) + '</b>\n';
    const kb = [];
    if (!st.r) { kb.push([b('TP', 't:r:TP'), b('SL', 't:r:SL'), b('BE', 't:r:BE')]); }
    else {
      kb.push([b(st.r === 'TP' ? '[TP]' : 'TP', 't:r:TP'), b(st.r === 'SL' ? '[SL]' : 'SL', 't:r:SL'), b(st.r === 'BE' ? '[BE]' : 'BE', 't:r:BE')]);
      const pairs = (st.pairs && st.pairs.length ? st.pairs : PAIRS).slice(0, 8);
      for (let i = 0; i < pairs.length; i += 4) kb.push(pairs.slice(i, i + 4).map((p) => b(st.p === p ? '[' + p + ']' : p, 't:p:' + p)));
      kb.push([b('نماد دیگر', 't:ask:p')]);
      if (st.r === 'TP') kb.push([b('RR 1', 't:rr:1'), b('1.5', 't:rr:1.5'), b('2', 't:rr:2'), b('3', 't:rr:3'), b('RR دیگر', 't:ask:rr')]);
      const su = (c.setups || []).slice(0, 8);
      if (su.length) for (let i = 0; i < su.length; i += 3) kb.push(su.slice(i, i + 3).map((s, k) => b(st.y === s ? '[' + s + ']' : s, 't:y:' + (i + k))));
      kb.push([b('استراتژی جدید', 't:ask:y'), b('برچسب رفتاری', 't:ask:g')]);
      kb.push([b('کارمزد', 't:ask:f'), b('لات', 't:ask:z'), b('ساعت', 't:ask:h')]);
      kb.push([b('عکس چارت: عکس رو همین‌جا بفرست', 't:noop')]);
    }
    kb.push([b(st.bal !== '' && st.bal != null ? '[بالانس روز]' : 'ثبت بالانس روز', 't:ask:bal')]);
    kb.push([b('ذخیره معامله', 't:save'), b('انصراف', 'x')]);
    return { text: t, kb };
  }
  async function startWizard(ctx, V, dateStr, init) {
    const c = V.c, tz = ctx.prefs.tz, n = J.nowInTz(tz, now());
    const cnt = {};
    c.weeks.forEach((w) => w.d.forEach((d) => d.t.forEach((t) => { if (t.p) cnt[t.p] = (cnt[t.p] || 0) + 1; })));
    const pairs = Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x]);
    PAIRS.forEach((p) => { if (!pairs.includes(p)) pairs.push(p); });
    const utcH = now().getUTCHours();
    const st = Object.assign({ k: 'trade', date: dateStr, r: '', p: '', rr: '', y: '', g: '', f: '', z: '', i: '', bal: '', h: J.hm(n), s: utcH < 7 ? 'a' : utcH < 12 ? 'l' : utcH < 21 ? 'n' : '', pairs: pairs.slice(0, 8), chat: ctx.chat }, init || {});
    const mid = await show(ctx, wizView(V, st));
    st.msg = mid;
    await setState(ctx, st);
  }
  async function saveWizard(ctx, st) {
    const ymd = fromD8(st.date);
    let res = null;
    const out = await mutate(ctx.uid, ctx.prefs.tz, (c) => {
      const hit = J.ensureDay(c, ymd);
      if (!hit) return { abort: true, why: 'noweek' };
      const tr = { r: st.r || 'TP', p: st.p, s: st.s, rr: st.r === 'TP' ? st.rr : '', f: st.f, h: st.h, g: st.g, y: st.y, i: st.i, z: st.z };
      if (st.y && !c.setups.includes(st.y) && c.setups.length < 16) c.setups.push(st.y);
      J.addTrade(c, hit.wi, hit.di, tr);
      if (st.bal !== '' && st.bal != null && +st.bal > 0) { const dr = c.weeks[hit.wi].d[hit.di]; dr.m = 'b'; dr.v = +st.bal; J.touchDay(c, hit.wi, hit.di); }
      res = hit;
      return { ok: true };
    });
    if (out && out.abort) return false;
    await store.clearState(ctx.tgId);
    return true;
  }
  // ثبت سریع با متن:  tp xauusd rr2 orb @10:30
  function parseQuick(text, c, tz) {
    const toks = String(text).trim().split(/\s+/);
    const r = toks[0].toUpperCase();
    if (!['TP', 'SL', 'BE'].includes(r)) return null;
    const o = { r, p: '', rr: '', y: '', h: '', g: '', f: '', z: '', date: null };
    const sets = c.setups || [];
    for (const raw of toks.slice(1)) {
      const t = raw.trim(); if (!t) continue;
      let m;
      if ((m = /^@(\d{1,2}):(\d{2})$/.exec(t))) { o.h = m[1].padStart(2, '0') + ':' + m[2]; continue; }
      if ((m = /^(?:rr|r)?(\d+(?:[.,]\d+)?)r?$/i.exec(t)) && /^(rr|r)/i.test(t) || /^\d+(?:[.,]\d+)?r$/i.test(t)) { const v = num(t.replace(/[^\d.,٫]/g, '')); if (v > 0) { o.rr = Math.min(100, v); continue; } }
      if ((m = /^(?:lot|l)=?(\d+(?:[.,]\d+)?)$/i.exec(t))) { o.z = num(m[1]); continue; }
      if ((m = /^(?:fee|f)=?(\d+(?:[.,]\d+)?)$/i.exec(t))) { o.f = num(m[1]); continue; }
      if (t[0] === '#') { o.g = t.slice(1, 21); continue; }
      const s = sets.find((x) => x.toLowerCase() === t.toLowerCase());
      if (s) { o.y = s; continue; }
      if (/^[A-Za-z0-9._]{3,12}$/.test(t) && !o.p && !/^\d+(\.\d+)?$/.test(t)) { o.p = t.toUpperCase(); continue; }
      if (/^\d+(?:[.,]\d+)?$/.test(t) && o.rr === '' && r === 'TP') { const v = num(t); if (v > 0 && v <= 100) { o.rr = v; continue; } }
      const dd = J.parseDateInput(t, J.nowInTz(tz, now())); if (dd) { o.date = dd; continue; }
      if (!o.y && sets.length === 0) o.y = t.slice(0, 24);
    }
    return o;
  }

  /* ---------- قفل لات ---------- */
  function lotView(V, st) {
    const { c, a } = V;
    const P = J.LOT_PRESETS;
    let t = '<b>محاسبه لات</b>\nبالانس: <code>' + J.money(st.bal != null ? st.bal : a.bal) + '</code>   ریسک: <code>' + (st.risk != null ? st.risk : c.risk) + '%</code>\n';
    const kb = [];
    if (!st.pre) {
      t += '\nنوع نماد رو انتخاب کن:';
      Object.keys(P).forEach((k) => kb.push([b(P[k].name, 'l:p:' + k)]));
    } else {
      const p = P[st.pre];
      t += 'نماد: <b>' + p.name + '</b>\n';
      if (st.pre === 'jpy') t += 'قیمت فعلی جفت‌ارز: <b>' + (st.rate || '-') + '</b>\n';
      t += 'فاصلهٔ حد ضرر (' + p.unit + '): <b>' + (st.sl || '-') + '</b>\n';
      const perUnit = st.pre === 'jpy' ? (st.rate > 0 ? 1000 / st.rate : null) : p.perUnit;
      const r = J.lotSize({ balance: st.bal != null ? st.bal : a.bal, riskPct: st.risk != null ? st.risk : c.risk, sl: st.sl, perUnit });
      if (r) {
        const rr = c.risk > 0 ? c.tpPct / c.risk : 2;
        t += '\nمبلغ ریسک: <code>' + J.money(r.riskUsd) + '</code>\n<b>لات پیشنهادی: ' + r.lot.toFixed(2) + '</b>\nریسک واقعی با این لات: <code>' + J.money(r.realRisk) + '</code>\nسود هدف با RR ' + rr.toFixed(1) + ': <code>' + J.money(r.realRisk * rr) + '</code>';
      } else t += '\nفاصلهٔ حد ضرر رو بفرست تا لات محاسبه بشه.';
      if (st.pre === 'jpy') kb.push([b('تغییر قیمت', 'l:ask:rate')]);
      kb.push([b('فاصلهٔ حد ضرر', 'l:ask:sl'), b('ریسک %', 'l:ask:risk'), b('بالانس', 'l:ask:bal')]);
      kb.push([b('نوع نماد دیگر', 'l:reset')]);
    }
    kb.push([b('منو', 'm')]);
    return { text: t, kb };
  }

  /* ---------- حساب‌ها ---------- */
  function acctView(V) {
    const { doc, aid } = V;
    let t = '<b>حساب‌های ژورنال</b>\n\n';
    const kb = [];
    doc.list.forEach((x) => {
      const j = J.normalizeJournal(doc.j[x.id]), w = J.compute(j), pc = w.bal0 > 0 ? w.net / w.bal0 * 100 : 0;
      t += (x.id === aid ? '> ' : '') + '<b>' + esc(x.name) + '</b> (' + (KINDS[x.kind] || '') + ')  ' + J.money(w.bal) + '  ' + J.pct(pc, 1) + '\n';
      if (x.id !== aid) kb.push([b('رفتن به ' + x.name, 'a:go:' + x.id)]);
    });
    kb.push([b('حساب جدید', 'a:new'), b('منو', 'm')]);
    return { text: t, kb };
  }

  /* ---------- ستاپ‌ها و قوانین ---------- */
  function setupView(V) {
    const { c } = V;
    let t = '<b>استراتژی‌ها (ستاپ‌ها)</b>\n' + (c.setups.length ? c.setups.map((s, i) => (i + 1) + '. ' + esc(s)).join('\n') : 'هنوز چیزی نداری.') + '\n\n<b>قوانین معاملاتی</b>\n' + (c.rules.length ? c.rules.map((s, i) => (i + 1) + '. ' + esc(s)).join('\n') : 'هنوز چیزی نداری.');
    const kb = [[b('افزودن استراتژی', 'su:add:s'), b('افزودن قانون', 'su:add:r')]];
    c.setups.forEach((s, i) => kb.push([b('حذف: ' + s, 'su:del:s:' + i)]));
    c.rules.forEach((s, i) => kb.push([b('حذف: ' + s, 'su:del:r:' + i)]));
    kb.push([b('منو', 'm')]);
    return { text: t, kb };
  }
  const SEARCH_FA = { auto: 'خودکار', always: 'همیشه', off: 'خاموش' }, THINK_FA = { auto: 'خودکار', low: 'سریع', medium: 'متوسط', high: 'عمیق' };
  function settingsView(V, prefs) {
    const { c } = V;
    let t = '<b>تنظیمات</b>\nبازار: <b>' + (J.MARKETS[c.mk] || J.MARKETS.fx) + '</b>\nتقویم: <b>' + (c.cal === 'j' ? 'شمسی' : 'میلادی') + '</b>\nمنطقهٔ زمانی ربات: <b>' + esc((Object.values(TZS).find((x) => x[0] === prefs.tz) || [prefs.tz, prefs.tz])[1]) + '</b>\nریسک هر معامله: <b>' + c.risk + '%</b>   TP: <b>' + c.tpPct + '%</b>\nبالانس اولیه: <b>' + J.money(c.balance) + '</b>   ·   بالانس فعلی: <b>' + J.money(V.a.bal) + '</b>\nهفته‌های جدید: <b>' + (c.wk7 ? '۷ روزه' : '۵ روزه') + '</b>';
    const kb = [
      [b('تقویم: ' + (c.cal === 'j' ? 'میلادی شود' : 'شمسی شود'), 'st:cal')],
      [b('نوع بازار: ' + (J.MARKETS[c.mk] || J.MARKETS.fx) + '  (تغییر)', 'mk')],
      Object.keys(TZS).map((k) => b(TZS[k][1], 'st:tz:' + k)),
      [b('ریسک %', 'st:ask:risk'), b('TP %', 'st:ask:tpPct'), b('بالانس اولیه', 'st:ask:balance')],
      [b('بالانس فعلی حسابم', 'st:ask:cur')],
      [b('حساب‌ها، استراتژی‌ها و ابزارها', 'mo')],
      [b('منو', 'm')]
    ];
    return { text: t, kb };
  }


  /* ---------- اخبار و سشن (دکمهٔ «همه») ---------- */
  const NX_MODES = [['d0', 'امروز'], ['d1', 'فردا'], ['w', 'این هفته'], ['nw', 'هفتهٔ بعد']];
  const human = (min) => (min < 60 ? min + ' دقیقه' : min < 1440 ? Math.floor(min / 60) + ' ساعت و ' + (min % 60) + ' دقیقه' : Math.floor(min / 1440) + ' روز');
  async function newsEvents() {
    if (!news) return [];
    try { if (news.ensure) await news.ensure(); } catch (e) { /* ignore */ }
    return news.events ? news.events() : [];
  }
  const NEXT_F = { H: 'M', M: 'L', L: 'H' };
  const nxFilterBtn = (f, pre) => b('فیلتر: ' + IMPACT_LABEL[f], pre + NEXT_F[f]);
  const MARK = { High: '●', Medium: '◐', Low: '○', Holiday: '◇' };
  // نسخهٔ متنی (فقط وقتی ساخت عکس ممکن نباشه): کوتاه، مرتب و بدون شلوغی
  function newsText(ev, tz, mode, f, nowMs) {
    const sel = pickNews(ev, { tz, mode, impact: f, nowMs });
    const head = '<b>' + MODE_TITLE[mode] + '</b>  ·  ' + dateEn(partsIn(nowMs, tz)).split(' ').slice(0, 3).join(' ');
    if (!sel.rows.length) return head + '\nخبری با این فیلتر پیدا نشد.';
    const RK = { High: 3, Medium: 2, Holiday: 2, Low: 1 };
    let rows = sel.rows;
    const render = (rs) => {
      let cur = -1, out = '', open = false;
      for (const r of rs) {
        if (r.dn !== cur) {
          if (open) out += '</blockquote>';
          cur = r.dn; open = true;
          out += (mode === 'w' || mode === 'nw' ? '\n<b>' + J.DN[(r.p.wd + 6) % 7] + '  ' + dateEn(r.p).split(' ').slice(1, 3).join(' ') + '</b>' : '') + '\n<blockquote>';
        } else out += '\n';
        const hi = r.ev.i === 'High';
        out += '<b>' + J.hm(r.p) + '</b>  ' + esc(r.ev.c) + '  ' + (MARK[r.ev.i] || '○') + '  ' + (hi ? '<b>' + esc(r.ev.t) + '</b>' : esc(r.ev.t));
        if (r.ev.f || r.ev.p) out += '\n      ' + (r.ev.f ? 'پیش‌بینی ' + esc(r.ev.f) : '') + (r.ev.f && r.ev.p ? '  ·  ' : '') + (r.ev.p ? 'قبلی ' + esc(r.ev.p) : '');
      }
      return out + (open ? '</blockquote>' : '');
    };
    let body = render(rows);
    while (body.length > 3300 && rows.length > 3) {      // طولانی نشه: کم‌اهمیت‌ترین‌ها حذف می‌شن
      let k = 0; for (let i = 1; i < rows.length; i++) if ((RK[rows[i].ev.i] || 0) <= (RK[rows[k].ev.i] || 0)) k = i;
      rows = rows.slice(0, k).concat(rows.slice(k + 1)); body = render(rows);
    }
    let t = head + body;
    const hi = rows.find((r) => r.ev.i === 'High' && r.ev.d >= nowMs - 36e5);
    if (hi) {
      const o = outlookFor(hi.ev);
      t += '\n\n<b>برداشت</b>  ' + esc(hi.ev.c) + '  ' + J.hm(hi.p) + '  ·  ' + esc(o.label) + '\n<blockquote>' + o.pairs.map((pr) => esc(pr[0]) + '\n<b>' + esc(pr[1]) + '</b>').join('\n') + '</blockquote>\nفقط یک سناریوی احتمالی است، توصیه نیست.';
    }
    const cut = sel.rows.length - rows.length;
    if (cut > 0) t += '\n+' + cut + ' خبر کم‌اهمیت‌تر نمایش داده نشد';
    return t;
  }
  function nxImgKb(mode, f) {
    const mk = (k, lbl) => (k === mode ? bs(lbl, 'nx:i:' + k + ':' + f, 'success') : b(lbl, 'nx:i:' + k + ':' + f));
    // ردیف اول: بازه (انتخاب‌شده سبز)؛ ردیف دوم: فیلتر و سشن‌ها؛ منو و برگشت خودکار
    return [
      [mk('d0', 'امروز'), mk('d1', 'فردا'), mk('w', 'هفته'), mk('nw', 'بعدی')],
      [nxFilterBtn(f, 'nx:i:' + mode + ':'), b('سشن‌ها', 'nx:s')],
      [b('هشدار خبر قرمز', 'nx:al')],
      [b('منو', 'm')]
    ];
  }
  function ratesText(d, tz, sections) {
    const r = composeRates(d, sections || ['fiat', 'gold', 'crypto'], tz, 3900);
    return r.caption + (r.extra ? '\n\n' + r.extra : '');
  }
  function sessionsText(tz, nowMs) {
    const nowP = partsIn(nowMs, tz);
    const win = sessionWindows(nowMs);
    let t = '<b>سشن‌های بازار</b>  ·  ' + J.hm(nowP) + '\n<blockquote>' + win.map((w) => (w.isOpen ? '<b>' + w.fa + '</b>  باز' : w.fa + '  بسته') + '   ' + J.hm(partsIn(w.open * 6e4, tz)) + ' تا ' + J.hm(partsIn(w.close * 6e4, tz))).join('\n') + '</blockquote>';
    const L = win[2], N = win[3], s1 = Math.max(L.open, N.open), e1 = Math.min(L.close, N.close);
    if (e1 > s1) t += '\nهمپوشانی لندن و نیویورک: <b>' + J.hm(partsIn(s1 * 6e4, tz)) + ' تا ' + J.hm(partsIn(e1 * 6e4, tz)) + '</b>';
    return t;
  }

  /* ---------- بخش ادمین ---------- */
  const ago = (sec) => { if (!sec) return '-'; const m = Math.max(0, Math.round((now().getTime() / 1000 - sec) / 60)); return m < 1 ? 'همین الان' : m < 60 ? m + ' دقیقه پیش' : m < 1440 ? Math.floor(m / 60) + ' ساعت پیش' : Math.floor(m / 1440) + ' روز پیش'; };
  const isOwner = (ctx) => !!(ctx && store.isOwner && store.isOwner(ctx.tgId));
  // دکمهٔ پنل کامل (ساخت و ویرایش) که فقط داخل بخش دایرکت لوموس و فقط برای صاحب پروژه هست
  function dmBtn(ctx) {
    try {
      if (!isOwner(ctx)) return null;
      const t = DM.sign();
      if (!t || !/^https:\/\//.test(String(appUrl || ''))) return null;
      return { text: 'پنل کامل (ساخت و ویرایش)', web_app: { url: String(appUrl).replace(/\/+$/, '') + '/dm?t=' + t } };
    } catch (e) { return null; }
  }
  const DMB = createDmBot({ store, tg, show, note, b, bs, esc, setState, dmBtn, isOwner });
  async function adminHome(ctx) {
    if (!admin) return note('بخش ادمین روی این سرور فعال نیست.');
    const st = await admin.stats(), ns = admin.newsStatus ? admin.newsStatus() : null;
    let t = '<b>بخش ادمین</b>' + (st._stale ? '\nدیتابیس الان در دسترس نیست؛ آخرین آمارِ ثبت‌شده (' + ago(Math.floor(st._stale / 1000)) + ') رو می‌بینی. اخبار و نرخ‌ها و ربات کار می‌کنن.' : '') + '\nکاربران: <b>' + st.users + '</b>   فعال ۲۴ ساعت: <b>' + st.active24h + '</b>   فعال ۷ روز: <b>' + st.active7d + '</b>\nعضو جدید ۲۴ ساعت: <b>' + st.new24h + '</b>   ۷ روز: <b>' + st.new7d + '</b>\nکاربران ربات: <b>' + st.tgUsers + '</b>   ژورنال ابری: <b>' + st.journals + '</b>   بکاپ: <b>' + st.withBackup + '</b>\nتیکت باز: <b>' + st.openTickets + '</b>';
    if (ns) t += '\n\nاخبار: <b>' + ns.count + '</b> خبر، منبع ' + esc(ns.source) + (ns.ageMin != null ? '، ' + ns.ageMin + ' دقیقه پیش بروز شده' : '') + (ns.lastError ? '\nآخرین خطا: ' + esc(ns.lastError) : '') + (ns.nextCount != null ? '\nهفتهٔ بعد: <b>' + ns.nextCount + '</b> خبر' + (ns.nextCount ? '' : ' (فورکس‌فکتوری هنوز منتشرش نکرده' + (ns.nextError ? ': ' + esc(ns.nextError) : '') + ')') : '');
    t += '\n\nآنلاین واقعی روی سایت: <b>' + onlineNow() + '</b>   ·   بیشترینِ امروز ' + Math.max(onlinePeak().n, onlineNow());
    let gvn = null;
    try { const g = await GV.stats(); gvn = g.total; t += '\n\n<b>قرعه‌کشی</b>   ' + g.total + ' ثبت‌نام   ·   امروز ' + g.today + '   ·   ۲۴ ساعت ' + g.h24; } catch (e) { /* دیتابیس سوم در دسترس نیست */ }
    const kb = [
      [bs('قرعه‌کشی' + (gvn != null ? ' (' + gvn + ')' : ''), 'ad:gv', 'danger'), b('انگلیسی؛ مقایسهٔ کاربران', 'ad:en')],
      [b('فعال‌های ۲۴ ساعت', 'ad:u:a24:0'), b('همهٔ کاربران', 'ad:u:all:0')],
      [b('تیکت‌ها (' + st.openTickets + ')', 'ad:t')],
      [b('پیام همگانی', 'ad:bc'), b('اخبار: بروزرسانی', 'ad:nr')],
      [b('ایمپورت فید اخبار', 'ad:ni'), b('بازخوانی', 'ad')],
      [b('هوش مصنوعی', 'ad:ai'), b('گروه‌ها', 'ad:gr'), b('نرخ‌ها', 'ad:rt')],
      [b('تبلیغات سایت', 'ad:ads'), b('کلمه‌های فعال‌ساز', 'ad:wd')],
      [b('محدودیت‌ها و آمار', 'ad:lim'), b('عضویت اجباری', 'ad:fj')],
      [b('دیتابیس', 'ad:db'), b('تست ساخت عکس', 'ad:img')],
      ...(isOwner(ctx) ? [[bs('دایرکت اینستاگرام', 'ad:dm', 'success')]] : []),
      [b('خروج از حالت ادمین', 'ad:out'), b('منو', 'm')]
    ];
    return { text: t, kb };
  }
  async function adminUsers(mode, page) {
    const r = await admin.users(mode, page);
    let t = '<b>' + (mode === 'a24' ? 'فعال در ۲۴ ساعت اخیر' : 'همهٔ کاربران (تازه‌ترین‌ها)') + '</b>   صفحهٔ ' + (page + 1) + '\n';
    t += r.users.length ? r.users.map((u) => esc(u.email) + '\nآخرین فعالیت: ' + ago(u.seen) + '   عضویت: ' + ago(u.created)).join('\n\n') : 'کاربری پیدا نشد.';
    const nav = [];
    if (page > 0) nav.push(b('قبلی', 'ad:u:' + mode + ':' + (page - 1)));
    if (r.more) nav.push(b('بعدی', 'ad:u:' + mode + ':' + (page + 1)));
    return { text: t, kb: [...(nav.length ? [nav] : []), [b('بخش ادمین', 'ad'), b('منو', 'm')]] };
  }
  async function adminTickets(all) {
    const rows = await admin.tickets(all);
    let t = '<b>تیکت‌ها</b>  (' + (all ? 'همه' : 'باز') + ')\n' + (rows.length ? rows.map((x) => '#' + x.id + '  ' + esc(String(x.subject).slice(0, 40)) + '  [' + x.status + ']\n' + esc(x.email)).join('\n\n') : 'تیکتی نیست.');
    const kb = rows.map((x) => [b('#' + x.id + '  ' + String(x.subject).slice(0, 28), 'ad:t:' + x.id)]);
    kb.push([b(all ? 'فقط باز' : 'همه', all ? 'ad:t' : 'ad:t:all'), b('بخش ادمین', 'ad')]);
    return { text: t, kb };
  }
  async function adminTicket(id) {
    const r = await admin.ticket(id);
    if (!r) return note('تیکت پیدا نشد.');
    let t = '<b>تیکت #' + id + '</b>  ' + esc(r.ticket.subject) + '\n' + esc(r.ticket.email) + '   وضعیت: <b>' + r.ticket.status + '</b>\n\n' + r.messages.map((m) => (m.admin ? 'ما: ' : 'کاربر: ') + esc(String(m.body).slice(0, 500))).join('\n\n');
    return { text: t, kb: [[b('پاسخ', 'ad:tr:' + id)], [b('بستن تیکت', 'ad:ts:' + id + ':closed'), b('باز کردن', 'ad:ts:' + id + ':open')], [b('تیکت‌ها', 'ad:t'), b('بخش ادمین', 'ad')]] };
  }
  /* ---------- دستیار هوش مصنوعی (پیوی) ---------- */
  const AI_ERR = { off: 'کلید هوش مصنوعی هنوز تنظیم نشده.', disabled: 'دستیار هوش مصنوعی الان توسط مدیر غیرفعال شده.', daily: 'سقف سؤال‌های امروزت پر شده؛ فردا دوباره بپرس.', cooldown: 'یک لحظه صبر کن و دوباره بپرس.', ai_busy: 'سرویس الان شلوغه؛ چند لحظه بعد دوباره بپرس.', ai_timeout: 'جواب دیر رسید؛ دوباره امتحان کن.', ai_failed: 'نتونستم جواب بگیرم؛ چند لحظه بعد دوباره امتحان کن.', ai_empty: 'جوابی نیومد؛ سؤال رو یه‌جور دیگه بنویس.', bad_request: 'سؤالت خالی بود.', ai_key: 'کلید هوش مصنوعی مشکل داره؛ به مدیر خبر بده.', ai_model: 'مدل هوش مصنوعی پیدا نشد؛ به مدیر خبر بده.', ai_region: 'این سرویس از منطقهٔ سرور در دسترس نیست؛ به مدیر خبر بده.' };
  const aiKb = [[b('تنظیمات من', 'ai:s')], [b('منو', 'm')]];
  async function alertView(ctx) {
    const na = await NA.get(ctx.tgId);
    return { text: '<b>هشدار خبر قرمز</b>\n' + (na.on ? 'روشنه؛ ' + na.lead + ' دقیقه قبل از هر خبر مهم (اثر قرمز) برات پیام می‌فرستم.' : 'خاموشه.') + '\n\nفقط وقتی خبر قرمز نزدیک باشه پیام می‌گیری.',
      kb: [[(na.on ? bs : b)('هشدار: ' + (na.on ? 'روشن' : 'خاموش'), 'nx:al:t', 'success')].concat(na.on ? [b('زمان: ' + na.lead + ' دقیقه قبل', 'nx:al:l')] : []), [b('منو', 'm')]] };
  }
  async function mikeySettings(ctx) {
    const pr = (AI.pref && await AI.pref(String(ctx.tgId))) || {};
    return { text: '<b>تنظیمات مایکی برای تو</b>\n\nجستجوی وب: <b>' + (SEARCH_FA[pr.search] || 'پیش‌فرض ربات') + '</b>\nعمق تفکر: <b>' + (THINK_FA[pr.think] || 'پیش‌فرض ربات') + '</b>\n\nجستجو یعنی مایکی برای خبر و قیمت از وب می‌خونه. تفکر عمیق‌تر یعنی جواب دقیق‌تر ولی کندتر.',
      kb: [[b('جستجوی وب: ' + (SEARCH_FA[pr.search] || 'پیش‌فرض'), 'ai:s:as'), b('عمق تفکر: ' + (THINK_FA[pr.think] || 'پیش‌فرض'), 'ai:s:at')], [b('منو', 'm')]] };
  }
  async function aiEnter(ctx, fresh) {
    if (fresh) { aiHist.delete(ctx.tgId); FILES.dropDoc('p' + ctx.tgId); }
    const stt = AI.status();
    await store.clearState(ctx.tgId);
    if (!stt.on.private) { await show(ctx, { text: '<b>مایکی</b>\n' + (!stt.key ? AI_ERR.off : AI_ERR.disabled), kb: [[b('منو', 'm')]] }); return; }
    await show(ctx, { text: '<b>🤖 مایکی؛ دستیار هوشمند تو</b>\nلازم نیست اینجا دکمه‌ای بزنی؛ هر وقت و هر چی خواستی همین‌جا توی چت بنویس، مایکی جواب می‌ده.\n\n' +
      '<b>چی کار بلده؟</b>\n• به هر سؤالی جواب می‌ده (ترید، بازار، علم، برنامه‌نویسی، زندگی…)\n• قیمت‌ها و اخبار زنده رو از سایت می‌گیره و می‌تونه توی وب جستجو کنه\n• به‌جای تو به ربات دستور می‌ده؛ مثلاً بنویس «اخبار فردا و کارت نتیجه این هفته رو بده» یا «فردا ساعت ۹ یادم بنداز جلسه دارم»\n• 📎 فایل PDF، Word، Excel، PowerPoint یا متن بفرست تا بخونه، خلاصه کنه یا ازش جواب بده\n• 📷 عکس چارت یا متن بفرست تا تحلیل یا ترجمه کنه\n• 🎯 لات و ریسک دقیق، 🌐 ترجمه و ویرایش، 💻 کدنویسی (Pine/MQL/Python)، 📚 خلاصهٔ درسی، 🔬 تحلیل عمیق «هلاجی»، 🔎 تحقیق با منبع، 💡 ایده، 🎲 بازی و معما\n• 🧠 حافظه: بگو «یادت باشه …» تا یادش بمونه؛ «چی یادته؟» و «فراموش کن …» هم کار می‌کنه\n\n' +
      '<b>کلمه‌های مفید</b>\n• «گفتگوی تازه»: شروع از اول\n• «تحلیل ژورنال من»: نقاط قوت و ضعف آمار خودت', kb: aiKb });
  }
  function journalSummaryBot(V) {
    const a = V.a, c = V.c, tr = a.trades || [], days = a.days || [], dec = a.tp + a.sl;
    let peak = a.bal0, mdd = 0; days.forEach((d) => { if (d.bal > peak) peak = d.bal; const dd = peak > 0 ? (peak - d.bal) / peak * 100 : 0; if (dd > mdd) mdd = dd; });
    const sym = {}; tr.forEach((x) => { const k = (x.t && x.t.p) || '?'; sym[k] = sym[k] || { n: 0, w: 0, l: 0, pnl: 0 }; sym[k].n++; if (x.t.r === 'TP') sym[k].w++; else if (x.t.r === 'SL') sym[k].l++; sym[k].pnl = Math.round((sym[k].pnl + x.pnl) * 100) / 100; });
    return { account: V.acct && V.acct.name, market: c.mk, startBalance: a.bal0, balance: Math.round(a.bal * 100) / 100, netPct: a.bal0 ? Math.round((a.bal - a.bal0) / a.bal0 * 1000) / 10 : 0, tp: a.tp, sl: a.sl, be: a.be, winRate: dec ? Math.round(a.tp / dec * 1000) / 10 : null,
      profitFactor: a.gl ? Math.round(a.gp / a.gl * 100) / 100 : null, maxDrawdownPct: Math.round(mdd * 10) / 10, activeDays: days.filter((d) => d.traded).length, riskPct: c.risk, bySymbol: sym,
      last25: tr.slice(-25).map((x) => ({ sym: x.t.p, res: x.t.r, rr: x.t.rr === '' ? null : x.t.rr, pnl: x.pnl })) };
  }
  // جواب مایکی مثل یک پیام معمولی (ریپلای به پیام کاربر) می‌آد و پیام کاربر پاک نمی‌شه؛ دستورهای مایکی بعدش اجرا می‌شن
  async function fetchImg(fid) {
    try {
      const f = tg.getBuf ? await tg.getBuf(fid, 4 * 1024 * 1024) : await tg.getFile(fid);
      if (!f || !f.buf) return null;
      const nm = String(f.name || ''), mime = f.mime || (/\.png$/i.test(nm) ? 'image/png' : /\.webp$/i.test(nm) ? 'image/webp' : 'image/jpeg');
      return { mime, b64: f.buf.toString('base64') };
    } catch (e) { return null; }
  }
  async function memoryBlock(ctx) { if (!memory || AI.cfg().memory === false) return ''; try { return await memory.block('u:' + ctx.tgId); } catch (e) { return ''; } }
  const AGAIN_RE = /دوباره|مجدد|باز ?هم|یه ?بار دیگه|یک ?بار دیگه|دوبار|تکرار|بازم|آپدیت|به ?روز|جدید(ش|تر)/;
  const ACT_FA = { rates: 'نرخ ارز', crypto: 'ارز دیجیتال', news: 'اخبار', sess: 'سشن‌ها', card: 'کارت نتیجه', cal: 'تقویم', help: 'راهنما', remind: 'یادآوری' };
  const actSig = (a) => a.k + ':' + (a.arg || '') + ':' + (a.when || '') + ':' + (a.text || '');
  async function aiTurn(ctx, st, text, extra, opts = {}) {
    const h = aiHist.get(ctx.tgId) || { at: 0, msgs: [] };
    if (now().getTime() - h.at > 30 * 60e3) h.msgs = [];
    const q = String(text || '').trim().slice(0, 4000);
    if (!q) return false;
    ctx.keepMsg = true;
    const ro = ctx.userMsg ? { reply_to_message_id: ctx.userMsg, allow_sending_without_reply: true } : undefined;
    try { if (tg.action) await tg.action(ctx.chat, 'typing'); } catch (e) { /* ignore */ }
    let images = null;
    if (ctx.photoFid) {
      const im = await fetchImg(ctx.photoFid);
      if (!im) { await tg.send(ctx.chat, 'نتونستم عکس رو بگیرم؛ دوباره بفرستش (حداکثر حدود ۴ مگابایت).', undefined, ro); return false; }
      images = [im];
    }
    const owner = await isAdm(ctx);
    let pf = {}; try { pf = (AI.pref && await AI.pref(String(ctx.tgId))) || {}; } catch (e) { pf = {}; }
    // فایل فعلی (تازه فرستاده شده یا از چند دقیقه پیش) + مهارت‌های مرتبط + حافظه
    const dkey = 'p' + ctx.tgId;
    let doc = opts.doc || null;
    if (doc) FILES.putDoc(dkey, doc); else if (!images) { const d0 = FILES.getDoc(dkey); if (d0 && FILES.DOC_REF_RE.test(q)) doc = d0; }
    const skills = opts.skills || (AI.detect ? AI.detect(q, { scope: 'private', hasImage: !!images, hasFile: !!doc }) : null);
    let sys = String(extra || '') + (await memoryBlock(ctx, q)) + FILES.docBlock(doc);
    if (!doc && !images && FILES.FILE_ASK_RE.test(q)) sys += '\n\nکاربر دربارهٔ یک فایل می‌پرسه ولی الان هیچ فایلی توی دسترس تو نیست (یا هنوز نفرستاده یا بیش از ۳۰ دقیقه گذشته). فقط بگو فایل رو دوباره همین‌جا بفرسته تا بخونی؛ حدس نزن و موضوع دیگه‌ای رو جواب نده.';
    if (skills && skills.includes('journal') && !/خلاصهٔ ژورنال/.test(sys)) {
      try {
        const Vj = await view(ctx.uid, ctx.prefs.tz);
        sys += Vj && Vj.a && ((Vj.a.tp || 0) + (Vj.a.sl || 0) + (Vj.a.be || 0)) ? '\n\nژورنال کاربر (JSON): ' + JSON.stringify(journalSummaryBot(Vj)).slice(0, 3500) : '\n\nکاربر هنوز هیچ معامله‌ای توی ژورنال ثبت نکرده؛ اینو بهش بگو و راه ثبت رو کوتاه بگو.';
      } catch (e) { /* ignore */ }
    }
    const pdfs = doc && doc.pdf ? [{ b64: doc.pdf.toString('base64') }] : null;
    const base = { scope: 'private', uid: String(ctx.tgId), msgs: h.msgs.concat([{ role: 'user', text: q }]), extraSystem: sys, unlimited: owner, actions: true, images, search: pf.search || undefined, think: pf.think || undefined, skills: skills || undefined, skillCtx: { hasFile: !!doc }, memory: !!memory };
    let r = await AI.ask(Object.assign({ pdfs }, base));
    if (!r.ok && r.reason === 'ai_nopdf') r = await AI.ask(base);
    if (!r.ok) { await tg.send(ctx.chat, (AI_ERR[r.reason] || AI_ERR.ai_failed) + (owner && r.detail ? '\n\nجزئیات برای مدیر: ' + (AI.pname ? AI.pname(r.detail.provider) : r.detail.provider) + '، ' + (WHY[r.reason] || r.reason) + (r.detail.status ? ' (' + r.detail.status + ')' : '') + (r.detail.msg ? '\nمتن سرویس: ' + esc(r.detail.msg) : '') : ''), undefined, ro); return false; }
    const qh = q.length > 800 ? q.slice(0, 800) + '…' : q;
    // دستورهایی که توی نوبت قبل اجرا شده دوباره اجرا نمی‌شن (مگر کاربر صراحتاً «دوباره» بخواد)؛ تکراری‌های همین جواب هم حذف می‌شن
    const again = AGAIN_RE.test(q), prevSigs = new Set(h.sigs || []), seenNow = new Set();
    const acts = (r.actions || []).filter((a) => { const sg = actSig(a); if (seenNow.has(sg)) return false; seenNow.add(sg); return again || !prevSigs.has(sg); });
    const mark = acts.length ? '\n[✅ ربات اجرا کرد: ' + acts.map((a) => ACT_FA[a.k] || a.k).join('، ') + ']' : '';
    h.sigs = acts.map(actSig);
    h.msgs = h.msgs.concat([{ role: 'user', text: (images ? '[عکس فرستاده شد] ' : '') + (opts.doc ? '[فایل: ' + opts.doc.name + '] ' : '') + qh }, { role: 'assistant', text: r.reply.slice(0, 1500) + mark }]).slice(-10); h.at = now().getTime(); aiHist.set(ctx.tgId, h);
    r.reply = String(r.reply || '').replace(/\[✅ ربات اجرا کرد:[^\]]*\]/g, '').trim();
    const hasRem = acts.some((a) => a.k === 'remind');
    // درخواست یادآوری ولی مدل دستور ثبت نداده: متنش رو نگه می‌داریم تا تحلیل‌گر پشتیبان امتحان بشه (جملهٔ «یادم موند» الکی نره)
    if (opts.needAct === 'remind' && !hasRem) { ctx.aiNoAct = r.reply; return 'noact'; }
    // وقتی یادآوری ثبت می‌شه، کارت تأیید خودش کافیه؛ جملهٔ کوتاه مایکی هم می‌رفت و دو پیام پشت‌سرهم می‌شد
    const parts = hasRem && r.reply.length < 400 ? [] : (AI.chunk ? AI.chunk(r.reply, 3500) : [String(r.reply).slice(0, 3500)]).slice(0, 6);
    for (let i = 0; i < parts.length; i++) {
      const note = i === parts.length - 1 && r.left != null && r.left <= 3 ? '\n\n' + r.left + ' سؤال دیگه برای امروز مونده' : '';
      const ans = AI.md(parts[i]);
      if (!ans) continue;
      try { await tg.send(ctx.chat, ans + note, undefined, i === 0 ? ro : undefined); } catch (e) { await tg.send(ctx.chat, String(parts[i]).slice(0, 3500).replace(/[<>&]/g, ' '), undefined, i === 0 ? ro : undefined); }
    }
    if (memory && r.mem && r.mem.length) { try { const res = await applyMemOps(memory, 'u:' + ctx.tgId, r.mem); const bad = res.find((x) => x.op === 'add' && !x.ok && MEM_ERR[x.reason]); if (bad) await tg.send(ctx.chat, MEM_ERR[bad.reason], undefined, ro); } catch (e) { /* ignore */ } }
    await runAiActions(ctx, acts, owner);
    return true;
  }
  const DOC_Q = 'این فایل رو بررسی و خلاصه کن: موضوع، نکته‌های اصلی، عددها و تاریخ‌های مهم.';
  async function onDoc(ctx, m, st) {
    ctx.keepMsg = true;
    const ro = ctx.userMsg ? { reply_to_message_id: ctx.userMsg, allow_sending_without_reply: true } : undefined;
    try { if (tg.action) await tg.action(ctx.chat, 'typing'); } catch (e) { /* ignore */ }
    const ld = await FILES.loadDoc(tg, m.document, { pdfInline: !!AI.status().pdf });
    if (!ld.ok) { await tg.send(ctx.chat, '❌ ' + (FILES.FILE_ERR[ld.reason] || FILES.FILE_ERR.bad_file), undefined, ro); return; }
    if (st && st.k === 'ai') await store.clearState(ctx.tgId);
    return aiTurn(ctx, null, String(m.caption || '').trim() || DOC_Q, '', { doc: ld });
  }
  // دستورهای مایکی: درست مثل فشردن دکمه‌ها به‌جای کاربر؛ هر کدوم یک پیام جدا می‌شه
  const detach = (ctx) => { ctx.panel = null; ctx.msgId = null; ctx.fresh = false; };
  async function runAiActions(ctx, actions, owner) {
    for (const a of actions) {
      if (!LIM.checkAction('private', ctx.tgId, 0, owner).ok) return;
      try {
        detach(ctx);
        if (a.k === 'rates') await nav(ctx, 'rt');
        else if (a.k === 'crypto') await nav(ctx, 'rt:c');
        else if (a.k === 'news') await nav(ctx, 'nx:i:' + (a.arg || 'd0') + ':M');
        else if (a.k === 'sess') await nav(ctx, 'nx:s');
        else if (a.k === 'card') await privateCard(ctx, a.arg || 'w');
        else if (a.k === 'cal') await privateCalendar(ctx, a.arg || 's');
        else if (a.k === 'help') await show(ctx, { text: '<b>📖 راهنما</b>\n\n' + W.guideText({ botUser: botName, flags: null, intro: false }), kb: [[b('منو', 'm')]] });
        else if (a.k === 'remind') { const at = RM.parseIsoTeh(a.when, now().getTime()); await privateRemind(ctx, '', true, owner, at ? { at, text: a.text || 'یادآوری' } : null); }
        else continue;
        LIM.track('private', String(ctx.tgId), 0, a.k === 'cal' ? 'cal' : a.k);
      } catch (e) { console.error('ai action failed:', a.k, e && e.message); }
    }
  }
  async function privateCalendar(ctx, kind) { const v = CAL.calendarView({ kind: kind === 's' || !kind ? 'd' : kind, nowMs: now().getTime(), prefix: 'cal:' }); await show(ctx, { text: v.text, kb: v.kb.concat([[b('منو', 'm')]]) }); }

  /* ---------- پنل ادمین: هوش مصنوعی و کلید ---------- */
  const onoff = (v) => (v ? 'روشن' : 'خاموش');
  const AI_STEP = { siteDaily: [10, 'سایت روزانه'], privateDaily: [10, 'پیوی روزانه'], groupUserDaily: [2, 'گروه: هر کاربر'], groupDaily: [10, 'گروه: کل در روز'], groupCooldown: [5, 'گروه: فاصله (ثانیه)'] };
  const WHY = { ai_busy: 'سقف درخواست یا سرعت پر شده (معمولاً سهمیهٔ رایگان در دقیقه یا روز)', ai_key: 'کلید رد شد', ai_model: 'مدل پیدا نشد', ai_region: 'منطقهٔ سرور پشتیبانی نمی‌شه', ai_timeout: 'دیر جواب داد', ai_empty: 'جواب خالی برگشت', ai_failed: 'خطای نامشخص از سرویس' };
  const agoFa = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'همین الان' : m < 60 ? m + ' دقیقه پیش' : Math.round(m / 60) + ' ساعت پیش'; };
  function aiDiagText(st) {
    const d = st.diag || {}; let t = '';
    if (d.ok) t += 'آخرین جواب مایکی با: <b>' + AI.pname(d.ok.id) + '</b> (<code>' + esc(d.ok.model) + '</code>) · ' + agoFa(d.ok.at) + '\n';
    else t += 'از آخرین ری‌استارت هنوز جوابی داده نشده.\n';
    for (const [id, e] of Object.entries(d.errs || {})) if (Date.now() - e.at < 6 * 3600e3) t += 'آخرین خطای ' + AI.pname(id) + ': <b>' + esc(WHY[e.code] || e.code) + '</b>' + (e.status ? ' (' + e.status + ')' : '') + ' · ' + agoFa(e.at) + (e.msg ? '\nمتن ' + AI.pname(id) + ': <code>' + esc(e.msg) + '</code>' : '') + '\n';
    return t;
  }
  function adminAiView() {
    const cfg = AI.cfg(), st = AI.status();
    const t = '<b>هوش مصنوعی</b>\nکلید: <b>' + (st.key ? 'تنظیم شده' + (st.provider ? ' (' + AI.pname(st.provider) + ')' : '') : 'تنظیم نشده') + '</b>\nسرویس فعال: <b>' + (st.chosen ? AI.pname(st.chosen) + ' (فقط همین)' : 'خودکار (همه، با جایگزین)') + '</b>\nمدل: <code>' + esc(st.model) + '</code>\n' + aiDiagText(st) + '\n' +
      (st.keys > 1 ? 'کلیدهای Groq (استخر): <b>' + st.keys + '</b> کلید به‌نوبت استفاده می‌شن\n' : '') + 'سایت: <b>' + onoff(cfg.site) + '</b>   پیوی ربات: <b>' + onoff(cfg.private) + '</b>   گروه‌ها: <b>' + onoff(cfg.group) + '</b>\n' +
      'سقف روزانهٔ هر کاربر: سایت <b>' + cfg.siteDaily + '</b>  ·  پیوی <b>' + cfg.privateDaily + '</b>\n' +
      'گروه: هر کاربر <b>' + cfg.groupUserDaily + '</b> در روز  ·  کل گروه <b>' + cfg.groupDaily + '</b>  ·  فاصله <b>' + cfg.groupCooldown + '</b> ثانیه\n' +
      'جواب توی گروه: ' + (cfg.groupTrigger === 'mention' ? 'اسم «' + W.aiName() + '»، دستور /ai، منشن و ریپلای به ربات' : 'فقط دستور /ai') + '\nجستجوی وب: <b>' + SEARCH_FA[cfg.search || 'auto'] + '</b>  ·  عمق تفکر: <b>' + THINK_FA[cfg.think || 'auto'] + '</b>\nمدل‌های وصل: <b>' + esc((st.providers || []).join('، ') || '—') + '</b>' + ((st.extras || []).length ? ' (' + st.extras.map((x) => esc(x.id + ':' + x.model)).join('، ') + ')' : '') + '\nبازبینی جواب با مدل دوم: <b>' + (cfg.review === 'off' ? 'خاموش' : 'خودکار') + '</b>  ·  اسکیل‌های خاموش: <b>' + ((cfg.skillsOff || []).length || 0) + '</b>\nبرای تو (ادمین) هیچ سقفی اعمال نمی‌شه؛ سقف‌ها فقط برای بقیهٔ کاربرهاست.\n' +
      'ذخیرهٔ ماندگار روی Render: <b>' + (ENV.render() ? 'فعال' : 'غیرفعال') + '</b>' + (ENV.render() ? '' : '\nبرای ماندگار شدن، RENDER_API_KEY و RENDER_SERVICE_ID رو توی Render بذار؛ وگرنه کلید تا ری‌استارت بعدی می‌مونه.');
    const kb = [
      [b('سایت: ' + onoff(cfg.site), 'ad:ait:site'), b('پیوی: ' + onoff(cfg.private), 'ad:ait:private'), b('گروه: ' + onoff(cfg.group), 'ad:ait:group')]
    ];
    for (const f of Object.keys(AI_STEP)) kb.push([b('−', 'ad:ain:' + f + ':-'), b(AI_STEP[f][1] + ': ' + cfg[f], 'noop'), b('+', 'ad:ain:' + f + ':+')]);
    kb.push([b('جواب توی گروه: ' + (cfg.groupTrigger === 'mention' ? 'اسم مایکی، منشن و /ai' : 'فقط /ai'), 'ad:ait:trig')]);
    kb.push([b('جستجوی وب: ' + SEARCH_FA[cfg.search || 'auto'], 'ad:ait:search'), b('عمق تفکر: ' + THINK_FA[cfg.think || 'auto'], 'ad:ait:think')]);
    kb.push([b('اسکیل‌های مایکی', 'ad:sks'), b('بازبین: ' + (cfg.review === 'off' ? 'خاموش' : 'خودکار'), 'ad:ait:rev'), b('حافظه: ' + onoff(cfg.memory !== false), 'ad:ait:mem')]);
    kb.push([bs('مایکی روی: ' + AI.pname(st.provider || '') + (st.chosen ? '' : ' (خودکار)') + ' · عوض کن', 'ad:aip', 'success')]);
    kb.push([bs('ارسال کلید جدید', 'ad:aik', 'primary'), b('تست اتصال', 'ad:aitest')]);
    kb.push([b('چند کلید Groq (استخر)' + (st.keys > 1 ? ' · ' + st.keys : ''), 'ad:kp')]);
    kb.push([b('عوض کردن مدل', 'ad:aim'), b('حذف کلید', 'ad:aikd')]);
    kb.push([b('گروه‌ها', 'ad:gr'), b('بخش ادمین', 'ad')]);
    return { text: t, kb };
  }
  function providerView() {
    const st = AI.status(), ids = st.providers || [];
    let t = '<b>سرویس فعال هوش مصنوعی</b>\nیکی رو انتخاب کن تا مایکی (سایت، پیوی و گروه‌ها) فقط با همون جواب بده و بقیه کنار بمونن. حافظه، اسکیل‌ها و اطلاعات زندهٔ سایت روی هر سرویس یکسانه.\n\n';
    t += 'الان: <b>' + (st.chosen ? AI.pname(st.chosen) + ' (فقط همین)' : 'خودکار؛ اول ' + AI.pname(st.provider || '')) + '</b>\n' + aiDiagText(st);
    t += 'کلیدهای وصل: ' + (ids.length ? ids.map((i) => AI.pname(i)).join('، ') : 'هیچ‌کدوم') + '\n';
    t += '\nخودکار یعنی همه با ترتیب خودشون و جایگزین شدن موقع شلوغی. اگه سرویس انتخابی کاری رو نتونه (مثلاً عکس یا PDF)، فقط همون کار به یکی دیگه می‌ره.';
    const kb = [[(!st.chosen ? bs : b)((!st.chosen ? '✓ ' : '') + 'خودکار (همه)', 'ad:aip:auto', !st.chosen ? 'success' : undefined)]];
    for (const i of ids) kb.push([(st.chosen === i ? bs : b)((st.chosen === i ? '✓ ' : '') + 'فقط ' + AI.pname(i), 'ad:aip:' + i, st.chosen === i ? 'success' : undefined)]);
    kb.push([bs('ارسال کلید جدید', 'ad:aik', 'primary')], [b('هوش مصنوعی', 'ad:ai'), b('بخش ادمین', 'ad')]);
    return { text: t, kb };
  }
  function skillsView() {
    const meta = AI.skills ? AI.skills() : [];
    let t = '<b>اسکیل‌های مایکی</b>\nهر اسکیل فقط وقتی پیام ربط داره فعال می‌شه (جواب‌های ساده کند نمی‌شن). هر کدوم رو که نمی‌خوای خاموش کن.\n\n';
    t += meta.map((x) => skillName(x.id) + ': <b>' + onoff(x.on) + '</b>').join('\n');
    const kb = []; for (let i = 0; i < meta.length; i += 2) kb.push(meta.slice(i, i + 2).map((x) => b(skillName(x.id).replace(/^\S+\s/, '') + ' · ' + onoff(x.on), 'ad:sk:' + x.id)));
    kb.push([b('هوش مصنوعی', 'ad:ai'), b('بخش ادمین', 'ad')]);
    return { text: t, kb };
  }
  function poolView() {
    const info = AI.pool ? AI.pool() : [], extra = AI.extra ? AI.extra() : [];
    let t = '<b>استخر کلیدهای Groq</b>\nکلیدها به‌نوبت استفاده می‌شن؛ اگه یکی به سقفش خورد، خودکار کلید بعدی وارد می‌شه. هر کلید سهمیهٔ حساب خودش رو داره.\n\n';
    if (!info.length) t += 'هنوز کلیدی ثبت نشده.\n';
    for (const k of info) t += (k.i + 1) + '. <code>' + esc(k.tail) + '</code>' + (k.i === 0 && process.env.GROQ_API_KEY ? ' (اصلی)' : '') + '  ·  جواب ' + k.ok + '  ·  شلوغ ' + k.busy + (k.bad ? '  ·  رد شده ' + k.bad : '') + (k.disabled ? '  ·  <b>موقتاً کنار</b>' : '') + '\n';
    t += '\nآمار از آخرین ری‌استارت سرور حساب می‌شه.';
    const kb = extra.map((k, i) => [b('حذف ' + (AI.mask ? AI.mask(k) : k.slice(-4)), 'ad:kp:d:' + i)]);
    kb.unshift([bs('افزودن کلید', 'ad:kp:add', 'primary')]);
    kb.push([b('هوش مصنوعی', 'ad:ai'), b('بخش ادمین', 'ad')]);
    return { text: t, kb };
  }
  async function adminAddPoolKeys(ctx, text, m) {
    if (m && m.message_id) { try { await tg.del(ctx.chat, m.message_id); } catch (e) { /* ignore */ } }
    if (!(await isAdm(ctx))) { await store.clearState(ctx.tgId); return; }
    const found = [...new Set(String(text || '').split(/[\s,،;]+/).map((x) => x.trim()).filter((x) => /^gsk_[A-Za-z0-9_-]{16,}$/.test(x)))];
    if (!found.length) { await flash(ctx, 'کلید Groq پیدا نشد (باید با gsk_ شروع بشه). دوباره بفرست یا انصراف بزن.'); return; }
    const have = new Set((AI.extra ? AI.extra() : []).concat(process.env.GROQ_API_KEY ? [String(process.env.GROQ_API_KEY).trim()] : []));
    const good = [], dup = [], bad = [];
    for (const k of found) { if (have.has(k)) { dup.push(k); continue; } const v = await AI.verifyKey(k); (v.ok ? good : bad).push(k); }
    await store.clearState(ctx.tgId);
    let persisted = true, reason = '';
    if (good.length) { const r = await ENV.set('GROQ_API_KEYS', (AI.extra ? AI.extra() : []).concat(good).join(',')); persisted = !!r.persisted; reason = r.reason || ''; }
    const t = '<b>نتیجه</b>\nاضافه شد: <b>' + good.length + '</b>' + (dup.length ? '  ·  تکراری: ' + dup.length : '') + (bad.length ? '  ·  قبول نشد: ' + bad.length : '') + '\n' +
      (good.length ? (persisted ? 'روی Render هم ذخیره شد.' : (reason === 'no_render' ? 'توی Render ذخیره نشد (RENDER_API_KEY و RENDER_SERVICE_ID تنظیم نیست)؛ تا ری‌استارت بعدی فعاله.' : 'ذخیره روی Render نشد؛ تا ری‌استارت بعدی فعاله.')) : '');
    await show(ctx, { text: t, kb: [[b('استخر کلیدها', 'ad:kp'), b('هوش مصنوعی', 'ad:ai')]] });
  }
  async function adminSetKey(ctx, text, m) {
    if (m && m.message_id) { try { await tg.del(ctx.chat, m.message_id); } catch (e) { /* ignore */ } } // کلید فوراً از چت پاک می‌شه
    if (!(await isAdm(ctx))) { await store.clearState(ctx.tgId); return; }
    const key = String(text || '').trim().replace(/\s+/g, '');
    if (!/^[A-Za-z0-9._~+\/=-]{20,300}$/.test(key)) { await flash(ctx, 'این شبیه کلید هوش مصنوعی نیست (فقط حرف انگلیسی، عدد و . _ - مجازه)؛ دوباره بفرست یا انصراف بزن.'); return; }
    const det = AI.dk ? await AI.dk(key) : null;
    const kind = det ? det.kind : AI.kp ? AI.kp(key) : AI.kind ? AI.kind(key) : 'gemini';
    const nm = kind ? (AI.pname ? AI.pname(kind) : kind) : (det && det.tried ? det.tried.map((x) => AI.pname(x)).join(' / ') : 'هیچ سرویسی');
    const v = det ? det.v : await AI.verifyKey(key);
    if (!kind || !v.ok) { await store.clearState(ctx.tgId); await show(ctx, { text: '<b>کلید قبول نشد</b>\n' + nm + ' کلید رو نپذیرفت (وضعیت ' + (v.status || 'اتصال نشد') + ').\nکلید جایی ذخیره نشد.', kb: [[b('دوباره', 'ad:aik'), b('هوش مصنوعی', 'ad:ai')]] }); return; }
    const r = await ENV.set(AI.envName ? AI.envName(kind) : 'GEMINI_API_KEY', key);
    await store.clearState(ctx.tgId);
    const msg = '<b>کلید ' + nm + ' ثبت شد</b>\n' + (AI.cfg().active ? 'ولی الان سرویس فعال یه چیز دیگه‌ست؛ برای استفاده از این یکی، دکمهٔ «فقط ' + nm + ' فعال باشه» رو بزن.' : 'از همین الان فعاله.') + '\n' + (r.persisted ? 'روی Render هم ذخیره شد و بعد از ری‌استارت هم می‌مونه.' : (r.reason === 'no_render' ? 'توی Render ذخیره نشد چون RENDER_API_KEY و RENDER_SERVICE_ID ست نیستن؛ تا ری‌استارت بعدی فعاله.' : 'ذخیره روی Render انجام نشد (' + esc(r.reason || '') + '). تا ری‌استارت بعدی فعاله؛ دستی توی Render بذارش.')) + '\n\nپیام کلید از چت پاک شد. اگه جای دیگه‌ای هم دیده شده، بهتره کلید رو عوض کنی.';
    await show(ctx, { text: msg, kb: [[bs('فقط ' + nm + ' فعال باشه', 'ad:aip:' + kind, 'success')], [b('هوش مصنوعی', 'ad:ai'), b('تست اتصال', 'ad:aitest')]] });
  }
  async function adminSetModel(ctx, text) {
    if (!(await isAdm(ctx))) { await store.clearState(ctx.tgId); return; }
    const mdl = String(text || '').trim();
    const dflt = /^(default|پیش‌فرض|پیشفرض)$/i.test(mdl);
    if (!dflt && !/^[A-Za-z0-9._\/:-]{3,60}$/.test(mdl)) { await flash(ctx, 'اسم مدل معتبر نیست؛ مثلاً openai/gpt-oss-120b یا gemini-2.5-flash'); return; }
    await AI.set({ model: dflt ? '' : mdl });
    await store.clearState(ctx.tgId);
    const pr = await AI.ping();
    await show(ctx, { text: '<b>مدل: <code>' + esc(dflt ? AI.model() : mdl) + '</code></b>' + (dflt ? ' (پیش‌فرض)' : '') + '\nتست: ' + (pr.ok ? 'جواب داد (' + pr.ms + ' میلی‌ثانیه)' : 'نشد (' + esc(pr.code || '') + (pr.status ? ' ' + pr.status : '') + ')، مدل یا کلید رو چک کن'), kb: [[b('هوش مصنوعی', 'ad:ai')]] });
  }
  /* ---------- پنل ادمین: منابع و تنظیم نرخ‌ها ---------- */
  const SRC_FA = { auto: 'خودکار', nobitex: 'نوبیتکس', coingecko: 'کوین‌گکو', cryptocompare: 'کریپتوکامپر', coinpaprika: 'کوین‌پاپریکا', wallex: 'والکس', binance: 'بایننس', okx: 'OKX', kucoin: 'کوکوین', gate: 'گیت', bybit: 'بای‌بیت', coinbase: 'کوین‌بیس' };
  const SRC_LONG = { auto: 'خودکار (قیمت زندهٔ نوبیتکس + بهترین منبع برای بقیهٔ اطلاعات)', nobitex: 'نوبیتکس', coingecko: 'کوین‌گکو', cryptocompare: 'کریپتوکامپر', coinpaprika: 'کوین‌پاپریکا', wallex: 'والکس', binance: 'بایننس (بدون کلید)', okx: 'OKX (بدون کلید)', kucoin: 'کوکوین (بدون کلید)', gate: 'گیت (بدون کلید)', bybit: 'بای‌بیت (بدون کلید)', coinbase: 'کوین‌بیس (بدون کلید)' };
  const TPOS_FA = { fiat: 'زیر دلار', crypto: 'توی ارز دیجیتال', both: 'هر دو' };
  const nextIn = (arr, cur) => arr[(arr.indexOf(cur) + 1) % arr.length];
  const srcLine = (ok, okTxt, badTxt) => (ok ? okTxt : badTxt);
  function adminRatesView() {
    const c = RT.cfg(), st = RT.status(), inf = st.info || {}, er = st.errors || {};
    const fx = inf.fx, te = inf.tether, cr = inf.crypto;
    let t = '<b>منابع و تنظیم نرخ‌ها</b>\n\n';
    t += 'ارز و طلا (tgju): ' + (!fx ? 'هنوز گرفته نشده' : fx.ok ? '<b>سالم</b>، ' + fx.fiat + ' ارز و ' + fx.gold + ' طلا' : '<b>قطع</b>' + (fx.kept ? '، آخرین قیمت سالم نگه داشته شده' : '') + (er.tgju ? '\n<code>' + esc(er.tgju) + '</code>' : '')) + '\n';
    t += 'تتر: ' + (!te ? 'هنوز گرفته نشده' : te.ok ? '<b>سالم</b> از ' + SRC_FA[te.src] + (te.fallback ? ' (منبع انتخابی جواب نداد)' : '') : '<b>قطع</b>' + (er.tether ? '\n<code>' + esc(er.tether) + '</code>' : '')) + '\n';
    t += 'ارز دیجیتال: ' + (!cr ? 'هنوز گرفته نشده' : cr.ok ? '<b>سالم</b>، ' + cr.count + ' ارز از ' + esc(String(cr.src).replace(/[a-z]+/g, (w) => SRC_FA[w] || w)) : '<b>قطع</b>' + (er.crypto ? '\n<code>' + esc(er.crypto) + '</code>' : '')) + (cr && cr.ok && cr.errs && cr.errs.length ? '\nجواب ندادن: ' + esc(cr.errs.join(' | ')) + '' : '') + '\n';
    t += '\nمنبع ارز دیجیتال: <b>' + SRC_LONG[c.cryptoSource] + '</b>\nمنبع تتر: <b>' + SRC_FA[c.tetherSource] + '</b>   جای تتر: <b>' + TPOS_FA[c.tetherIn] + '</b>\nفهرست ارز دیجیتال: <b>' + (c.coins === 'top10' ? 'تاپ ۱۰ بر اساس ارزش بازار' : c.coins.join(', ')) + '</b>\nبروزرسانی قیمت‌ها: هر <b>' + c.ttl + '</b> ثانیه   درصد تغییر توی متن: <b>' + onoff(c.showChg) + '</b>\nارزهای نشون‌داده‌شده: <b>' + c.fiat.length + '</b> از ' + FIAT_LIST.length + '   طلا و نقره: <b>' + c.gold.length + '</b> از ' + GOLD_LIST.length;
    const kb = [
      [b('منبع ارز دیجیتال: ' + SRC_FA[c.cryptoSource], 'ad:rt:cs'), b('منبع تتر: ' + SRC_FA[c.tetherSource], 'ad:rt:ts')],
      [b('جای تتر: ' + TPOS_FA[c.tetherIn], 'ad:rt:tp'), b('درصد تغییر: ' + onoff(c.showChg), 'ad:rt:chg')],
      [b('−', 'ad:rt:ttl:-'), b('بروزرسانی: هر ' + c.ttl + ' ثانیه', 'noop'), b('+', 'ad:rt:ttl:+')],
      [b('فهرست ارز دیجیتال', 'ad:rtc'), b('ارزها', 'ad:rtf'), b('طلا و نقره', 'ad:rtg')],
      [bs('تست و بروزرسانی منابع', 'ad:rt:test', 'primary'), b('نرخ دستی دلار', 'ad:rt:usd')],
      [b('خروجی نرخ‌ها: فقط متن', 'ad:rt:img'), b('خروجی اخبار و سشن: ' + (c.newsImage === false ? 'متن (سریع)' : 'عکس'), 'ad:rt:nimg')],
      [b('کلمه‌های فعال‌ساز نرخ', 'ad:rt:wd')],
      [b('گروه‌ها', 'ad:gr'), b('بخش ادمین', 'ad')]
    ];
    return { text: t, kb };
  }
  async function adminCoinsView() {
    const c = RT.cfg(), cur = c.coins === 'top10' ? null : c.coins;
    let t = '<b>فهرست ارز دیجیتال</b>\n' + (cur ? 'سفارشی: <b>' + cur.join(', ') + '</b> (حداکثر ۱۵ تا)' : 'الان تاپ ۱۰ بر اساس ارزش بازار نشون داده می‌شه (بدون استیبل‌کوین‌ها). برای سفارشی کردن، ارزها رو بزن.');
    const items = CATALOG.map((x) => b((cur && cur.includes(x[0]) ? '✓ ' : '') + x[0], 'ad:rtc:' + x[0]));
    const kb = []; for (let i = 0; i < items.length; i += 4) kb.push(items.slice(i, i + 4));
    const extra = (cur || []).filter((x) => !CATALOG.some((k) => k[0] === x)).map((x) => b('✕ ' + x, 'ad:rtc:' + x));
    for (let i = 0; i < extra.length; i += 4) kb.push(extra.slice(i, i + 4));
    kb.push([b('افزودن ارز دلخواه', 'ad:rtc:add')], [b(cur ? 'برگشت به تاپ ۱۰ خودکار' : '✓ تاپ ۱۰ خودکار', 'ad:rtc:top')], [b('نرخ‌ها', 'ad:rt'), b('بخش ادمین', 'ad')]);
    return { text: t, kb };
  }
  function adminPickView(kind) {
    const c = RT.cfg(), list = kind === 'f' ? FIAT_LIST : GOLD_LIST, cur = kind === 'f' ? c.fiat : c.gold;
    const t = kind === 'f' ? '<b>ارزهای نشون‌داده‌شده</b>\nهر ارز رو که نمی‌خوای ببینی خاموش کن. دلار همیشه هست.' : '<b>طلا، سکه و نقره</b>\nهر کدوم رو که نمی‌خوای ببینی خاموش کن.';
    const items = list.map((x) => b((cur.includes(x[0]) ? '✓ ' : '') + x[1].replace(/ \(گرم\)/, ''), 'ad:rt' + kind + ':' + x[0]));
    const kb = []; for (let i = 0; i < items.length; i += 2) kb.push(items.slice(i, i + 2));
    kb.push([b('نرخ‌ها', 'ad:rt'), b('بخش ادمین', 'ad')]);
    return { text: t, kb };
  }
  async function adminSetUsd(ctx, text) {
    if (!(await isAdm(ctx))) { await store.clearState(ctx.tgId); return; }
    const raw = String(text || '').trim().replace(/[,\s٬]/g, '');
    const v = /^(حذف|خاموش|off)$/i.test(raw) ? 0 : parseFloat(raw);
    if (!Number.isFinite(v) || (v !== 0 && v < 1000)) { await flash(ctx, 'عدد معتبر بنویس (به تومان)، یا بنویس: حذف'); return; }
    await RT.setUsd(v);
    await store.clearState(ctx.tgId);
    await show(ctx, adminRatesView());
  }
  async function adminAddCoins(ctx, text) {
    if (!(await isAdm(ctx))) { await store.clearState(ctx.tgId); return; }
    const add = String(text || '').split(/[,،\s]+/).map((x) => x.trim().toUpperCase().replace(/USDT$/, '')).filter((x) => /^[A-Z0-9]{2,12}$/.test(x));
    if (!add.length) { await flash(ctx, 'نام ارز معتبر نبود؛ مثل doge یا pepe بنویس.'); return; }
    const c0 = RT.cfg(); let cur = c0.coins === 'top10' ? null : c0.coins.slice();
    if (!cur) { let d0 = null; try { d0 = rates ? await rates.get() : null; } catch (e) { d0 = null; } cur = d0 && d0.crypto ? d0.crypto.map((x) => x.sym) : []; }
    for (const x of add) if (!cur.includes(x)) cur.push(x);
    if (cur.length > 15) { await flash(ctx, 'حداکثر ۱۵ ارز؛ اول چندتا رو حذف کن.'); return; }
    await RT.set({ coins: cur });
    await store.clearState(ctx.tgId);
    await show(ctx, await adminCoinsView());
  }

  /* ---------- کلمه‌های فعال‌ساز، محدودیت‌ها و آمار (پنل ادمین) ---------- */
  const featLabel = (f) => f.icon + ' ' + (f.short || String(f.fa).split(' (')[0]);
  const qw = (arr) => (arr || []).map((w) => '«' + esc(w) + '»').join('، ');
  function wordsHome() {
    const all = W.getWords();
    let t = '<b>کلمه‌های فعال‌ساز</b>\nهر امکان با این کلمه‌ها (توی گروه و پیوی) کار می‌کنه. یکی رو انتخاب کن تا عوضش کنی؛ بعد از هر تغییر، کلمه‌های جدید خودکار (حدود یک دقیقه بعد) توی همهٔ گروه‌ها اعلام می‌شه.\n\n';
    for (const f of W.FEATURES) t += featLabel(f) + ': ' + qw(all[f.k]) + '\n';
    const kb = [];
    for (let i = 0; i < W.FEATURES.length; i += 2) kb.push(W.FEATURES.slice(i, i + 2).map((f) => b(featLabel(f).slice(0, 22), 'ad:wd:' + f.k)));
    kb.push([bs('اعلام همین الان به گروه‌ها', 'ad:wd:bc', 'primary')], [b('بخش ادمین', 'ad')]);
    return { text: t, kb };
  }
  function wordView(k, note) {
    const f = W.FEATURES.find((x) => x.k === k); if (!f) return wordsHome();
    const cur = W.getWords()[k];
    const t = '<b>' + featLabel(f) + '</b>\n' + (note ? note + '\n\n' : '\n') + 'کلمه‌های فعلی: ' + qw(cur) + '\n\n' +
      (k === 'ai' ? 'اولین اسم، اسم اصلی دستیاره؛ با هر کدوم صدا زده بشه جواب می‌ده.' : k === 'rates' ? 'مثلاً اگه فقط «نرخ» بذاری، فقط با همین کلمه نرخ‌ها میاد.' : k === 'remind' ? 'بعد از این کلمه، زمان و متن یادآوری میاد: «یادم بنداز فردا ساعت ۹ جلسه».' : 'هر کلمه یا عبارت رو توی یک خط یا با ویرگول جدا بفرست.');
    return { text: t, kb: [[bs('ویرایش کلمه‌ها', 'ad:wd:e:' + k, 'primary'), b('پیش‌فرض', 'ad:wd:r:' + k)], [b('کلمه‌ها', 'ad:wd'), b('بخش ادمین', 'ad')]] };
  }
  async function adminSetFeatureWords(ctx, st, text) {
    if (!(await isAdm(ctx))) { await store.clearState(ctx.tgId); return; }
    const k = st.f;
    const list = W.cleanWords(String(text || '').split(/[,،\n]+/)) || [];
    await store.clearState(ctx.tgId);
    if (!list.length) { await flash(ctx, 'کلمهٔ معتبری نفرستادی (حداقل ۲ حرف).'); await show(ctx, wordView(k)); return; }
    await W.saveWords({ [k]: list });
    if (k === 'rates') { try { await RT.set({ words: [] }); } catch (e) { /* ignore */ } } // کلمه‌های قدیمی اضافه‌ی نرخ کنار می‌رن تا همین فهرست تنها مرجع باشه
    await W.noteChange(k);
    await show(ctx, wordView(k, '✅ ذخیره شد. پیامی به گروه‌ها نمی‌ره؛ ادمین هر گروه وقتی «راهنما» یا «تنظیمات» بزنه، کلمه‌های تازه رو می‌بینه.'));
  }
  const KIND_FA = { cal: 'تقویم', rates: 'نرخ', crypto: 'کریپتو', news: 'اخبار', sess: 'سشن', card: 'کارت', remind: 'یادآوری', help: 'راهنما', ai: 'مایکی' };
  function limView() {
    const L = LIM.getLimits(), u = LIM.usageStats(), a = AIM.aiTotals();
    let t = '<b>محدودیت‌ها و آمار</b>\nبرای تو (ادمین) هیچ سقفی نیست؛ این سقف‌ها فقط برای بقیه اعمال می‌شن و با «تنظیمات» خودت عوض می‌شن.\n\n';
    t += '<b>آمار امروز</b>\nپاسخ‌های ربات: <b>' + u.total + '</b>' + (Object.keys(u.kinds).length ? ' (' + Object.entries(u.kinds).map(([k, n]) => (KIND_FA[k] || k) + ' ' + n).join('، ') + ')' : '') + '\n';
    t += 'سؤال از مایکی: سایت <b>' + a.site + '</b>  ·  پیوی <b>' + a.private + '</b>  ·  گروه‌ها <b>' + a.group + '</b>\n';
    if (u.groups.length) t += 'پرمصرف‌ترین گروه‌ها: ' + u.groups.map((g) => esc(g.title || g.id) + ' (' + g.n + ')').join('، ') + '\n';
    t += '\n<b>سقف‌های ربات</b>\n';
    const kb = [];
    for (const f of Object.keys(LIM.LIMIT_STEPS)) { t += '• ' + LIM.LIMIT_STEPS[f][1] + ': <b>' + L[f] + '</b>\n'; kb.push([b('−', 'ad:lm:' + f + ':-'), b(LIM.LIMIT_STEPS[f][1] + ': ' + L[f], 'noop'), b('+', 'ad:lm:' + f + ':+')]); }
    t += '\nسقف‌های هوش مصنوعی (سؤال در روز، فاصله بین سؤال‌ها) از دکمهٔ «هوش مصنوعی» تنظیم می‌شه.\nراهنمای Groq (مدل پیش‌فرض): حدود ۳۰ درخواست در دقیقه، ۱۰۰۰ در روز و ۲۰۰ هزار توکن در روز، برای کل ربات مشترکه؛ پس سقف کاربرها رو متناسب بذار.';
    kb.push([b('هوش مصنوعی', 'ad:ai'), b('پیش‌فرض سقف‌ها', 'ad:lm:reset')], [b('بروزرسانی آمار', 'ad:lim'), b('بخش ادمین', 'ad')]);
    return { text: t, kb };
  }

  function addGroupView() {
    const bn = String(botName || '').replace(/^@/, '');
    let t = '<b>➕ افزودن ربات به گروه یا کانال</b>\n\n<b>مراحل</b>\n1) روی دکمهٔ «افزودن به گروه» بزن و گروهت رو انتخاب کن.\n2) ربات رو <b>ادمین</b> کن (دسترسی «ارسال پیام» کافیه). بدون ادمین بودن همهٔ پیام‌های گروه رو نمی‌بینه و کلمه‌ها رو نمی‌شنوه.\n3) بنویس «راهنما» تا همهٔ امکانات رو ببینی.\n\n' +
      '<b>امکانات توی گروه</b>\n' + W.guideText({ botUser: '', flags: { groupOnly: true }, intro: false }).split('\n').filter((l) => /^•/.test(l)).join('\n') + '\n\n' +
      '⚙️ ادمین‌های گروه با نوشتن «تنظیمات» می‌تونن هر امکان رو روشن/خاموش کنن و ارسال خودکار نرخ‌ها رو زمان‌بندی کنن.\n📣 برای کانال: ربات رو ادمین کانال با دسترسی «ارسال پیام» کن؛ بعد از پنل «تنظیمات گروه» ارسال خودکار نرخ‌ها رو روشن کن.';
    const kb = [];
    if (bn) { kb.push([{ text: '➕ افزودن به گروه', url: 'https://t.me/' + bn + '?startgroup=true&admin=post_messages+delete_messages' }]); kb.push([{ text: '📣 افزودن به کانال', url: 'https://t.me/' + bn + '?startchannel=true&admin=post_messages' }]); }
    else t += '\n\n(اسم کاربری ربات هنوز شناخته نشده؛ چند لحظه بعد دوباره بزن.)';
    kb.push([b('منو', 'm')]);
    return { text: t, kb };
  }
  /* ---------- یادآوری و کارت و گفتگوی طبیعی در پیوی ---------- */
  async function remindersView(ctx) {
    const list = reminders ? await reminders.list(ctx.tgId) : [];
    let t = '<b>⏰ یادآوری‌های من</b>\n';
    if (!list.length) t += '\nیادآوری فعالی نداری. بنویس مثلاً:\n«یادم بنداز فردا ساعت ۹ جلسه دارم»';
    else for (const r of list) t += '\n🗓 ' + RM.fmtWhen(r.at) + '\n📝 ' + esc(r.text.slice(0, 120)) + '\n';
    const kb = list.slice(0, 12).map((r, i) => [b('حذف ' + (i + 1) + '  ' + esc(r.text.slice(0, 18)).replace(/&[a-z]+;/g, ''), 'rm:d:' + r.id)]);
    kb.push([b('منو', 'm')]);
    return { text: t, kb };
  }
  /* ---------- ابزارهای جانبی: لینک → ویدیو/صدا/آهنگ ، کلیپ → تشخیص آهنگ ---------- */
  const toolLast = new Map();   // tgId -> { at, day, n }
  const TOOL_DAILY = 12, TOOL_GAP = 15000;
  function toolGate(ctx, owner) {
    if (owner) return '';
    const day = Math.floor(now().getTime() / 864e5), t = toolLast.get(ctx.tgId) || { at: 0, day, n: 0 };
    if (t.day !== day) { t.day = day; t.n = 0; }
    if (now().getTime() - t.at < TOOL_GAP) return 'یه کم صبر کن؛ کار قبلی هنوز تموم نشده. ⏳';
    if (t.n >= TOOL_DAILY) return 'سقف امروز ابزارها (' + TOOL_DAILY + ' بار) پر شده؛ فردا دوباره. 🙏';
    t.at = now().getTime(); t.n++; toolLast.set(ctx.tgId, t); return '';
  }
  const songText = (r) => {
    if (!r.found) return '<b>🎵 آهنگی تشخیص داده نشد</b>\nیه تکهٔ ۱۵ تا ۳۰ ثانیه‌ای که صدای آهنگ توش واضحه (بدون صحبت و سروصدا) بفرست و دوباره امتحان کن.';
    const q = encodeURIComponent(r.title + ' ' + r.artist), links = [];
    if (r.link) links.push('<a href="' + esc(r.link) + '">همهٔ پلتفرم‌ها</a>');
    if (r.spotify) links.push('<a href="' + esc(r.spotify) + '">Spotify</a>');
    if (r.apple) links.push('<a href="' + esc(r.apple) + '">Apple Music</a>');
    links.push('<a href="https://www.youtube.com/results?search_query=' + q + '">YouTube</a>');
    return '<b>🎵 ' + esc(r.title) + '</b>\n🎤 ' + esc(r.artist || '—') + (r.album ? '\n💿 ' + esc(r.album) + (r.year ? ' · ' + esc(r.year) : '') : '') + '\n\n🔗 ' + links.join(' · ');
  };
  // کلیپ/ویس/فایل صوتی ارسالی کاربر → تشخیص آهنگ
  async function toolClip(ctx, m) {
    ctx.keepMsg = true;
    const ro = ctx.userMsg ? { reply_to_message_id: ctx.userMsg, allow_sending_without_reply: true } : undefined;
    if (!tools.canRecognize()) { await tg.send(ctx.chat, 'تشخیص آهنگ هنوز روی ربات فعال نشده. 🙏', undefined, ro); return; }
    const owner = await isAdm(ctx);
    const lim = LIM.checkAction('private', ctx.tgId, 0, owner);
    if (!lim.ok) { if (lim.warn) await tg.send(ctx.chat, 'یه کم آروم‌تر 😅 چند لحظه بعد دوباره بفرست.', undefined, ro); return; }
    const gate = toolGate(ctx, owner); if (gate) { await tg.send(ctx.chat, gate, undefined, ro); return; }
    const f = m.voice || m.audio || m.video_note || m.video || m.document;
    LIM.track('private', String(ctx.tgId), 0, 'tool');
    let wait = null; try { wait = await tg.send(ctx.chat, '🎧 دارم گوش می‌دم…', undefined, ro); } catch (e) { /* ignore */ }
    const finish = async (text) => { if (wait && wait.message_id) { try { await tg.edit(ctx.chat, wait.message_id, text); return; } catch (e) { /* ignore */ } } await tg.send(ctx.chat, text, undefined, ro); };
    try {
      if (f.file_size && f.file_size > 19 * 1024 * 1024) return await finish('❌ فایل بیشتر از ۲۰ مگابایته (سقف تلگرام برای ربات‌ها). فقط ۳۰ ثانیهٔ آهنگ‌دار رو ببُر و بفرست.');
      const got = await tg.getBuf(f.file_id);
      if (!got || !got.buf) return await finish('❌ فایل بیشتر از ۲۰ مگابایته؛ فقط ۳۰ ثانیهٔ آهنگ‌دار رو ببُر و بفرست.');
      const r = await tools.recognizeBuffer(got.buf, got.name || 'clip.mp4');
      await finish(r.ok ? songText(r) : '❌ ' + (r.reason === 'too_big' ? 'حجم فایل برای تشخیص زیاده (بیشتر از ۹ مگ)؛ یه تکهٔ کوتاه‌تر بفرست.' : (TOOL_ERR[r.reason] || TOOL_ERR.failed)));
    } catch (e) { console.error('tool clip failed:', e && e.message); await finish('❌ ' + TOOL_ERR.failed); }
  }

  // اگه زمان رو خودِ ربات نفهمید (مثلاً «اول وقت فردا»، «آخر هفته»)، متن کامل به مایکی می‌ره تا زمان رو دربیاره و همون‌جا یادآوری ست بشه
  const REMIND_HINT = '\n\nکاربر می‌خواد یادآوری ثبت بشه. زمان و متن رو از حرفش تشخیص بده (عبارت‌هایی مثل «اول وقت»، «آخر هفته»، «بعد از ظهر»، «شب» رو به یک زمان مشخص تبدیل کن) و حتماً یک دستور [[do:remind|YYYY-MM-DD HH:MM|متن]] بذار. متن دستور، پیامیه که سر وقت فرستاده می‌شه: خلاق و مستقیم خطاب به گیرنده‌ها و با لحن خود کاربر بنویسش (ساعت رو حرفی بگو، مثل «ساعت ده و نیمه»)؛ دستور کاربر رو کپی نکن. بعدش با یه جملهٔ خیلی کوتاه تأیید کن. فقط اگه اصلاً هیچ سرنخ زمانی نیست بپرس «چه زمانی؟».';
  async function privateRemind(ctx, arg, strict, owner, direct = null, full = '') {
    if (!reminders) return flash(ctx, 'یادآوری روی این سرور فعال نیست.');
    // یادآوری فقط از مغز مایکی ست می‌شه؛ تحلیل‌گر ساده (RM.parseWhen) فقط وقتی هوش مصنوعی خاموش یا ناموفق باشه پشتیبانه
    let held = '';
    if (!direct && full && String(arg || '').trim().length > 2 && AI.status().on.private) { ctx.aiNoAct = ''; const ok = await aiTurn(ctx, null, full, REMIND_HINT, { skills: [], needAct: 'remind' }); if (ok && ok !== 'noact') return; if (ok === 'noact') held = ctx.aiNoAct || ''; }
    const r = direct || RM.parseWhen(arg, now().getTime());
    if (!r && held) { try { await tg.send(ctx.chat, AI.md(held), undefined, ctx.userMsg ? { reply_to_message_id: ctx.userMsg, allow_sending_without_reply: true } : undefined); } catch (e) { /* ignore */ } return; }
    if (!r) { if (strict) await show(ctx, { text: '<b>⏰ کی یادت بندازم؟</b>\nمثال:\n• یادم بنداز فردا ساعت ۹ جلسه دارم\n• یادم بنداز ۲ ساعت دیگه دارو بخورم\n• یادم بنداز دوشنبه ساعت ۱۰ چک کردن اخبار', kb: [[b('یادآوری‌های من', 'rm'), b('منو', 'm')]] }); return; }
    const res = await reminders.add({ tgId: ctx.tgId, chatId: ctx.chat, text: r.text || 'یادآوری', at: r.at, unlimited: owner });
    if (!res.ok) return show(ctx, { text: res.reason === 'limit' ? '⏰ سقف یادآوری‌های فعالت پر شده (' + res.max + ' تا). چندتا رو پاک کن.' : res.reason === 'far' ? 'یادآوری بیشتر از یک سال بعد ممکن نیست.' : 'متن یادآوری خالیه.', kb: [[b('یادآوری‌های من', 'rm'), b('منو', 'm')]] });
    await show(ctx, { text: '<b>✅ باشه، یادآوری ثبت شد</b>\n🗓 ' + RM.fmtWhen(r.at) + '\n📝 ' + esc(r.text || 'یادآوری'), kb: [[b('یادآوری‌های من', 'rm'), b('منو', 'm')]] });
  }
  async function privateCard(ctx, per) {
    const { doc } = await store.loadDoc(ctx.uid);
    const o = CARD.statsFor(doc, per, ctx.prefs.tz, now());
    const kb = [[b('امروز', 'cd:d'), b('این هفته', 'cd:w'), b('ماه', 'cd:m'), b('کل', 'cd:a')], [b('منو', 'm')]];
    if (!o) return show(ctx, { text: CARD.cardText(null), kb: [[b('ثبت معامله', 't:new:' + d8(J.nowInTz(ctx.prefs.tz, now())), 'success'), b('منو', 'm')]] });
    if (!o.hasData) return show(ctx, { text: CARD.cardText(o), kb });
    let buf = null; try { buf = render && render.card ? await render.card(Object.assign({ foot: botName ? '@' + String(botName).replace(/^@/, '') : 'Surpri3eFX' }, o)) : null; } catch (e) { buf = null; }
    if (buf) { try { await show(ctx, { photo: buf, text: '<b>📊 ' + esc(o.title) + '</b>', kb }); return; } catch (e) { console.error('card photo failed:', e && e.message); } }
    await show(ctx, { text: CARD.cardText(o), kb });
  }
  // متن آزاد در پیوی: کلمه‌های فعال‌ساز، یادآوری، و در نهایت گفتگو با مایکی. true یعنی رسیدگی شد.
  async function natural(ctx, text) {
    const d = W.detect(text, { me: botName, loose: true });
    if (d && d.k === 'settings') { await store.clearState(ctx.tgId); await nav(ctx, 'st'); return true; }
    const aiOn = AI.status().on.private;
    if (!d && !aiOn) return false;
    if (d && d.k === 'ai' && !aiOn) return false;
    const owner = await isAdm(ctx);
    const lim = LIM.checkAction('private', ctx.tgId, 0, owner);
    if (!lim.ok) { if (lim.warn) await flash(ctx, 'یه کم آروم‌تر 😅 چند لحظه بعد دوباره بفرست.'); return true; }
    await store.clearState(ctx.tgId);
    const k = d ? d.k : 'ai';
    LIM.track('private', String(ctx.tgId), 0, k);
    if (k === 'rates') { await nav(ctx, 'rt'); return true; }
    if (k === 'crypto') { await nav(ctx, 'rt:c'); return true; }
    if (k === 'news') { await nav(ctx, 'nx:i:' + W.newsMode(d.arg) + ':M'); return true; }
    if (k === 'sess') { await nav(ctx, 'nx:s'); return true; }
    if (k === 'card') { await privateCard(ctx, CARD.periodOf(d.arg)); return true; }
    if (k === 'remind') { await privateRemind(ctx, d.arg, d.pos !== 'any', owner, null, text); return true; }
    if (k === 'help') { await show(ctx, { text: '<b>📖 راهنما</b>\n\n' + W.guideText({ botUser: botName, flags: null, intro: false }), kb: [[b('منو', 'm')]] }); return true; }
    if (k === 'cal') { await privateCalendar(ctx, /میلادی/.test(text) ? 'g' : 's'); return true; }
    if (!d && /^(گفتگوی تازه|گفتگو تازه|شروع دوباره|از اول)$/.test(W.normText(text))) { aiHist.delete(ctx.tgId); FILES.dropDoc('p' + ctx.tgId); ctx.keepMsg = true; await tg.send(ctx.chat, 'باشه، از اول شروع می‌کنیم 🙌', undefined, ctx.userMsg ? { reply_to_message_id: ctx.userMsg, allow_sending_without_reply: true } : undefined); return true; }
    if (!d && memory) {
      const mc = memCommand(text);
      if (mc) {
        ctx.keepMsg = true; const ro0 = ctx.userMsg ? { reply_to_message_id: ctx.userMsg, allow_sending_without_reply: true } : undefined, sc = 'u:' + ctx.tgId;
        if (mc.k === 'list') await tg.send(ctx.chat, memListText(await memory.list(sc)), undefined, ro0);
        else { const r0 = await memory.del(sc, '*'); await tg.send(ctx.chat, 'حافظه پاک شد (' + r0.n + ' مورد) ✅', undefined, ro0); }
        return true;
      }
    }
    if (!d && /^تحلیل ژورنال(م| من)?$/.test(W.normText(text))) { await nav(ctx, 'ai:j'); return true; }
    // مایکی
    const q = k === 'ai' && d && d.arg ? d.arg : text;
    if (k === 'ai' && d && !d.arg && W.isAiNameOnly(text)) { ctx.keepMsg = true; await tg.send(ctx.chat, 'جانم؟ 🙌 سؤالت رو بپرس؛ دربارهٔ بازار، ترید یا هر موضوع دیگه‌ای.', undefined, ctx.userMsg ? { reply_to_message_id: ctx.userMsg, allow_sending_without_reply: true } : undefined); return true; }
    await aiTurn(ctx, null, q);
    return true;
  }
  async function adminSetWords(ctx, text) {
    if (!(await isAdm(ctx))) { await store.clearState(ctx.tgId); return; }
    const raw = String(text || '').trim();
    const words = /^(حذف|پاک|none)$/i.test(raw) ? [] : raw.split(/[,،\n]+/).map((x) => x.trim()).filter(Boolean);
    await RT.set({ words });
    await store.clearState(ctx.tgId);
    await show(ctx, adminRatesView());
  }
  async function adminRatesTest(ctx) {
    let d = null, err = '';
    try { d = await RT.get({ force: true }); } catch (e) { err = String((e && e.message) || e).slice(0, 80); }
    const st = RT.status(), inf = st.info || {}, er = st.errors || {};
    const line = (n, ok, extra) => n + ': ' + (ok ? 'سالم' + (extra ? '، ' + extra : '') : 'قطع');
    let t = '<b>نتیجهٔ تست منابع</b>' + (inf.ms ? '  (' + inf.ms + ' میلی‌ثانیه)' : '') + '\n\n' +
      line('ارز و طلا', inf.fx && inf.fx.ok, inf.fx && inf.fx.ok ? inf.fx.fiat + ' ارز، ' + inf.fx.gold + ' طلا' : '') + (er.tgju ? '\n<code>' + esc(er.tgju) + '</code>' : '') + '\n' +
      line('تتر', inf.tether && inf.tether.ok, inf.tether && inf.tether.ok ? SRC_FA[inf.tether.src] + '، ' + fmtInt(d && d.usdt ? d.usdt.price : 0) + ' تومان' : '') + (er.tether ? '\n<code>' + esc(er.tether) + '</code>' : '') + '\n' +
      line('ارز دیجیتال', inf.crypto && inf.crypto.ok, inf.crypto && inf.crypto.ok ? inf.crypto.count + ' ارز از ' + esc(inf.crypto.src) : '') + (er.crypto ? '\n<code>' + esc(er.crypto) + '</code>' : '') + (err ? '\n' + esc(err) : '');
    if (d && d.fiat) { const usd = d.fiat.find((x) => x.code === 'USD'); if (usd) t += '\n\nدلار آزاد: <b>' + fmtInt(usd.price) + '</b> تومان' + (usd.manual ? ' (دستی)' : ''); }
    await show(ctx, { text: t, kb: [[bs('دوباره تست', 'ad:rt:test', 'primary'), b('نرخ‌ها', 'ad:rt')]] });
  }

  /* ---------- پنل ادمین: گروه‌ها ---------- */
  const IVS = [30, 60, 120, 180, 360, 720, 1440], ivLabel = (m) => (m < 60 ? m + ' دقیقه' : m === 1440 ? '۱ روز' : (m / 60) + ' ساعت');
  async function adminGroupsView() {
    const list = groups ? await groups.list() : [];
    const t = '<b>گروه‌ها و کانال‌ها</b>\n' + (list.length ? 'یکی رو انتخاب کن تا تنظیماتش باز بشه.' : 'ربات هنوز توی هیچ گروهی نیست. اضافه‌ش کن (برای کانال ادمینش کن)؛ همین‌جا ظاهر می‌شه.');
    const kb = list.slice(0, 20).map((g) => [b((g.active ? '' : '(خارج) ') + (g.title || g.id).slice(0, 26) + (g.mode !== 'off' ? '  ·  خودکار' : ''), 'ad:gr:' + g.id)]);
    kb.push([b('هوش مصنوعی', 'ad:ai'), b('بخش ادمین', 'ad')]);
    return { text: t, kb };
  }
  async function adminGroupView(id) {
    const g = groups ? await groups.get(id) : null;
    if (!g) return { text: 'این گروه توی لیست نیست.', kb: [[b('گروه‌ها', 'ad:gr')]] };
    const KIND = { group: 'گروه', supergroup: 'سوپرگروه', channel: 'کانال' }, SEC = { fiat: 'ارز', gold: 'طلا', crypto: 'ارز دیجیتال' };
    const auto = g.mode === 'off' ? 'خاموش' : g.mode === 'every' ? 'هر ' + ivLabel(g.interval) : 'روزانه ساعت ' + g.times.join('، ') + ' (تهران)';
    const t = '<b>' + esc(g.title || g.id) + '</b>\n' + (KIND[g.kind] || 'گروه') + '  ·  ' + (g.active ? 'ربات عضوه' : 'ربات خارج شده') + '\n\n' +
      'جواب به نرخ ارز: <b>' + onoff(g.enabled) + '</b>\nهوش مصنوعی: <b>' + onoff(g.ai) + '</b>\nارسال خودکار: <b>' + auto + '</b>\nچی فرستاده بشه: <b>' + g.sections.map((k) => SEC[k]).join('، ') + '</b>\nفاصلهٔ ضد اسپم: <b>' + g.cooldown + ' ثانیه</b>\nپاک شدن پیام خودکار قبلی: <b>' + onoff(g.delPrev) + '</b>';
    const tErr = g.err ? '\n\n<b>آخرین خطای ارسال:</b> ' + esc(g.err) : '';
    const kb = [[b('نرخ ارز: ' + onoff(g.enabled), 'ad:grt:' + id + ':en'), b('هوش مصنوعی: ' + onoff(g.ai), 'ad:grt:' + id + ':ai')], [b('ارسال خودکار: ' + (g.mode === 'off' ? 'خاموش' : g.mode === 'every' ? 'فاصله‌ای' : 'ساعت مشخص'), 'ad:grt:' + id + ':mode')]];
    if (g.mode === 'every') kb.push([b('−', 'ad:grt:' + id + ':ivd'), b('هر ' + ivLabel(g.interval), 'noop'), b('+', 'ad:grt:' + id + ':ivu')]);
    if (g.mode === 'daily') kb.push([b('ساعت‌ها: ' + g.times.join('، '), 'ad:grtm:' + id)]);
    kb.push(['fiat', 'gold', 'crypto'].map((k) => b(SEC[k] + ': ' + (g.sections.includes(k) ? 'بله' : 'نه'), 'ad:grt:' + id + ':s:' + k)));
    kb.push([b('اخبار: ' + onoff(g.news), 'ad:grt:' + id + ':nw'), b('سشن: ' + onoff(g.sess), 'ad:grt:' + id + ':ss')]);
    kb.push([b('ضد اسپم: ' + g.cooldown + ' ثانیه', 'ad:grt:' + id + ':cd'), b('پاک کردن قبلی: ' + onoff(g.delPrev), 'ad:grt:' + id + ':dp')]);
    kb.push([bs('ارسال همین الان', 'ad:grs:' + id, 'primary'), b('خروج ربات از گروه', 'ad:grx:' + id)]);
    kb.push([b('گروه‌ها', 'ad:gr'), b('بخش ادمین', 'ad')]);
    return { text: t + tErr, kb };
  }
  async function adminSetTimes(ctx, st, text) {
    if (!(await isAdm(ctx)) || !groups) { await store.clearState(ctx.tgId); return; }
    const times = parseTimes(text);
    if (!times.length) { await flash(ctx, 'ساعت معتبر نبود؛ مثل 09:00, 18:30 بنویس.'); return; }
    await groups.update(st.id, { times });
    await store.clearState(ctx.tgId);
    await show(ctx, await adminGroupView(st.id));
  }

  /* ---------- راهنما ---------- */
  const HELP = '<b>راهنمای ربات</b>\n\n' +
    'دکمه‌های منو همهٔ کارها رو انجام می‌دن؛ لازم نیست اپ رو باز کنی.\n\n' +
    '<b>ثبت سریع با متن</b>\n<code>tp xauusd rr2</code>  ثبت یک TP با RR دو\n<code>sl eurusd</code>  ثبت یک SL\n<code>be gbpusd @10:30</code>  ثبت BE با ساعت\nمی‌تونی اسم استراتژی، <code>#برچسب</code>، <code>lot0.5</code>، <code>fee1.2</code> و تاریخ (<code>2026-10-24</code> یا <code>1405/08/02</code>) هم اضافه کنی.\n\n' +
    '<b>دستورها</b>\n/news اخبار و سشن (فقط تصویر)   /rates نرخ ارز و طلا   /crypto ارز دیجیتال   /menu منو   /today امروز   /week هفته   /stats آمار\n/review مرور هفته   /newweek هفتهٔ جدید   /backtest بکتست\n/lot محاسبه لات   /accounts حساب‌ها   /csv خروجی\n/setups ستاپ‌ها و قوانین   /settings تنظیمات\n/link اتصال به حساب سایت   /unlink جدا کردن\n\n' +
    'عکس چارت: موقع ثبت معامله عکس رو توی همین چت بفرست.';


  /* ---------- عضویت اجباری کانال ---------- */
  async function joinGate(ctx) {
    const cfg = await GV.getCfg();
    if (!cfg.force || !cfg.chan) return false;
    if (await isAdm(ctx)) return false;
    if ((await GV.isMember(tg, ctx.tgId)) !== false) return false; // null (نشد چک کرد) یعنی قفل نمی‌کنیم
    const url = GV.chanUrl(cfg.chan);
    const kb = [...(url ? [[{ text: 'عضویت در کانال', url }]] : []), [bs('عضو شدم', 'fj', 'primary')]];
    const gtext = '🔒 <b>اول عضو کانال ما شو</b>\n\nبرای استفاده از ربات باید توی کانال ' + esc(cfg.chan.replace(/^-?\d+$/, 'ما')) + ' عضو باشی.\nعضو که شدی، دکمهٔ «عضو شدم» رو بزن.';
    try { const r = await tg.send(ctx.chat, gtext, { inline_keyboard: paintKb(kb) }); await remember(ctx, r && r.message_id); }
    catch (e) { console.error('join gate send:', e && e.message); }
    return true;
  }
  /* ---------- قرعه‌کشی ---------- */
  async function gvFlag(adm) { try { const c = await GV.getCfg(); return c.open ? 'open' : adm ? 'trial' : null; } catch (e) { return adm ? 'trial' : null; } }
  const gvKbTmp = new Map(); // tgId -> شناسهٔ پیام دکمهٔ «ارسال شماره»
  async function gvClearKb(ctx) {
    const id = gvKbTmp.get(String(ctx.tgId)); gvKbTmp.delete(String(ctx.tgId));
    try { const r = await tg.send(ctx.chat, 'انجام شد', null, { reply_markup: { remove_keyboard: true } }); if (r && r.message_id) setTimeout(() => { Promise.resolve(tg.del(ctx.chat, r.message_id)).catch(() => {}); }, 800); } catch (e) { /* ignore */ }
    if (id) { try { await tg.del(ctx.chat, id); } catch (e) { /* ignore */ } }
  }
  /* ---------- افزایش شانس (رفرال) ---------- */
  async function gvUi() { try { return await GV.getUi(); } catch (e) { return GV.UI_DEF; } }
  async function grFlag(adm) { try { const c = await GV.getCfg(); return c.refOpen ? 'open' : adm ? 'trial' : null; } catch (e) { return adm ? 'trial' : null; } }
  const faN = (x) => String(x).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const grLink = (id) => 'https://t.me/' + (String(botName || '').replace(/^@/, '') || 'Surpri3eAGbot') + '?start=' + GV.refCode(id);
  async function grHome(ctx) {
    const adm = await isAdm(ctx), ui = await gvUi();
    if (!(await grFlag(adm))) return show(ctx, note('این بخش هنوز باز نشده.'));
    let n = 0, dbErr = false;
    try { n = await GV.refCount(ctx.tgId); } catch (e) { dbErr = true; console.error('ref count:', e && e.message); }
    const g = ui.refGoal, k = Math.min(n, g);
    const bar = '▰'.repeat(k) + '▱'.repeat(g - k);
    const t = esc(ui.refBanner) + '\n\n━━━━━━━━━━━━\n' + (dbErr ? 'شمارش دعوت‌ها الان در دسترس نیست.' : 'دعوت‌های تو   <b>' + faN(n) + '</b> از ' + faN(g) + '\n<code>' + bar + '</code>' + (n >= g ? '\n\n🎉 به هدف رسیدی؛ ادامه بده تا شانست بیشتر هم بشه.' : ''));
    const share = 'https://t.me/share/url?url=' + encodeURIComponent(grLink(ctx.tgId)) + '&text=' + encodeURIComponent(ui.refShareTop + '\n\n' + ui.refShareEnd);
    return show(ctx, { text: t, kb: [[{ text: 'ارسال به دوستان', url: share }], [bs('دریافت پیام دعوت', 'gr:m', 'primary')], [b('قرعه‌کشی', 'gv')]] });
  }
  async function grMsg(ctx) {
    if (!(await grFlag(await isAdm(ctx)))) return;
    const ui = await gvUi();
    const text = esc(ui.refShareTop) + '\n<a href="' + grLink(ctx.tgId) + '">' + esc(ui.refLinkText) + '</a>\n\n' + esc(ui.refShareEnd);
    try { await tg.send(ctx.chat, text); } catch (e) { console.error('ref msg:', e && e.message); return 'ارسال نشد'; }
    return 'پیام دعوت فرستاده شد؛ فوروردش کن برای دوستات';
  }
  async function refDone(tgId) {
    try {
      const r = await GV.refConfirm(tgId);
      if (!r) return;
      const ui = await gvUi();
      if (r.count === ui.refGoal) await tg.send(r.inviter, esc(ui.refCongrats));
    } catch (e) { console.error('ref confirm:', e && e.message); }
  }
  async function gvHome(ctx) {
    const cfg = await GV.getCfg(), adm = await isAdm(ctx), ui = await gvUi();
    if (!adm && !cfg.open) return show(ctx, note('این بخش هنوز باز نشده.'));
    let e = null;
    try { e = await GV.getEntry(ctx.tgId); } catch (er) { console.error('gv entry:', er && er.message); return show(ctx, note('الان ثبت‌نام ممکن نیست؛ چند دقیقهٔ دیگه دوباره امتحان کن.')); }
    const gr = await grFlag(adm), grRow = gr ? [[bs(ui.refBtn + (gr === 'trial' ? ' (آزمایشی)' : ''), 'gr', 'success')]] : [];
    let T = null; try { T = await timerState(adm); } catch (er) { T = null; }
    const timerRows = [];
    if (T && T.vis && T.started && T.wn.list.length && (T.wn.pub || adm)) timerRows.push([bs('برندگان قرعه‌کشی', 'gv:w', 'success')]);
    const body = e
      ? '<b>' + esc(cfg.title) + '</b>\n\nثبت‌نامت انجام شده\nاسم   <b>' + esc(e.name) + '</b>\nشماره   <code>' + esc(e.phone) + '</code>\nایمیل   <code>' + esc(e.email) + '</code>\n\n' + esc(ui.doneText)
      : '<b>' + esc(cfg.title) + '</b>\n\n' + esc(ui.intro);
    const kb = e ? [...timerRows, ...grRow, [b('ویرایش اطلاعات', 'gv:go')], [b('منو', 'm')]] : [[bs(ui.startBtn, 'gv:go', 'success')], ...timerRows, ...grRow, [b('منو', 'm')]];
    if (T && T.vis) {
      const id = await show(ctx, { text: liveBlock(T.tm, T.wn) + '\n\n' + body, kb });
      liveReg(ctx, id, T, body);
      return id;
    }
    return show(ctx, { text: body, kb });
  }
  async function gvWinnersView(ctx) {
    const adm = await isAdm(ctx), wn = await GV.getWinners();
    if (!wn.list.length || (!wn.pub && !adm)) return show(ctx, note('نتایج هنوز اعلام نشده.'));
    const t = '🏆 <b>برندگان قرعه‌کشی</b>' + (wn.pub ? '' : '   (پیش‌نمایش ادمین)') + '\n━━━━━━━━━━━━\n' + wn.list.slice(0, 60).map((w, i) => faN(i + 1) + '. ' + winLine(w, false)).join('\n') + '\n━━━━━━━━━━━━\nتبریک به برنده‌ها! پیام هماهنگی جایزه از همین ربات برای برنده‌ها فرستاده می‌شه.';
    return show(ctx, { text: t, kb: [[bs('دیدن رولت قرعه‌کشی', 'gv:rp', 'primary')], [b('قرعه‌کشی', 'gv'), b('منو', 'm')]] });
  }
  async function gvStart(ctx) {
    await setState(ctx, { k: 'gv', await: 'phone' });
    await show(ctx, { text: '<b>مرحلهٔ ۱ از ۳   شماره</b>\n\nدکمهٔ «ارسال شماره من» که پایین صفحه اومده رو بزن تا شمارهٔ تلگرامت مستقیم ارسال بشه.', kb: [[b('انصراف', 'gv:x')]] });
    try {
      const r = await tg.send(ctx.chat, 'برای ارسال شماره، دکمهٔ زیر رو بزن', null, { reply_markup: { keyboard: [[{ text: 'ارسال شماره من', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
      if (r && r.message_id) gvKbTmp.set(String(ctx.tgId), r.message_id);
    } catch (e) { /* ignore */ }
  }
  async function gvContact(ctx, m, st) {
    if (!st || st.k !== 'gv' || st.await !== 'phone') return;
    const c = m.contact || {};
    if (c.user_id && String(c.user_id) !== String(m.from.id)) { await flash(ctx, 'فقط شمارهٔ خودت رو بفرست (با همون دکمه).'); return; }
    const ph = GV.cleanPhone(c.phone_number);
    if (!ph) { await flash(ctx, 'شماره معتبر نبود؛ دوباره با دکمه بفرست.'); return; }
    ctx.keepMsg = false;
    await gvClearKb(ctx);
    await setState(ctx, { k: 'gv', await: 'name', phone: ph });
    await show(ctx, { text: '<b>مرحلهٔ ۲ از ۳   اسم</b>\n\nاسمت رو بنویس و بفرست.', kb: [[b('انصراف', 'gv:x')]] });
  }
  async function gvAnswer(ctx, st, text, m) {
    const a = st.await;
    if (a === 'phone') { await flash(ctx, 'شماره رو فقط با دکمهٔ «ارسال شماره من» بفرست.'); return; }
    if (a === 'name') {
      const nm = GV.cleanName(text);
      if (nm.length < 2) { await flash(ctx, 'اسم کوتاهه؛ دوباره بنویس.'); return; }
      await setState(ctx, { k: 'gv', await: 'email', phone: st.phone, name: nm });
      return show(ctx, { text: '<b>مرحلهٔ ۳ از ۳   ایمیل</b>\n\nایمیلت رو بنویس و بفرست.', kb: [[b('انصراف', 'gv:x')]] });
    }
    if (a === 'email') {
      const em = String(text || '').trim().toLowerCase();
      if (!GV.validEmail(em)) { await flash(ctx, 'ایمیل درست نیست؛ دوباره بنویس.'); return; }
      try { await GV.saveEntry({ tg: ctx.tgId, phone: st.phone, name: st.name, email: em, username: m && m.from && m.from.username }); }
      catch (e) { console.error('gv save:', e && e.message); await flash(ctx, 'الان ثبت نشد؛ چند لحظهٔ دیگه همین ایمیل رو دوباره بفرست.'); return; }
      await store.clearState(ctx.tgId);
      return show(ctx, { text: '<b>ثبت شد</b>\n\nاسم   <b>' + esc(st.name) + '</b>\nشماره   <code>' + esc(st.phone) + '</code>\nایمیل   <code>' + esc(em) + '</code>\n\nتو وارد قرعه‌کشی شدی؛ نتیجه رو همین‌جا از ربات اعلام می‌کنیم.', kb: [[b('منو', 'm')]] });
    }
  }

  // مدیریت آموزش انگلیسی (فقط ادمین، توی پنل لوموس): باز/بسته بودن برای کاربرها + مقایسهٔ پیشرفت کاربرها
  async function adminEnglish(ctx, a) {
    if (a[0] === 'o') await EN.setOpen(!(await EN.isOpen()));
    const open = await EN.isOpen();
    let rows = [], err = false;
    try { rows = (await EN.compareUsers()).slice(0, 15); } catch (e) { err = true; }
    let t = '<b>آموزش انگلیسی؛ مدیریت</b>\n\nدسترسی کاربران: <b>' + (open ? 'باز' : 'بسته') + '</b>\n\n<b>مقایسهٔ پیشرفت کاربرها</b>';
    if (err) t += '\nالان دیتابیس جواب نداد؛ کمی بعد دوباره امتحان کن.';
    else if (!rows.length) t += '\nهنوز کسی شروع نکرده.';
    rows.forEach((r, i) => { t += '\n' + (i + 1) + '. <code>' + r.id + '</code>  ·  ' + r.lvl + '  ·  امتیاز ' + EN.fa(r.xp) + '  ·  ' + EN.fa(r.streak) + ' روز پشت‌سرهم  ·  ' + EN.fa(r.words) + ' کلمه' + (r.last ? '  ·  آخرین فعالیت ' + r.last : '') + (r.on ? '  ·  ارسال روزانه' : ''); });
    return show(ctx, { text: t, kb: [[b('دسترسی کاربران: ' + (open ? 'باز (بستن)' : 'بسته (باز کردن)'), 'ad:en:o', open ? 'success' : 'danger')], [b('بازخوانی', 'ad:en')], [b('منو', 'm')]] });
  }
  const SPARK = '▁▂▃▄▅▆▇█';

  /* ---------- تبلیغات سایت (لوموس) ---------- */
  const adsDays = (n) => (n > 0 ? n + ' روز' : 'بدون محدودیت');
  async function adminAds(ctx, a) {
    const act = a[0], id = a[1];
    const home = async () => {
      const c = await ADS.getCfg(), now = Date.now();
      let t = '<b>تبلیغات سایت</b>\nنوار تبلیغ بالای صفحهٔ اصلی سایت؛ وضعیت: <b>' + (c.on ? 'روشن' : 'خاموش') + '</b>\n\n';
      if (!c.items.length) t += 'هنوز بنری نداری. «بنر جدید» رو بزن.\n';
      const kb = [];
      for (const [ix, x] of c.items.entries()) {
        const st = await ADS.statOf(x.id), live = ADS.isLive(x, now);
        t += (live ? '▪️ ' : '▫️ ') + '<b>' + 'بنر ' + (ix + 1) + '</b>   ' + (x.off ? 'متوقف' : live ? 'فعال' : 'تموم‌شده') + '\nمدت باقی‌مانده: ' + ADS.leftText(x, now) + '   ·   بازدید ' + (st.v || 0) + '   ·   کلیک ' + (st.c || 0) + '\n\n';
        kb.push([b('بنر ' + (ix + 1) + (live ? '' : '  (غیرفعال)'), 'ad:ads:i:' + x.id)]);
      }
      t += 'وقتی بنر فعالی نباشه، نوار «جای تبلیغ شما» نمایش داده می‌شه (' + (c.sellOn ? 'روشن' : 'خاموش') + ').';
      kb.unshift([bs('بنر جدید', 'ad:ads:n', 'success')]);
      kb.push([(c.on ? bs : b)('نوار تبلیغ: ' + (c.on ? 'روشن' : 'خاموش'), 'ad:ads:on', c.on ? 'success' : undefined), b('نوار «جای تبلیغ شما»: ' + (c.sellOn ? 'روشن' : 'خاموش'), 'ad:ads:sl')]);
      kb.push([b('شمارندهٔ آنلاین: ' + ({ sim: 'نمایشی', real: 'واقعی', off: 'خاموش' }[c.online || 'sim']), 'ad:ads:ol')]);
      kb.push([b('متن نوار فروش', 'ad:ads:st'), b('متن دکمه', 'ad:ads:sb')], [b('لینک تماس برای رزرو', 'ad:ads:ct'), b('سرعت چرخش: ' + c.rot + ' ثانیه', 'ad:ads:rot')]);
      kb.push([b('بخش ادمین', 'ad')]);
      return show(ctx, { text: t, kb });
    };
    if (!act) return home();
    if (act === 'on') { const c = await ADS.getCfg(); await ADS.setCfg({ on: !c.on }); return home(); }
    if (act === 'sl') { const c = await ADS.getCfg(); await ADS.setCfg({ sellOn: !c.sellOn }); return home(); }
    if (act === 'ol') { const c = await ADS.getCfg(), L = ['sim', 'real', 'off']; await ADS.setCfg({ online: L[(L.indexOf(c.online || 'sim') + 1) % 3] }); return home(); }
    if (act === 'rot') { const c = await ADS.getCfg(), L = [4, 6, 8, 12]; await ADS.setCfg({ rot: L[(L.indexOf(c.rot) + 1) % L.length] }); return home(); }
    if (act === 'n') {
      await setState(ctx, { k: 'adad', await: 'ad', step: 'photo', d: {}, chat: ctx.chat });
      return show(ctx, { text: '<b>بنر جدید - مرحلهٔ ۱ از ۳</b>\n\nعکس بنر رو بفرست. بهتره افقی و با نسبت ۳ به ۱ باشه (مثلاً ۱۲۰۰ در ۴۰۰ پیکسل).', kb: [[b('انصراف', 'ad:ads')]] });
    }
    if (act === 'st' || act === 'sb' || act === 'ct') {
      await setState(ctx, { k: 'adad', await: 'ad', step: act, chat: ctx.chat });
      const q = { st: 'متن نوار «جای تبلیغ شما» رو بفرست (حداکثر ۹۰ حرف).', sb: 'متن دکمهٔ نوار رو بفرست؛ مثلاً: رزرو تبلیغ', ct: 'لینک تماس برای رزرو تبلیغ رو بفرست؛ مثل <code>@youraccount</code> یا یک لینک https. برای حذف بنویس: <code>حذف</code>' }[act];
      return show(ctx, { text: '<b>تنظیم نوار فروش</b>\n\n' + q, kb: [[b('انصراف', 'ad:ads')]] });
    }
    const c = await ADS.getCfg(), x = c.items.find((i) => i.id === id);
    if (!x) return home();
    if (act === 't') { await ADS.toggleItem(id); return adminAds(ctx, ['i', id]); }
    if (act === 'x') { await ADS.delItem(id); return home(); }
    if (act === 'e') { await ADS.extend(id, +a[2] || 7); return adminAds(ctx, ['i', id]); }
    if (act === 'i') {
      const st = await ADS.statOf(id), live = ADS.isLive(x);
      const t = '<b>بنر</b>\n\nوضعیت: ' + (x.off ? 'متوقف' : live ? 'فعال' : 'تموم‌شده') + '\nمدت باقی‌مانده: ' + ADS.leftText(x) + '\nلینک: ' + esc(x.link || 'ندارد') + '\nبازدید: ' + (st.v || 0) + '   ·   کلیک: ' + (st.c || 0);
      return show(ctx, { text: t, kb: [[b(x.off ? 'فعال کردن' : 'توقف', 'ad:ads:t:' + id), b('حذف', 'ad:ads:x:' + id)], [b('تمدید ۷ روز', 'ad:ads:e:' + id + ':7'), b('تمدید ۳۰ روز', 'ad:ads:e:' + id + ':30')], [b('تبلیغات سایت', 'ad:ads')]] });
    }
    return home();
  }
  async function adAdAnswer(ctx, st, text, m) {
    if (!(await store.isAdmin(ctx.tgId))) { await store.clearState(ctx.tgId); return; }
    const cancel = [[b('انصراف', 'ad:ads')]];
    const ask = async (nst, t) => { await setState(ctx, Object.assign({}, st, nst, { k: 'adad', await: 'ad', chat: ctx.chat })); return show(ctx, { text: t, kb: cancel }); };
    const tx = String(text || '').trim();
    if (st.step === 'st' || st.step === 'sb' || st.step === 'ct') {
      if (!tx) return flash(ctx, 'متن خالیه.');
      if (st.step === 'ct') { const l = /^(حذف|-)$/.test(tx) ? '' : ADS.normLink(tx); if (tx && !l && !/^(حذف|-)$/.test(tx)) return flash(ctx, 'لینک درست نیست؛ مثل @youraccount یا https://... بفرست.'); await ADS.setCfg({ contact: l }); }
      else await ADS.setCfg(st.step === 'st' ? { sellText: tx.slice(0, 90) } : { sellBtn: tx.slice(0, 24) });
      await store.clearState(ctx.tgId); await flash(ctx, 'ذخیره شد.'); return adminAds(ctx, []);
    }
    const d = Object.assign({}, st.d || {});
    if (st.step === 'photo') {
      if (m && (m.photo || (m.document && /^image\//.test(m.document.mime_type || '')))) d.fid = m.photo ? m.photo[m.photo.length - 1].file_id : m.document.file_id;
      else return flash(ctx, 'یک عکس بفرست.');
      return ask({ step: 'link', d }, '<b>بنر جدید - مرحلهٔ ۲ از ۳</b>\n\nلینکی که با کلیک روی بنر باز می‌شه رو بفرست (https یا @آیدی تلگرام). اگه لینک نمی‌خوای: <code>-</code>');
    }
    if (st.step === 'link') {
      if (tx === '-') d.link = ''; else { const l = ADS.normLink(tx); if (!l) return flash(ctx, 'لینک درست نیست؛ باید https://... یا @آیدی باشه.'); d.link = l; }
      return ask({ step: 'days', d }, '<b>بنر جدید - مرحلهٔ ۳ از ۳</b>\n\nمدت نمایش بنر چند روزه؟ فقط عدد بفرست (مثلاً <code>7</code>). برای بدون محدودیت: <code>0</code>');
    }
    if (st.step === 'days') {
      const n = parseInt(String(tx).replace(/[۰-۹]/g, (c) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)), 10);
      if (!(n >= 0 && n <= 365)) return flash(ctx, 'یک عدد بین ۰ تا ۳۶۵ بفرست.');
      try { await ADS.addItem({ fid: d.fid, link: d.link, days: n }); } catch (e) { await store.clearState(ctx.tgId); await flash(ctx, 'حداکثر ۸ بنر می‌تونی داشته باشی؛ یکی رو حذف کن.'); return adminAds(ctx, []); }
      await store.clearState(ctx.tgId); await flash(ctx, 'بنر ثبت شد و تا ' + adsDays(n) + ' نمایش داده می‌شه.');
      return adminAds(ctx, []);
    }
  }
  function fjStatus(on) {
    const st = GV.gateStatus();
    if (st.fails && st.errAt > st.okAt) return '\n\n⚠️ آخرین بررسی عضویت خطا داد و تا درست نشه کاربرها قفل نمی‌شن:\n<code>' + esc(st.err) + '</code>\nمعمولاً یعنی ربات توی کانال ادمین نیست یا آیدی کانال اشتباهه.';
    return on && st.okAt ? '\n\nآخرین بررسی عضویت: سالم' : '';
  }
  async function adminFj(ctx, a) {
    const act = a[0];
    if (act === 't') { const c = await GV.getCfg(); if (!c.force && !c.chan) return 'اول کانال رو تنظیم کن'; await GV.setCfg({ force: !c.force }); }
    else if (act === 'ch') { await setState(ctx, { k: 'adgvc', await: 'chan', chat: ctx.chat }); return show(ctx, { text: '<b>کانال عضویت اجباری</b>\n\nآیدی کانال رو بفرست؛ مثل <code>@mychannel</code>\nشرط: ربات باید توی اون کانال ادمین باشه (برای چک کردن عضویت).', kb: [[b('انصراف', 'ad:fj')]] }); }
    await store.clearState(ctx.tgId);
    const cfg = await GV.getCfg(), on = !!(cfg.force && cfg.chan);
    return show(ctx, { text: '<b>عضویت اجباری</b>\n\nوقتی روشن باشه، هر کاربر قبل از استفاده از ربات باید عضو کانال تو باشه؛ اگه نباشه پیام عضویت می‌گیره.\n\nوضعیت   <b>' + (on ? 'روشن' : 'خاموش') + '</b>\nکانال   <b>' + (cfg.chan ? esc(cfg.chan) : 'تنظیم نشده') + '</b>' + fjStatus(on), kb: [
      [(on ? bs : b)('عضویت اجباری: ' + (on ? 'روشن' : 'خاموش'), 'ad:fj:t', on ? 'success' : undefined)],
      [b('تنظیم کانال', 'ad:fj:ch')],
      [b('منو', 'm')]
    ] });
  }
  const TM_MODE = { off: 'خاموش', trial: 'آزمایشی (فقط ادمین)', open: 'باز برای همه' };
  const UI_FIELDS = [['menuBtn', 'نام دکمهٔ قرعه‌کشی توی منو'], ['title', 'عنوان قرعه‌کشی'], ['intro', 'متن معرفی قبل از ثبت‌نام'], ['startBtn', 'نام دکمهٔ شروع ثبت‌نام'], ['doneText', 'متن بعد از ثبت‌نام'], ['winMsg', 'پیام تبریک برنده'], ['refBtn', 'نام دکمهٔ افزایش شانس'], ['refGoal', 'تعداد دعوت هدف'], ['refBanner', 'متن بنر افزایش شانس'], ['refShareTop', 'پیام دعوت؛ بالای لینک'], ['refLinkText', 'نوشتهٔ لینک رفرال'], ['refShareEnd', 'پیام دعوت؛ پایین لینک'], ['refCongrats', 'پیام تبریک دعوت‌ها']];
  const tehranFa = (ms) => { try { return new Date(ms).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return String(ms); } };
  const leftFa = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return [d ? faN(d) + ' روز' : '', h ? faN(h) + ' ساعت' : '', faN(m) + ' دقیقه'].filter(Boolean).join(' و '); };
  async function timerState(adm) { // { vis, tm, left, started, wn }
    const tm = await GV.getTimer(), wn = await GV.getWinners();
    const vis = !!tm.startAt && (tm.mode === 'open' || (tm.mode === 'trial' && adm));
    const left = tm.startAt - now().getTime();
    return { vis, tm, left, started: tm.startAt > 0 && left <= 0, wn };
  }
  // تایمر زنده: متن پیام هر چند ثانیه ویرایش می‌شه (بدون عکس)؛ نوار پیشرفت و ثانیه‌شمار
  const liveMsgs = new Map(); // tgId -> { chat, id, tm, wn, body, kb, born, last, tick }
  function liveBlock(tm, wn) {
    const left = tm.startAt - now().getTime();
    if (left <= 0) return '🏁 <b>' + esc(wn && wn.list && wn.list.length ? 'نتایج قرعه‌کشی اعلام شد' : tm.doneSub) + '</b>';
    const s = Math.floor(left / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    const total = tm.since > 0 && tm.startAt > tm.since ? tm.startAt - tm.since : 30 * 86400e3;
    const frac = Math.min(1, Math.max(0, 1 - left / total)), N = 20, fill = Math.round(frac * N);
    const p2 = (n) => faN(String(n).padStart(2, '0'));
    return '⏳ <b>' + p2(d) + '</b> روز   <b>' + p2(h) + '</b> ساعت   <b>' + p2(m) + '</b> دقیقه\n<code>' + '▰'.repeat(fill) + '▱'.repeat(N - fill) + '</code>   ' + faN(Math.round(frac * 100)) + '٪';
  }
  function liveReg(ctx, id, T, body) {
    if (!id || !T || !T.vis || T.started) return;
    if (liveMsgs.size > 400) liveMsgs.delete(liveMsgs.keys().next().value);
    liveMsgs.set(String(ctx.tgId), { chat: ctx.chat, id, tm: T.tm, wn: T.wn, body, kb: ctx.lastKb, born: Date.now(), last: Date.now(), txt: '' });
  }
  let liveBusy = false, livePause = 0;
  async function liveTick() {
    if (liveBusy || Date.now() < livePause || !liveMsgs.size) return;
    liveBusy = true;
    try {
      let n = 0;
      for (const [k, v] of Array.from(liveMsgs)) {
        const t = Date.now(), age = t - v.born, every = age < 1800e3 ? 10000 : 60000;
        if (age > 6 * 3600e3) { liveMsgs.delete(k); continue; }
        if (t - v.last < every) continue;
        v.last = t;
        const text = liveBlock(v.tm, v.wn) + '\n\n' + v.body, over = v.tm.startAt <= now().getTime();
        if (text === v.txt && !over) continue; // چیزی عوض نشده (فقط هر دقیقه عدد عوض می‌شه)
        v.txt = text;
        if (n++ >= 20) break;
        if (liveMsgs.get(k) !== v) continue; // کاربر همین الان دکمه‌ای زد؛ صفحهٔ تازه رو با تایمر قدیمی نمی‌پوشونیم
        try { await tg.edit(v.chat, v.id, text, v.kb); }
        catch (er) {
          const msg = String(er && er.message);
          if (/not modified/i.test(msg)) { /* همون متن */ }
          else if (/too many|retry after|429/i.test(msg)) { const r = /retry after (\d+)/i.exec(msg); livePause = Date.now() + ((r ? +r[1] : 5) + 1) * 1000; v.txt = ''; break; }
          else liveMsgs.delete(k);
        }
        if (over) liveMsgs.delete(k);
      }
    } finally { liveBusy = false; }
  }
  const liveTimer = setInterval(() => { liveTick().catch(() => {}); }, 1000);
  if (liveTimer.unref) liveTimer.unref();
  async function adminGvTimer(ctx, a) {
    const act = a[0];
    if (act === 'm') { const c = await GV.getTimer(); await GV.setTimer({ mode: c.mode === 'off' ? 'trial' : c.mode === 'trial' ? 'open' : 'off' }); }
    else if (act === 't') { await setState(ctx, { k: 'adgvt', await: 'when' }); return show(ctx, { text: '<b>زمان شروع قرعه‌کشی</b>\n\nبنویس مثل:\n<code>۲۰ روز ساعت ۱۸:۳۰</code>\nیا تاریخ میلادی:\n<code>2026-12-30 18:30</code>\n\nساعت به وقت تهرانه.', kb: [[b('انصراف', 'ad:gv:tm')]] }); }
    else if (act === 'd') { await setState(ctx, { k: 'adgvt', await: 'doneSub' }); const c = await GV.getTimer(); return show(ctx, { text: '<b>نوشتهٔ بعد از رسیدن زمان (وقتی هنوز برنده‌ای ثبت نشده)</b>\n\nفعلی: ' + esc(c.doneSub) + '\n\nمتن تازه رو بفرست (حداکثر ۶۰ حرف).', kb: [[b('انصراف', 'ad:gv:tm')]] }); }
    else if (act === 'x') { await GV.setTimer({ startAt: 0 }); }
    else if (act === 'p') {
      const T = await timerState(true);
      if (!T.tm.startAt) return 'اول زمان رو تنظیم کن';
      const body = 'پیش‌نمایش تایمر؛ همین‌طور زنده برای کاربرها نشون داده می‌شه';
      const id = await show(ctx, { text: liveBlock(T.tm, T.wn) + '\n\n' + body, kb: [[b('تایمر', 'ad:gv:tm')]] });
      liveReg(ctx, id, Object.assign({}, T, { vis: true }), body);
      return;
    }
    await store.clearState(ctx.tgId);
    const tm = await GV.getTimer(), left = tm.startAt - now().getTime();
    let t = '<b>تایمر قرعه‌کشی</b>\n━━━━━━━━━━━━\nوضعیت   <b>' + TM_MODE[tm.mode] + '</b>\n';
    t += tm.startAt ? 'شروع   <b>' + esc(tehranFa(tm.startAt)) + '</b>\n' + (left > 0 ? 'مونده   <b>' + leftFa(left) + '</b>' : 'زمانش رسیده') : 'زمان تنظیم نشده';
    t += '\n\nنوشتهٔ بعد از پایان   ' + esc(tm.doneSub) + '\n\nتایمر داخل بخش قرعه‌کشی ربات به‌صورت نوار زنده نشون داده می‌شه؛ «آزمایشی» یعنی فقط تو می‌بینی.';
    return show(ctx, { text: t, kb: [
      [bs('وضعیت: ' + TM_MODE[tm.mode], 'ad:gv:tm:m', tm.mode === 'open' ? 'success' : tm.mode === 'trial' ? 'primary' : undefined)],
      [bs('تنظیم زمان', 'ad:gv:tm:t', 'primary'), b('پیش‌نمایش', 'ad:gv:tm:p')],
      [b('نوشتهٔ بعد از پایان', 'ad:gv:tm:d')],
      ...(tm.startAt ? [[b('حذف زمان', 'ad:gv:tm:x')]] : []),
      [b('قرعه‌کشی', 'ad:gv'), b('منو', 'm')]
    ] });
  }
  async function gvTimerAnswer(ctx, st, text) {
    if (st.await === 'when') {
      const t = GV.parseWhen(text, now().getTime());
      if (!t) { await flash(ctx, 'زمان رو نفهمیدم؛ مثل «۲۰ روز ساعت ۱۸:۳۰» یا «2026-12-30 18:30» بنویس (باید آینده باشه).'); return; }
      await GV.setTimer({ startAt: t });
    } else if (st.await === 'doneSub') await GV.setTimer({ doneSub: text });
    await store.clearState(ctx.tgId);
    return adminGvTimer(ctx, []);
  }
  async function adminGvUi(ctx, a) {
    if (a[0] === 'f') {
      const f = UI_FIELDS.find((x) => x[0] === a[1]); if (!f) return adminGvUi(ctx, []);
      const ui = await gvUi(), cfg = await GV.getCfg(), cur = f[0] === 'title' ? cfg.title : ui[f[0]];
      await setState(ctx, { k: 'adgvu', await: 'text', key: f[0] });
      return show(ctx, { text: '<b>' + f[1] + '</b>\n\nفعلی:\n' + esc(cur) + '\n\nمتن تازه رو بفرست.\nبرای برگشتن به متن پیش‌فرض بنویس: <code>پیش‌فرض</code>', kb: [[b('انصراف', 'ad:gv:ui')]] });
    }
    await store.clearState(ctx.tgId);
    const rows = []; for (let i = 0; i < UI_FIELDS.length; i += 2) rows.push(UI_FIELDS.slice(i, i + 2).map((x) => b(x[1], 'ad:gv:ui:f:' + x[0])));
    return show(ctx, { text: '<b>متن‌ها و نام دکمه‌های قرعه‌کشی</b>\n\nروی هر کدوم بزنی، متن تازه‌ش رو می‌فرستی.', kb: [...rows, [b('قرعه‌کشی', 'ad:gv'), b('منو', 'm')]] });
  }
  async function gvUiAnswer(ctx, st, text) {
    const key = st.key, v = String(text || '').trim(), def = v === 'پیش‌فرض' || v === 'پیشفرض';
    if (key === 'title') await GV.setCfg({ title: def ? 'قرعه‌کشی حساب پراپ' : v.replace(/[<>]/g, '').slice(0, 60) });
    else await GV.setUi({ [key]: def ? '' : v });
    await store.clearState(ctx.tgId);
    return adminGvUi(ctx, []);
  }
  const winLine = (w, full) => esc(w.name || '—') + (full ? (w.email ? '   <code>' + esc(w.email) + '</code>' : '') + (w.phone ? '   <code>' + esc(w.phone) + '</code>' : '') : (w.phone ? '   ' + esc(GV.maskPhone(w.phone)) : (w.email ? '   ' + esc(GV.maskEmail(w.email)) : '')));
  async function adminGvWinners(ctx, a) {
    const act = a[0];
    if (act === 'r') { await setState(ctx, { k: 'adgvw', await: 'list' }); return show(ctx, { text: '<b>دریافت برندگان</b>\n\nلیست برنده‌ها رو بفرست؛ هر خط یک نفر با <b>اسم، ایمیل و شماره تلفن</b> (با ویرگول یا فاصله جدا کن):\n\n<code>علی رضایی, ali@gmail.com, 09123456789\nمریم کریمی, maryam@gmail.com, 09351234567</code>\n\nلیست قبلی با این جایگزین می‌شه.', kb: [[b('انصراف', 'ad:gv:wn')]] }); }
    if (act === 'p') { const w = await GV.getWinners(); await GV.setWinners({ pub: !w.pub }); }
    else if (act === 'd') { await GV.setWinners({ list: [], pub: false }); }
    else if (act === 'm') {
      const w = await GV.getWinners(); let ms = [], sent = 0;
      try { ms = await GV.matchWinners(w.list); } catch (e) { return 'دیتابیس جواب نداد'; }
      const msg = esc((await gvUi()).winMsg);
      for (const m of ms) { if (!m) continue; try { await tg.send(m.tg_id, msg); sent++; } catch (e) { /* ignore */ } }
      return 'پیام برای ' + sent + ' نفر از ' + w.list.length + ' برنده ارسال شد';
    }
    await store.clearState(ctx.tgId);
    const w = await GV.getWinners();
    let t = '<b>برندگان قرعه‌کشی</b>\n━━━━━━━━━━━━\n';
    t += w.list.length ? w.list.slice(0, 40).map((x, i) => faN(i + 1) + '. ' + winLine(x, true)).join('\n') + (w.list.length > 40 ? '\nو ' + faN(w.list.length - 40) + ' نفر دیگه' : '') : 'هنوز لیستی نگرفتم.';
    t += '\n━━━━━━━━━━━━\nنمایش برای کاربرها   <b>' + (w.pub ? 'منتشر شده' : 'منتشر نشده') + '</b>\nکاربرها فقط اسم و شمارهٔ ماسک‌شده می‌بینن.';
    return show(ctx, { text: t.slice(0, 3900), kb: [
      [bs('دریافت برندگان (فرستادن لیست)', 'ad:gv:wr', 'danger')],
      ...(w.list.length ? [[bs(w.pub ? 'برداشتن از نمایش کاربرها' : 'انتشار برای کاربرها', 'ad:gv:wp', w.pub ? undefined : 'success')], [b('پیام تبریک به برنده‌ها', 'ad:gv:wm'), b('حذف لیست', 'ad:gv:wd')]] : []),
      [b('قرعه‌کشی', 'ad:gv'), b('منو', 'm')]
    ] });
  }
  async function gvWinnersAnswer(ctx, text) {
    const list = GV.parseWinners(text);
    if (!list.length) { await flash(ctx, 'چیزی نفهمیدم؛ هر خط یک نفر: اسم، ایمیل، شماره.'); return; }
    await GV.setWinners({ list, pub: false });
    await store.clearState(ctx.tgId);
    let info = '';
    try { const ms = await GV.matchWinners(list); info = '\n\n' + faN(ms.filter(Boolean).length) + ' نفر از ' + faN(list.length) + ' برنده توی ثبت‌نامی‌های ربات پیدا شدن (برای پیام تبریک).'; } catch (e) { /* ignore */ }
    const bad = list.filter((x) => !x.email || !x.phone || !x.name).length;
    await flash(ctx, faN(list.length) + ' برنده ثبت شد' + (bad ? ' (' + faN(bad) + ' مورد ناقصه)' : '') + '.');
    return adminGvWinners(ctx, []);
  }
  // رولت قرعه‌کشی: اسم همهٔ ثبت‌نامی‌ها یکی‌یکی رد می‌شه و آخرش روی برنده‌هایی که ادمین داده قفل می‌شه
  let drawBusy = false;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const shuf = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  const nm28 = (x) => esc(String(x || '').slice(0, 28));
  const DR_MODE = { off: 'خاموش', trial: 'آزمایشی (فقط ادمین)', open: 'باز برای همه' };
  async function drawPlan(demo) {
    let names = [], winners = [], isDemo = false;
    try { names = await GV.allNames(); } catch (e) { names = []; }
    try { winners = (await GV.getWinners()).list.slice(0, 10).map((w) => ({ name: w.name || '—', phone: w.phone || '' })); } catch (e) { winners = []; }
    if (!winners.length) {
      if (!demo) return null;
      isDemo = true;
      winners = (names.length ? shuf(names).slice(0, 3) : ['نمونه یک', 'نمونه دو', 'نمونه سه']).map((n, i) => ({ name: n, phone: '0912000001' + i }));
    }
    const pool = names.slice();
    for (const w of winners) if (!pool.includes(w.name)) pool.push(w.name);
    while (pool.length < 8) pool.push('—');
    const N = pool.length, F = Math.min(28, Math.max(5, Math.ceil(N / 10))), k = Math.min(40, Math.ceil(N / F)), order = shuf(pool);
    const head = (t) => '🎰 <b>قرعه‌کشی</b>' + (isDemo ? '   (نمونه)' : '') + '\n━━━━━━━━━━━━\n' + t;
    const frames = [{ t: head('در حال بررسی همهٔ شرکت‌کننده‌ها…'), w: 1500 }];
    for (let f = 0; f < F; f++) {
      const sl = []; for (let q = 0; q < k; q++) sl.push(order[(f * k + q) % N]);
      const shown = Math.min(N, (f + 1) * k), fill = Math.round(shown / N * 14);
      frames.push({ t: head('بررسی شرکت‌کننده‌ها   <b>' + faN(shown) + '</b> از <b>' + faN(N) + '</b>\n<code>' + '▰'.repeat(fill) + '▱'.repeat(14 - fill) + '</code>\n\n' + sl.map((n) => '• ' + nm28(n)).join('\n')), w: 1000 });
    }
    const line = (w, i) => '🏆 ' + faN(i + 1) + '. <b>' + esc(w.name) + '</b>' + (w.phone ? '   ' + esc(GV.maskPhone(w.phone)) : '');
    const done = [];
    for (let j = 0; j < winners.length; j++) {
      const top = 'قرعهٔ ' + faN(j + 1) + ' از ' + faN(winners.length) + '\n\n' + (done.length ? done.map(line).join('\n') + '\n\n' : '');
      for (let f = 0; f < 9; f++) frames.push({ t: head(top + '🎲 ' + nm28(pool[Math.floor(Math.random() * N)])), w: 650 + f * 90 });
      done.push(winners[j]);
      frames.push({ t: head('قرعهٔ ' + faN(j + 1) + ' از ' + faN(winners.length) + '\n\n' + done.map(line).join('\n')), w: 1800 });
    }
    const final = '🎉 <b>برندگان قرعه‌کشی</b> 🎉\n━━━━━━━━━━━━\n' + done.map(line).join('\n') + '\n━━━━━━━━━━━━\nتبریک به برنده‌ها! پیام هماهنگی جایزه از همین ربات برای برنده‌ها فرستاده می‌شه.' + (isDemo ? '\n\n(این فقط تست بود)' : '');
    return { frames, final, demo: isDemo };
  }
  async function playDraw(chat, plan) {
    let mid = null;
    try { const r = await tg.send(chat, plan.frames[0].t); mid = r && r.message_id; } catch (e) { return false; }
    if (!mid) return false;
    await sleep(plan.frames[0].w);
    for (const f of plan.frames.slice(1)) {
      try { await tg.edit(chat, mid, f.t); }
      catch (e) {
        const m = String(e && e.message);
        if (/too many|retry after|429/i.test(m)) { const r = /retry after (\d+)/i.exec(m); await sleep(((r ? +r[1] : 3) + 1) * 1000); }
        else if (/not found|blocked|deactivated|kicked|chat_id is empty/i.test(m)) return false;
      }
      await sleep(f.w);
    }
    try { await tg.edit(chat, mid, plan.final, { inline_keyboard: paintKb([[bs('دیدن دوباره رولت', 'gv:rp', 'primary')], [b('قرعه‌کشی', 'gv'), b('منو', 'm')]]) }); } catch (e) { /* ignore */ }
    return true;
  }
  // گیرنده‌ها: آزمایشی فقط ادمین‌ها؛ باز همهٔ کاربرهای ربات + ثبت‌نامی‌ها
  async function drawChats(mode) {
    const set = new Set();
    try { for (const id of (store.adminIds ? await store.adminIds() : [])) set.add(String(id)); } catch (e) { /* ignore */ }
    if (mode === 'open') {
      try { for (const id of (admin && admin.tgIds ? await admin.tgIds() : [])) set.add(String(id)); } catch (e) { /* ignore */ }
      try { for (const id of await GV.allTgIds()) set.add(String(id)); } catch (e) { /* ignore */ }
    }
    return Array.from(set);
  }
  async function drawRun(chats, demo, mode) {
    if (drawBusy) return false;
    drawBusy = true;
    try {
      const plan = await drawPlan(demo);
      if (!plan) return false;
      for (let i = 0; i < chats.length; i += 20) await Promise.all(chats.slice(i, i + 20).map((c) => playDraw(c, plan).catch(() => false)));
      if (mode === 'open') { try { await GV.setWinners({ pub: true }); } catch (e) { /* ignore */ } }
      return true;
    } catch (e) { console.error('gv draw:', e && e.message); return false; }
    finally { drawBusy = false; }
  }
  // اجرای خودکار: وقتی تایمر تموم شد و برنده‌ها ثبت شدن، طبق حالت رولت یک‌بار اجرا می‌شه
  let drawAutoBusy = false;
  async function drawAuto() {
    if (drawAutoBusy || drawBusy) return;
    drawAutoBusy = true;
    try {
      const dr = await GV.getDraw(); if (dr.mode === 'off' || (dr.done && dr.done.mode === dr.mode)) return;
      const tm = await GV.getTimer(); if (!tm.startAt || tm.startAt > now().getTime()) return;
      const wn = await GV.getWinners(); if (!wn.list.length) return;
      await GV.setDraw({ done: { mode: dr.mode, at: Date.now() } });
      const chats = await drawChats(dr.mode);
      drawRun(chats, false, dr.mode);
    } catch (e) { /* دفعهٔ بعد */ }
    finally { drawAutoBusy = false; }
  }
  const drawTimer = setInterval(() => { drawAuto().catch(() => {}); }, 15000);
  if (drawTimer.unref) drawTimer.unref();
  async function drawTest(ctx) {
    if (drawBusy) return 'یه رولت دیگه در حال اجراست';
    drawRun([String(ctx.chat)], true, 'test');
    return 'تست شروع شد؛ فقط برای تو';
  }
  // پخش دوباره برای کسی که دیر رسیده: همون برنده‌ها، رولتِ خودش (هر نفر یکی؛ حداکثر ۱۵ پخش همزمان)
  const replaying = new Set();
  async function drawReplay(ctx) {
    const k = String(ctx.tgId), adm = await isAdm(ctx), wn = await GV.getWinners();
    if (!wn.list.length || (!wn.pub && !adm)) return 'نتایج هنوز اعلام نشده';
    if (replaying.has(k)) return 'رولتت در حال پخشه';
    if (replaying.size >= 15) return 'الان شلوغه؛ چند لحظهٔ دیگه دوباره بزن';
    replaying.add(k);
    (async () => { try { const plan = await drawPlan(false); if (plan) await playDraw(String(ctx.chat), plan); } catch (e) { /* ignore */ } finally { replaying.delete(k); } })();
    return 'رولت شروع شد';
  }
  async function drawNow(ctx) {
    const dr = await GV.getDraw();
    if (dr.mode === 'off') return 'اول رولت رو روشن کن (آزمایشی یا باز)';
    if (drawBusy) return 'یه رولت دیگه در حال اجراست';
    if (!(await GV.getWinners()).list.length) return 'اول برنده‌ها رو با «دریافت برندگان» بده';
    await GV.setDraw({ done: { mode: dr.mode, at: Date.now() } });
    drawRun(await drawChats(dr.mode), false, dr.mode);
    return 'رولت شروع شد (' + DR_MODE[dr.mode] + ')';
  }
  async function adminGv(ctx, a) {
    const act = a[0];
    if (act === 'tm') return adminGvTimer(ctx, a.slice(1));
    if (act === 'ui') return adminGvUi(ctx, a.slice(1));
    if (act === 'dt') return drawTest(ctx);
    if (act === 'dr') return drawNow(ctx);
    if (act === 'dm') { const d = await GV.getDraw(); await GV.setDraw({ mode: d.mode === 'off' ? 'trial' : d.mode === 'trial' ? 'open' : 'off', done: null }); }
    if (act === 'wn') return adminGvWinners(ctx, []);
    if (act === 'wr' || act === 'wp' || act === 'wd' || act === 'wm') return adminGvWinners(ctx, [act[1]]);
    if (act === 'op') { const c = await GV.getCfg(); await GV.setCfg({ open: !c.open }); }
    else if (act === 'ro') { const c = await GV.getCfg(); await GV.setCfg({ refOpen: !c.refOpen }); }
    else if (act === 'l') {
      const pg = +a[1] || 0; let r;
      try { r = await GV.list(pg); } catch (e) { return show(ctx, { text: 'دیتابیس در دسترس نیست.', kb: [[b('قرعه‌کشی', 'ad:gv')]] }); }
      const t = '<b>ثبت‌نام‌شده‌ها</b>   صفحهٔ ' + (pg + 1) + '\n\n' + (r.rows.length ? r.rows.map((x) => esc(x.name) + '   <code>' + esc(x.phone) + '</code>\n' + esc(x.email) + (x.username ? '   @' + esc(x.username) : '')).join('\n\n') : 'هنوز کسی ثبت‌نام نکرده.');
      const nav = []; if (pg > 0) nav.push(b('قبلی', 'ad:gv:l:' + (pg - 1))); if (r.more) nav.push(b('بعدی', 'ad:gv:l:' + (pg + 1)));
      return show(ctx, { text: t, kb: [...(nav.length ? [nav] : []), [b('قرعه‌کشی', 'ad:gv'), b('منو', 'm')]] });
    }
    else if (act === 'csv') {
      try {
        const ids = []; let pg = 0, r;
        do { r = await GV.list(pg, 200); ids.push(...r.rows); pg++; } while (r.more && pg < 50);
        const q = (x) => '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"';
        const csv = '﻿' + 'telegram_id,name,phone,email,username,created\r\n' + ids.map((x) => [x.tg_id, x.name, x.phone, x.email, x.username || '', new Date(x.created_at).toISOString()].map(q).join(',')).join('\r\n');
        await tg.sendDoc(ctx.chat, 'giveaway-' + new Date().toISOString().slice(0, 10) + '.csv', Buffer.from(csv, 'utf8'), 'لیست ثبت‌نامی‌های قرعه‌کشی');
        return 'فایل ارسال شد';
      } catch (e) { return 'ساخت فایل نشد'; }
    }
    await store.clearState(ctx.tgId);
    let s = null; try { s = await GV.stats(true); } catch (e) { /* ignore */ }
    const cfg = await GV.getCfg(), ui = await gvUi(), tm = await GV.getTimer(), wn = await GV.getWinners(), dr = await GV.getDraw();
    let t = '✨ <b>قرعه‌کشی</b> ✨\n━━━━━━━━━━━━\n';
    if (s) {
      const dm = new Map(s.days.map((x) => [x.d, x.n])), bars = [], mx = Math.max(1, ...s.days.map((x) => x.n));
      for (let i = 6; i >= 0; i--) { const d = new Date(Date.now() - i * 86400e3 + 3.5 * 3600e3).toISOString().slice(5, 10); const n = dm.get(d) || 0; bars.push(n ? SPARK[Math.min(7, Math.round(n / mx * 7))] : '▁'); }
      t += '👥 ثبت‌نام‌شده   <b>' + s.total + '</b>\n🔥 امروز   <b>' + s.today + '</b>   ·   ۲۴ ساعت   <b>' + s.h24 + '</b>\n📈 هفتهٔ اخیر   <code>' + bars.join('') + '</code>\n';
    } else t += 'آمار الان در دسترس نیست (دیتابیس).\n';
    t += '━━━━━━━━━━━━\nقرعه‌کشی   <b>' + (cfg.open ? 'باز برای همه' : 'آزمایشی (فقط ادمین)') + '</b>\nتایمر   <b>' + TM_MODE[tm.mode] + '</b>' + (tm.startAt ? '   ·   ' + esc(tehranFa(tm.startAt)) : '') + '\nرولت   <b>' + DR_MODE[dr.mode] + '</b>' + (dr.done && dr.done.mode === dr.mode ? '   (اجرا شده)' : '') + '\nبرنده‌ها   <b>' + (wn.list.length ? faN(wn.list.length) + ' نفر' + (wn.pub ? ' (منتشر شده)' : ' (منتشر نشده)') : 'ثبت نشده') + '</b>';
    try { const rs = await GV.refStats(ui.refGoal); t += '\n\n<b>افزایش شانس</b>   ' + (cfg.refOpen ? 'باز برای همه' : 'آزمایشی (فقط ادمین)') + '\nدعوت معتبر   <b>' + faN(rs.total) + '</b>   ·   دعوت‌کننده   <b>' + faN(rs.inviters) + '</b>\nرسیده به ' + faN(ui.refGoal) + ' دعوت   <b>' + faN(rs.reached) + '</b>'; } catch (e) { t += '\n\nآمار افزایش شانس الان در دسترس نیست.'; }
    return show(ctx, { text: t, kb: [
      [(cfg.open ? bs : b)('قرعه‌کشی: ' + (cfg.open ? 'باز' : 'آزمایشی'), 'ad:gv:op', cfg.open ? 'success' : undefined), (cfg.refOpen ? bs : b)('افزایش شانس: ' + (cfg.refOpen ? 'باز' : 'آزمایشی'), 'ad:gv:ro', cfg.refOpen ? 'success' : undefined)],
      [bs('تایمر', 'ad:gv:tm', 'primary'), bs('دریافت برندگان', 'ad:gv:wn', 'danger')],
      [bs('رولت قرعه‌کشی: ' + DR_MODE[dr.mode], 'ad:gv:dm', dr.mode === 'open' ? 'success' : dr.mode === 'trial' ? 'primary' : undefined)],
      [b('تست رولت (فقط برای من)', 'ad:gv:dt'), b('اجرای الان', 'ad:gv:dr')],
      [b('متن‌ها و نام دکمه‌ها', 'ad:gv:ui')],
      [b('لیست ثبت‌نامی‌ها', 'ad:gv:l:0'), b('فایل CSV', 'ad:gv:csv')],
      [b('منو', 'm')]
    ] });
  }
  async function gvSetChan(ctx, text) {
    const ch = GV.normChan(text);
    if (!ch) { await flash(ctx, 'آیدی کانال درست نیست؛ مثل @mychannel بفرست.'); return; }
    try {
      await tg.chatInfo(ch);
      const me = await tg.botId(), r = await tg.member(ch, me);
      if (!r || !['administrator', 'creator'].includes(r.status)) throw new Error('not admin');
    } catch (e) { await flash(ctx, 'ربات توی اون کانال ادمین نیست یا آیدی اشتباهه. اول ربات رو ادمین کانال کن و دوباره بفرست.'); return; }
    await GV.setCfg({ chan: ch, force: true });
    await store.clearState(ctx.tgId);
    await flash(ctx, 'کانال تنظیم شد و عضویت اجباری روشن شد.');
    return adminFj(ctx, []);
  }

  /* ---------- هستهٔ به‌روزرسانی ---------- */
  async function handleUpdate(u) {
    if (u.callback_query) return onCallback(u.callback_query);
    if (u.chat_member) { try { GV.onChatMember(u, (await GV.getCfg()).chan); } catch (e) { /* ignore */ } return; }
    if (u.my_chat_member) return groups ? groups.onMember(u.my_chat_member) : undefined;
    if (u.message) return onMessage(u.message);
  }
  async function mkctx(from, chat, msgId) {
    liveMsgs.delete(String(from.id)); // کاربر چیزی زد؛ پیام زنده دیگه نباید ویرایش بشه
    const r = await store.resolveUser(from.id, from);
    const prefs = Object.assign({ tz: 'Asia/Tehran' }, r.prefs || {}, { tgId: from.id });
    let panel = null;
    if (store.getPanel) { try { panel = await store.getPanel(from.id); } catch (e) { panel = null; } }
    return { tgId: from.id, chat, msgId, panel, uid: r.uid, prefs };
  }

  const adminFails = new Map();
  const LUMOS = /^\/?(لوموس|lumos)(@\w+)?(?:\s+(\S+))?$/i;
  const isKeyMsg = (t) => { const m = LUMOS.exec(t); return !!(m && m[3]); };
  async function onMessage(m) {
    if (m.chat && m.chat.type !== 'private') return groups ? groups.onMessage(m) : undefined; // گروه: فقط نرخ ارز، بدون هیچ سؤالی
    if (!m.chat || !m.from || m.from.is_bot) return;
    const refId = GV.parseRef(m.text);
    const refNew = refId ? await GV.refIsNew(m.from.id) : null; // باید قبل از ساخته شدن حساب کاربر چک بشه
    const ctx = await mkctx(m.from, m.chat.id, null);
    if (refId && refNew) { try { await GV.refAdd(refId, m.from.id, false); } catch (e) { console.error('ref add:', e && e.message); } }
    ctx.msgId = ctx.panel; // همیشه همون یک پنل ویرایش می‌شه
    ctx.userMsg = m.message_id;
    { const rp = m.reply_to_message; if (rp && rp.photo && rp.photo.length) ctx.photoFid = rp.photo[rp.photo.length - 1].file_id; else if (rp && rp.document && /^image\//.test(rp.document.mime_type || '')) ctx.photoFid = rp.document.file_id; }
    const text = (m.text || '').trim();
    if (!LUMOS.test(text) && !/^\/start(?:@\w+)?\s+[GL]/.test(text) && await joinGate(ctx)) { try { await tg.del(m.chat.id, m.message_id); } catch (e) { /* ignore */ } return; }
    if (isKeyMsg(text)) { try { await tg.del(m.chat.id, m.message_id); } catch (e) { /* ignore */ } }
    try { await handleMessage(ctx, m, text); }
    finally { if (m.message_id && !isKeyMsg(text) && !ctx.keepMsg) { try { await tg.del(m.chat.id, m.message_id); } catch (e) { /* ignore */ } } }
  }
  async function isAdm(ctx) { try { return !!(store.isAdmin && await store.isAdmin(ctx.tgId)); } catch (e) { return false; } }
  async function adminEntry(ctx, key) {
    if (await isAdm(ctx)) { await store.clearState(ctx.tgId); return show(ctx, await adminHome(ctx)); }
    if (!key) { await store.setState(ctx.tgId, { k: 'lumos', await: 'key' }); return flash(ctx, 'رمز؟'); }
    const f = adminFails.get(ctx.tgId) || { n: 0, t: Date.now() };
    if (Date.now() - f.t > 15 * 60e3) { f.n = 0; f.t = Date.now(); }
    if (f.n >= 5) return flash(ctx, 'تلاش‌ها از حد گذشت؛ بعداً دوباره امتحان کن.');
    if (!admin || !admin.keyOk(key)) { f.n++; adminFails.set(ctx.tgId, f); await store.clearState(ctx.tgId); return flash(ctx, 'رمز درست نیست.'); }
    adminFails.delete(ctx.tgId);
    await store.clearState(ctx.tgId);
    await store.setAdmin(ctx.tgId, true);
    return show(ctx, await adminHome(ctx));
  }
  async function handleMessage(ctx, m, text) {
    // اتصال حساب
    let mm;
    if ((mm = /^\/start(?:@\w+)?\s+L([A-Za-z0-9]{6,20})$/.exec(text))) {
      const r = await store.consumeLinkCode(mm[1], m.from.id);
      if (!r.ok) { await say(ctx, 'این لینک اتصال معتبر نیست یا منقضی شده. از داخل سایت دوباره لینک بساز.', { inline_keyboard: [[b('منو', 'm')]] }); return; }
      await say(ctx, 'حساب تلگرامت به حساب سایت (' + esc(r.email) + ') وصل شد. از این به بعد ربات و سایت یک ژورنال مشترک دارن.' + (r.merged ? '\nداده‌هایی که قبلاً از تلگرام ثبت کرده بودی هم به ژورنال سایت اضافه شد.' : ''), { inline_keyboard: [[b('باز کردن منو', 'm')]] });
      return;
    }
    if ((mm = /^\/start(?:@\w+)?\s+G([A-Za-z0-9]{8,20})$/.exec(text))) {
      const ok = TGL.confirmLogin(mm[1], m.from.id);
      await say(ctx, ok ? 'تأیید شد. حالا برگرد به سایت؛ خودکار وارد می‌شی.' : 'این لینک ورود معتبر نیست یا منقضی شده. از داخل سایت دوباره «ورود با تلگرام» رو بزن.', { inline_keyboard: [[b('منو', 'm')]] });
      return;
    }
    if (/^\/start(?:@\w+)?\s+adm$/i.test(text)) { // نگه داشتن دکمهٔ زبان توی سایت: فقط برای ادمین‌ها مستقیم پنل؛ بقیه منوی عادی
      if (await isAdm(ctx)) return adminEntry(ctx);
      await store.clearState(ctx.tgId); ctx.fresh = true; return showMenu(ctx);
    }
    if (GV.parseRef(text)) { await store.clearState(ctx.tgId); ctx.fresh = true; await refDone(ctx.tgId); return showMenu(ctx); }
    if (/^\/id(@\w+)?$/i.test(text)) return say(ctx, 'شناسهٔ عددی تلگرام تو: <code>' + ctx.tgId + '</code>', { inline_keyboard: [[b('منو', 'm')]] });
    if ((mm = LUMOS.exec(text))) return adminEntry(ctx, mm[3]);
    if (/^\/(rates|nerkh)(@\w+)?$/i.test(text) || matchRatesWord(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'rt'); }
    if (/^\/(ai|ask)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'ai'); }
    { const mq = /^\/(?:ai|ask)(?:@\w+)?\s+([\s\S]+)$/i.exec(text); if (mq && AI.status().on.private) { await store.clearState(ctx.tgId); return aiTurn(ctx, null, mq[1]); } }
    if (/^\/(crypto|coins)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'rt:c'); }
    if (/^\/(news|sessions)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'nx'); }
    if (/^\/(start|menu)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); ctx.fresh = true; return showMenu(ctx); } // همیشه منوی تازه پایین چت
    if (/^\/(cal|taghvim|holidays)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'cal'); }
    if (/^\/(addgroup|group)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'ag'); }
    if (/^\/(reminders|remind)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'rm'); }
    if (/^\/help(@\w+)?$/i.test(text)) { await say(ctx, HELP, { inline_keyboard: [[b('منو', 'm')]] }); return; }
    if (/^\/(today)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'd'); }
    if (/^\/(week)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'w'); }
    if (/^\/(stats)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 's:w'); }
    if (/^\/(review)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'r'); }
    if (/^\/(newweek)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'nw'); }
    if (/^\/(backtest|bt)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'bt'); }
    if (/^\/(lot)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'lot'); }
    if (/^\/(accounts)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'ac'); }
    if (/^\/(csv|export)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'csv'); }
    if (/^\/(setups|rules)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'su'); }
    if (/^\/(settings)(@\w+)?$/i.test(text)) { await store.clearState(ctx.tgId); return nav(ctx, 'st'); }
    if (/^\/(link)(@\w+)?$/i.test(text)) { await say(ctx, 'برای وصل کردن ربات به حساب سایتت: توی سایت وارد حسابت شو، بخش «بیشتر» و بعد «ربات تلگرام»، و روی دکمهٔ اتصال بزن. همون‌جا لینک مخصوص ساخته می‌شه.\nاگه فقط از تلگرام استفاده می‌کنی، نیازی به اتصال نیست؛ همه‌چیز همین‌جا و داخل مینی‌اپ یکیه.', { inline_keyboard: [[b('منو', 'm')]] }); return; }
    if (/^\/(unlink)(@\w+)?$/i.test(text)) { const r = await store.unlink(ctx.tgId, m.from); await say(ctx, r ? 'اتصال به حساب سایت قطع شد؛ حالا ربات یک ژورنال مستقل مخصوص تلگرام داره.' : 'حساب تلگرامت به حساب سایت وصل نبود.', { inline_keyboard: [[b('منو', 'm')]] }); return; }
    if (text.startsWith('/')) { await flash(ctx, 'این دستور رو نمی‌شناسم. /help رو بزن.'); return; }

    const st = await store.getState(ctx.tgId);
    if (m.contact) return gvContact(ctx, m, st);
    // عکس
    if (st && st.k === 'adni' && m.document) {
      if (!(await isAdm(ctx)) || !admin) return;
      try {
        const f = await tg.getFile(m.document.file_id);
        if (!f.buf) { await flash(ctx, 'فایل خیلی بزرگه.'); return; }
        const n = await admin.newsImport(f.buf.toString('utf8'));
        await store.clearState(ctx.tgId);
        await flash(ctx, n + ' خبر ایمپورت شد.');
        return show(ctx, await adminHome(ctx));
      } catch (e) { await flash(ctx, 'فایل معتبر نبود: ' + String((e && e.message) || e).slice(0, 80)); return; }
    }
    if (DMB.wantsMedia(st) && isOwner(ctx)) return DMB.media(ctx, m); // پیوست دایرکت: هر فایلی که بفرستی
    if (tools && !(st && st.await) && (m.voice || m.audio || m.video || m.video_note || (m.document && /^(audio|video)\//.test(m.document.mime_type || '')))) { return toolClip(ctx, m); }
    if (m.photo || (m.document && /^image\//.test(m.document.mime_type || ''))) { if (st && st.k === 'adad') return adAdAnswer(ctx, st, '', m); return onPhoto(ctx, m, st); }
    if (m.document && AI.status().on.private && FILES.kindOf(m.document.file_name, m.document.mime_type) && !(st && st.await && st.k !== 'ai')) { return onDoc(ctx, m, st); }
    if (!text) return;
    if (st && st.k === 'ai' && now().getTime() - (st.at || 0) > 20 * 60e3) { await store.clearState(ctx.tgId); }
    else if (st && st.await) return onAnswer(ctx, st, text, m);
    // ثبت سریع
    const V = quickEntry ? await view(ctx.uid, ctx.prefs.tz) : null;
    const q = quickEntry ? parseQuick(text, V.c, ctx.prefs.tz) : null; // به خواست کاربر پیش‌فرض خاموشه
    if (q) {
      const today = J.nowInTz(ctx.prefs.tz, now());
      const ymd = q.date || today;
      const utcH = now().getUTCHours();
      const out = await mutate(ctx.uid, ctx.prefs.tz, (c) => {
        const hit = J.ensureDay(c, ymd); if (!hit) return { abort: true };
        if (q.y && !c.setups.includes(q.y) && c.setups.length < 16) c.setups.push(q.y);
        J.addTrade(c, hit.wi, hit.di, { r: q.r, p: q.p, rr: q.r === 'TP' ? q.rr : '', y: q.y, g: q.g, f: q.f, z: q.z, h: q.h || J.hm(J.nowInTz(ctx.prefs.tz, now())), s: utcH < 7 ? 'a' : utcH < 12 ? 'l' : utcH < 21 ? 'n' : '' });
        return { ok: true };
      });
      if (out && out.abort) { await say(ctx, 'جای این تاریخ توی ژورنال پیدا نشد.'); return; }
      const V2 = await view(ctx.uid, ctx.prefs.tz);
      const p = dayView(V2, ymd, today);
      p.text = 'ثبت شد: ' + q.r + (q.p ? ' ' + q.p : '') + '\n\n' + p.text;
      await show(ctx, p);
      return;
    }
    if (await natural(ctx, text)) return;
    await flash(ctx, 'متوجه نشدم؛ از دکمه‌های منو استفاده کن یا /menu رو بزن.');
  }

  const IMG_Q = 'این عکس رو دقیق بررسی کن: اگه متن داره بخون و به فارسی ترجمه کن؛ اگه چارت یا نمودار معاملاتیه تحلیل فنی کن (روند، سطوح مهم، الگو)؛ در غیر این صورت کوتاه توضیحش بده.';
  async function onPhoto(ctx, m, st) {
    const fid = m.photo ? m.photo[m.photo.length - 1].file_id : m.document.file_id;
    const cap = String(m.caption || '').trim();
    // مایکی: عکس با کپشن، یا وقتی توی حالت گفتگو با مایکیه، یا ریپلای/دکمه «مایکی»؛ عکس بدون کپشن می‌پرسه کدوم
    if (AI.status().on.private && !(st && st.k === 'trade')) {
      if (cap || (st && st.k === 'ai')) { await store.clearState(ctx.tgId); ctx.photoFid = fid; return aiTurn(ctx, null, cap || IMG_Q); }
      await setState(ctx, { k: 'photo', fid, chat: ctx.chat });
      ctx.keepMsg = true;
      return say(ctx, '📷 عکس رسید. باهاش چی کار کنم؟', { inline_keyboard: [[b('🧠 مایکی: تحلیل / ترجمه', 'ph:ai')], [b('📎 وصل به معامله', 'ph:last')], [b('انصراف', 'x')]] });
    }
    let buf, mime = 'image/jpeg';
    try { const f = await tg.getFile(fid); buf = f.buf; if (f.mime) mime = f.mime; } catch (e) { await say(ctx, 'دریافت عکس ممکن نشد؛ دوباره بفرست.'); return; }
    if (!buf || buf.length > 900e3) { await say(ctx, 'حجم عکس بیشتر از حد مجازه (حداکثر حدود ۹۰۰ کیلوبایت). عکس رو به‌صورت «عکس» (نه فایل) بفرست تا خودِ تلگرام فشرده‌اش کنه.'); return; }
    if (store.isOffline && store.isOffline(ctx.uid)) { await say(ctx, 'ذخیرهٔ عکس تا وصل شدن دیتابیس ممکن نیست؛ بعداً دوباره بفرست.'); return; }
    const id = await store.putImage(ctx.uid, mime, buf);
    if (!id) { await say(ctx, 'سقف تعداد عکس‌های ذخیره‌شده پر شده. از اپ چند عکس قدیمی رو پاک کن.'); return; }
    if (st && st.k === 'trade') {
      st.i = id; await setState(ctx, st);
      const V = await view(ctx.uid, ctx.prefs.tz);
      ctx.msgId = st.msg;
      await show(ctx, wizView(V, st));
      return;
    }
    await setState(ctx, { k: 'photo', i: id, chat: ctx.chat });
    await say(ctx, 'عکس ذخیره شد. به کدوم معامله وصل بشه؟', { inline_keyboard: [[b('آخرین معاملهٔ امروز', 'ph:last')], [b('انصراف', 'x')]] });
  }

  async function onAnswer(ctx, st, text, m) {
    if (st.k === 'lumos') return adminEntry(ctx, text.trim());
    if (st.k === 'gv') return gvAnswer(ctx, st, text, m);
    if (st.k === 'addm' || st.k === 'dmb') return DMB.answer(ctx, st, text);
    if (st.k === 'adgvc') return gvSetChan(ctx, text);
    if (st.k === 'adgvt') return gvTimerAnswer(ctx, st, text);
    if (st.k === 'adgvu') return gvUiAnswer(ctx, st, text);
    if (st.k === 'adgvw') return gvWinnersAnswer(ctx, text);
    if (st.k === 'adad') return adAdAnswer(ctx, st, text, m);
    if (st.k === 'ai') { await store.clearState(ctx.tgId); if (await natural(ctx, text)) return; return aiTurn(ctx, st, text); }
    if (st.k === 'adusd') return adminSetUsd(ctx, text);
    if (st.k === 'adwords') return adminSetWords(ctx, text);
    if (st.k === 'adwd') return adminSetFeatureWords(ctx, st, text);
    if (st.k === 'adcoin') return adminAddCoins(ctx, text);
    if (st.k === 'adaik') return adminSetKey(ctx, text, m);
    if (st.k === 'adkp') return adminAddPoolKeys(ctx, text, m);
    if (st.k === 'adaim') return adminSetModel(ctx, text);
    if (st.k === 'adgtm') return adminSetTimes(ctx, st, text);
    const a = st.await;
    const back = async (patch) => {
      Object.assign(st, patch || {}); delete st.await; await setState(ctx, st);
      const V = await view(ctx.uid, ctx.prefs.tz);
      ctx.msgId = st.msg || null;
      if (m && m.message_id) { try { await tg.del(ctx.chat, m.message_id); } catch (e) { /* ignore */ } }
      await show(ctx, wizView(V, st));
    };
    if (st.k === 'trade') {
      if (a === 'p') { const p = text.toUpperCase().replace(/[^A-Z0-9._]/g, '').slice(0, 12); if (!p) return say(ctx, 'نماد معتبر نیست؛ مثلاً XAUUSD.'); return back({ p }); }
      if (a === 'rr') { const v = num(text); if (!(v > 0)) return say(ctx, 'یک عدد مثبت بفرست؛ مثلاً 2.5'); return back({ rr: Math.min(100, v) }); }
      if (a === 'y') return back({ y: text.slice(0, 24) });
      if (a === 'g') return back({ g: text.slice(0, 20) });
      if (a === 'f') { const v = num(text); if (!(v >= 0)) return say(ctx, 'یک عدد بفرست؛ مثلاً 1.5'); return back({ f: v }); }
      if (a === 'z') { const v = num(text); if (!(v > 0)) return say(ctx, 'یک عدد مثبت بفرست؛ مثلاً 0.25'); return back({ z: v }); }
      if (a === 'bal') { const v = num(text); if (!(v > 0)) return say(ctx, 'یک عدد مثبت بفرست؛ مثلاً 10250'); return back({ bal: v }); }
      if (a === 'h') { const mm = /^(\d{1,2}):(\d{2})$/.exec(text.replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 1776)); if (!mm || +mm[1] > 23 || +mm[2] > 59) return say(ctx, 'ساعت رو به شکل 14:30 بفرست.'); return back({ h: mm[1].padStart(2, '0') + ':' + mm[2] }); }
    }
    const done = async (panelFn) => { await store.clearState(ctx.tgId); if (m && m.message_id) { try { await tg.del(ctx.chat, m.message_id); } catch (e) { /* ignore */ } } const V = await view(ctx.uid, ctx.prefs.tz); await show(ctx, panelFn(V)); };
    if (st.k === 'note') {
      const ymd = fromD8(st.date);
      await mutate(ctx.uid, ctx.prefs.tz, (c) => { const hit = J.ensureDay(c, ymd); if (!hit) return { abort: true }; const d = c.weeks[hit.wi].d[hit.di]; d.note = text.slice(0, 500); J.touchDay(c, hit.wi, hit.di); });
      return done((V) => dayView(V, ymd, J.nowInTz(ctx.prefs.tz, now())));
    }
    if (st.k === 'dbal') {
      const ymd = fromD8(st.date), tx = text.trim();
      const auto = /^(خودکار|auto|0)$/i.test(tx), v = num(tx);
      if (!auto && !(v > 0)) return say(ctx, 'یک عدد مثبت بفرست؛ مثلاً 10250. برای حالت خودکار بنویس: خودکار');
      await mutate(ctx.uid, ctx.prefs.tz, (c) => { const hit = J.ensureDay(c, ymd); if (!hit) return { abort: true }; const d = c.weeks[hit.wi].d[hit.di]; if (auto) { d.m = 'a'; d.v = ''; delete d.dw; delete d.dl; } else { d.m = 'b'; d.v = v; delete d.dw; delete d.dl; } J.touchDay(c, hit.wi, hit.di); });
      return done((V) => dayView(V, ymd, J.nowInTz(ctx.prefs.tz, now())));
    }
    if (st.k === 'dpl') {
      const ymd = fromD8(st.date), tx = text.trim();
      const auto = /^(خودکار|auto)$/i.test(tx), pl = auto ? null : parsePL(tx);
      if (!auto && !pl) return say(ctx, 'سود و ضرر رو به دلار بفرست؛ مثلاً «سود 120 ضرر 45» یا «120 45». فقط سود: «+75»، فقط ضرر: «-30». برای حالت خودکار بنویس: خودکار');
      if (pl && !(pl.w > 0 || pl.l > 0)) return say(ctx, 'حداقل یکی از سود یا ضرر باید بیشتر از صفر باشه. برای حالت خودکار بنویس: خودکار');
      await mutate(ctx.uid, ctx.prefs.tz, (c) => {
        const hit = J.ensureDay(c, ymd); if (!hit) return { abort: true };
        const d = c.weeks[hit.wi].d[hit.di];
        if (auto) { d.m = 'a'; d.v = ''; delete d.dw; delete d.dl; }
        else { d.m = 'd'; d.v = ''; if (pl.w > 0) d.dw = Math.min(1e9, pl.w); else delete d.dw; if (pl.l > 0) d.dl = Math.min(1e9, pl.l); else delete d.dl; }
        J.touchDay(c, hit.wi, hit.di);
      });
      return done((V) => dayView(V, ymd, J.nowInTz(ctx.prefs.tz, now())));
    }
    if (st.k === 'rvnote') {
      const ymd = fromD8(st.date);
      await mutate(ctx.uid, ctx.prefs.tz, (c) => { const hit = J.ensureDay(c, ymd); if (!hit) return { abort: true }; const w = c.weeks[hit.wi]; w.rv = w.rv || { t: '', b: [] }; w.rv.t = text.slice(0, 1000); });
      return done((V) => reviewView(V, ymd));
    }
    if (st.k === 'bt') {
      if (a === 'start') {
        const dt = J.parseDateInput(text, J.nowInTz(ctx.prefs.tz, now()));
        if (!dt) return say(ctx, 'تاریخ رو به شکل 2026-01-05 یا 1404/10/15 بفرست.');
        st.start = d8(dt); delete st.await; await setState(ctx, st);
        return show(ctx, { text: 'از ' + lab({ cal: 'g' }, dt) + ' شروع می‌شه. چند هفته اضافه کنم؟ (یک عدد بین ۱ تا ۱۰۴ بفرست یا انتخاب کن)', kb: [[b('4', 'bt:n:4'), b('8', 'bt:n:8'), b('12', 'bt:n:12'), b('26', 'bt:n:26'), b('52', 'bt:n:52')], [b('تا امروز', 'bt:n:today')], [b('انصراف', 'x')]] });
      }
      if (a === 'n') {
        const v = Math.floor(num(text)); if (!(v >= 1 && v <= 104)) return say(ctx, 'عدد بین ۱ تا ۱۰۴ بفرست.');
        st.n = v; delete st.await; await setState(ctx, st);
        return show(ctx, btLenPanel(v, (await view(ctx.uid, ctx.prefs.tz)).c));
      }
    }
    if (st.k === 'lot') {
      const v = num(text); if (!(v > 0)) return say(ctx, 'یک عدد مثبت بفرست.');
      st[a] = v; delete st.await; await setState(ctx, st);
      const V = await view(ctx.uid, ctx.prefs.tz); ctx.msgId = st.msg || null;
      if (m && m.message_id) { try { await tg.del(ctx.chat, m.message_id); } catch (e) { /* ignore */ } }
      return show(ctx, lotView(V, st));
    }
    if (st.k === 'su') {
      const val = text.slice(0, st.t === 's' ? 24 : 40);
      await mutate(ctx.uid, ctx.prefs.tz, (c) => { const arr = st.t === 's' ? c.setups : c.rules; if (!arr.includes(val) && arr.length < 16) arr.push(val); });
      return done((V) => setupView(V));
    }
    if (st.k === 'acct') {
      const name = text.slice(0, 24);
      st.name = name; delete st.await; await setState(ctx, st);
      return show(ctx, { text: 'نوع حساب «' + esc(name) + '» چیه؟', kb: [[b('ریل', 'a:kind:live'), b('دمو', 'a:kind:demo')], [b('بکتست', 'a:kind:bt'), b('پراپ', 'a:kind:prop')], [b('انصراف', 'x')]] });
    }
    if (st.k === 'adr') {
      const ok = admin ? await admin.replyTicket(st.id, text) : false;
      await store.clearState(ctx.tgId);
      if (!ok) { await flash(ctx, 'ارسال پاسخ ممکن نشد.'); }
      return show(ctx, await adminTicket(st.id));
    }
    if (st.k === 'adbc') {
      const body = text.slice(0, 600);
      st.text = body; delete st.await; await setState(ctx, st);
      return show(ctx, { text: '<b>پیش‌نمایش پیام</b>\n' + esc(body) + '\n\nمخاطب: ' + ({ all: 'همه کاربران سایت', a7: 'فعال ۷ روز اخیر', tg: 'کاربران ربات', both: 'سایت و ربات', gr: 'گروه‌هایی که مایکی توشونه (کانال‌ها نه)', every: 'همه: سایت، ربات و گروه‌ها' }[st.aud] || ''), kb: [[b('ارسال', 'ad:bcs'), b('انصراف', 'ad')]] });
    }
    if (st.k === 'cfg') {
      const v = num(text); if (!(v > 0)) return say(ctx, 'یک عدد مثبت بفرست.');
      // «بالانس فعلی»: بالانس اولیه طوری تنظیم می‌شه که با احتساب همهٔ روزهای ثبت‌شده، بالانس فعلی ژورنال همین عدد بشه
      if (st.f === 'cur') { await mutate(ctx.uid, ctx.prefs.tz, (c) => { let b0 = v; for (let i = 0; i < 6; i++) { c.balance = Math.max(1, b0); const net = J.compute(c).net; const nb = Math.round((v - net) * 100) / 100; if (Math.abs(nb - b0) < 0.005) { b0 = nb; break; } b0 = nb; } c.balance = Math.max(1, Math.round(b0 * 100) / 100); }); return done((V) => settingsView(V, ctx.prefs)); }
      await mutate(ctx.uid, ctx.prefs.tz, (c) => { c[st.f] = v; });
      return done((V) => settingsView(V, ctx.prefs));
    }
    await store.clearState(ctx.tgId);
  }

  async function showMenu(ctx) {
    ctx.navData = 'm'; // منو ریشهٔ مسیره: هر جا که منو نشون داده بشه (دکمه، /start، بعد از یادآوری...) تاریخچهٔ برگشت پاک می‌شه
    // اگه دیتابیس در دسترس نباشه، منو با یک ژورنال خالی ساخته می‌شه تا ربات (نرخ ارز، اخبار و ...) از کار نیفته
    let V, down = false;
    try { V = await view(ctx.uid, ctx.prefs.tz); }
    catch (e) {
      down = true; console.error('menu (db down):', e && e.message);
      const doc = emptyDoc(J.nowInTz(ctx.prefs.tz, now())), aid = actId(doc);
      const c = J.normalizeJournal(doc.j[aid], J.nowInTz(ctx.prefs.tz, now()));
      V = { doc, aid, c, acct: doc.list.find((x) => x.id === aid), a: J.compute(c) };
    }
    let adm = false; try { adm = await isAdm(ctx); } catch (e) { adm = false; }
    const mv = menuView(V, J.nowInTz(ctx.prefs.tz, now()), adm, await gvFlag(adm), await gvUi(), isOwner(ctx));
    if (down && mv && typeof mv.text === 'string') mv.text += '\n\nاتصال به پایگاه داده برقرار نیست؛ ژورنال موقتاً در دسترس نیست ولی نرخ ارز و بخش‌های دیگر کار می‌کنن.';
    await show(ctx, mv);
  }
  // مسیریابی دستورها به همان منطق دکمه‌ها
  async function nav(ctx, data) { return route(ctx, data, null); }

  async function onCallback(q) {
    const msg = q.message;
    if (!msg || !msg.chat || msg.chat.type !== 'private') {
      if (msg && msg.chat && groups && groups.onCallback) return groups.onCallback(q); // دکمهٔ «بروزرسانی نرخ‌ها» زیر پیام گروه
      try { await tg.answer(q.id); } catch (e) { /* ignore */ } return;
    }
    const ctx = await mkctx(q.from, msg.chat.id, msg.message_id);
    let toast = '';
    if ((q.data || '') !== 'fj' && await joinGate(ctx)) { try { await tg.answer(q.id, 'اول عضو کانال شو'); } catch (e) { /* ignore */ } return; }
    try { toast = await route(ctx, q.data || '', q) || ''; }
    finally { try { await tg.answer(q.id, typeof toast === 'string' ? toast : ''); } catch (e) { /* ignore */ } }
  }

  const rcSel = new Map(); // tgId -> انتخاب‌های کارت دلخواه
  // ضد اسپم کارت دلخواه: برای هر کاربر فاصلهٔ ۸ ثانیه بین ساخت‌ها و حداکثر ۲۰ ساخت در ساعت؛ برای کل ربات حداکثر ۶۰ ساخت در دقیقه. ادمین‌ها محدود نیستن.
  const rcHits = new Map(); let rcGlobal = [];
  function rcSpam(uid, sub, adm) {
    if (adm) return null;
    const t = Date.now(), h = (rcHits.get(uid) || []).filter((x) => t - x < 3600e3);
    rcGlobal = rcGlobal.filter((x) => t - x < 60e3);
    if (rcGlobal.length >= 60) return 'الان ساخت کارت شلوغه؛ یک دقیقه دیگه دوباره امتحان کن.';
    const gap = sub === 'f' ? 4000 : 8000;
    if (h.length && t - h[h.length - 1] < gap) return 'یه کم صبر کن و دوباره بزن.';
    if (h.length >= (sub === 'f' ? 40 : 20)) return 'سقف ساخت کارت این ساعت پر شد؛ بعداً دوباره امتحان کن.';
    h.push(t); rcGlobal.push(t); if (rcHits.size > 5000) rcHits.clear(); rcHits.set(uid, h);
    return null;
  }
  const rcTheme = new Map(); // tgId -> تم کارت
  const rcSize = new Map(); // tgId -> اندازهٔ کارت
  const rcLast = new Map(); // tgId -> آخرین تصویر ساخته‌شده (برای ارسال فایل کامل)
  const RC_GOLD = { coin: 'سکه', mesghal: 'مثقال', gram18: '۱۸ عیار', silver: 'نقره', ons: 'انس' };
  const rcItems = (d) => [
    ...(d.fiat || []).map((x) => ({ id: 'f:' + x.code, label: x.code })),
    ...(d.gold || []).map((x) => ({ id: 'g:' + x.key, label: RC_GOLD[x.key] || x.name })),
    ...cryptoRows(d).map((r) => ({ id: 'c:' + r.sym, label: r.sym }))
  ];
  async function route(ctx, data, q) {
    if (data === 'bk') { // برگشت: صفحهٔ فعلی رو بردار و صفحهٔ قبلی رو دوباره نشون بده
      const st = navStack.get(String(ctx.tgId)) || [];
      st.pop(); const prev = st.pop();
      navStack.set(String(ctx.tgId), st);
      data = prev || 'm';
    }
    ctx.navData = data;
    return routeInner(ctx, data, q);
  }
  async function routeInner(ctx, data, q) {
    const p = data.split(':');
    const tz = ctx.prefs.tz, today = J.nowInTz(tz, now());
    const V = () => view(ctx.uid, tz);
    const cmd = p[0];
    if (cmd === 'noop') return;
    if (cmd === 'x') { await store.clearState(ctx.tgId); return showMenu(ctx); }
    if (cmd === 'm') { await store.clearState(ctx.tgId); return showMenu(ctx); }
    if (cmd === 'mo') { await show(ctx, moreView(await V())); return; }
    if (cmd === 'help') { await show(ctx, { text: HELP, kb: [[b('منو', 'm')]] }); return; }

    // روز
    if (cmd === 'd') { const ymd = (p[1] && fromD8(p[1])) || today; await show(ctx, dayView(await V(), ymd, today)); return; }
    if (cmd === 'b') { // شمارندهٔ سریع
      const ymd = fromD8(p[1]), k = p[2], dir = +p[3];
      let res = null;
      const out = await mutate(ctx.uid, tz, (c) => {
        const hit = dir > 0 ? J.ensureDay(c, ymd) : J.findDay(c, ymd);
        if (!hit) return { abort: true, why: 'none' };
        res = J.bumpDay(c, hit.wi, hit.di, k, dir, J.hm(J.nowInTz(tz, now())));
        if (!res.ok) return { abort: true, why: res.why };
        const d = c.weeks[hit.wi].d[hit.di];
        if (dir > 0 && d.t.length && d.t[d.t.length - 1].r === k.toUpperCase() && !d.t[d.t.length - 1].s) { const h = now().getUTCHours(); d.t[d.t.length - 1].s = h < 7 ? 'a' : h < 12 ? 'l' : h < 21 ? 'n' : ''; }
        return { ok: true };
      });
      await show(ctx, dayView(await V(), ymd, today));
      if (out && out.abort) return out.why === 'manual' ? 'نتیجهٔ این روز دستی ثبت شده' : out.why === 'none' ? 'چیزی برای کم کردن نیست' : '';
      return (dir > 0 ? '+' : '-') + ' ' + k.toUpperCase() + ' ثبت شد';
    }
    if (cmd === 'bd') { await askText(ctx, { k: 'dbal', date: p[1], await: 'text' }, 'بالانس پایان این روز رو به دلار بفرست (مثلاً 10250).\nبرای برگشتن به محاسبهٔ خودکار بنویس: خودکار'); return; }
    if (cmd === 'dp') { await askText(ctx, { k: 'dpl', date: p[1], await: 'text' }, 'سود و ضرر این روز رو به دلار بفرست؛ مثلاً «سود 120 ضرر 45» یا «120 45».\nفقط سود: «+75»  |  فقط ضرر: «-30»\nبرای برگشتن به محاسبهٔ خودکار بنویس: خودکار'); return; }
    if (cmd === 'n') { await askText(ctx, { k: 'note', date: p[1], await: 'text' }, 'یادداشت این روز رو بفرست (دلیل ورود، احساس، درس امروز).'); return; }

    // هفته
    if (cmd === 'w') { const ymd = (p[1] && fromD8(p[1])) || today; await show(ctx, weekView(await V(), ymd, today)); return; }
    if (cmd === 'wk') {
      const ymd = fromD8(p[1]), n7 = p[2] === '7';
      await mutate(ctx.uid, tz, (c) => { const hit = J.findDay(c, ymd); if (!hit) return { abort: true }; const w = c.weeks[hit.wi]; if (n7) { J.addWeeksRange(c, ymd, 1, true); } else { if (w.d.slice(5).some((d) => d.tp || d.sl || d.be || d.t.length || d.note || (d.m && d.m !== 'a'))) return { abort: true, why: 'used' }; w.d = w.d.slice(0, 5); w.n = 5; } });
      await show(ctx, weekView(await V(), ymd, today)); return;
    }
    if (cmd === 'nw') {
      const n7 = p[1] === '7' ? true : p[1] === '5' ? false : null;
      let added = null;
      await mutate(ctx.uid, tz, (c) => { if (n7 !== null) c.wk7 = n7; const i = J.addNextWeek(c); added = J.dayToYmd(J.weekStartDay(c.weeks[i])); });
      const V2 = await V();
      const pnl = weekView(V2, added, today);
      pnl.text = 'هفتهٔ جدید ساخته شد.\n\n' + pnl.text;
      await show(ctx, pnl); return 'هفتهٔ جدید';
    }

    // آمار
    if (cmd === 's') { await show(ctx, statsView(await V(), p[1] || 'w', today)); return; }

    // مرور هفته
    if (cmd === 'r') { const ymd = (p[1] && fromD8(p[1])) || today; await show(ctx, reviewView(await V(), ymd)); return; }
    if (cmd === 'rv') {
      const ymd = fromD8(p[1]), i = +p[2];
      await mutate(ctx.uid, tz, (c) => { const hit = J.findDay(c, ymd); if (!hit) return { abort: true }; const w = c.weeks[hit.wi]; w.rv = w.rv || { t: '', b: [] }; const r = c.rules[i]; if (!r) return { abort: true }; const k = w.rv.b.indexOf(r); if (k >= 0) w.rv.b.splice(k, 1); else w.rv.b.push(r); });
      await show(ctx, reviewView(await V(), ymd)); return;
    }
    if (cmd === 'rn') { await askText(ctx, { k: 'rvnote', date: p[1], await: 'text' }, 'یادداشت مرور این هفته رو بفرست (چی خوب بود، چی باید عوض بشه).'); return; }

    // ثبت معامله
    if (cmd === 't') {
      if (p[1] === 'new') { await startWizard(ctx, await V(), p[2] || d8(today)); return; }
      const st = await store.getState(ctx.tgId);
      if (!st || st.k !== 'trade') { await show(ctx, note('این ثبت منقضی شده. از منو دوباره شروع کن.')); return; }
      const Vv = await V();
      st.msg = ctx.msgId;
      if (p[1] === 'r') { st.r = p[2]; if (st.r !== 'TP') st.rr = ''; }
      else if (p[1] === 'p') st.p = st.p === p[2] ? '' : p[2];
      else if (p[1] === 'rr') st.rr = num(p[2]);
      else if (p[1] === 'y') { const s = Vv.c.setups[+p[2]]; st.y = st.y === s ? '' : (s || ''); }
      else if (p[1] === 'ask') {
        const pr = { p: 'نماد رو بفرست (مثلاً USDJPY).', rr: 'RR رو بفرست (مثلاً 2.5).', y: 'اسم استراتژی یا ستاپ رو بفرست (مثلاً ORB).', g: 'برچسب رفتاری رو بفرست (تا ۲۰ حرف؛ مثلاً FOMO).', f: 'کارمزد معامله رو به دلار بفرست.', z: 'اندازهٔ لات رو بفرست (مثلاً 0.25).', h: 'ساعت معامله رو بفرست (مثلاً 14:30).', bal: 'بالانس پایان این روز رو به دلار بفرست (مثلاً 10250). با ذخیرهٔ معامله، نتیجهٔ این روز از روی همین بالانس حساب می‌شه.' }[p[2]];
        st.await = p[2]; await setState(ctx, st);
        await show(ctx, { text: pr, kb: [[b('بازگشت به ثبت', 't:back')]] }); return;
      }
      else if (p[1] === 'back') { delete st.await; }
      else if (p[1] === 'save') {
        if (!st.r) return 'اول نتیجه رو انتخاب کن';
        const ok = await saveWizard(ctx, st);
        if (!ok) { await show(ctx, note('ذخیره نشد.')); return; }
        const ymd = fromD8(st.date), V2 = await V(), pn = dayView(V2, ymd, today);
        pn.text = 'معامله ذخیره شد.\n\n' + pn.text;
        await show(ctx, pn); return 'ذخیره شد';
      }
      await setState(ctx, st);
      await show(ctx, wizView(Vv, st)); return;
    }
    if (cmd === 'ph') {
      const st = await store.getState(ctx.tgId);
      if (!st || st.k !== 'photo') return 'منقضی شد';
      if (p[1] === 'ai') {
        if (!st.fid) return 'منقضی شد';
        await store.clearState(ctx.tgId); ctx.photoFid = st.fid;
        await show(ctx, { text: '⏳ مایکی داره عکس رو نگاه می‌کنه…', kb: [] });
        await aiTurn(ctx, null, IMG_Q);
        ctx.fresh = true; await showMenu(ctx); return;
      }
      if (st.fid && !st.i) {
        try { if (store.isOffline && store.isOffline(ctx.uid)) return 'ذخیرهٔ عکس تا وصل شدن دیتابیس ممکن نیست'; const f = await tg.getFile(st.fid); if (!f.buf || f.buf.length > 900e3) return 'حجم عکس بیشتر از ۹۰۰ کیلوبایته'; st.i = await store.putImage(ctx.uid, f.mime || 'image/jpeg', f.buf); if (!st.i) return 'سقف عکس‌های ذخیره‌شده پر شده'; }
        catch (e) { return 'دریافت عکس ممکن نشد'; }
      }
      let ok = false;
      await mutate(ctx.uid, tz, (c) => { const hit = J.findDay(c, today); if (!hit) return { abort: true }; const d = c.weeks[hit.wi].d[hit.di]; if (!d.t.length) return { abort: true }; d.t[d.t.length - 1].i = st.i; J.touchDay(c, hit.wi, hit.di); ok = true; });
      await store.clearState(ctx.tgId);
      await show(ctx, ok ? dayView(await V(), today, today) : note('امروز معامله‌ای با جزئیات نداری که عکس بهش وصل بشه. اول معامله ثبت کن.'));
      return ok ? 'عکس وصل شد' : '';
    }

    // بکتست
    if (cmd === 'bt') {
      if (!p[1]) {
        const Vv = await V();
        await show(ctx, { text: '<b>بکتست</b>\nچند هفتهٔ پشت‌سرهم رو با یک تاریخ شروع می‌سازم تا نتیجه‌های گذشته رو ثبت کنی.\nحساب فعال: <b>' + esc(Vv.acct.name) + '</b> (' + (KINDS[Vv.acct.kind] || '') + ')\n\nپیشنهاد: برای بکتست یک حساب جدا از نوع «بکتست» بساز تا آمار حساب اصلی خراب نشه.', kb: [[b('ادامه روی همین حساب', 'bt:s')], [b('ساخت حساب بکتست جدید', 'a:new:bt')], [b('منو', 'm')]] }); return;
      }
      if (p[1] === 's') { await askText(ctx, { k: 'bt', await: 'start' }, 'تاریخ شروع بکتست رو بفرست.\nمثال: 2026-01-05 یا 1404/10/15'); return; }
      const st = await store.getState(ctx.tgId); if (!st || st.k !== 'bt') return 'منقضی شد';
      if (p[1] === 'n') {
        if (p[2] === 'today') { const s = fromD8(st.start); st.n = Math.max(1, Math.min(104, Math.ceil((J.ymdToDay(today.y, today.m, today.d) - J.ymdToDay(s.y, s.m, s.d)) / 7) + 1)); }
        else st.n = +p[2];
        await setState(ctx, st);
        await show(ctx, btLenPanel(st.n, (await V()).c)); return;
      }
      if (p[1] === 'go') {
        const s = fromD8(st.start); let added = 0;
        await mutate(ctx.uid, tz, (c) => { added = J.addWeeksRange(c, s, st.n, p[2] === '7'); });
        await store.clearState(ctx.tgId);
        const pn = weekView(await V(), s, today);
        pn.text = added + ' هفتهٔ جدید اضافه شد (هفته‌های تکراری ساخته نشدن).\nحالا روزها رو باز کن و معامله‌ها رو ثبت کن.\n\n' + pn.text;
        await show(ctx, pn); return;
      }
    }

    // لات
    if (cmd === 'lot') { await store.setState(ctx.tgId, { k: 'lot', chat: ctx.chat }); const st = await store.getState(ctx.tgId); st.msg = ctx.msgId; await setState(ctx, st); await show(ctx, lotView(await V(), st)); return; }
    if (cmd === 'l') {
      let st = await store.getState(ctx.tgId); if (!st || st.k !== 'lot') st = { k: 'lot', chat: ctx.chat };
      st.msg = ctx.msgId;
      if (p[1] === 'p') { st.pre = p[2]; delete st.sl; }
      else if (p[1] === 'reset') { st = { k: 'lot', chat: ctx.chat, msg: ctx.msgId }; }
      else if (p[1] === 'ask') {
        const pr = { sl: 'فاصلهٔ حد ضرر رو بفرست (به واحد نمایش‌داده‌شده).', risk: 'درصد ریسک رو بفرست (مثلاً 1).', bal: 'بالانس رو به دلار بفرست.', rate: 'قیمت فعلی جفت‌ارز رو بفرست (مثلاً 150.25).' }[p[2]];
        st.await = p[2]; await setState(ctx, st); await show(ctx, { text: pr, kb: [[b('بازگشت', 'l:back')]] }); return;
      } else if (p[1] === 'back') delete st.await;
      await setState(ctx, st);
      await show(ctx, lotView(await V(), st)); return;
    }

    // حساب‌ها
    if (cmd === 'ac') { await show(ctx, acctView(await V())); return; }
    if (cmd === 'a') {
      if (p[1] === 'go') {
        await mutate(ctx.uid, tz, (c, doc) => { if (!doc.list.some((x) => x.id === p[2])) return { abort: true }; doc.act = p[2]; doc.actAt = Date.now(); });
        await show(ctx, acctView(await V())); return 'حساب عوض شد';
      }
      if (p[1] === 'new') { await askText(ctx, { k: 'acct', kind: p[2] || '', await: 'name' }, 'اسم حساب جدید رو بفرست (مثلاً بکتست طلا).'); return; }
      if (p[1] === 'kind') {
        const st = await store.getState(ctx.tgId); if (!st || st.k !== 'acct') return 'منقضی شد';
        st.kind = p[2]; await setState(ctx, st);
        await show(ctx, marketView(true, 'fx', 'a:mk:')); return;
      }
      if (p[1] === 'mk') {
        const st = await store.getState(ctx.tgId); if (!st || st.k !== 'acct' || !st.kind) return 'منقضی شد';
        const mk = p[2] === 'cr' ? 'cr' : 'fx';
        await mutate(ctx.uid, tz, (c, doc) => {
          if (doc.list.length >= 12) return { abort: true };
          const id = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
          const j = J.defaultJournal(today, mk);
          ['risk', 'tpPct', 'target', 'dd', 'ddType', 'ddDay', 'mode', 'cal', 'balance', 'wk7'].forEach((k) => { j[k] = c[k]; });
          j.meta.mkAsked = true;
          doc.list.push({ id, name: st.name, color: COLORS[doc.list.length % COLORS.length], kind: st.kind });
          doc.j[id] = j;
          doc.act = id; doc.actAt = Date.now();
        });
        await store.clearState(ctx.tgId);
        await show(ctx, acctView(await V())); return 'حساب ساخته شد';
      }
    }

    // CSV
    if (cmd === 'csv') {
      if (!p[1]) { await show(ctx, { text: '<b>خروجی CSV</b>\nکدوم رو بفرستم؟', kb: [[b('حساب فعال', 'csv:one'), b('همهٔ حساب‌ها', 'csv:all')], [b('منو', 'm')]] }); return; }
      const Vv = await V();
      let text;
      if (p[1] === 'one') text = J.csvText(Vv.c, Vv.acct.name);
      else {
        const parts = Vv.doc.list.map((x) => J.csvText(J.normalizeJournal(Vv.doc.j[x.id]), x.name));
        text = parts[0] + parts.slice(1).map((t) => '\r\n' + t.replace(/^﻿[^\r\n]*\r\n?/, '')).join('');
      }
      const iso = J.isoOf(today);
      await tg.sendDoc(ctx.chat, 'Surpri3eFX-journal-' + iso + '.csv', Buffer.from(text, 'utf8'), 'خروجی ژورنال');
      ctx.fresh = true;
      { const a2 = await isAdm(ctx); await show(ctx, menuView(await V(), today, a2, await gvFlag(a2), await gvUi(), isOwner(ctx))); }
      return 'فایل ارسال شد';
    }

    // ستاپ و قوانین
    if (cmd === 'su') {
      if (!p[1]) { await show(ctx, setupView(await V())); return; }
      if (p[1] === 'add') { await askText(ctx, { k: 'su', t: p[2], await: 'text' }, p[2] === 's' ? 'اسم استراتژی یا ستاپ رو بفرست (مثلاً ORB یا Order Block).' : 'قانون رو بنویس (مثلاً: بدون ستاپ وارد نمی‌شم).'); return; }
      if (p[1] === 'del') { await mutate(ctx.uid, tz, (c) => { const arr = p[2] === 's' ? c.setups : c.rules; arr.splice(+p[3], 1); }); await show(ctx, setupView(await V())); return; }
    }

    // تنظیمات
    if (cmd === 'st') {
      ctx.prefs.tgId = ctx.tgId;
      ctx.prefs.na = await NA.get(ctx.tgId);
      if (!p[1]) { await show(ctx, settingsView(await V(), ctx.prefs)); return; }
      if (p[1] === 'cal') await mutate(ctx.uid, tz, (c) => { c.cal = c.cal === 'j' ? 'g' : 'j'; });
      else if (p[1] === 'tz') { const z = TZS[p[2]]; if (z) { await store.setPrefs(ctx.tgId, { tz: z[0] }); ctx.prefs.tz = z[0]; } }
      else if (p[1] === 'ask') { await askText(ctx, { k: 'cfg', f: p[2], await: 'text' }, { risk: 'درصد ریسک هر معامله رو بفرست (مثلاً 1).', tpPct: 'درصد سود هر TP رو بفرست (مثلاً 2).', balance: 'بالانس اولیه (بالانسِ اول شروع ژورنال) رو به دلار بفرست.', cur: 'بالانس الان حسابت رو به دلار بفرست؛ ربات بالانس اولیه رو خودش طوری تنظیم می‌کنه که با احتساب همهٔ سود و زیان‌های ثبت‌شده، بالانس فعلی ژورنال همین عدد بشه.' }[p[2]] || 'عدد رو بفرست.'); return; }
      await show(ctx, settingsView(await V(), ctx.prefs)); return;
    }


    // نوع بازار
    if (cmd === 'mk') {
      if (!p[1]) { const Vv = await V(); await show(ctx, marketView(false, Vv.c.mk)); return; }
      const mk = p[1] === 'cr' ? 'cr' : 'fx';
      await mutate(ctx.uid, tz, (c) => { J.setMarket(c, mk); c.meta.mkAsked = true; });
      await store.clearState(ctx.tgId);
      await showMenu(ctx); return mk === 'cr' ? 'بازار: کریپتو (شنبه تا جمعه)' : 'بازار: فارکس (دوشنبه تا جمعه)';
    }

    // نرخ ارز و طلا / ارز دیجیتال: عکس + متن قیمت‌ها زیرش
    if (cmd === 'rt') {
      const sub = p[1] || '';
      const refresh = sub === 'r' || sub === 'rf' || sub === 'rc' || (sub === 'k' && p[3] === 'r');
      let d = null;
      try { d = rates ? await rates.get({ force: refresh }) : null; } catch (e) { d = null; }
      if (!d || !hasAnyRates(d)) { await show(ctx, { text: '<b>نرخ ارز و طلا</b>\nالان به منبع قیمت‌ها وصل نشدم؛ چند دقیقه بعد دوباره امتحان کن.', kb: [[b('تلاش دوباره', 'rt:r'), b('منو', 'm')]], plain: true }); return; }
      if (sub === 'k') {
        const coin = cryptoRows(d).find((r) => r.sym === String(p[2] || '').toUpperCase());
        if (!coin) { await show(ctx, { text: 'این ارز توی لیست نیست.', kb: [[b('نرخ ارز', 'rt'), b('منو', 'm')]] }); return; }
        await show(ctx, { text: coinText(coin, d, tz), kb: [[bs('بروزرسانی', 'rt:k:' + String(p[2] || '') + ':r', 'primary'), b('نرخ ارز', 'rt')], [b('منو', 'm')]] }); return;
      }
      // همه‌چیز توی یک پیام متنی (مثل گروه‌ها)؛ عکس کارتی با انتخاب خودِ کاربر
      const kb = [];
      if (render && render.ratesCard) kb.push([bs('ساخت کارت دلخواه', 'rc', 'success')]);
      kb.push([bs('بروزرسانی', 'rt:r', 'primary'), b('منو', 'm')]);
      await show(ctx, { text: ratesText(d, tz, ['fiat', 'gold', 'crypto']), kb, plain: true });
      return;
    }
    // ساخت کارت تصویری دلخواه (برای همه، با ضد اسپم): ارزها و نرخ‌ها رو انتخاب می‌کنه و کارت ساخته می‌شه
    if (cmd === 'rc') {
      if (!(render && render.ratesCard)) { await show(ctx, note('ساخت کارت الان در دسترس نیست.')); return; }
      let d = null;
      try { d = rates ? await rates.get({ force: false }) : null; } catch (e) { d = null; }
      if (!d || !hasAnyRates(d)) { await show(ctx, { text: '<b>کارت دلخواه</b>\nالان به منبع قیمت‌ها وصل نشدم؛ چند دقیقه بعد دوباره امتحان کن.', kb: [[b('تلاش دوباره', 'rc'), b('منو', 'm')]], plain: true }); return; }
      const items = rcItems(d), ids = items.map((x) => x.id);
      let sel = rcSel.get(String(ctx.tgId));
      if (!sel) { // انتخاب‌های قبلی از حافظهٔ ماندگار (با ری‌استارت سرور و قطع دیتابیس هم از بین نمی‌ره)
        const sv = await kvGet('rcp:' + ctx.tgId).catch(() => null);
        if (sv && Array.isArray(sv.sel)) { sel = new Set(sv.sel.filter((x) => ids.includes(x))); if (RATE_THEMES[sv.th]) rcTheme.set(String(ctx.tgId), sv.th); if (RATE_SIZES[sv.sz]) rcSize.set(String(ctx.tgId), sv.sz); }
        else sel = new Set(['f:USD', 'f:EUR', 'g:coin', 'c:BTC'].filter((x) => ids.includes(x)));
        rcSel.set(String(ctx.tgId), sel);
      }
      for (const x of [...sel]) if (!ids.includes(x)) sel.delete(x);
      const sub = p[1] || '';
      if (sub === 't') { const id = p[2] + ':' + p[3]; if (ids.includes(id)) { if (sel.has(id)) sel.delete(id); else sel.add(id); } }
      else if (sub === 'a') ids.forEach((x) => sel.add(x));
      else if (sub === 'n') sel.clear();
      else if (sub === 'th' && RATE_THEMES[p[2]]) rcTheme.set(String(ctx.tgId), p[2]);
      else if (sub === 'z' && RATE_SIZES[p[2]]) rcSize.set(String(ctx.tgId), p[2]);
      if (['t', 'a', 'n', 'th', 'z'].includes(sub)) kvSet('rcp:' + ctx.tgId, { sel: [...sel], th: rcTheme.get(String(ctx.tgId)) || 'light', sz: rcSize.get(String(ctx.tgId)) || 'auto' }).catch(() => {});
      if (sub === 'go' || sub === 'z' || sub === 'f') {
        if (!sel.size) return 'حداقل یکی رو انتخاب کن.';
        { const lim = rcSpam(String(ctx.tgId), sub, await isAdm(ctx)); if (lim) return lim; }
        const uid = String(ctx.tgId), szk = rcSize.get(uid) || 'auto', cap = botName ? '@' + String(botName).replace(/^@/, '') : '';
        if (sub === 'f') { // فایل کامل (تلگرام عکس رو فشرده می‌کنه؛ فایل، کیفیت اصلی رو نگه می‌داره)
          const last = rcLast.get(uid);
          if (!last) return 'اول کارت رو بساز.';
          try { await tg.sendFile(ctx.chat, last, 'Surpri3eFX-rates.png', 'image/png', cap); } catch (e) { console.error('rc file:', e && e.message); return 'ارسال فایل نشد.'; }
          return 'فایل با کیفیت کامل فرستاده شد';
        }
        // «ساخت» و «بروزرسانی» قیمت تازه می‌گیرن؛ عوض کردن اندازه همون قیمت‌های کش‌شده رو به کار می‌بره
        let dd = d;
        if (sub === 'go') { try { dd = (rates ? await rates.get({ force: true }) : null) || d; } catch (e) { dd = d; } }
        const picks = { fiat: [], gold: [], crypto: [] };
        for (const x of sel) { const [k, v] = [x.slice(0, 1), x.slice(2)]; (k === 'f' ? picks.fiat : k === 'g' ? picks.gold : picks.crypto).push(v); }
        let buf = null;
        try { buf = await render.ratesCard({ data: dd, tz, picks, theme: rcTheme.get(uid) || 'light', size: szk }); } catch (e) { console.error('rates card:', e && e.message); }
        if (!buf) { await show(ctx, { text: 'ساخت کارت نشد؛ دوباره امتحان کن.', kb: [[b('بازگشت', 'rc'), b('منو', 'm')]], plain: true }); return; }
        rcLast.set(uid, buf);
        const szb = Object.keys(RATE_SIZES).map((k) => (k === szk ? bs('✓ ' + RATE_SIZES[k][0], 'rc:z:' + k, 'success') : b(RATE_SIZES[k][0], 'rc:z:' + k)));
        await show(ctx, { photo: buf, text: cap, kb: [szb.slice(0, 3), szb.slice(3), [bs('بروزرسانی', 'rc:go', 'primary'), bs('فایل کامل', 'rc:f', 'success')], [b('ویرایش انتخاب', 'rc'), b('منو', 'm')]] });
        return;
      }
      const rows = [], btn = (x) => (sel.has(x.id) ? bs('✓ ' + x.label, 'rc:t:' + x.id, 'success') : b(x.label, 'rc:t:' + x.id));
      for (const grp of ['f', 'g', 'c']) { const g = items.filter((x) => x.id[0] === grp).map(btn); for (let i = 0; i < g.length; i += 4) rows.push(g.slice(i, i + 4)); }
      rows.push([b('همه', 'rc:a'), b('هیچ‌کدوم', 'rc:n')]);
      const th = rcTheme.get(String(ctx.tgId)) || 'light', tk = Object.keys(RATE_THEMES), tb = tk.map((k) => (k === th ? bs('✓ ' + RATE_THEMES[k].name, 'rc:th:' + k, 'success') : b(RATE_THEMES[k].name, 'rc:th:' + k)));
      for (let i = 0; i < tb.length; i += 3) rows.push(tb.slice(i, i + 3));
      rows.push([bs('ساخت کارت (' + String(sel.size).replace(/\d/g, (c) => '۰۱۲۳۴۵۶۷۸۹'[c]) + ' مورد)', 'rc:go', 'success')]);
      rows.push([b('نرخ ارز', 'rt'), b('منو', 'm')]);
      const names = items.filter((x) => sel.has(x.id)).map((x) => x.label), shown = names.slice(0, 12).join('، ') + (names.length > 12 ? ' و ' + (names.length - 12) + ' مورد دیگه' : '');
      await show(ctx, { text: '<b>کارت دلخواه</b>\nارز، طلا و ارز دیجیتالی که می‌خوای توی کارت باشه رو انتخاب کن و یه تم بزن (سبزها انتخاب‌شده‌ان)؛ بعد «ساخت کارت» رو بزن.\n\n<b>انتخاب فعلی تو:</b> ' + (shown ? esc(shown) : 'هیچی') + '\nانتخاب‌هات ذخیره می‌شه و دفعهٔ بعد همین‌ها میاد.', kb: rows });
      return;
    }

    // اخبار و سشن: فقط تصویر
    if (cmd === 'nx') {
      const nowMs = now().getTime();
      if (!p[1] || p[1] === 'h') { await nav(ctx, 'nx:i:d0:' + (p[1] === 'h' && ['H', 'M', 'L'].includes(p[2]) ? p[2] : 'M')); return; } // مستقیم عکس امروز؛ صفحهٔ واسطه حذف شد
      const tryPhoto = async (maker, kb, textFallback) => {
        let buf = null;
        try { buf = maker ? await maker() : null; } catch (e) { buf = null; }
        if (buf) {
          try { await show(ctx, { photo: buf, text: '', kb }); return; } catch (e) { console.error('photo send failed:', e && e.message); }
        }
        await show(ctx, { text: textFallback(), kb, plain: true });
      };
      if (p[1] === 'al') {
        if (p[2] === 't') { const na0 = await NA.get(ctx.tgId); await NA.set(ctx.tgId, { on: !na0.on }); }
        else if (p[2] === 'l') { const na0 = await NA.get(ctx.tgId), L = NA.LEADS; await NA.set(ctx.tgId, { lead: L[(L.indexOf(na0.lead) + 1) % L.length] }); }
        await show(ctx, await alertView(ctx)); return;
      }
      if (p[1] === 's') {
        await tryPhoto(render && render.sessions ? () => render.sessions({ tz, nowMs }) : null,
          [[b('اخبار امروز', 'nx:i:d0:M'), b('اخبار هفته', 'nx:i:w:M')], [b('منو', 'm')]],
          () => sessionsText(tz, nowMs));
        return;
      }
      if (p[1] === 'i') {
        const mode = ['d0', 'd1', 'w', 'nw'].includes(p[2]) ? p[2] : 'd0', f = ['H', 'M', 'L'].includes(p[3]) ? p[3] : 'M';
        const ev = await newsEvents();
        if (!ev.length) { let why = ''; try { if (await isAdm(ctx)) { const ns = news && news.status ? news.status() : null; if (ns && ns.lastError) why = ' (خطا: ' + String(ns.lastError).slice(0, 40) + ')'; } } catch (e) { /* ignore */ } return 'هنوز داده‌ای از تقویم اخبار ندارم؛ چند دقیقه بعد دوباره امتحان کن' + why; }
        await tryPhoto(render && render.news ? () => render.news({ events: ev, tz, mode, impact: f, nowMs }) : null, nxImgKb(mode, f), () => newsText(ev, tz, mode, f, nowMs));
        return;
      }
    }

    // افزودن به گروه و تقویم
    if (cmd === 'ag') { await show(ctx, addGroupView()); return; }
    if (cmd === 'cal') {
      if (p[1] === 's' || p[1] === 'g' || p[1] === 'd') { const v = CAL.calendarView({ kind: p[1], y: +p[2], m: +p[3], page: +p[4] || 0, nowMs: now().getTime(), prefix: 'cal:' }); await show(ctx, { text: v.text, kb: v.kb.concat([[b('منو', 'm')]]) }); return; }
      await privateCalendar(ctx, 's'); return;
    }
    // یادآوری‌ها و کارت نتیجه
    if (cmd === 'rm') {
      if (p[1] === 'd') { const ok = reminders ? await reminders.remove(ctx.tgId, +p[2]) : false; await show(ctx, await remindersView(ctx)); return ok ? 'حذف شد' : 'پیدا نشد'; }
      await show(ctx, await remindersView(ctx)); return;
    }
    if (cmd === 'cd') { await privateCard(ctx, ['d', 'w', 'm', 'y', 'a'].includes(p[1]) ? p[1] : 'w'); return; }

    // دستیار هوش مصنوعی (پیوی)
    if (cmd === 'ai') {
      if (!p[1]) { await aiEnter(ctx, false); return; }
      if (p[1] === 'n') { await aiEnter(ctx, true); return 'گفتگوی تازه'; }
      if (p[1] === 's') {
        if (p[2] === 'as' || p[2] === 'at') {
          const pr = (AI.pref && await AI.pref(String(ctx.tgId))) || {};
          const key = p[2] === 'as' ? 'search' : 'think', cyc = p[2] === 'as' ? ['', 'auto', 'always', 'off'] : ['', 'auto', 'low', 'medium', 'high'];
          await AI.setPref(String(ctx.tgId), { [key]: cyc[(cyc.indexOf(pr[key] || '') + 1) % cyc.length] });
        }
        await show(ctx, await mikeySettings(ctx)); return;
      }
      if (p[1] === 'j') {
        const st0 = AI.status();
        if (!st0.on.private) { await aiEnter(ctx, false); return; }
        const Vj = await V();
        if (!Vj.a || !((Vj.a.tp || 0) + (Vj.a.sl || 0) + (Vj.a.be || 0))) { await flash(ctx, 'هنوز معامله‌ای ثبت نکردی که تحلیل کنم.'); return; }
        aiHist.delete(ctx.tgId);
        const sum = JSON.stringify(journalSummaryBot(Vj));
        await aiTurn(ctx, null, 'آمار ژورنال من رو تحلیل کن: نقطه‌قوت‌ها، نقطه‌ضعف‌ها و دو کار مشخص برای هفتهٔ بعد.', 'خلاصهٔ ژورنال کاربر (JSON): ' + sum.slice(0, 3500) + '\nفقط بر پایهٔ همین اعداد نظر بده و چیزی از خودت نساز.');
        return;
      }
    }

    // آموزش انگلیسی: یادگیری توی سایته؛ این‌جا فقط ارسال روزانه (روشن/خاموش) و راهنمای رفتن به سایت
    if (cmd === 'en') {
      const adm = await isAdm(ctx), open = await EN.isOpen();
      if (!adm && !open) { await show(ctx, note('بخش آموزش انگلیسی فعلاً برای کاربرها بسته‌ست.')); return; }
      let st; try { st = await EN.getState(ctx.tgId); } catch (e) { await show(ctx, note('الان به حافظهٔ پیشرفتت دسترسی ندارم؛ چند دقیقهٔ دیگه دوباره امتحان کن.')); return; }
      const sub = p[1];
      const view = () => EN.homeView(st, { admin: adm, open });
      if (sub === 'd') { await EN.toggleDaily(ctx.tgId, st); await show(ctx, view()); return; }
      await show(ctx, view()); return;
    }

    // عضویت اجباری و قرعه‌کشی
    if (cmd === 'fj') {
      GV.forgetMember(ctx.tgId);
      if ((await GV.isMember(tg, ctx.tgId)) === false) return 'هنوز عضو کانال نشدی';
      await store.clearState(ctx.tgId); await refDone(ctx.tgId); return showMenu(ctx);
    }
    if (cmd === 'gr') { if (p[1] === 'm') return grMsg(ctx); return grHome(ctx); }
    if (cmd === 'gv') {
      if (p[1] === 'go') return gvStart(ctx);
      if (p[1] === 'w') return gvWinnersView(ctx);
      if (p[1] === 'rp') return drawReplay(ctx);
      if (p[1] === 'x') { await store.clearState(ctx.tgId); await gvClearKb(ctx); }
      return gvHome(ctx);
    }

    // ادمین
    if (cmd === 'ad') {
      if (!(await isAdm(ctx))) { await show(ctx, note('دسترسی نداری.')); return; }
      if (!admin) { await show(ctx, note('بخش ادمین روی این سرور فعال نیست.')); return; }
      const sub = p[1];
      if (!sub) { await show(ctx, await adminHome(ctx)); return; }
      if (sub === 'gv') return adminGv(ctx, p.slice(2));
      if (sub === 'dm') return DMB.adminDm(ctx, p.slice(2));
      if (sub === 'fj') return adminFj(ctx, p.slice(2));
      if (sub === 'ads') return adminAds(ctx, p.slice(2));
      if (sub === 'en') return adminEnglish(ctx, p.slice(2));
      if (sub === 'img') {
        const inf = render && render.info ? await render.info() : { name: null, error: 'موتور تصویر به ربات وصل نیست' };
        let buf = null, err = '';
        try { buf = render && render.sessions ? await render.sessions({ tz, nowMs: now().getTime() }) : null; } catch (e) { err = String(e && e.message || e); }
        if (buf) { try { await show(ctx, { photo: buf, text: '', kb: [[b('بخش ادمین', 'ad')]] }); return 'موتور: ' + inf.name; } catch (e) { err = 'ارسال عکس: ' + String(e && e.message || e); } }
        await show(ctx, { text: '<b>ساخت عکس کار نمی‌کند</b>\nموتور: <code>' + esc(inf.name || 'هیچ‌کدام') + '</code>\nفونت‌ها: <code>' + (inf.fonts == null ? '?' : inf.fonts) + '</code>\n' + (inf.error || err ? '<blockquote>' + esc(inf.error || err) + '</blockquote>' : ''), kb: [[b('بخش ادمین', 'ad')]], plain: true });
        return;
      }
      if (sub === 'db') {
        let note2 = '';
        if (p[2] === 'sync') { const r = await admin.dbSync(); note2 = r && r.error ? 'همگام‌سازی نشد' : r && r.skipped ? 'یدک وصل نیست' : 'همگام شد (' + ((r.changed || []).length) + ' جدول تغییر کرده بود)'; }
        if (p[2] === 'sw') note2 = admin.dbSwitch() ? 'سوییچ شد' : 'هنوز کپی یدک کامل نشده؛ سوییچ ممکن نیست';
        const s = admin.dbStatus(), nm = (w) => (w === 'p' ? 'اصلی (Neon)' : 'یدک');
        const t = '<b>دیتابیس</b>\nفعال: <b>' + nm(s.active) + '</b>\nیدک: <b>' + ({ ready: 'آماده', syncing: 'در حال کپی اولیه', off: 'وصل نیست' })[s.standby] + '</b>\nآخرین همگام‌سازی: ' + (s.lastSync ? Math.round((Date.now() - s.lastSync) / 60000) + ' دقیقه پیش' : 'هنوز نشده') + (s.lastErr ? '\nآخرین خطا: <code>' + esc(String(s.lastErr).slice(0, 160)) + '</code>' : '') + '\nتعداد سوییچ‌ها: ' + s.switches + '\n\n<b>دیتابیس سوم (ربات)</b>\n' + (!hasAuxDb ? 'تنظیم نشده (DATABASE_URL_3)' : auxState.on ? (Date.now() < auxState.bad ? 'موقتاً قطع؛ کار روی دیتابیس اصلی' : 'فعال؛ گروه‌ها، تنظیمات ربات، یادآوری‌ها، مایکی، قرعه‌کشی و انگلیسی') : 'هنوز کپی اولیه انجام نشده' + (auxState.err ? ' (' + esc(auxState.err) + ')' : '')) + '\n\nاگه دیتابیس فعال قطع یا لیمیت بشه، ربات خودکار روی اون یکی می‌ره.';
        await show(ctx, { text: t, kb: [[b('همگام‌سازی الان', 'ad:db:sync'), b('سوییچ دستی', 'ad:db:sw')], [b('بازخوانی', 'ad:db'), b('بخش ادمین', 'ad')]] });
        return note2 || undefined;
      }
      if (sub === 'out') { await store.setAdmin(ctx.tgId, false); await showMenu(ctx); return 'از حالت ادمین بیرون اومدی'; }
      if (sub === 'u') { await show(ctx, await adminUsers(p[2] === 'a24' ? 'a24' : 'all', Math.max(0, +p[3] || 0))); return; }
      if (sub === 't') {
        if (!p[2] || p[2] === 'all') { await show(ctx, await adminTickets(p[2] === 'all')); return; }
        await show(ctx, await adminTicket(+p[2])); return;
      }
      if (sub === 'tr') { await askText(ctx, { k: 'adr', id: +p[2], await: 'text' }, 'پاسخ تیکت #' + p[2] + ' رو بفرست (تا ۱۵۰۰ حرف). کاربر توی زنگ سایت خبردار می‌شه.', [[b('انصراف', 'ad:t')]]); return; }
      if (sub === 'ts') { await admin.setTicketStatus(+p[2], p[3]); await show(ctx, await adminTicket(+p[2])); return 'وضعیت عوض شد'; }
      if (sub === 'bc') {
        if (!p[2]) { await show(ctx, { text: '<b>پیام همگانی</b>\nبه کی بفرستم؟', kb: [[b('همه کاربران سایت', 'ad:bc:all'), b('فعال ۷ روز اخیر', 'ad:bc:a7')], [b('همه کاربران ربات (تلگرام)', 'ad:bc:tg')], [b('سایت و تلگرام', 'ad:bc:both')], [b('گروه‌های مایکی', 'ad:bc:gr'), b('همه جا', 'ad:bc:every')], [b('بخش ادمین', 'ad')]] }); return; }
        await askText(ctx, { k: 'adbc', aud: p[2], await: 'text' }, 'متن پیام رو بفرست (حداکثر ۶۰۰ حرف).', [[b('انصراف', 'ad')]]); return;
      }
      if (sub === 'bcs') {
        const st = await store.getState(ctx.tgId); if (!st || st.k !== 'adbc' || !st.text) return 'منقضی شد';
        let site = null, tgSent = 0, tgFail = 0, grSent = 0, grFail = 0;
        const wantSite = ['all', 'both', 'every'].includes(st.aud), wantTg = ['tg', 'both', 'every'].includes(st.aud), wantGr = ['gr', 'every'].includes(st.aud);
        if (wantSite) site = await admin.broadcastSite('all', '', st.text);
        else if (st.aud === 'a7') site = await admin.broadcastSite('active7', '', st.text);
        if (wantTg) {
          const ids = admin.tgIds ? await admin.tgIds() : [];
          for (const id of ids) { try { await tg.send(id, esc(st.text)); tgSent++; } catch (e) { tgFail++; } await new Promise((r) => setTimeout(r, 40)); }
        }
        if (wantGr && groups && groups.list) {
          // فقط گروه‌ها و سوپرگروه‌های فعال؛ کانال‌ها هیچ‌وقت. فاصلهٔ ۱ ثانیه برای رعایت سقف تلگرام
          const gl = (await groups.list()).filter((g) => g.active && g.kind !== 'channel' && /^-/.test(String(g.id)));
          for (const g of gl) { try { await tg.send(g.id, esc(st.text)); grSent++; } catch (e) { grFail++; } await new Promise((r) => setTimeout(r, 1000)); }
        }
        await store.clearState(ctx.tgId);
        await show(ctx, { text: '<b>پیام فرستاده شد</b>\n' + (site ? 'سایت: ' + (site.ok ? site.recipients + ' نفر' : 'گیرنده‌ای نبود') + '\n' : '') + (wantTg ? 'تلگرام: ' + tgSent + ' موفق، ' + tgFail + ' ناموفق\n' : '') + (wantGr ? 'گروه‌ها: ' + grSent + ' موفق، ' + grFail + ' ناموفق' : ''), kb: [[b('بخش ادمین', 'ad')]] });
        return;
      }
      if (sub === 'nr') { const ns = await admin.newsRefresh(); await show(ctx, await adminHome(ctx)); return ns && ns.lastError ? 'بروزرسانی انجام نشد' : 'اخبار بروز شد'; }
      if (sub === 'rt') {
        const w = p[2];
        if (!w) { await store.clearState(ctx.tgId); await show(ctx, adminRatesView()); return; }
        const c0 = RT.cfg();
        if (w === 'cs') await RT.set({ cryptoSource: nextIn(CRYPTO_SOURCES, c0.cryptoSource) });
        else if (w === 'ts') await RT.set({ tetherSource: nextIn(TETHER_SOURCES, c0.tetherSource) });
        else if (w === 'tp') await RT.set({ tetherIn: nextIn(TETHER_POS, c0.tetherIn) });
        else if (w === 'chg') await RT.set({ showChg: !c0.showChg });
        else if (w === 'img') { /* نرخ‌ها همیشه متنه */ }
        else if (w === 'nimg') await RT.set({ newsImage: c0.newsImage === false });
        else if (w === 'ttl') { const steps = [15, 30, 45, 60, 90, 120, 180, 300, 600]; let i = steps.findIndex((x) => x >= c0.ttl); if (i < 0) i = steps.length - 1; i = Math.max(0, Math.min(steps.length - 1, i + (p[3] === '+' ? 1 : -1))); await RT.set({ ttl: steps[i] }); }
        else if (w === 'usd') { await askText(ctx, { k: 'adusd', await: 'text' }, '<b>نرخ دستی دلار</b>\nقیمت دلار آزاد رو به تومان بفرست، مثلاً <code>271000</code>. فقط وقتی منبع خودکار قطعه استفاده می‌شه. برای حذف بنویس: حذف', [[b('انصراف', 'ad:rt')]]); return; }
        else if (w === 'wd') { await show(ctx, wordView('rates')); return; }
        else if (w === 'wd_old') { const cur = (c0.words || []); await askText(ctx, { k: 'adwords', await: 'text' }, '<b>کلمه‌های فعال‌ساز نرخ</b>\nعلاوه بر «نرخ ارز» و «قیمت»، هر کلمه‌ای که اینجا بنویسی توی گروه‌ها (و چت خصوصی) باعث فرستادن نرخ‌ها می‌شه. کلمه‌ها رو با ویرگول یا خط جدید جدا کن (حداکثر ۱۰ تا).\nالان: ' + (cur.length ? cur.map(esc).join('، ') : 'هیچ') + '\nبرای پاک کردن همه بنویس: حذف', [[b('نرخ‌ها', 'ad:rt'), b('انصراف', 'x')]]); return; }
        else if (w === 'test') { await adminRatesTest(ctx); return; }
        await show(ctx, adminRatesView()); return;
      }
      if (sub === 'rtc') {
        const w = p[2];
        if (w === 'add') { await askText(ctx, { k: 'adcoin', await: 'text' }, '<b>افزودن ارز دلخواه</b>\nنام مختصر ارز رو بفرست، مثلاً <code>doge</code> یا <code>pepe</code> (می‌تونی چند تا با ویرگول بفرستی). قیمتش خودکار از منبع انتخابی گرفته می‌شه. حداکثر ۱۵ ارز.', [[b('فهرست ارزها', 'ad:rtc'), b('انصراف', 'x')]]); return; }
        if (w === 'top') await RT.set({ coins: 'top10' });
        else if (w) {
          const c0 = RT.cfg(); let cur = c0.coins === 'top10' ? null : c0.coins.slice();
          if (!cur) { let d0 = null; try { d0 = rates ? await rates.get() : null; } catch (e) { d0 = null; } cur = d0 && d0.crypto ? d0.crypto.map((x) => x.sym).filter((x) => CATALOG.some((k) => k[0] === x)) : []; }
          if (cur.includes(w)) cur = cur.filter((x) => x !== w); else { if (cur.length >= 15) { await flash(ctx, 'حداکثر ۱۵ ارز.'); return; } cur.push(w); }
          await RT.set({ coins: cur.length ? cur : 'top10' });
        }
        await show(ctx, await adminCoinsView()); return;
      }
      if (sub === 'rtf' || sub === 'rtg') {
        const kind = sub === 'rtf' ? 'f' : 'g', w = p[2];
        if (w) {
          const c0 = RT.cfg(), cur = (kind === 'f' ? c0.fiat : c0.gold).slice();
          if (kind === 'f' && w === 'USD') { await flash(ctx, 'دلار همیشه نشون داده می‌شه.'); return; }
          const nx = cur.includes(w) ? cur.filter((x) => x !== w) : cur.concat(w);
          await RT.set(kind === 'f' ? { fiat: nx } : { gold: nx });
        }
        await show(ctx, adminPickView(kind)); return;
      }
      if (sub === 'wd') {
        await store.clearState(ctx.tgId);
        const w = p[2];
        if (!w) { await show(ctx, wordsHome()); return; }
        if (w === 'bc') { if (!groups || !groups.broadcastGuide) return 'گروه‌ها فعال نیست'; const r = await groups.broadcastGuide(); return 'به ' + r.sent + ' گروه از ' + r.total + ' فرستاده شد'; }
        if (w === 'e') { const f = W.FEATURES.find((x) => x.k === p[3]); if (!f) return; await askText(ctx, { k: 'adwd', await: 'text', f: f.k }, '<b>' + featLabel(f) + '</b>\nکلمه‌های جدید رو بفرست (هر کدوم توی یک خط یا با ویرگول جدا). کلمه‌های فعلی: ' + qw(W.getWords()[f.k]), [[b('انصراف', 'x')]]); return; }
        if (w === 'r') { if (!W.FEATURES.some((x) => x.k === p[3])) return; await W.resetWords(p[3]); await W.noteChange(p[3]); await show(ctx, wordView(p[3], '✅ به پیش‌فرض برگشت.')); return; }
        await show(ctx, wordView(w)); return;
      }
      if (sub === 'lim') { await store.clearState(ctx.tgId); await show(ctx, limView()); return; }
      if (sub === 'lm') {
        const f = p[2];
        if (f === 'reset') { await LIM.resetLimits(); await show(ctx, limView()); return 'سقف‌ها برگشت'; }
        if (!LIM.LIMIT_STEPS[f]) return;
        const cur = LIM.getLimits()[f], step = LIM.LIMIT_STEPS[f][0];
        await LIM.setLimits({ [f]: p[3] === '+' ? cur + step : Math.max(1, cur - step) });
        await show(ctx, limView()); return;
      }
      if (sub === 'ai') { await store.clearState(ctx.tgId); await show(ctx, adminAiView()); return; }
      if (sub === 'sks') { await show(ctx, skillsView()); return; }
      if (sub === 'sk') { const meta = AI.skills ? AI.skills() : [], x = meta.find((y) => y.id === p[2]); if (x) { const off = meta.filter((y) => !y.on).map((y) => y.id).filter((id) => id !== x.id); if (x.on) off.push(x.id); await AI.set({ skillsOff: off }); } await show(ctx, skillsView()); return 'انجام شد'; }
      if (sub === 'ait') {
        const c0 = AI.cfg();
        if (p[2] === 'trig') await AI.set({ groupTrigger: c0.groupTrigger === 'mention' ? 'cmd' : 'mention' });
        else if (p[2] === 'search') await AI.set({ search: nextIn(['auto', 'always', 'off'], c0.search || 'auto') });
        else if (p[2] === 'think') await AI.set({ think: nextIn(['auto', 'low', 'medium', 'high'], c0.think || 'auto') });
        else if (p[2] === 'rev') await AI.set({ review: c0.review === 'off' ? 'auto' : 'off' });
        else if (p[2] === 'mem') await AI.set({ memory: c0.memory === false });
        else if (['site', 'private', 'group'].includes(p[2])) await AI.set({ [p[2]]: !c0[p[2]] });
        await show(ctx, adminAiView()); return 'انجام شد';
      }
      if (sub === 'ain') {
        const f = p[2], c0 = AI.cfg();
        if (!AI_STEP[f]) return;
        const step = AI_STEP[f][0], cur = +c0[f] || 0;
        const nv = Math.max(f === 'groupCooldown' ? 0 : 1, p[3] === '+' ? cur + step : cur - step);
        await AI.set({ [f]: nv });
        await show(ctx, adminAiView()); return;
      }
      if (sub === 'kp') {
        await store.clearState(ctx.tgId);
        if (p[2] === 'add') { await askText(ctx, { k: 'adkp', await: 'text' }, '<b>افزودن کلید Groq به استخر</b>\nکلید Groq (با gsk_ شروع می‌شه) رو بفرست؛ می‌تونی چند کلید رو توی یک پیام و هر کدوم توی یک خط بفرستی. پیام فوراً پاک می‌شه و کلیدها فقط توی Render ذخیره می‌شن.\nهر کلید باید از حساب جداگانهٔ خودِ صاحبش باشه و با اجازهٔ خودش.', [[b('انصراف', 'ad:kp')]]); return; }
        if (p[2] === 'd') {
          const extra = AI.extra ? AI.extra() : [], i = +p[3];
          if (!(i >= 0 && i < extra.length)) return 'پیدا نشد';
          const nx = extra.filter((_, j) => j !== i).join(',');
          const r = await ENV.set('GROQ_API_KEYS', nx);
          await show(ctx, poolView()); return r.persisted ? 'حذف شد' : 'حذف شد (از Render دستی هم پاک کن)';
        }
        await show(ctx, poolView()); return;
      }
      if (sub === 'aik') { await askText(ctx, { k: 'adaik', await: 'text' }, '<b>کلید هوش مصنوعی</b>\nکلید Groq (gsk_)، Gemini (AIza یا AQ.)، Cerebras (csk-)، Mistral، DeepSeek، OpenAI، Claude (sk-ant-)، Grok (xai-) یا OpenRouter (sk-or-) رو همین‌جا بفرست؛ نوعش از روی شکل کلید تشخیص داده می‌شه. بعد از ثبت می‌تونی با «سرویس فعال» یکی رو انتخاب کنی.\nپیامت فوراً پاک می‌شه، کلید چک می‌شه و خودکار روی سرور و Render ست می‌شه.\nکلید رو جای دیگه (مثل گیت‌هاب) نذار.', [[b('انصراف', 'ad:ai')]]); return; }
      if (sub === 'aip') {
        const want = p[2];
        if (want) {
          const have = AI.status().providers || [];
          if (want === 'auto') await AI.set({ active: '' });
          else if (have.includes(want)) await AI.set({ active: want });
          else { await show(ctx, providerView()); return 'این سرویس کلید نداره'; }
        }
        await show(ctx, providerView()); return want ? 'انجام شد' : undefined;
      }
      if (sub === 'aitest') {
        const st0 = AI.status();
        if (!st0.key) { await flash(ctx, 'کلید هنوز تنظیم نشده.'); return; }
        const pr = await AI.ping();
        await show(ctx, { text: '<b>تست اتصال</b>\nمدل: <code>' + esc(st0.model) + '</code>\n' + (pr.ok ? 'جواب داد (' + pr.ms + ' میلی‌ثانیه).' : 'نشد: ' + esc(pr.code || '') + (pr.status ? ' (' + pr.status + ')' : '') + '\nکلید، مدل یا سهمیهٔ گوگل رو چک کن.'), kb: [[b('هوش مصنوعی', 'ad:ai')]] });
        return;
      }
      if (sub === 'aim') { await askText(ctx, { k: 'adaim', await: 'text' }, '<b>اسم مدل</b>\nمثلاً <code>openai/gpt-oss-120b</code> (Groq) یا <code>gemini-2.5-flash</code> رو بفرست. برای برگشتن به پیش‌فرض، بنویس: default', [[b('انصراف', 'ad:ai')]]); return; }
      if (sub === 'aikd') {
        if (p[2] !== 'y') { await show(ctx, { text: '<b>حذف کلید</b>\nهوش مصنوعی همه‌جا (سایت، ربات و گروه‌ها) خاموش می‌شه تا کلید جدید بفرستی. مطمئنی؟', kb: [[bs('بله، حذف کن', 'ad:aikd:y', 'danger'), b('انصراف', 'ad:ai')]] }); return; }
        const r = await ENV.set('GROQ_API_KEY', ''); const r2 = await ENV.set('GEMINI_API_KEY', ''); if (r2.persisted) r.persisted = r.persisted !== false;
        await show(ctx, adminAiView()); return r.persisted ? 'کلید از Render هم پاک شد' : 'کلید حذف شد (از Render دستی پاک کن)';
      }
      if (sub === 'gr') {
        const id = p[2];
        if (!id) { await show(ctx, await adminGroupsView()); return; }
        await show(ctx, await adminGroupView(id)); return;
      }
      if (sub === 'grt') {
        if (!groups) return;
        const id = p[2], what = p[3], g = await groups.get(id);
        if (!g) { await show(ctx, await adminGroupsView()); return 'گروه پیدا نشد'; }
        if (what === 'en') await groups.update(id, { enabled: !g.enabled });
        else if (what === 'ai') await groups.update(id, { ai: !g.ai });
        else if (what === 'nw') await groups.update(id, { news: !g.news });
        else if (what === 'ss') await groups.update(id, { sess: !g.sess });
        else if (what === 'dp') await groups.update(id, { delPrev: !g.delPrev });
        else if (what === 'mode') await groups.update(id, { mode: g.mode === 'off' ? 'every' : g.mode === 'every' ? 'daily' : 'off' });
        else if (what === 'ivu' || what === 'ivd') { const i = Math.max(0, IVS.findIndex((x) => x >= g.interval)); const ni = what === 'ivu' ? Math.min(IVS.length - 1, i + 1) : Math.max(0, i - 1); await groups.update(id, { interval: IVS[ni] }); }
        else if (what === 's') { const k = p[4], cur = g.sections.slice(), has = cur.includes(k); const nx = has ? cur.filter((x) => x !== k) : cur.concat(k); if (!nx.length) { await flash(ctx, 'حداقل یک بخش باید روشن بمونه.'); return; } await groups.update(id, { sections: nx }); }
        else if (what === 'cd') { const opts = [0, 10, 30, 60, 120, 300]; const i = opts.indexOf(g.cooldown); await groups.update(id, { cooldown: opts[(i + 1) % opts.length] }); }
        await show(ctx, await adminGroupView(id)); return;
      }
      if (sub === 'grtm') { await askText(ctx, { k: 'adgtm', id: p[2], await: 'text' }, '<b>ساعت ارسال خودکار</b>\nساعت‌ها به وقت تهران، با کاما جدا، مثل: <code>09:00, 13:30, 20:00</code>', [[b('انصراف', 'ad:gr:' + p[2])]]); return; }
      if (sub === 'grs') {
        if (!groups) return;
        try { const n = await groups.sendNow(p[2]); return 'فرستاده شد (' + n + ' پیام)'; }
        catch (e) { let g2 = null; try { g2 = await groups.get(p[2]); } catch (x) { g2 = null; } if (g2 && g2.err) { await show(ctx, await adminGroupView(p[2])); } return 'نشد: ' + String((g2 && g2.err) || (e && e.message) || e).slice(0, 150); }
      }
      if (sub === 'grx') {
        if (p[3] !== 'y') { await show(ctx, { text: '<b>خروج از گروه</b>\nربات از این گروه بیرون می‌ره و تنظیماتش پاک می‌شه. مطمئنی؟', kb: [[bs('بله، خارج شو', 'ad:grx:' + p[2] + ':y', 'danger'), b('انصراف', 'ad:gr:' + p[2])]] }); return; }
        try { await tg.leave(p[2]); } catch (e) { /* ignore */ }
        if (groups) await groups.remove(p[2]);
        await show(ctx, await adminGroupsView()); return 'ربات خارج شد';
      }
      if (sub === 'ni') { await setState(ctx, { k: 'adni', chat: ctx.chat }); await show(ctx, { text: '<b>ایمپورت فید اخبار</b>\nفایل JSON فید فارکس‌فکتوری (ff_calendar_thisweek.json) رو همین‌جا به‌صورت فایل بفرست.', kb: [[b('انصراف', 'ad')]] }); return; }
    }
    await showMenu(ctx);
  }

  // منوی تازه زیر آخرین پیام (مثلاً بعد از یادآوری) تا منو همیشه پایین چت باشه
  async function pushMenu(tgId, chat) { const ctx = await mkctx({ id: tgId }, chat, null); ctx.fresh = true; await showMenu(ctx); }
  return { handleUpdate, pushMenu, _internals: { parseQuick, dayView, weekView, statsView, reviewView, lotView } };
}

// END-OF-FILE lib/bot.js
