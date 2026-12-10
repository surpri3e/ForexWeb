// کنترل کامل پنل دایرکت اینستاگرام از داخل لوموس (فقط صاحب پروژه): پاسخ‌ها، کامنت‌ها، ساخت، آمار، تنظیمات.
import * as L from './dmlogic.js';
import * as API from './dmapi.js';
import * as MD from './dmmedia.js';
import { kvGet, kvSet } from './kv.js';

const { KINDS, WHEN, fa, aid, when } = L;
const MM = { contains: 'شامل کلمه', word: 'کلمهٔ جدا', exact: 'دقیقاً همان' };
const PAGE = 8;
const DK = 'dmdraft';
const KL = { ...KINDS, ext: 'خارج از پنل' };
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const bar = (v, max) => '▓'.repeat(Math.round((v / Math.max(1, max)) * 8)) || '▫️';

export function createDmBot({ store, tg, show, note, b, bs, esc, setState, dmBtn, isOwner }) {
  const ERR = { nokey: 'هنوز کلیدی ثبت نشده. از «تنظیمات» کلید اضافه کن.', allbad: 'همهٔ کلیدها الان خطا می‌دن (محدودیت یا باطل). یک کلید تازه اضافه کن.', net: 'به Zernio وصل نشدم؛ چند لحظه بعد دوباره امتحان کن.', badkey: 'این کلید درست به نظر نمی‌رسه.', dup: 'این کلید قبلاً اضافه شده.', nopage: 'پیج اینستاگرامی وصل نیست؛ اول توی داشبورد Zernio وصلش کن.', foreign: 'این پاسخ خارج از پنل تغییر کرده و اینجا قابل ویرایش نیست.' };
  const err = (e) => {
    const m = String(e && e.message || e);
    if (m.startsWith('v:')) return m.slice(2);
    const k = m.split(':')[0];
    if (ERR[k]) return ERR[k];
    if (/^rejected/.test(m)) return 'Zernio این کلید رو قبول نکرد (' + m.split(':')[1] + ').';
    if (/^allbad/.test(m)) return ERR.allbad;
    if (/^http/.test(m)) return 'Zernio خطا داد (' + esc(m.slice(4)) + ').';
    return 'انجام نشد.';
  };
  const wrap = (ctx, fn, back = 'ad:dm') => fn().catch((e) => { console.error('dm:', e && e.message); return show(ctx, { text: '<b>دایرکت</b>\n' + err(e), kb: [[b('دوباره', back), b('دایرکت', 'ad:dm')]] }); });

  /* ---------- خانه ---------- */
  async function home(ctx, extra) {
    let t = '<b>دایرکت اینستاگرام</b>\n', ks = [];
    try { ks = await API.keysInfo(); } catch (e) { /* ذخیره در دسترس نیست */ }
    if (extra) t += extra + '\n\n';
    const kb = [];
    const sd = await savedDraft();
    if (sd) kb.push([bs('ادامه پیش‌نویس: ' + clip(sd.d.name || sd.d.dm, 18), 'ad:dm:b', 'success')]);
    if (!ks.length) t += 'هنوز کلید Zernio ثبت نشده. از «تنظیمات» کلید رو اضافه کن.';
    else {
      try {
        const l = await L.listAll(true);
        const act = [...l.autos.filter((x) => x.isActive).map((x) => [x.name, x.trigger || 'comment']), ...l.flows.filter((f) => f.status === 'active').map((f) => [f.name.replace('دایرکت: ', ''), 'dm']), ...l.foreign.filter((f) => f.status === 'active').map((f) => [f.name, 'ext'])];
        const all = l.autos.length + l.flows.length + l.foreign.length;
        t += '<b>' + l.accs.map((a) => esc(a.username || a.displayName || 'پیج')).join('، ') + '</b>\n';
        t += act.length ? '\n🟢 <b>روشن‌ها (' + fa(act.length) + ')</b>\n' + act.slice(0, 12).map(([n, k]) => '• ' + esc(clip(n, 28)) + '  (' + KL[k] + ')').join('\n') + (act.length > 12 ? '\nو ' + fa(act.length - 12) + ' مورد دیگر…' : '') : '\nهیچ پاسخی الان روشن نیست.';
        if (all > act.length) t += '\n⚪ خاموش: ' + fa(all - act.length);
        t += '\n\nارسال‌شده: ' + fa(l.autos.reduce((n, x) => n + (x.stats?.dmsSent || 0), 0)) + '   ·   ناموفق: ' + fa(l.autos.reduce((n, x) => n + (x.stats?.dmsFailed || 0), 0));
        t += '\nZernio برگرداند: ' + fa(l.raw.autos) + ' پاسخ کامنتی و ' + fa(l.raw.flows) + ' فلو' + (l.flowErr ? ' (فهرست فلوها کامل بارگذاری نشد)' : '');
        if (!all) t += '\n\nاگه توی داشبورد Zernio پاسخی داری که اینجا نیست، احتمالاً با پیج یا کلید (پروفایل) دیگه‌ای ساخته شده؛ از «تنظیمات» کلید همون حساب رو هم اضافه کن.';
      } catch (e) { t += err(e); }
    }
    kb.push([b('پاسخ‌ها', 'ad:dm:l'), b('کامنت‌ها', 'ad:dm:c')], [bs('ساخت پاسخ جدید', 'ad:dm:n', 'success'), b('آمار', 'ad:dm:s')], [b('تنظیمات و کلیدها', 'ad:dm:k')]);
    const wb = dmBtn(ctx); if (wb) kb.push([wb]);
    kb.push([b('بخش ادمین', 'ad'), b('منو', 'm')]);
    return show(ctx, { text: t, kb });
  }

  /* ---------- فهرست پاسخ‌ها ---------- */
  const FIL = [['all', 'همه'], ['comment', 'کامنت'], ['story_reply', 'ریپلای'], ['story_mention', 'منشن'], ['dm', 'دایرکت'], ['live_comment', 'لایو'], ['ext', 'دیگر']];
  async function list(ctx, f = 'all', pg = 0) {
    const l = await L.listAll(true);
    const all = [...l.autos.map((x) => ({ id: aid(x), kind: x.trigger || 'comment', name: x.name, on: !!x.isActive })), ...l.flows.map((x) => ({ id: x.id, kind: 'dm', name: x.name.replace('دایرکت: ', ''), on: x.status === 'active' })), ...l.foreign.map((x) => ({ id: x.id, kind: 'ext', name: x.name, on: x.status === 'active' }))]
      .filter((x) => f === 'all' || x.kind === f);
    const rows = all.slice(pg * PAGE, pg * PAGE + PAGE);
    let t = '<b>پاسخ‌های خودکار</b>   ' + fa(all.length) + ' مورد' + (l.flowErr ? '\nفهرست پاسخ‌های دایرکتیِ فلو بارگذاری نشد.' : '') + '\nروی هر کدوم بزنی جزئیاتش باز می‌شه.';
    if (!all.length) t += '\n\nهنوز پاسخی نداری. «ساخت پاسخ جدید» رو بزن.';
    const kb = [FIL.slice(0, 3).map(([k, n]) => (k === f ? bs : b)(n, 'ad:dm:l:' + k, k === f ? 'success' : undefined)), FIL.slice(3).map(([k, n]) => (k === f ? bs : b)(n, 'ad:dm:l:' + k, k === f ? 'success' : undefined))];
    for (const x of rows) kb.push([b((x.on ? '🟢 ' : '⚪ ') + clip(x.name, 30) + '  ·  ' + KL[x.kind], 'ad:dm:i:' + x.id)]);
    const nav = [];
    if (pg > 0) nav.push(b('قبلی', 'ad:dm:l:' + f + ':' + (pg - 1)));
    if ((pg + 1) * PAGE < all.length) nav.push(b('بعدی', 'ad:dm:l:' + f + ':' + (pg + 1)));
    if (nav.length) kb.push(nav);
    kb.push([b('دایرکت', 'ad:dm'), b('بخش ادمین', 'ad')]);
    return show(ctx, { text: t, kb });
  }
  async function item(ctx, id, extra) {
    const l = await L.listAll(), x = l.autos.find((v) => aid(v) === id), f = l.flows.find((v) => v.id === id), g = l.foreign.find((v) => v.id === id);
    if (!x && !f && !g) return list(ctx);
    let t, kb = [];
    if (x) {
      const k = x.trigger || 'comment';
      t = '<b>' + esc(x.name) + '</b>   ' + (x.isActive ? '🟢 روشن' : '⚪ خاموش') + '\n' + KINDS[k] + (k === 'comment' ? '  ·  ' + (x.platformPostId ? esc(clip(x.postTitle || 'یک پست', 30)) : 'همه پست‌ها') : '') +
        (k !== 'story_mention' ? '\nکلمات: ' + esc((x.keywords || []).join('، ') || '—') : '') +
        (x.commentReply ? '\nپاسخ عمومی: ' + esc(clip(x.commentReply, 60)) : '') + '\nپیام: ' + esc(clip(x.dmMessage, 120)) + '\nارسال: ' + fa(x.stats?.dmsSent) + '   ·   ناموفق: ' + fa(x.stats?.dmsFailed);
      kb.push([(x.isActive ? b : bs)(x.isActive ? 'خاموش کن' : 'روشن کن', 'ad:dm:tg:' + id + ':' + (x.isActive ? '0' : '1'), x.isActive ? undefined : 'success'), b('ویرایش', 'ad:dm:e:' + id), b('کپی', 'ad:dm:cp:' + id)]);
      kb.push([b('گزارش', 'ad:dm:lg:' + id), b('عیب‌یابی', 'ad:dm:dg:' + id)]);
      if (L.flowOf(x)) kb.push([b('جواب‌های جمع‌شده', 'ad:dm:an:' + L.flowOf(x))]);
    } else if (g) {
      const on = g.status === 'active';
      t = '<b>' + esc(g.name) + '</b>   ' + (on ? '🟢 روشن' : '⚪ خاموش') + '\nفلو خارج از پنل\nاجرا: ' + fa(g.totalStarted) + '\n\nاین فلو توی خود Zernio ساخته شده؛ از اینجا فقط روشن/خاموش و حذفش ممکنه. جواب‌های جمع‌شده‌اش هم قابل دریافته.';
      kb.push([(on ? b : bs)(on ? 'خاموش کن' : 'روشن کن', 'ad:dm:tf:' + id + ':' + (on ? '0' : '1'), on ? undefined : 'success')], [b('جواب‌های جمع‌شده', 'ad:dm:an:' + id)]);
    } else {
      const on = f.status === 'active';
      t = '<b>' + esc(f.name.replace('دایرکت: ', '')) + '</b>   ' + (on ? '🟢 روشن' : '⚪ خاموش') + '\nدایرکت (فلو)\nاجرا: ' + fa(f.totalStarted);
      kb.push([(on ? b : bs)(on ? 'خاموش کن' : 'روشن کن', 'ad:dm:tf:' + id + ':' + (on ? '0' : '1'), on ? undefined : 'success'), b('ویرایش', 'ad:dm:ef:' + id), b('کپی', 'ad:dm:cf:' + id)], [b('جواب‌های جمع‌شده', 'ad:dm:an:' + id)]);
    }
    kb.push([b('حذف', 'ad:dm:dx:' + id)], [b('پاسخ‌ها', 'ad:dm:l'), b('دایرکت', 'ad:dm')]);
    return show(ctx, { text: (extra ? extra + '\n\n' : '') + t, kb });
  }
  async function logsView(ctx, id) {
    const l = await L.logs(id, 12);
    let t = '<b>گزارش آخرین ارسال‌ها</b>\n';
    t += l.length ? l.map((g) => (L.isFail(g) ? '❌ ' : '✅ ') + esc(g.commenterUsername || g.commenterName || 'ناشناس') + '  ·  ' + esc(g.status) + '\n' + when(g.createdAt) + (g.error ? '\n' + esc(clip(g.error, 100)) : '')).join('\n\n') : 'هنوز ارسالی ثبت نشده.';
    return show(ctx, { text: t, kb: [[b('برگشت', 'ad:dm:i:' + id), b('دایرکت', 'ad:dm')]] });
  }
  async function diagView(ctx, id) {
    const r = await L.diagnose(id);
    let t = '<b>عیب‌یابی: ' + esc(r.a.name) + '</b>\n\n' + (r.bad.length ? '⚠️ دلیل‌های احتمالی:\n' + r.bad.map((v) => '• ' + esc(v)).join('\n') : '✅ تنظیمات مشکلی ندارد.');
    if (r.info.length) t += '\n\n' + r.info.map((v) => esc(v)).join('\n');
    t += '\n\n<b>' + fa(r.n) + ' اجرای آخر</b>\n' + (r.n ? Object.entries(r.by).map(([k, v]) => esc(k) + ': ' + fa(v)).join('   ') + r.top.map(([e, n]) => '\n❌ ' + fa(n) + '× ' + esc(clip(e, 80))).join('') + '\nآخرین اجرا: ' + r.last : 'هیچ اجرایی ثبت نشده؛ یعنی کامنت‌ها به این پاسخ نرسیده یا کلمه نخورده.');
    const kb = [];
    if (Object.keys(r.fix).length) { await setState(ctx, { k: 'dmfx', fix: r.fix, id, chat: ctx.chat }); kb.push([bs('رفع خودکار این موارد', 'ad:dm:fx:' + id, 'success')]); }
    kb.push([b('برگشت', 'ad:dm:i:' + id), b('دایرکت', 'ad:dm')]);
    return show(ctx, { text: t, kb });
  }

  /* ---------- کامنت‌ها ---------- */
  async function comments(ctx) {
    const items = await L.feed();
    let t = '<b>آخرین کامنت‌های پیج</b>\nممکنه تا ۱۰ دقیقه عقب باشه. دلیل‌ها حدسِ ربات از روی تنظیماتن.\n\n';
    t += items.length ? items.map(({ c, why }) => '<b>@' + esc(c.from?.username || c.from?.name || '؟') + '</b>  ' + when(c.createdTime) + '\n' + esc(clip(c.message, 100)) + '\n' + why[0] + ' ' + esc(why[1])).join('\n\n') : 'کامنتی پیدا نشد.';
    return show(ctx, { text: t, kb: [[b('تازه‌سازی', 'ad:dm:c'), b('دایرکت', 'ad:dm')]] });
  }

  /* ---------- آمار ---------- */
  async function stats(ctx, mode) {
    const l = await L.listAll(true);
    let t = '<b>آمار دایرکت</b>\n';
    const top = Math.max(1, ...l.autos.map((x) => x.stats?.dmsSent || 0), ...l.flows.map((f) => f.totalStarted || 0));
    t += '\n<b>ارسال هر پاسخ</b>\n' + ([...l.autos.map((x) => [x.name, x.stats?.dmsSent || 0, x.stats?.dmsFailed || 0]), ...l.flows.map((f) => [f.name.replace('دایرکت: ', ''), f.totalStarted || 0, 0])].map(([n, s, f]) => esc(clip(n, 24)) + ': ' + fa(s) + (f ? '  (ناموفق ' + fa(f) + ')' : '') + '\n' + bar(s, top)).join('\n') || 'هنوز داده‌ای نیست.');
    if (mode === 'd') {
      const days = await L.daily(), mx = Math.max(1, ...days.map((d) => d.ok + d.bad));
      t += '\n\n<b>۷ روز اخیر</b>\n' + days.map((d) => d.d + '  ' + bar(d.ok + d.bad, mx) + '  ' + fa(d.ok) + ' موفق' + (d.bad ? '، ' + fa(d.bad) + ' ناموفق' : '')).join('\n');
    }
    if (mode === 'u') {
      const u = await L.usage(), left = Math.max(0, 2000 - u.used);
      t += '\n\n<b>سهمیهٔ این ماه</b>\nحدود ' + fa(u.used) + ' از ۲۰۰۰ مصرف شده؛ حدود ' + fa(left) + ' مانده (تخمینی' + (u.partial ? '، مراحل بعدی شمرده نشد' : '') + ')' + (u.used >= 2000 ? '\n⛔ سقف رایگان تمام شده.' : u.used >= 1600 ? '\n⚠️ نزدیک سقفی.' : '');
    }
    return show(ctx, { text: t, kb: [[b('نمودار ۷ روز', 'ad:dm:s:d'), b('محاسبهٔ سهمیه', 'ad:dm:s:u')], [b('دایرکت', 'ad:dm'), b('بخش ادمین', 'ad')]] });
  }

  /* ---------- تنظیمات و کلیدها ---------- */
  async function settings(ctx, extra) {
    const ks = await API.keysInfo().catch(() => []);
    let t = '<b>تنظیمات دایرکت</b>\n' + (extra ? extra + '\n' : '') + '\nکلیدهای Zernio (به ترتیب اولویت):\n' + (ks.length ? ks.map((k, i) => (i + 1) + '. ' + (k.bad ? '❌' : k.active ? '✅' : '▫️') + ' ' + esc(k.name) + (k.bad ? '  (خطا ' + esc(k.bad) + ')' : '')).join('\n') : 'هنوز کلیدی نیست.') + '\n\nاگه کلید فعال خطای ۴۰۱/۴۰۲/۴۰۳/۴۲۹ بده، خودکار می‌ره سراغ بعدی. کلیدها رمزشده ذخیره می‌شن و پنل وب هم همین‌ها رو می‌بینه.';
    const kb = [[bs('افزودن کلید', 'ad:dm:ka', 'success')]];
    for (const k of ks) kb.push([b('تست ' + clip(k.name, 12), 'ad:dm:kt:' + k.i), ...(k.i > 0 ? [b('بالا', 'ad:dm:ku:' + k.i)] : []), b('حذف', 'ad:dm:x:' + k.i)]);
    kb.push([b('دایرکت', 'ad:dm'), b('بخش ادمین', 'ad')]);
    return show(ctx, { text: t, kb });
  }

  /* ---------- ساخت و ویرایش ---------- */
  const meaningful = (d) => !!(d && (d.name || d.dm || (d.keywords || []).length));
  async function savedDraft() { try { const x = await kvGet(DK, null); return x && meaningful(x.d) ? x : null; } catch (e) { return null; } }
  const clearDraft = () => kvSet(DK, null).catch(() => {});
  // پیش‌نویس هم توی حافظهٔ گفتگو و هم دائمی (kv) نگه داشته می‌شه؛ با برگشت یا ری‌استارت نمی‌پره
  const getSt = async (ctx) => {
    const st = await store.getState(ctx.tgId);
    if (st && st.k === 'dmb' && !st.tpl) return st;
    if (st && st.k === 'dmb' && st.tpl) return st;
    const sd = await savedDraft();
    if (!sd) return null;
    const n = { d: sd.d, o: sd.o || null, og: sd.og || '', pl: sd.pl || null, await: null, k: 'dmb', chat: ctx.chat };
    await setState(ctx, n);
    return n;
  };
  const putSt = async (ctx, st) => {
    Object.assign(st, { k: 'dmb', chat: ctx.chat });
    await setState(ctx, st);
    if (st.d && meaningful(st.d)) kvSet(DK, { d: st.d, o: st.o || null, og: st.og || '', pl: st.pl || null, at: Date.now() }).catch(() => {});
  };
  async function guard(ctx, retry, force) {
    if (force) return false;
    const sd = await savedDraft();
    if (!sd) return false;
    await show(ctx, { text: '<b>پیش‌نویس ذخیره‌شده داری</b>\n' + esc(clip(sd.d.name || sd.d.dm, 40)) + '\n\nشروع یک پیش‌نویس تازه، این رو پاک می‌کنه.', kb: [[bs('ادامه پیش‌نویس', 'ad:dm:b', 'success')], [b('شروع تازه (پیش‌نویس قبلی پاک شود)', retry + ':y')], [b('دایرکت', 'ad:dm')]] });
    return true;
  }
  async function draft(ctx, st, extra) {
    st.await = null; await putSt(ctx, st);
    const S = st.d, dm = S.type === 'dm', edit = !!S.id;
    let t = '<b>' + (edit ? 'ویرایش' : 'ساخت') + ' پاسخ: ' + KINDS[S.type] + '</b>\n' + WHEN[S.type] + '\n' + (extra ? '\n' + (/^✅/.test(extra) ? '' : '⚠️ ') + extra + '\n' : '') + '\n';
    t += 'عنوان: ' + (S.name ? esc(S.name) : '—');
    if (S.type !== 'story_mention') t += '\nکلمات: ' + (S.keywords.length ? esc(S.keywords.join('، ')) : '—') + '\nتشخیص: ' + MM[S.matchMode];
    if (S.type === 'comment') t += '\nپست‌ها: ' + (!S.posts.length ? 'همه' : S.posts.length === 1 ? esc(clip(S.posts[0].title || 'یک پست', 30)) : fa(S.posts.length) + ' پست') + '\nپاسخ عمومی: ' + (S.replies.length ? esc(clip(S.replies[0], 50)) + (S.replies.length > 1 ? ' (+' + fa(S.replies.length - 1) + ')' : '') : 'خاموش');
    if (!dm) t += '\nشرط فالو: ' + (S.gate.on ? 'روشن' : 'خاموش');
    t += '\nپیام دایرکت: ' + (S.dm ? esc(clip(S.dm, 90)) : '—') + '\nدکمه‌ها: ' + (S.links.map((l) => esc(l.title || '؟')).join('، ') || '—');
    if (!dm) t += '\nپیوست: ' + ({ image: 'تصویر', video: 'ویدیو', audio: 'صدا' }[S.media.type] || 'ندارد');
    t += '\nمراحل بعد: ' + (S.steps.length ? S.steps.map((x) => (x.kind === 'ask' ? 'سؤال ' + esc(x.label || '؟') : 'پیام')).join('، ') : 'ندارد');
    const kb = [[b('عنوان', 'ad:dm:b:nm'), ...(S.type !== 'story_mention' ? [b('کلمات', 'ad:dm:b:kw'), b('تشخیص', 'ad:dm:b:mm')] : [])]];
    const r2 = [];
    if (S.type === 'comment') r2.push(b('پست‌ها', 'ad:dm:b:ps'), b('پاسخ عمومی', 'ad:dm:b:rp'));
    if (!dm) r2.push(b('شرط فالو', 'ad:dm:b:gt'));
    if (r2.length) kb.push(r2);
    kb.push([b('پیام دایرکت', 'ad:dm:b:dmx'), b('دکمه لینک', 'ad:dm:b:la')]);
    if (!dm) kb.push([b('پیوست', 'ad:dm:b:md')]);
    kb.push([b('+ پیام بعدی', 'ad:dm:b:sm'), b('+ سؤال', 'ad:dm:b:sq'), ...(S.steps.length ? [b('مراحل', 'ad:dm:b:sl')] : [])], [b('گزینه‌های بیشتر', 'ad:dm:b:o')]);
    kb.push([bs(edit ? 'ذخیره تغییرات' : 'انتشار', 'ad:dm:b:pub', 'success'), b('انصراف', 'ad:dm:b:x')]);
    return show(ctx, { text: t, kb });
  }
  async function startDraft(ctx, pack) { const st = { d: pack.s, o: pack.original, og: pack.originalGraph, pl: null }; return draft(ctx, st); }
  const PROMPT = {
    nm: 'عنوان پاسخ رو بفرست (فقط برای خودته).',
    kw: 'کلمات کلیدی رو بفرست؛ با ویرگول یا هر کدوم توی یک خط. (جایگزین قبلی‌ها می‌شه)',
    rp: 'پاسخ عمومی زیر کامنت رو بفرست؛ هر خط یک متن (تصادفی انتخاب می‌شه، حداکثر ۶). برای خاموش کردن فقط «-» بفرست.',
    gm: 'متن پیامی که ازشون می‌خوای فالو کنن رو بفرست (حداکثر ۶۴۰ حرف).',
    dmx: 'متن پیام دایرکت رو بفرست (حداکثر ۶۴۰ حرف).',
    la: 'دکمهٔ لینک رو این‌شکلی بفرست:\nعنوان | https://لینک\n(عنوان حداکثر ۲۰ حرف)',
    mu: 'لینک مستقیم و دائمی فایل رو بفرست (https).',
    mf: 'فایل رو همین‌جا بفرست: عکس، ویدیو، ویس، موزیک یا هر فایل صوتی. هر فرمتی باشه خودم تبدیل می‌کنم (حداکثر ۲۰ مگابایت، محدودیت تلگرام).',
    va: 'متن جایگزین پیام دایرکت رو بفرست؛ بین متن‌ها تصادفی ارسال می‌شه (حداکثر ۵ متن).',
    se: 'متن تازهٔ این مرحله رو بفرست. (برای سؤال: خط دوم = نام اطلاعات؛ برای پیام: خط آخر اختیاری «عنوان | لینک»)',
    tk: 'کلمات کلیدی رو بفرست (با ویرگول جدا کن). برای استفاده از کلمات پیشنهادی فقط یک نقطه «.» بفرست.',
    tl: 'لینک (با https) رو بفرست.',
    sm: 'متن پیام بعدی رو بفرست. اگه دکمهٔ لینک می‌خوای، خط آخر رو این‌شکلی بنویس:\nعنوان | https://لینک',
    sq: 'سؤال رو بفرست. خط دوم (اختیاری) اسم اطلاعاتیه که ذخیره می‌شه؛ مثلاً: شهر\nرمز و کد تأیید و اطلاعات بانکی نپرس.'
  };
  const ask = async (ctx, st, f) => { st.await = f; await putSt(ctx, st); return show(ctx, { text: '<b>' + PROMPT[f].split('\n')[0] + '</b>' + (PROMPT[f].includes('\n') ? '\n' + esc(PROMPT[f].split('\n').slice(1).join('\n')) : ''), kb: [[b('انصراف', 'ad:dm:b')]] }); };
  const words = (s) => [...new Set(String(s).split(/[,،\n]/).map((v) => v.trim()).filter(Boolean))].slice(0, 20);
  const parseBtn = (line) => { const m = /^(.{1,20}?)\s*\|\s*(https?:\/\/\S+)$/.exec(line.trim()); return m ? { title: m[1].trim(), url: m[2] } : null; };

  async function tplList(ctx) {
    return show(ctx, { text: '<b>قالب‌های آماده</b>\nیکی رو انتخاب کن؛ فقط کلمه و لینک رو می‌پرسم و بقیه خودکار پر می‌شه. قبل از انتشار می‌تونی همه‌چیز رو ویرایش کنی.\n\n' + L.TEMPLATES.map((t, i) => (i + 1) + '. <b>' + esc(t.title) + '</b>\n' + esc(t.desc)).join('\n\n'), kb: [...L.TEMPLATES.map((t, i) => [b((i + 1) + '. ' + t.title, 'ad:dm:t:' + t.id)]), [b('ساخت از صفر', 'ad:dm:n'), b('دایرکت', 'ad:dm')]] });
  }
  async function tplStart(ctx, id) {
    const t = L.TEMPLATES.find((x) => x.id === id);
    if (!t) return tplList(ctx);
    const st = { tpl: id, d: null, o: null, og: '', pl: null, tkw: null };
    if (t.type !== 'story_mention') { st.await = 'tk'; await putSt(ctx, st); return show(ctx, { text: '<b>' + esc(t.title) + '</b>\n\n' + esc(PROMPT.tk) + '\n\nپیشنهادی: ' + esc(t.kw.join('، ')), kb: [[b('انصراف', 'ad:dm:t')]] }); }
    return tplFinish(ctx, st, t, null, '');
  }
  async function tplFinish(ctx, st, t, kw, url) {
    const S = L.fromTemplate(t.id, kw, url);
    return draft(ctx, { d: S, o: null, og: '', pl: null }, 'از قالب «' + t.title + '» پر شد؛ مرورش کن و انتشار بزن.');
  }
  async function tplAnswer(ctx, cur, text) {
    const t = L.TEMPLATES.find((x) => x.id === cur.tpl);
    if (!t) { await store.clearState(ctx.tgId); return; }
    if (cur.await === 'tk') {
      cur.tkw = text === '.' ? null : words(text);
      if (t.link) { cur.await = 'tl'; await putSt(ctx, cur); return show(ctx, { text: '<b>' + esc(t.title) + '</b>\n\n' + esc(PROMPT.tl), kb: [[b('انصراف', 'ad:dm:t')]] }); }
      return tplFinish(ctx, cur, t, cur.tkw, '');
    }
    if (!/^https?:\/\/\S+$/.test(text)) return show(ctx, { text: '<b>لینک درست نبود</b>\nلینک کامل با https بفرست.', kb: [[b('انصراف', 'ad:dm:t')]] });
    return tplFinish(ctx, cur, t, cur.tkw, text);
  }
  async function builder(ctx, a) {
    const op = a[0], arg = a[1];
    const st = await getSt(ctx);
    if (!st) return home(ctx, 'پیش‌نویسی نیست.');
    const S = st.d;
    if (!op) return draft(ctx, st);
    if (op === 'x') { await store.clearState(ctx.tgId); await clearDraft(); return home(ctx, 'پیش‌نویس حذف شد.'); }
    if (op === 'mm') { const L2 = S.type === 'dm' ? ['contains', 'exact'] : ['contains', 'word', 'exact']; S.matchMode = L2[(L2.indexOf(S.matchMode) + 1) % L2.length]; return draft(ctx, st); }
    if (['nm', 'kw', 'rp', 'dmx', 'la', 'sm', 'sq', 'mu', 'gm', 'mf', 'va'].includes(op)) {
      if (op === 'la' && S.links.length + S.kept.length + (S.type !== 'dm' && S.steps.length ? 1 : 0) >= 3) return draft(ctx, st, 'جای دکمهٔ دیگه‌ای نیست؛ اول یکی رو حذف کن.');
      return ask(ctx, st, op);
    }
    if (op === 'se') { st.si = +arg; return ask(ctx, st, 'se'); }
    if (op === 'ld') { S.links.splice(+arg, 1); return linksView(ctx, st); }
    if (op === 'ls') return linksView(ctx, st);
    if (op === 'gt') {
      if (arg === '1') S.gate.on = !S.gate.on;
      const kb = [[(S.gate.on ? bs : b)('شرط فالو: ' + (S.gate.on ? 'روشن' : 'خاموش'), 'ad:dm:b:gt:1', S.gate.on ? 'success' : undefined)], ...(S.gate.on ? [[b('متن پیام فالو', 'ad:dm:b:gm')]] : []), [b('تمام', 'ad:dm:b')]];
      await putSt(ctx, st);
      return show(ctx, { text: '<b>شرط فالو</b>\nروشن باشه، پیام اصلی فقط به فالوورها می‌ره.' + (S.gate.on ? '\n\nپیام: ' + esc(S.gate.msg) + '\nدکمه: ' + esc(S.gate.btn) : ''), kb });
    }
    if (op === 'md') {
      if (arg === 't') { const L2 = ['', 'image', 'video', 'audio']; S.media.type = L2[(L2.indexOf(S.media.type) + 1) % 4]; if (!S.media.type) S.media.url = ''; else S.media.tap = S.type === 'comment' && !S.gate.on; }
      if (arg === 'k') S.media.tap = !S.media.tap;
      if (arg === 'r') { S.media.type = ''; S.media.url = ''; }
      await putSt(ctx, st);
      const kb = [[bs('ارسال فایل از گوشی', 'ad:dm:b:mf', 'success')], [b('نوع: ' + ({ image: 'تصویر', video: 'ویدیو', audio: 'صدا' }[S.media.type] || 'ندارد'), 'ad:dm:b:md:t'), b('لینک دستی', 'ad:dm:b:mu')]];
      if (S.media.type) kb.push([b('حذف پیوست', 'ad:dm:b:md:r')], ...(!S.gate.on ? [[b('اول دکمه بفرست، بعد پیوست: ' + (S.media.tap ? 'بله' : 'نه'), 'ad:dm:b:md:k')]] : []));
      kb.push([b('تمام', 'ad:dm:b')]);
      return show(ctx, { text: '<b>پیوست</b>\nعکس، ویدیو، ویس یا موزیک رو بفرست؛ فرمت و حجمش رو خودم درست می‌کنم و روی Zernio آپلود می‌شه.' + (S.media.url ? '\n\nپیوست فعلی: ' + ({ image: 'تصویر', video: 'ویدیو', audio: 'صدا' }[S.media.type] || '') + '\n' + esc(clip(S.media.url, 60)) : '\n\nهنوز پیوستی نداری.'), kb });
    }
    if (op === 'o') {
      const dm = S.type === 'dm', tg2 = { ad: () => (S.alsoDm = !S.alsoDm), ty: () => (S.typo = !S.typo), ar: () => (S.alwaysReply = !S.alwaysReply), tr: () => (S.track = !S.track) };
      if (arg && tg2[arg]) tg2[arg]();
      if (arg === 'vd') S.variants.splice(+a[2], 1);
      await putSt(ctx, st);
      const on = (v) => (v ? 'روشن' : 'خاموش'), kb = [];
      let t = '<b>گزینه‌های بیشتر</b>\n';
      if (S.type === 'comment') { kb.push([(S.alsoDm ? bs : b)('جواب بده اگه همین کلمه دایرکت شد: ' + on(S.alsoDm), 'ad:dm:b:o:ad', S.alsoDm ? 'success' : undefined)]); if (S.replies.length) kb.push([(S.alwaysReply ? bs : b)('پاسخ عمومی حتی اگه دایرکت نرسید: ' + on(S.alwaysReply), 'ad:dm:b:o:ar', S.alwaysReply ? 'success' : undefined)]); }
      if (S.matchMode === 'word') kb.push([(S.typo ? bs : b)('غلط تایپی کوچک قبول شود: ' + on(S.typo), 'ad:dm:b:o:ty', S.typo ? 'success' : undefined)]);
      if (!dm && S.links.length) kb.push([(S.track ? bs : b)('شمردن کلیک لینک‌ها: ' + on(S.track), 'ad:dm:b:o:tr', S.track ? 'success' : undefined)]);
      if (!dm) {
        t += '\nمتن‌های جایگزین (' + fa(S.variants.length) + ' از ۵)' + (S.variants.length ? '\n' + S.variants.map((v, i) => (i + 1) + '. ' + esc(clip(v.text, 50))).join('\n') : '');
        if (S.variants.length < 5) kb.push([b('+ متن جایگزین', 'ad:dm:b:va')]);
        for (const [i] of S.variants.entries()) kb.push([b('حذف متن ' + (i + 1), 'ad:dm:b:o:vd:' + i)]);
      }
      if (!kb.length) t += '\nگزینهٔ دیگری برای این نوع نیست.';
      kb.push([b('تمام', 'ad:dm:b')]);
      return show(ctx, { text: t, kb });
    }
    if (op === 'sl' || op === 'sd') {
      if (op === 'sd') S.steps.splice(+arg, 1);
      await putSt(ctx, st);
      return show(ctx, { text: '<b>مراحل بعد از پیام اصلی</b>\n' + (S.steps.length ? S.steps.map((x, i) => (i + 1) + '. ' + (x.kind === 'ask' ? 'سؤال: ' : 'پیام: ') + esc(clip(x.text, 50))).join('\n') : 'مرحله‌ای نیست.'), kb: [...S.steps.map((x, i) => [b('ویرایش ' + (i + 1), 'ad:dm:b:se:' + i), b('حذف ' + (i + 1), 'ad:dm:b:sd:' + i)]), [b('تمام', 'ad:dm:b')]] });
    }
    if (op === 'ps') {
      if (!st.pl) { st.pl = await L.posts(8); }
      if (arg === 'a') S.posts = [];
      else if (arg != null) { const p = st.pl[+arg]; if (p) { const on = S.posts.some((v) => v.id === p.id); S.posts = on ? S.posts.filter((v) => v.id !== p.id) : S.id ? [p] : [...S.posts, p]; } }
      await putSt(ctx, st);
      return show(ctx, { text: '<b>روی کدوم پست‌ها؟</b>\n' + (S.posts.length ? fa(S.posts.length) + ' انتخاب شده' : 'چیزی انتخاب نشده = همه پست‌ها (شامل پست‌های آینده)') + '\n' + (S.id ? 'در ویرایش فقط یک پست.' : 'برای هر پست یک پاسخ جدا ساخته می‌شه.') + '\n\n' + st.pl.map((p, i) => (S.posts.some((v) => v.id === p.id) ? '✅ ' : '▫️ ') + (i + 1) + '. ' + esc(p.title)).join('\n'),
        kb: [st.pl.map((p, i) => b(String(i + 1), 'ad:dm:b:ps:' + i)), [b('همه پست‌ها', 'ad:dm:b:ps:a'), b('تمام', 'ad:dm:b')]] });
    }
    if (op === 'pub') {
      try {
        const res = await L.save(S, st.o, st.og);
        await store.clearState(ctx.tgId); await clearDraft();
        return item2(ctx, res);
      } catch (e) { return draft(ctx, st, err(e)); }
    }
    return draft(ctx, st);
  }
  const item2 = (ctx, res) => show(ctx, { text: '<b>' + res + '</b>', kb: [[b('پاسخ‌ها', 'ad:dm:l'), b('پاسخ تازه', 'ad:dm:n')], [b('دایرکت', 'ad:dm')]] });
  async function linksView(ctx, st) {
    await putSt(ctx, st);
    const S = st.d;
    return show(ctx, { text: '<b>دکمه‌های لینک</b>\n' + (S.links.length ? S.links.map((l, i) => (i + 1) + '. ' + esc(l.title) + ' → ' + esc(clip(l.url, 40))).join('\n') : 'دکمه‌ای نیست.') + '\n\nحداکثر ۳ دکمه زیر پیام دایرکت.', kb: [[b('+ دکمهٔ جدید', 'ad:dm:b:la')], ...S.links.map((l, i) => [b('حذف ' + (i + 1), 'ad:dm:b:ld:' + i)]), [b('تمام', 'ad:dm:b')]] });
  }

  /* ---------- جواب متنی کاربر ---------- */
  async function answer(ctx, st, text) {
    if (!isOwner(ctx)) { await store.clearState(ctx.tgId); return; }
    text = String(text || '').trim();
    if (st.k === 'addm') {
      const [key, ...rest] = text.split(/\s+/);
      await store.clearState(ctx.tgId);
      try { await API.addKey(key, rest.join(' ')); } catch (e) { return show(ctx, { text: '<b>کلید اضافه نشد</b>\n' + err(e), kb: [[b('دوباره', 'ad:dm:ka'), b('دایرکت', 'ad:dm')]] }); }
      return settings(ctx, 'کلید اضافه شد.');
    }
    const cur = await getSt(ctx);
    if (!cur) return;
    if (cur.tpl) return tplAnswer(ctx, cur, text);
    const S = cur.d, f = cur.await;
    let bad = '';
    if (f === 'nm') S.name = text.slice(0, 80);
    else if (f === 'kw') { const w = words(text); if (!w.length) bad = 'کلمه‌ای نفرستادی.'; else S.keywords = w; }
    else if (f === 'rp') { S.replies = text === '-' ? [] : text.split('\n').map((v) => v.trim()).filter(Boolean).slice(0, 6).map((v) => v.slice(0, 300)); }
    else if (f === 'gm') S.gate.msg = text.slice(0, 640);
    else if (f === 'dmx') S.dm = text.slice(0, 640);
    else if (f === 'la') { const l = parseBtn(text); if (!l) bad = 'قالب درست نبود. این‌شکلی بفرست: عنوان | https://لینک'; else S.links.push(l); }
    else if (f === 'mu') { if (/^https?:\/\/\S+$/.test(text)) S.media.url = text; else bad = 'لینک https درست بفرست.'; }
    else if (f === 'va') { if (text) S.variants.push({ text: text.slice(0, 640) }); }
    else if (f === 'sm' || f === 'sq' || f === 'se') {
      const lines = text.split('\n').map((v) => v.trim()).filter(Boolean);
      const tgt = f === 'se' ? S.steps[cur.si] : null;
      const kind = f === 'sq' ? 'ask' : f === 'sm' ? 'msg' : tgt && tgt.kind;
      if (!lines.length || (f === 'se' && !tgt)) bad = 'متن خالیه.';
      else {
        const o = kind === 'ask' ? { text: lines[0].slice(0, 640), label: (lines[1] || (tgt && tgt.label) || 'پاسخ').slice(0, 30), btn: '', url: '' }
          : (() => { const bt = lines.length > 1 ? parseBtn(lines[lines.length - 1]) : null; return { text: (bt ? lines.slice(0, -1) : lines).join('\n').slice(0, 640), label: '', btn: bt ? bt.title : '', url: bt ? bt.url : '' }; })();
        if (tgt) Object.assign(tgt, o); else S.steps.push({ uid: Math.random().toString(36).slice(2, 8), kind, ...o });
      }
    }
    return draft(ctx, cur, bad);
  }

  /* ---------- فایل پیوست از تلگرام ---------- */
  const wantsMedia = (st) => !!(st && st.k === 'dmb' && st.await === 'mf');
  async function media(ctx, m) {
    if (!isOwner(ctx)) return;
    const cur = await getSt(ctx);
    if (!cur || cur.await !== 'mf') return;
    const f = MD.sniff(m);
    if (!f || !f.kind) return show(ctx, { text: '<b>این نوع فایل پشتیبانی نمی‌شه</b>\nعکس، ویدیو یا صدا بفرست.', kb: [[b('انصراف', 'ad:dm:b')]] });
    await show(ctx, { text: '<b>در حال دریافت و آماده‌سازی فایل…</b>\nتبدیل فرمت و آپلود ممکنه چند ده ثانیه طول بکشه.', kb: [] });
    try {
      const g = await tg.getBuf(f.fid, 19 * 1048576);
      if (!g.buf) throw new Error('v:فایل از ۲۰ مگابایت بزرگ‌تره (محدودیت تلگرام). لینک مستقیم بده.');
      const p = await MD.prepare(g.buf, /\.\w{2,5}$/.test(f.name) ? f.name : (g.name || f.name), f.kind);
      const url = await MD.upload(p);
      const S = cur.d;
      S.media.type = p.type; S.media.url = url; S.media.tap = S.type === 'comment' && !S.gate.on;
      return draft(ctx, cur, '✅ پیوست آماده شد' + (p.note ? ' (' + p.note + ')' : '') + '.');
    } catch (e) { console.error('dm media:', e && e.message); return draft(ctx, cur, err(e)); }
  }

  /* ---------- مسیریاب ---------- */
  async function adminDm(ctx, a) {
    if (!isOwner(ctx)) return show(ctx, note('این بخش فقط برای صاحب پروژه است.'));
    const act = a[0], x = a[1];
    return wrap(ctx, async () => {
      if (!act) return home(ctx);
      if (act === 'l') return list(ctx, x || 'all', +a[2] || 0);
      if (act === 'i') return item(ctx, x);
      if (act === 'tg') { const l = await L.listAll(); const v = l.autos.find((q) => aid(q) === x); if (v) await L.toggleAuto(v, a[2] === '1'); return item(ctx, x); }
      if (act === 'tf') { await L.toggleFlow(x, a[2] === '1'); return item(ctx, x); }
      if (act === 'lg') return logsView(ctx, x);
      if (act === 'dg') return diagView(ctx, x);
      if (act === 'fx') { const st = await store.getState(ctx.tgId); if (st && st.k === 'dmfx' && st.id === x) { await L.applyFix(x, st.fix); await store.clearState(ctx.tgId); } return item(ctx, x, 'اصلاح شد.'); }
      if (act === 'an') {
        const r = await L.answers(x);
        if (!r.rows.length) return show(ctx, { text: '<b>جواب‌ها</b>\n' + (r.cols.length ? 'هنوز جوابی ثبت نشده.' : 'این فلو سؤالی ندارد.'), kb: [[b('پاسخ‌ها', 'ad:dm:l'), b('دایرکت', 'ad:dm')]] });
        await tg.sendDoc(ctx.chat, 'answers-' + new Date().toISOString().slice(0, 10) + '.csv', Buffer.from(r.csv, 'utf8'), fa(r.rows.length) + ' جواب');
        return show(ctx, { text: '<b>جواب‌ها</b>\n' + fa(r.rows.length) + ' جواب ثبت شده؛ فایل اکسل بالا فرستاده شد.\n\n' + r.rows.slice(0, 5).map((row) => row[0] + '\n' + r.cols.map((c, i) => esc(c[1]) + ': ' + esc(row[i + 1] || '—')).join('\n')).join('\n\n'), kb: [[b('پاسخ‌ها', 'ad:dm:l'), b('دایرکت', 'ad:dm')]] });
      }
      if (act === 'dx') return show(ctx, { text: '<b>حذف شود؟</b>\nاین کار برگشت نداره.', kb: [[bs('بله، حذف کن', 'ad:dm:dy:' + x, 'danger'), b('نه', 'ad:dm:i:' + x)]] });
      if (act === 'dy') { const l = await L.listAll(); if (l.autos.some((q) => aid(q) === x)) await L.delAuto(x); else await L.delFlow(x); return list(ctx); }
      if (act === 'c') return comments(ctx);
      if (act === 's') return stats(ctx, x);
      if (act === 'n') {
        if (!x) return show(ctx, { text: '<b>ساخت پاسخ جدید</b>\nاز چه نوعی؟', kb: [[b('کامنت', 'ad:dm:n:comment'), b('دایرکت', 'ad:dm:n:dm')], [b('ریپلای استوری', 'ad:dm:n:story_reply'), b('منشن استوری', 'ad:dm:n:story_mention')], [b('کامنت لایو', 'ad:dm:n:live_comment')], [bs('قالب‌های آماده', 'ad:dm:t', 'success')], [b('دایرکت', 'ad:dm')]] });
        if (!KINDS[x]) return home(ctx);
        if (await guard(ctx, 'ad:dm:n:' + x, a[2] === 'y')) return;
        return startDraft(ctx, { s: L.blank(x), original: null, originalGraph: '' });
      }
      if (['e', 'cp', 'ef', 'cf'].includes(act)) {
        if (await guard(ctx, 'ad:dm:' + act + ':' + x, a[2] === 'y')) return;
        const pack = act === 'e' ? await L.openAuto(x, false) : act === 'cp' ? await L.openAuto(x, true) : act === 'ef' ? await L.openDm(x, false) : await L.openDm(x, true);
        return startDraft(ctx, pack);
      }
      if (act === 'b') return builder(ctx, a.slice(1));
      if (act === 't') { if (x && await guard(ctx, 'ad:dm:t:' + x, a[2] === 'y')) return; return x ? tplStart(ctx, x) : tplList(ctx); }
      if (act === 'k') return settings(ctx);
      if (act === 'ka') { await setState(ctx, { k: 'addm', await: 'key', chat: ctx.chat }); return show(ctx, { text: '<b>افزودن کلید Zernio</b>\n\nکلید API رو همین‌جا بفرست (اگه خواستی برچسب بدی، بعدش یه فاصله بذار و اسم بنویس). پیامت بعد از خوندن پاک می‌شه.', kb: [[b('انصراف', 'ad:dm:k')]] }); }
      if (act === 'x') { await API.removeKey(+x); return settings(ctx, 'کلید حذف شد.'); }
      if (act === 'ku') { await API.moveKey(+x); return settings(ctx, 'ترتیب عوض شد.'); }
      if (act === 'kt') { await API.testKey(+x); return settings(ctx, 'کلید سالمه.'); }
      return home(ctx);
    });
  }
  return { adminDm, answer, media, wantsMedia };
}
