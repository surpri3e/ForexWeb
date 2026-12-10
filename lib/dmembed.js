// نسخهٔ «توی خود سایت» پنل دایرکت: از همون فایل پنل ساخته می‌شه (استایل، قالب و اسکریپت) و داخل ادمین سایت می‌شینه.
import fs from 'fs';

let cache = { m: 0, js: '', etag: '' };
export function build(file) {
  const st = fs.statSync(file);
  if (cache.m === st.mtimeMs && cache.js) return cache;
  const src = fs.readFileSync(file, 'utf8');
  const pick = (re) => { const m = re.exec(src); if (!m) throw new Error('dm-panel: ' + re); return m[1]; };
  let css = pick(/<style>([\s\S]*?)<\/style>/);
  css = css.replace(/@font-face\{[^}]*\}\s*/g, '').split('\n').filter((l) => !/^:root/.test(l)).join('\n');
  css = css.replace(/^body\{[^\n]*$/m, ':host{display:block;color:var(--ink);font-family:inherit;line-height:1.7}');
  css += '\nmain,header{max-width:none;padding:6px 0}\nheader h1{display:none}\nheader{justify-content:flex-start}\nbutton{color:var(--onteal)}\n:host{padding-bottom:96px}\nnav{position:fixed;bottom:0;left:0;right:0;margin:0;border:1px solid var(--line);border-width:1px 0 0;border-radius:18px 18px 0 0;z-index:5}\n#toast{bottom:90px}\n';
  const body = pick(/<body>([\s\S]*?)<script>/);
  const script = pick(/<script>([\s\S]*)<\/script>/);
  const js = 'window.DMEmbed=function(__EMB){\n' + script + '\n};\nwindow.DMEmbed.css=' + JSON.stringify(css) + ';\nwindow.DMEmbed.html=' + JSON.stringify(body) + ';\n';
  cache = { m: st.mtimeMs, js, etag: 'W/"' + st.mtimeMs.toString(36) + '"' };
  return cache;
}
