// منطق پنل دایرکت روی سرور (برای کنترل کامل از داخل لوموس): همون کارهای پنل وب، با همون ساختار دادهٔ Zernio.
import * as API from './dmapi.js';

export const KINDS = { comment: 'کامنت', story_reply: 'ریپلای استوری', story_mention: 'منشن استوری', dm: 'دایرکت', live_comment: 'لایو' };
export const WHEN = { comment: 'وقتی کسی کامنت گذاشت', story_reply: 'وقتی کسی به استوری ریپلای کرد', story_mention: 'وقتی کسی شما را در استوری منشن کرد', dm: 'وقتی کسی دایرکت داد', live_comment: 'وقتی کسی در لایو کامنت گذاشت' };
const OK = (s) => s >= 200 && s < 300;
export const aid = (x) => x.id || x._id;
export const fa = (n) => Number(n || 0).toLocaleString('fa-IR');
export const when = (t) => { try { return new Date(t).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return ''; } };

export async function z(path, method = 'GET', body = null) {
  const r = await API.call(path, method, body);
  if (!OK(r.status)) { const d = r.data || {}; throw new Error('http' + r.status + ':' + String(d.error || d.message || '').slice(0, 140) + (d.param ? ' (' + d.param + ')' : '')); }
  return r.data || {};
}

/* ---------- پیج و فهرست ---------- */
let accC = null, listC = null;
export function drop() { listC = null; }
export async function accts() {
  if (accC && Date.now() - accC.t < 120000) return accC.l;
  const d = await z('/v1/accounts?platform=instagram');
  const l = (d.accounts || []).filter((a) => a.platform === 'instagram');
  if (!l.length) throw new Error('nopage');
  accC = { t: Date.now(), l };
  return l;
}
export const acct = async () => (await accts())[0];
export const ids = (a) => ({ accountId: a._id || a.id, profileId: (a.profileId && a.profileId._id) || a.profileId });
export const isPanelFlow = (f) => (f.name || '').startsWith('دایرکت: ');
const isHelperFlow = (f) => (f.name || '').startsWith('پنل: '); // مراحل بعدیِ پاسخ‌های کامنتی؛ جدا نشون داده نمی‌شن
// همهٔ پاسخ‌های همهٔ پیج‌ها؛ هیچ‌چیز به‌خاطر شکل داده پنهان نمی‌شه (فلوهایی که خارج از پنل ساخته شدن هم با برچسب «ext» میان)
export async function listAll(fresh) {
  if (!fresh && listC && Date.now() - listC.t < 20000) return listC.d;
  const accs = await accts(), acc = accs[0];
  const pids = [...new Set(accs.map((a) => ids(a).profileId).filter(Boolean))];
  const qs = pids.length ? pids.map((p) => '?profileId=' + encodeURIComponent(p)) : [''];
  const seen = new Set(), autos = [];
  for (const q of qs) {
    const d = await z('/v1/comment-automations' + q);
    for (const x of d.automations || []) if (!seen.has(aid(x))) { seen.add(aid(x)); autos.push(x); }
  }
  const flows = [], foreign = [];
  let flowErr = false, rawFlows = 0;
  const fseen = new Set();
  for (const q of qs) {
    try {
      const w = await z('/v1/workflows?limit=100' + (q ? '&' + q.slice(1) : ''));
      for (const f of w.workflows || []) {
        if (fseen.has(f.id)) continue;
        fseen.add(f.id); rawFlows++;
        if (isPanelFlow(f)) flows.push(f); else if (!isHelperFlow(f)) foreign.push(f);
      }
    } catch (e) { flowErr = true; }
  }
  const out = { acc, accs, autos, flows, foreign, flowErr, raw: { autos: autos.length, flows: rawFlows } };
  listC = { t: Date.now(), d: out };
  return out;
}

/* ---------- فرم (همون ساختار پنل وب) ---------- */
let uidn = 0;
const uid = () => Math.random().toString(36).slice(2, 8) + (uidn++).toString(36);
export const blank = (type = 'comment') => ({
  type, id: null, name: '', keywords: [], matchMode: 'contains', typo: false, posts: [],
  replies: [], alsoDm: false, alwaysReply: true,
  gate: { on: false, msg: 'برای ادامه ما را فالو کنید 🙏', btn: 'فالو کردم', no: 'هنوز فالو نشده. بعد از فالو دوباره دکمه را بزنید.' },
  dm: '', variants: [], links: [], track: true,
  media: { type: '', url: '', tap: type === 'comment', tapMsg: 'برای دریافت، دکمه زیر را بزنید 👇', tapBtn: 'دریافت' },
  steps: [], nextLabel: 'ادامه', wfId: null, flowKey: '__panel_' + uid(), kept: []
});
const OPEN_FIELDS = ['repeatPolicy', 'dmDelaySeconds', 'commentReplyDelaySeconds', 'dedupeSameTextHours', 'excludeKeywords'];
export function payload(s) {
  const replies = s.replies;
  const buttons = [
    ...s.links.map((l) => ({ type: 'url', title: l.title.trim(), url: l.url.trim() })),
    ...s.kept,
    ...(s.wfId ? [{ type: 'postback', title: s.nextLabel.trim(), payload: 'zernio:workflow:' + s.wfId }] : [])
  ];
  const p = {
    name: s.name.trim(), keywords: s.keywords, excludeKeywords: [], matchMode: s.matchMode,
    typoTolerance: s.matchMode === 'word' && s.typo,
    dmMessage: s.dm.trim(), dmMessageVariations: s.variants.map((v) => v.text.trim()).filter(Boolean), buttons, linkTracking: s.track,
    alsoMatchInDms: s.alsoDm, publicReplyPolicy: replies.length && s.alwaysReply ? 'always' : 'after_dm',
    commentReply: replies[0] || '', commentReplyVariations: replies.slice(1),
    repeatPolicy: { mode: 'every_comment', cooldownHours: 1 },
    dmDelaySeconds: 0, commentReplyDelaySeconds: 0, dedupeSameTextHours: null,
    audience: { followerStatus: 'any', whenUnknown: 'send', tapToUnlock: false },
    followGate: null,
    dmMedia: s.media.type ? { type: s.media.type, url: s.media.url.trim() } : null
  };
  if (s.gate.on) {
    p.audience = { followerStatus: 'follower', whenUnknown: 'verify' };
    p.followGate = { message: s.gate.msg.trim(), buttonLabel: s.gate.btn.trim(), notFollowingMessage: s.gate.no.trim() };
  } else if (s.media.type && s.media.tap) {
    p.audience = { tapToUnlock: true };
    p.followGate = { message: s.media.tapMsg.trim(), buttonLabel: s.media.tapBtn.trim() };
  }
  if (s.type !== 'comment') for (const k of ['alsoMatchInDms', 'publicReplyPolicy', 'commentReply', 'commentReplyVariations', 'commentReplyDelaySeconds']) delete p[k];
  if (s.type === 'story_mention') for (const k of ['keywords', 'excludeKeywords', 'matchMode', 'typoTolerance']) delete p[k];
  return p;
}
export function graph(s) {
  const dm = s.type === 'dm';
  const config = dm
    ? { triggerType: 'inbound_message', keywords: s.keywords, matchType: s.matchMode === 'exact' ? 'exact' : 'contains' }
    : { triggerType: 'inbound_message', keywords: [s.flowKey], matchType: 'exact' };
  const nodes = [{ id: 'p_t', type: 'trigger', config }], edges = [];
  let prev = 'p_t', handle = null;
  const link = (source, target, sourceHandle) => edges.push({ id: `e_${source}_${target}_${sourceHandle || 'next'}`, source, target, sourceHandle });
  const add = (node, h2 = null) => { nodes.push(node); link(prev, node.id, handle); prev = node.id; handle = h2; };
  const url = (l) => ({ type: 'url', title: l.title.trim(), url: l.url.trim() });
  const steps = dm ? [{ uid: 'main', kind: 'msg', text: s.dm, links: s.links }, ...s.steps] : s.steps;
  for (const st of steps) {
    const cfg = { messageType: 'text', text: st.text.trim() };
    const buttons = st.links ? st.links.map(url) : st.kind === 'msg' && st.url.trim() ? [url({ title: st.btn, url: st.url })] : [];
    if (buttons.length) cfg.buttons = buttons;
    add({ id: 'p_s_' + st.uid, type: 'send_message', config: cfg });
    if (st.kind === 'ask') {
      const wait = 'p_w_' + st.uid;
      add({ id: wait, type: 'wait_for_reply', label: st.label.trim(), config: { saveAs: 'q_' + st.uid, timeoutMinutes: 1440 } }, 'reply');
      link(wait, 'p_end', 'timeout');
    }
  }
  nodes.push({ id: 'p_end', type: 'end', config: {} });
  link(prev, 'p_end', handle);
  return { nodes, edges };
}
const flowId = (b) => /^zernio:workflow:(.+)$/.exec(b.payload || '')?.[1];
export const flowOf = (x) => (x.buttons || []).map(flowId).find(Boolean);

export async function loadFlow(s, id) {
  const d = await z('/v1/workflows/' + id), w = d.workflow || d, nodes = w.nodes || [];
  if (!nodes.length || !nodes.every((n) => n.id.startsWith('p_'))) return false;
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const next = (n) => byId[(w.edges || []).find((e) => e.source === n && e.sourceHandle !== 'timeout')?.target];
  const t = byId.p_t?.config || {};
  if (s.type === 'dm') { s.keywords = t.keywords || []; s.matchMode = t.matchType === 'exact' ? 'exact' : 'contains'; }
  else s.flowKey = t.keywords?.[0] || s.flowKey;
  for (let n = next('p_t'); n && n.type !== 'end'; n = next(n.id)) {
    if (n.type !== 'send_message') continue;
    const step = n.id.slice(4), wait = byId['p_w_' + step], b = n.config.buttons?.[0];
    if (step === 'main') { s.dm = n.config.text || ''; s.links = (n.config.buttons || []).map((l) => ({ title: l.title, url: l.url })); continue; }
    s.steps.push({ uid: step, kind: wait ? 'ask' : 'msg', text: n.config.text || '', label: wait?.label || '', btn: b?.title || '', url: b?.url || '' });
  }
  s.wfId = id;
  return true;
}
export async function fromAutomation(x) {
  const s = blank(x.trigger || 'comment'), a = x.audience || {}, g = x.followGate || {};
  Object.assign(s, {
    id: aid(x), name: x.name || '', keywords: x.keywords || [], matchMode: x.matchMode || 'contains', typo: !!x.typoTolerance, dm: x.dmMessage || '', track: x.linkTracking !== false,
    variants: (x.dmMessageVariations || []).map((text) => ({ text })),
    posts: x.platformPostId ? [{ id: x.platformPostId, title: x.postTitle || '' }] : [],
    replies: [x.commentReply, ...(x.commentReplyVariations || [])].filter(Boolean),
    alsoDm: !!x.alsoMatchInDms, alwaysReply: x.publicReplyPolicy === 'always'
  });
  if (a.followerStatus === 'follower') { s.gate.on = true; s.gate.msg = g.message || s.gate.msg; s.gate.btn = g.buttonLabel || s.gate.btn; s.gate.no = g.notFollowingMessage || s.gate.no; }
  s.media.tap = !!a.tapToUnlock;
  if (a.tapToUnlock) { s.media.tapMsg = g.message || s.media.tapMsg; s.media.tapBtn = g.buttonLabel || s.media.tapBtn; }
  if (x.dmMedia) Object.assign(s.media, { type: x.dmMedia.type, url: x.dmMedia.url });
  for (const b of x.buttons || []) {
    const wf = flowId(b);
    if (b.type === 'url') s.links.push({ title: b.title, url: b.url });
    else if (wf && !s.wfId && await loadFlow(s, wf).catch(() => false)) s.nextLabel = b.title;
    else s.kept.push(b);
  }
  return s;
}
export async function openAuto(id, copy) {
  const d = await z('/v1/comment-automations/' + id), s = await fromAutomation(d.automation || d);
  const original = JSON.parse(JSON.stringify(s)), originalGraph = s.wfId ? JSON.stringify(graph(s)) : '';
  if (copy) { Object.assign(s, { id: null, wfId: null, posts: [], name: s.name + ' (کپی)', flowKey: blank().flowKey }); return { s, original: null, originalGraph: '' }; }
  return { s, original, originalGraph };
}
export async function openDm(id, copy) {
  const l = await listAll(), f = l.flows.find((x) => x.id === id);
  const s = blank('dm');
  s.name = (f ? f.name : '').replace('دایرکت: ', '') + (copy ? ' (کپی)' : '');
  if (!await loadFlow(s, id)) throw new Error('foreign');
  s.id = copy ? null : id; s.wfId = null;
  return { s, original: null, originalGraph: '' };
}

const web = (u) => /^https?:\/\/\S+$/.test(String(u).trim());
export function validate(S) {
  const bad = (m) => { throw new Error('v:' + m); };
  const dm = S.type === 'dm';
  if (!S.name.trim()) bad('عنوان را بنویس.');
  if (S.type !== 'story_mention' && !S.keywords.length) bad('حداقل یک کلمه کلیدی لازمه.');
  if (!S.dm.trim()) bad('متن پیام دایرکت خالیه.');
  if (S.links.some((l) => !l.title.trim() || !web(l.url))) bad('هر دکمه عنوان و لینک https لازم دارد.');
  if (S.links.length + S.kept.length + (!dm && S.steps.length ? 1 : 0) > 3) bad('پیام اصلی حداکثر ۳ دکمه دارد.');
  if (S.type === 'comment' && S.replies.length > 6) bad('حداکثر ۶ پاسخ عمومی.');
  if (!dm && S.gate.on && (!S.gate.msg.trim() || !S.gate.btn.trim())) bad('متن‌های شرط فالو را کامل کن.');
  if (!dm && S.media.type && !web(S.media.url)) bad('پیوست: لینک مستقیم بده.');
  for (const st of S.steps) {
    if (!st.text.trim()) bad('متن همه مراحل را بنویس.');
    if (st.kind === 'ask' && !st.label.trim()) bad('برای هر سؤال یک نام بگذار.');
    if (st.kind === 'msg' && (!!st.btn.trim() !== !!st.url.trim() || (st.url.trim() && !web(st.url)))) bad('دکمه مرحله: عنوان و لینک https با هم.');
  }
}
async function createFlow(S, name) {
  const who = ids(await acct());
  const d = await z('/v1/workflows', 'POST', { ...who, platform: 'instagram', name, ...graph(S) });
  const id = (d.workflow || d).id;
  try { await z(`/v1/workflows/${id}/activate`, 'POST'); } catch (e) { await z('/v1/workflows/' + id, 'DELETE').catch(() => {}); throw e; }
  return id;
}
async function updateFlow(id, body) {
  const path = '/v1/workflows/' + id;
  try { return await z(path, 'PATCH', body); }
  catch (e) {
    const d = await z(path), active = (d.workflow || d).status === 'active';
    if (!active) throw e;
    await z(path + '/pause', 'POST');
    try { await z(path, 'PATCH', body); } finally { await z(path + '/activate', 'POST'); }
  }
}
// ذخیره/انتشار؛ خروجی: {text} پیام نتیجه
export async function save(S, original, originalGraph) {
  validate(S);
  const who = ids(await acct());
  drop();
  if (S.type === 'dm') {
    const name = 'دایرکت: ' + S.name.trim(), edited = !!S.id;
    if (edited) await updateFlow(S.id, { name, ...graph(S) }); else await createFlow(S, name);
    return edited ? 'ذخیره شد ✅' : 'منتشر شد 🎉';
  }
  let created = null;
  if (S.steps.length) {
    if (!S.wfId) S.wfId = created = await createFlow(S, 'پنل: ' + S.name.trim());
    else if (JSON.stringify(graph(S)) !== originalGraph) await updateFlow(S.wfId, graph(S));
  } else S.wfId = null;
  const undo = async () => { if (created) { await z('/v1/workflows/' + created, 'DELETE').catch(() => {}); S.wfId = null; } };
  const next = payload(S);
  if (S.id) {
    const before = payload(original), body = {};
    for (const [k, v] of Object.entries(next)) if (JSON.stringify(v) !== JSON.stringify(before[k])) body[k] = v;
    if (body.followGate === null) delete body.followGate;
    for (const k of OPEN_FIELDS) if (k in next) body[k] = next[k];
    if (body.followGate && !body.audience) body.audience = next.audience;
    const post = S.posts[0];
    if ((post?.id || null) !== (original.posts[0]?.id || null)) Object.assign(body, { postId: null, platformPostId: post?.id || null, postTitle: post?.title || null });
    try { if (Object.keys(body).length) await z('/v1/comment-automations/' + S.id, 'PATCH', body); } catch (e) { await undo(); throw e; }
    return 'ذخیره شد ✅';
  }
  const body = { ...who, ...Object.fromEntries(Object.entries(next).filter(([, v]) => v !== null && v !== '' && v !== 0 && !(Array.isArray(v) && !v.length))) };
  if (!next.followGate) delete body.audience;
  if (!body.typoTolerance) delete body.typoTolerance;
  for (const k of ['dmDelaySeconds', 'commentReplyDelaySeconds']) if (k in next) body[k] = 0;
  if (S.type !== 'comment') body.trigger = S.type;
  const targets = S.type === 'comment' && S.posts.length ? S.posts : [null];
  let done = 0, error, failed = 0;
  for (const [i, post] of targets.entries()) {
    try { await z('/v1/comment-automations', 'POST', { ...body, ...(post && { platformPostId: post.id, postTitle: post.title }), ...(targets.length > 1 && { name: `${body.name} (${fa(i + 1)})` }) }); done++; }
    catch (e) { error = e; failed++; }
  }
  if (!done) { await undo(); throw error; }
  if (failed) throw new Error('v:' + fa(done) + ' پاسخ ساخته شد و ' + fa(failed) + ' پست ناموفق بود: ' + String(error.message).slice(0, 120));
  return 'منتشر شد 🎉';
}
export async function posts(limit = 8) {
  const acc = await acct();
  const d = await z(`/v1/accounts/${ids(acc).accountId}/posts?limit=${limit}`);
  return (d.posts || []).map((p) => ({ id: p.id, title: (p.message || '').replace(/\s+/g, ' ').slice(0, 40) || 'پست بدون متن' }));
}

/* ---------- عملیات ---------- */
export async function toggleAuto(x, on) { await z('/v1/comment-automations/' + aid(x), 'PATCH', { isActive: !!on }); drop(); }
export async function toggleFlow(id, on) { await z(`/v1/workflows/${id}/${on ? 'activate' : 'pause'}`, 'POST'); drop(); }
export async function delAuto(id) { await z('/v1/comment-automations/' + id, 'DELETE'); drop(); }
export async function delFlow(id) { await z('/v1/workflows/' + id, 'DELETE'); drop(); }
export const isFail = (l) => /fail|error|reject|block|denied/i.test(l.status || '') || !!l.error || !!l.mediaError;
export async function logs(id, n = 20) { return (await z(`/v1/comment-automations/${id}/logs?limit=${n}`)).logs || []; }

export async function diagnose(id) {
  const [d, l] = await Promise.all([z('/v1/comment-automations/' + id), z(`/v1/comment-automations/${id}/logs?limit=100`)]);
  const a = d.automation || d, lg = l.logs || [], r = a.repeatPolicy || {}, t = a.trigger || 'comment', bad = [], info = [], fix = {};
  if (a.isActive === false) bad.push('خاموش است؛ روشنش کن.');
  if (t !== 'story_mention' && !(a.keywords || []).length) bad.push('کلمه کلیدی ندارد.');
  if (r.mode === 'once') { bad.push('«فقط یک بار برای هر نفر»: کامنت دوم همان نفر جواب نمی‌گیرد.'); fix.repeatPolicy = { mode: 'every_comment' }; }
  else if (r.cooldownHours > 1) { bad.push(`کول‌داون ${fa(r.cooldownHours)} ساعته: تا آن موقع به همان نفر جواب نمی‌دهد.`); fix.repeatPolicy = { mode: 'every_comment', cooldownHours: 1 }; }
  if (a.dedupeSameTextHours) { bad.push(`متن تکراری تا ${fa(a.dedupeSameTextHours)} ساعت رد می‌شود.`); fix.dedupeSameTextHours = null; }
  if (a.dmDelaySeconds > 0) { bad.push('تأخیر قبل از دایرکت فعال است.'); fix.dmDelaySeconds = 0; }
  if ((a.excludeKeywords || []).length) { bad.push('کلمه ممنوع دارد: ' + a.excludeKeywords.join('، ')); fix.excludeKeywords = []; }
  if (t === 'comment') {
    if (a.commentReplyDelaySeconds > 0) { bad.push('تأخیر قبل از پاسخ زیر کامنت فعال است.'); fix.commentReplyDelaySeconds = 0; }
    if (a.commentReply && a.publicReplyPolicy !== 'always') { bad.push('پاسخ عمومی فقط بعد از رسیدن دایرکت گذاشته می‌شود.'); fix.publicReplyPolicy = 'always'; }
  }
  const cd = lg.find((g) => /cooldown/i.test(g.error || ''));
  if (cd && r.mode !== 'once' && !(r.cooldownHours <= 1)) { bad.push('آخرین بار ' + when(cd.createdAt) + ' سرور به‌خاطر کول‌داون جواب نداد؛ «رفع خودکار» آن را روی ۱ ساعت می‌گذارد.'); fix.repeatPolicy = { mode: 'every_comment', cooldownHours: 1 }; }
  if (a.matchMode && a.matchMode !== 'contains') info.push('حالت تطبیق سخت‌گیرانه است (' + a.matchMode + '): نوشتن کمی متفاوت جواب نمی‌گیرد.');
  if (a.platformPostId) info.push('فقط روی یک پست کار می‌کند: ' + (a.postTitle || ''));
  const by = {}, errs = {};
  for (const g of lg) { by[g.status] = (by[g.status] || 0) + 1; if (isFail(g)) { const e = g.error || g.mediaError || g.status; errs[e] = (errs[e] || 0) + 1; } }
  return { a, bad, info, fix, by, top: Object.entries(errs).sort((p, q) => q[1] - p[1]).slice(0, 4), last: lg[0] ? when(lg[0].createdAt) : '', n: lg.length };
}
export async function applyFix(id, fix) { await z('/v1/comment-automations/' + id, 'PATCH', fix); drop(); }

/* ---------- جواب‌های جمع‌شده (فلوهای سؤال‌دار) ---------- */
async function runs(id) {
  const all = [];
  for (let skip = 0; skip < 5000; skip += 100) {
    const d = await z(`/v1/workflows/${id}/executions?limit=100&skip=${skip}`);
    all.push(...(d.executions || d.runs || []));
    if (!d.pagination?.hasMore) break;
  }
  return all;
}
export async function answers(id) {
  const d = await z('/v1/workflows/' + id), nodes = (d.workflow || d).nodes || [];
  const cols = nodes.filter((n) => n.type === 'wait_for_reply').map((n) => [n.config.saveAs, n.label || n.config.saveAs]);
  const rows = (await runs(id)).map((r) => [when(r.startedAt || r.createdAt), ...cols.map(([k]) => String(r.variables?.[k] ?? ''))]).filter((r) => r.slice(1).some(Boolean));
  const cell = (v) => '"' + (/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""') + '"';
  const csv = '﻿' + [['زمان', ...cols.map((c) => c[1])], ...rows].map((r) => r.map(cell).join(',')).join('\n');
  return { cols, rows, csv };
}

/* ---------- کامنت‌های زنده و دلیل بی‌جواب ماندن ---------- */
const norm = (s) => (s || '').toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[‌‏ً-ٟ]/g, ' ')
  .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const hit = (a, text) => { const t = norm(text); return (a.keywords || []).map(norm).filter(Boolean).some((k) => a.matchMode === 'exact' ? t === k : a.matchMode === 'word' ? (' ' + t + ' ').includes(' ' + k + ' ') : t.includes(k)); };
function explain(c, act, lg) {
  const age = (Date.now() - Date.parse(c.createdTime)) / 6e4, u = (c.from?.username || '').toLowerCase(), t0 = Date.parse(c.createdTime) - 6e4;
  const byUser = (x) => (lg[aid(x)] || []).filter((g) => (g.commenterUsername || '').toLowerCase() === u);
  for (const x of act) { const l = (lg[aid(x)] || []).find((g) => g.commentId === c.id) || byUser(x).find((g) => Date.parse(g.createdAt) >= t0);
    if (l) return isFail(l) ? ['❌', `«${x.name}» اجرا شد ولی ناموفق بود: ${l.error || l.status}`] : ['✅', `«${x.name}»: ${l.status}`]; }
  const mine = act.filter((x) => !x.platformPostId || x.platformPostId === c.post.id);
  if (!mine.length) return ['🚫', 'اتوماسیون فعالی برای این پست (یا «همه پست‌ها») پیدا نشد.'];
  const m = mine.filter((x) => hit(x, c.message));
  if (!m.length) return ['🔎', 'کلمه کلیدی در متن نبود. کلیدها: ' + [...new Set(mine.flatMap((x) => x.keywords || []))].join('، ')];
  const ex = m.find((x) => (x.excludeKeywords || []).some((k) => norm(c.message).includes(norm(k))));
  if (ex) return ['🚫', `کلمه ممنوعِ «${ex.name}» در متن بود.`];
  if (m.some((x) => byUser(x).length)) return ['⏸', 'قبلاً به همین نفر جواب داده شده؛ کول‌داون یا «فقط یک بار» جلوی دوباره را گرفته.'];
  if (age < 12) return ['⏳', 'کلمه خورده و منتظر اجراست (Zernio جاافتاده‌ها را هر ۱۰ دقیقه می‌خواند).'];
  return ['❓', 'کلمه خورده ولی لاگی نیست: احتمالاً کامنت به Zernio نرسیده یا اینستاگرام دایرکت را نپذیرفته.'];
}
export async function feed() {
  const acc = await acct(), { accountId } = ids(acc), l = await listAll(true), all = [];
  const d = await z(`/v1/inbox/comments?accountId=${encodeURIComponent(accountId)}&platform=instagram&limit=6`);
  for (const p of (d.data || []).slice(0, 6)) {
    const r = await z(`/v1/inbox/comments/${encodeURIComponent(p.id)}?accountId=${encodeURIComponent(accountId)}&limit=15&view=summary`).catch(() => null);
    for (const c of (r && r.comments) || []) if (!c.from?.isOwner) all.push({ ...c, post: p });
  }
  all.sort((a, b) => Date.parse(b.createdTime) - Date.parse(a.createdTime));
  const act = l.autos.filter((x) => x.isActive && (x.trigger || 'comment') === 'comment').slice(0, 10), lg = {};
  for (const x of act) lg[aid(x)] = await logs(aid(x), 100).catch(() => []);
  return all.slice(0, 8).map((c) => ({ c, why: explain(c, act, lg) }));
}

/* ---------- آمار و سهمیه ---------- */
export async function daily() {
  const l = await listAll();
  const days = [...Array(7)].map((_, i) => { const t = new Date(Date.now() - (6 - i) * 864e5); return { d: t.toLocaleDateString('fa-IR', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Tehran' }), k: t.toDateString(), ok: 0, bad: 0 }; });
  for (const x of l.autos.slice(0, 15)) for (const g of await logs(aid(x), 100).catch(() => [])) { const e = days.find((v) => v.k === new Date(g.createdAt).toDateString()); if (e) e[isFail(g) ? 'bad' : 'ok']++; }
  return days;
}
export async function usage() {
  const l = await listAll(true), now = new Date(), start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  let used = 0, partial = false;
  for (const x of l.autos) {
    for (let skip = 0; skip < 3000; skip += 100) {
      const p = await z(`/v1/comment-automations/${aid(x)}/logs?limit=100&skip=${skip}`);
      used += (p.logs || []).filter((g) => Date.parse(g.createdAt) >= start).length;
      if (!p.pagination?.hasMore) break;
    }
  }
  for (const f of [...l.flows, ...l.foreign]) { try { used += (await runs(f.id)).filter((r) => Date.parse(r.startedAt || r.createdAt) >= start).length; } catch (e) { partial = true; } }
  return { used, partial };
}

/* ---------- قالب‌های آماده ---------- */
const stp = (kind, text, label = '') => ({ uid: uid(), kind, text, label, btn: '', url: '' });
export const TEMPLATES = [
  { id: 'link', title: 'ارسال لینک زیر کامنت', desc: 'کسی «لینک» کامنت کرد، لینک رو دایرکت می‌گیره و زیر کامنتش هم جواب داده می‌شه.', type: 'comment', kw: ['لینک', 'link'], link: true,
    make: (s, kw, url) => Object.assign(s, { name: 'ارسال لینک', keywords: kw, replies: ['ارسال شد، دایرکتت رو چک کن 🙌', 'برات فرستادم 📩'], dm: 'سلام! این لینکیه که خواستی 👇', links: [{ title: 'باز کردن لینک', url }] }) },
  { id: 'follow', title: 'جایزه برای فالوورها', desc: 'پیام اصلی فقط بعد از فالو کردن پیج فرستاده می‌شه.', type: 'comment', kw: ['می‌خوام', 'میخوام'], link: true,
    make: (s, kw, url) => { Object.assign(s, { name: 'شرط فالو', keywords: kw, replies: ['دایرکتت رو چک کن 📩'], dm: 'ممنون که فالو کردی! این هم همونی که خواستی 👇', links: [{ title: 'دریافت', url }] }); s.gate.on = true; return s; } },
  { id: 'price', title: 'پاسخ قیمت در دایرکت', desc: 'کسی توی دایرکت «قیمت» نوشت، متن قیمت و جزئیات خودکار جواب داده می‌شه (متن رو بعداً ویرایش کن).', type: 'dm', kw: ['قیمت', 'price'], link: false,
    make: (s, kw) => Object.assign(s, { name: 'پاسخ قیمت', keywords: kw, dm: 'سلام! قیمت و جزئیات رو اینجا می‌نویسم: (متن رو ویرایش کن)' }) },
  { id: 'register', title: 'جمع‌آوری شماره و ایمیل', desc: 'کسی «ثبت‌نام» نوشت، شماره و ایمیلش رو می‌پرسه و جواب‌ها ذخیره می‌شه.', type: 'dm', kw: ['ثبت‌نام', 'ثبت نام'], link: false,
    make: (s, kw) => Object.assign(s, { name: 'ثبت‌نام', keywords: kw, dm: 'سلام! برای ثبت‌نام دو سؤال کوتاه دارم 🌱', steps: [stp('ask', 'شماره تماست چنده؟', 'شماره'), stp('ask', 'ایمیلت رو بنویس:', 'ایمیل'), stp('msg', 'ثبت شد، ممنون! به‌زودی باهات تماس می‌گیریم ✅')] }) },
  { id: 'storyreply', title: 'ریپلای استوری با لینک', desc: 'کسی به استوری ریپلای کرد، لینک رو برایش می‌فرسته.', type: 'story_reply', kw: ['لینک', 'قیمت'], link: true,
    make: (s, kw, url) => Object.assign(s, { name: 'ریپلای استوری', keywords: kw, dm: 'ممنون از پیامت! این هم لینک 👇', links: [{ title: 'باز کردن', url }] }) },
  { id: 'mention', title: 'تشکر از منشن استوری', desc: 'کسی تو استوری منشنت کرد، تشکر خودکار می‌فرسته.', type: 'story_mention', kw: [], link: false,
    make: (s) => Object.assign(s, { name: 'تشکر از منشن', dm: 'ممنون که منو توی استوریت منشن کردی ❤️' }) }
];
export const fromTemplate = (id, kw, url) => { const t = TEMPLATES.find((x) => x.id === id); return t ? t.make(blank(t.type), kw && kw.length ? kw : t.kw, url) : null; };
