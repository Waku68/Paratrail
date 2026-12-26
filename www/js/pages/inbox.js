// 受け取ったもの（#/more/inbox。設計書 §7）：共有シートで届いたもの・ここに貼ったリンクを、入れる場所をえらんで書く。
// えらぶと、わかっているものを入れたフォームがひらき、保存できたら受け取り箱から消える。
import { h } from '../dom.js';
import { T } from '../i18n.js';
import { inbox, haptic } from '../native.js';
import { ask, notice, btnLabel } from '../ask.js';
import { inboxItems, pasteItem, dropItem } from '../inbox.js';
import { addEntry } from '../entries.js';
import { fitImage } from '../photos.js';
import { locate, isGone } from '../places.js';
import { findSong, songRow } from '../songs.js';
import { SONG_CAT, PLACE_CAT } from '../cats.js';
import { roomFor } from '../quota.js';
import { draw, pageNav, pageHead } from '../shell.js';

const HASH = '#/more/inbox';
const DEST = {
  place: { name: 'name.places', sub: () => T('inbox.toPlace'), href: '#/map' },
  wish: { name: 'name.wishes', sub: () => T('inbox.toWish'), href: '#/map' },
  like: { name: 'name.likes', sub: () => T('more.sub.like'), href: '#/more/like' },
  gift: { name: 'name.gifts', sub: () => T('more.sub.gift'), href: '#/more/gift' },
};
const THUMBS = 4;
let saved = null;   // いま入れた場所（この画面にいるあいだ、上に出す）

const kindText = (it) => ({
  song: () => T('inbox.kindSong'), music: () => T('inbox.kindMusic'), place: () => T('inbox.kindPlace'), gmaps: () => T('inbox.kindGmaps'),
  page: () => T('inbox.kindPage'), text: () => T('inbox.kindText'),
}[it.sorted.kind]?.() ?? T('inbox.kindPhotos', { n: it.images.length }));

// フォームに、はじめから入れておく値
async function prefill(it, to) {
  const s = it.sorted, v = { title: s.title, body: s.body };
  if (to === 'place' || to === 'gift') v.date = s.date;
  if (to === 'gift') v.category = 'given';
  if (to === 'like') v.category = s.kind === 'song' || s.kind === 'music' ? SONG_CAT : s.kind === 'place' || s.kind === 'gmaps' ? PLACE_CAT : null;
  if (to === 'place' || to === 'wish') {
    if (s.placeId) {   // 地図からなくなっていたら入れない（名前でさがしてもらう）。ネットがなくて確かめられないときは、入れておく
      await locate([{ place_id: s.placeId }]).catch((e) => console.warn('maps:', e?.message || e));
      if (!isGone({ place_id: s.placeId })) v.place_id = s.placeId;
    } else if (s.at) Object.assign(v, s.at);
  }
  if (s.songId) {
    const t = await findSong(s.songId).catch((e) => { console.warn('music:', e?.message || e); return null; });
    if (t) { v.title = t.name; if (to === 'like') v.song = songRow(t); else v.body = s.link; }
    else { v.body = s.link; await notice(T('inbox.songNotRead'), { text: to === 'like' ? T('inbox.songPickBelow') : null }); }
  }
  if (it.images.length) {
    const blobs = [];
    for (const im of it.images) blobs.push(await fitImage(await inbox.photo(im)));   // 1枚ずつ（メモリを使いすぎないように）
    [v.photoBlob, ...v.moreBlobs] = blobs;
  }
  return v;
}
let opening = false;
async function write(it, to) {
  if (opening) return;
  opening = true;
  try {
    // 写真の上限（設計書 D1）：フォームをひらく前に知らせる
    if (it.images.length && !(await roomFor(it.images.length))) return;
    let v;
    try { v = await prefill(it, to); } catch (e) { console.warn('inbox photo:', e?.message || e); notice(T('inbox.couldntReadPhotos')); return; }
    addEntry(to, v, async () => {
      saved = to;
      // 記録は保存できている。箱から消せなくても、フォームは失敗にしない（もう一度保存すると2つになる）
      try { await dropItem(it); } catch (e) { console.warn('inbox remove:', e?.message || e); }
    });
  } finally { opening = false; }
}
async function discard(it) {
  if (!it.pasted && !(await ask(T('inbox.discardThis'), { text: T('entries.thisCantBeUndone'), ok: btnLabel(T('forms.discard'), T('forms.discardSub')), danger: true }))) return;
  try { await dropItem(it); } catch (e) { console.warn('inbox remove:', e?.message || e); haptic('fail'); notice(T('inbox.couldntDiscard')); return; }
  draw();
}

function itemCard(it) {
  const s = it.sorted, n = it.images.length;
  const btns = h('div', { class: 'inbox-to' }, s.to.map((to, i) =>
    h('button', { type: 'button', class: i ? 'btn ghost' : 'btn', 'data-to': to, onclick: async (ev) => {
      const b = ev.currentTarget;
      b.disabled = true;   // 曲や場所を引く・写真を読むあいだ
      try { await write(it, to); } finally { b.disabled = false; }
    } }, btnLabel(T(DEST[to].name).toUpperCase(), DEST[to].sub()))));
  return h('article', { class: 'card inbox-item', 'data-kind': s.kind },
    h('div', { class: 'meta' }, [kindText(it), s.host].filter(Boolean).join(' ・ ')),
    n > 0 && h('div', { class: 'inbox-photos' }, it.images.slice(0, THUMBS).map((im) => h('img', { src: inbox.photoUrl(im), alt: '', loading: 'lazy' })),
      n > THUMBS && h('span', {}, `+${n - THUMBS}`)),
    s.title ? h('h2', {}, s.title) : s.kind === 'gmaps' || s.kind === 'page' ? h('p', { class: 'muted' }, T('inbox.noName')) : s.kind === 'text' && h('p', { class: 'inbox-text' }, s.body),
    h('p', { class: 'flabel' }, T('inbox.where')), btns,
    h('button', { type: 'button', class: 'link', onclick: () => discard(it) }, T('forms.discard')));
}
// 共有シートを出さないアプリ（食べログなど）のために：コピーしたリンクを貼る。読み分けは、共有で届いたときと同じ
function pasteForm() {
  const input = h('input', { type: 'text', placeholder: 'https://', 'aria-label': T('inbox.paste'), autocapitalize: 'off', autocorrect: 'off', enterkeyhint: 'go' });
  return h('form', { class: 'inbox-paste', onsubmit: (ev) => {
    ev.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    pasteItem(text); saved = null;
    input.value = ''; input.blur();
    draw(); window.scrollTo(0, 0);
  } }, h('label', { class: 'field' }, h('span', { class: 'flabel' }, T('inbox.paste')),
    h('div', { class: 'row search-row' }, input, h('button', { class: 'btn ghost small', type: 'submit' }, T('inbox.read'))),
    h('span', { class: 'hint' }, T('inbox.pasteHint'))));
}

function inboxPage() {
  const list = inboxItems();
  const note = saved && h('a', { class: 'note inbox-saved', role: 'status', href: DEST[saved].href }, T('inbox.saved', { where: T(DEST[saved].name).toUpperCase() }));
  window.addEventListener('hashchange', () => { saved = null; }, { once: true });
  return h('div', {}, pageNav(true), pageHead(T('name.inbox'), h('p', { class: 'jp' }, T('inbox.lead'))),
    note,
    list.length ? h('div', { class: 'cards' }, list.map(itemCard)) : h('p', { class: 'empty' }, T('inbox.empty')),
    pasteForm());
}
// タブのすぐ上の帯：受け取ったものがあるときだけ、どの画面にも出す（この画面にいるあいだは出さない）
function inboxBar() {
  const n = inboxItems().length;
  return n && location.hash !== HASH ? h('a', { class: 'inbox-bar', href: HASH }, T('inbox.bar', { n }), h('span', { 'aria-hidden': 'true' }, '→')) : null;
}

export { inboxPage, inboxBar };
