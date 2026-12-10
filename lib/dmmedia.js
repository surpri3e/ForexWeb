// پیوست دایرکت از داخل تلگرام: هر فایل عکس/ویدیو/صدا/ویس که بفرستی گرفته، با ffmpeg به فرمت قابل‌قبول Zernio تبدیل و آپلود می‌شه.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import * as L from './dmlogic.js';

const LIM = { image: 8, video: 25, audio: 25 };
const CT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', mov: 'video/quicktime', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav' };
const mb = (n) => n / 1048576;
const bad = (m) => new Error('v:' + m);

const ff = (args, ms = 120000) => new Promise((ok, no) => execFile('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], { timeout: ms, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024 }, (e, so, se) => {
  if (!e) return ok();
  if (e.code === 'ENOENT') return no(bad('ابزار تبدیل فرمت (ffmpeg) روی سرور نیست؛ فایل رو با فرمت jpg/png، mp4 یا m4a بفرست.'));
  no(bad('تبدیل فایل نشد: ' + String(se || e.message).slice(0, 100)));
}));

// از پیام تلگرام نوع و شناسهٔ فایل رو درمی‌آره
export function sniff(m) {
  if (!m) return null;
  let o = null;
  if (m.photo && m.photo.length) { const p = m.photo[m.photo.length - 1]; o = { fid: p.file_id, name: 'photo.jpg', mime: 'image/jpeg', kind: 'image' }; }
  else if (m.voice) o = { fid: m.voice.file_id, name: 'voice.ogg', mime: m.voice.mime_type || 'audio/ogg', kind: 'audio' };
  else if (m.audio) o = { fid: m.audio.file_id, name: m.audio.file_name || 'audio', mime: m.audio.mime_type || 'audio/mpeg', kind: 'audio' };
  else if (m.video) o = { fid: m.video.file_id, name: m.video.file_name || 'video.mp4', mime: m.video.mime_type || 'video/mp4', kind: 'video' };
  else if (m.video_note) o = { fid: m.video_note.file_id, name: 'note.mp4', mime: 'video/mp4', kind: 'video' };
  else if (m.animation) o = { fid: m.animation.file_id, name: m.animation.file_name || 'anim.mp4', mime: m.animation.mime_type || 'video/mp4', kind: 'video' };
  else if (m.sticker && !m.sticker.is_animated && !m.sticker.is_video) o = { fid: m.sticker.file_id, name: 'sticker.webp', mime: 'image/webp', kind: 'image' };
  else if (m.document) {
    const mime = m.document.mime_type || '', name = m.document.file_name || 'file';
    const ext = path.extname(name).slice(1).toLowerCase();
    const kind = /^image\//.test(mime) || /^(jpe?g|png|webp|gif|bmp|heic|heif|tiff?)$/.test(ext) ? 'image'
      : /^video\//.test(mime) || /^(mp4|mov|mkv|webm|avi|m4v|3gp)$/.test(ext) ? 'video'
      : /^audio\//.test(mime) || /^(mp3|m4a|aac|wav|ogg|oga|opus|flac|wma|amr)$/.test(ext) ? 'audio' : null;
    o = { fid: m.document.file_id, name, mime, kind };
  }
  return o;
}

// تبدیل به فرمت و حجم قابل‌قبول؛ خروجی: { buf, ct, name, type, note }
export async function prepare(buf, name, kind) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dmm-'));
  const ext = (path.extname(name).slice(1) || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const inp = path.join(dir, 'in' + (ext ? '.' + ext : ''));
  try {
    await fs.writeFile(inp, buf);
    let out = null, e2 = '', note = '';
    if (kind === 'image') {
      if ((ext === 'jpg' || ext === 'jpeg' || ext === 'png') && mb(buf.length) <= LIM.image) return { buf, ct: CT[ext], name: 'image.' + ext, type: 'image', note };
      e2 = 'jpg'; out = path.join(dir, 'out.jpg');
      await ff(['-i', inp, '-frames:v', '1', '-vf', "scale='min(2048,iw)':-2", '-q:v', '3', out]); note = 'به JPG تبدیل شد.';
    } else if (kind === 'video') {
      if ((ext === 'mp4' || ext === 'mov') && mb(buf.length) <= LIM.video) return { buf, ct: CT[ext], name: 'video.' + ext, type: 'video', note };
      e2 = 'mp4'; out = path.join(dir, 'out.mp4');
      await ff(['-i', inp, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-vf', "scale='min(1280,iw)':-2", '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out]); note = 'به MP4 تبدیل شد.';
      if (mb((await fs.stat(out)).size) > LIM.video) { await ff(['-i', inp, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '34', '-vf', "scale='min(720,iw)':-2", '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', out]); }
    } else if (kind === 'audio') {
      if ((ext === 'm4a' || ext === 'aac' || ext === 'wav') && mb(buf.length) <= LIM.audio) return { buf, ct: CT[ext], name: 'audio.' + ext, type: 'audio', note };
      e2 = 'm4a'; out = path.join(dir, 'out.m4a');
      await ff(['-i', inp, '-vn', '-c:a', 'aac', '-b:a', '128k', out]); note = 'به M4A تبدیل شد.';
    } else throw bad('این نوع فایل پشتیبانی نمی‌شه؛ فقط عکس، ویدیو و صدا.');
    const ob = await fs.readFile(out);
    if (mb(ob.length) > LIM[kind]) throw bad('بعد از تبدیل هم حجم فایل از ' + LIM[kind] + ' مگابایت بیشتره؛ فایل کوچک‌تر بفرست.');
    return { buf: ob, ct: CT[e2], name: kind + '.' + e2, type: kind, note };
  } finally { fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

export async function upload(p) {
  const slot = await L.z('/v1/media/presign', 'POST', { filename: p.name, contentType: p.ct, size: p.buf.length });
  let r;
  try { r = await fetch(slot.uploadUrl, { method: 'PUT', headers: { 'Content-Type': p.ct }, body: p.buf, signal: AbortSignal.timeout(90000) }); } catch (e) { throw bad('آپلود قطع شد؛ دوباره بفرست.'); }
  if (!r.ok) throw bad('آپلود ناموفق بود (' + r.status + ').');
  return slot.publicUrl;
}
export const _id = () => crypto.randomBytes(3).toString('hex');
