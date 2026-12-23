// ライセンス（設定のいちばん下、#/more/settings/licenses）：アプリに入れているライブラリとフォントの名前・著作権の表示・全文（設計書 §8.6）。
// 中身は scripts/vendor/vendor.mjs が作る www/vendor/licenses/（一覧は index.json）。全文は、ひらいたときに読む。訳さない（原文のまま）
import { h } from '../dom.js';
import { T } from '../i18n.js';
import { pageNav, pageHead } from '../shell.js';

const DIR = new URL('../../vendor/licenses/', import.meta.url);
const get = async (file) => { const r = await fetch(new URL(file, DIR)); if (!r.ok) throw new Error(`${file}: ${r.status}`); return r; };
const kept = new Map();   // 読んだ全文（画面が描きなおされても、読みなおさない）
const opened = new Set();
let list = null;
const failed = (e, el) => { console.warn('licenses:', e?.message || e); el.replaceChildren(h('p', { class: 'muted' }, T('licenses.couldntLoad'))); };

function licensesPage() {
  const box = h('div', { class: 'lic-list' });
  const item = (x) => {
    const text = h('pre', { class: 'lic-text' }, kept.get(x.file) || '');
    const d = h('details', { class: 'lic', open: opened.has(x.file) || null }, h('summary', {}, h('b', {}, x.name), h('small', {}, `${x.version}・${x.license}`)), text);
    d.addEventListener('toggle', async () => {
      if (!d.open) { opened.delete(x.file); return; }
      opened.add(x.file);
      if (kept.has(x.file)) return;
      try { kept.set(x.file, await (await get(x.file)).text()); text.textContent = kept.get(x.file); } catch (e) { failed(e, text); }
    });
    return d;
  };
  const paint = () => box.replaceChildren(...list.map(item));
  if (list) paint(); else get('index.json').then((r) => r.json()).then((l) => { list = l; paint(); }).catch((e) => failed(e, box));
  return h('div', { class: 'licenses' }, pageNav({ href: '#/more/settings', label: T('shell.backToSettings') }), pageHead(T('name.licenses')),
    h('p', { class: 'muted' }, T('licenses.lead')), box,
    h('p', { class: 'muted' }, T('licenses.photos')));
}

export { licensesPage };
