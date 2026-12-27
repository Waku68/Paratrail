// ひとつの記録（場所・好きなもの・贈りもの など）の欄の決まり、カード、詳細、足す・なおす・消す。
import { h, svgIcon } from './dom.js';
import { T, Tn } from './i18n.js';
import { dots, today } from './dates.js';
import { store, data, me, nameOf, byCreated } from './state.js';
import { entryNew, newMark, markSeenNow } from './seen.js';
import { ask, btnLabel } from './ask.js';
import { photoImg, pickPhoto, morePhotos, allPhotos, moreOf, creditOf } from './photos.js';
import { catLabel, likeCats, isSong, SONG_CAT } from './cats.js';
import { songPlayer } from './songs.js';
import { showDialog, closeDialog, openForm, F } from './forms.js';
import { act } from './shell.js';
import { scopeTag } from './scope.js';
import { haptic } from './native.js';
import { roomFor } from './quota.js';
import { hasPlace } from './places.js';
import { openSheet } from './sheet.js';
import { widgetable, widgetChoice, setWidgetChoice } from './widget.js';

// Likes のしぼりこみ（えらんでいる種類）と、ひらいているひとこと欄
let likeFilter = '';
const setLikeFilter = (c) => { likeFilter = c; };
const openTalks = new Set();

const SECTIONS = {
  place: { name: 'name.places', lead: () => T('entries.placesWeSpentTimeTogether'),
    fields: () => [F.title(T('entries.place'), T('entries.eGEnoshimaAquarium')), F.date(T('entries.dateVisited')), F.body, F.geo, F.photo, F.morePhotos] },
  like: { name: 'name.likes', lead: () => T('entries.thingsTheyLove'), fields: () => [
    { name: 'category', type: 'category', label: T('entries.type'), required: true, options: likeCats() },
    F.title(T('entries.what'), T('entries.eGMatchaLatte')),
    { type: 'song', label: T('entries.whichSong'), hint: T('entries.pickItSoYouBoth') },
    F.body, F.photo] },
  wish: { name: 'name.wishes', lead: () => T('entries.placesWeWantToGo'),
    fields: () => [F.title(T('entries.place2'), T('entries.eG21stCenturyMuseum')), { ...F.body, ph: T('entries.whyAndWhatWeWant') }, F.geo, F.photo, F.morePhotos] },
  gift: { name: 'name.gifts', lead: () => T('entries.giftsGivenAndReceived'), fields: () => [
    { name: 'category', type: 'category', label: T('entries.givenOrReceived'), required: true, options: GIFT_WAYS, optLabel: giftWayLabel },
    F.title(T('entries.gift'), T('entries.eGHandKnitScarf')), F.date(), F.body, F.photo] },
  dislike: { name: 'name.dislikes', lead: () => T('entries.thingsTheyDontLike'),
    fields: () => [F.title(T('entries.what2'), T('entries.eGPackedTrains')), F.body] },
  // 自分だけの写真。データベースの決まりで、書いた本人にしか読めない（相手の画面には出てこない）
  secret: { name: 'name.secret', own: true, lead: () => T('entries.favoritePhotosOnlyYouCan'),
    fields: () => [{ ...F.photo, required: true, secret: true, manual: true },
      { ...F.title(T('entries.caption'), T('entries.eGLoveThisSmile')), required: false },
      F.date(T('entries.dateTaken')), { ...F.body, label: T('entries.note') }] },
};

// 贈りものは「贈った」か「もらった」かを category に入れる（前からある、空のものは「贈った」）
const GIFT_WAYS = ['given', 'received'];
const giftWayLabel = (w) => (w === 'received' ? T('entries.received') : T('entries.given'));
// 贈った人：「もらった」なら書いた人の相手
const giverOf = (e) => (e.category === 'received' ? data.profiles.find((p) => p.id !== e.author)?.id : e.author);
const fromLabel = (e) => (e.section === 'gift' ? T('entries.from', { name: nameOf(giverOf(e)) }) : nameOf(e.author));
// 種類の表示（贈りものの「贈った・もらった」は「◯◯から」で分かるので出さない）
const catText = (e) => (e.section !== 'gift' && e.category ? catLabel(e.category) : '');
// なおすときの最初の値（前からある贈りものは「贈った」をえらんだ状態にする）
const editInitial = (e) => (e.section === 'gift' && !e.category ? { ...e, category: 'given' } : e);
// なおす・消すのは書いた本人だけ（データベースの決まりと同じ）
const canEdit = (e) => !!e && e.author === me();

const entryMeta = (e) => [e.date && dots(e.date), catText(e), SECTIONS[e.section]?.own ? T('entries.onlyYou') : fromLabel(e)].filter(Boolean).join(' ・ ');
// 自分だけの記録には、ひとこと欄を出さない
const talkable = (e) => !SECTIONS[e.section]?.own;
// フォームに書いた内容から、新しい記録を作る
const newEntryRow = (section, v) => ({ section, title: v.title || '', body: v.body || '', date: v.date || null, category: v.category || null,
  ...placeOf(v), photo: v.photo || null, ...moreOf(v), ...creditOf(v), ...songOf(v) });
// 場所：さがしてえらんだら place_id だけ、地図に自分で置いたら lat・lng だけ（places.js）
const placeOf = (v) => ({ lat: v.lat ?? null, lng: v.lng ?? null, place_id: v.place_id ?? null });
// えらんだ曲（種類が「曲」のときだけ）。曲でない記録には song を送らない
const songOf = (v, before = null) => (v.category === SONG_CAT && v.song ? { song: v.song } : before?.song ? { song: null } : {});

// 表紙が Wikipedia などの写真のとき：作者・ライセンス・ファイルのページ（設計書 §8.5）。
// 相手やバックアップから来た値なので、リンクは http(s) のものだけにする
function creditLine(e) {
  const c = e.photo && e.photo_credit;
  if (!c?.license) return null;
  const link = (text, url) => (/^https?:\/\//i.test(url || '') ? h('a', { href: url, target: '_blank', rel: 'noopener' }, text) : text);
  const license = link(String(c.license), c.license_url), from = link(String(c.from || 'Wikimedia Commons'), c.url);
  return h('p', { class: 'pcredit' }, c.by ? Tn('entries.photoBy', { by: String(c.by), license, from }) : Tn('entries.photoNoAuthor', { license, from }),
    c.edited && T('entries.photoEdited'));
}
// メモの中のリンク（受け取ったページなど）を押せるようにする。字はそのまま。リンクの後ろの句読点は入れない
const linkText = (text) => text.split(/(https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]*[A-Za-z0-9\-_~/#=&%+])/).map((s, i) => (i % 2 ? h('a', { href: s, target: '_blank', rel: 'noopener' }, s) : s));
function talk(e, fresh = new Set()) {
  const list = data.comments.filter((c) => c.entry_id === e.id).sort(byCreated);
  const anyNew = list.some((c) => fresh.has(`c:${c.id}`));
  if (anyNew) openTalks.add(e.id);
  const input = h('input', { type: 'text', placeholder: T('entries.writeAComment'), 'aria-label': T('entries.comment') });
  return h('details', { class: 'talk', open: openTalks.has(e.id), ontoggle: (ev) => { ev.target.open ? openTalks.add(e.id) : openTalks.delete(e.id); } },
    h('summary', {}, T('entries.commentsCount', { n: list.length })),
    list.map((c) => h('div', { class: 'c' }, h('span', {}, fresh.has(`c:${c.id}`) && h('i', { class: 'newinline' }, T('ui.newMark')), T('entries.commentLine', { name: nameOf(c.author), body: c.body })),
      c.author === me() && h('button', { class: 'link', onclick: async () => { if (await ask(T('entries.deleteThisComment'), { text: T('entries.thisCantBeUndone'), ok: btnLabel(T('entries.deleteConfirm'), T('entries.deleteConfirmSub')), danger: true })) act(() => store.removeComment(c.id)); } }, T('entries.deleteComment')))),
    h('form', { onsubmit: (ev) => { ev.preventDefault(); if (input.value.trim()) act(() => store.addComment(e.id, input.value.trim())).then((ok) => ok && haptic('done')); } },
      input, h('button', { class: 'btn small', type: 'submit' }, T('entries.send'))));
}
async function removeEntry(e) {
  if (!(await ask(T('entries.deleteThis'), { text: T('entries.thisCantBeUndone'), ok: btnLabel(T('entries.deleteConfirm'), T('entries.deleteConfirmSub')), danger: true }))) return;
  act(async () => { await store.removeEntry(e.id); for (const p of allPhotos(e)) await store.removePhoto(p); });
}
// あとから写真を足す（写真のない記録の詳細のボタン）
async function addPhotoTo(e) {
  if (!(await roomFor(1))) return;   // 写真の上限（設計書 D1）
  const blob = await pickPhoto(); if (!blob) return;
  act(async () => store.saveEntry({ id: e.id, photo: await store.uploadPhoto(blob, { secret: !!SECTIONS[e.section].own }) }));
}
const TALK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11h-8l-4.5 4v-4H4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>';
// 一覧のカード：写真・名前・ひとことだけ。押すと詳細がひらく（直す・消す・コメントはその中。設計書 §3.11）。
// 押す所はカード全体に重ねたボタン1つ（曲の再生はその上に置いて、別に押せる）
function entryCard(e) {
  const n = talkable(e) ? data.comments.filter((c) => c.entry_id === e.id).length : 0;
  return newMark(h('article', { class: 'card tap' },
    h('button', { type: 'button', class: 'card-open', 'aria-label': e.title || T('entries.details'), onclick: () => openDetail(e.id) }),
    e.photo && photoImg(e.photo),
    e.title && h('h2', {}, e.title), h('div', { class: 'meta' }, entryMeta(e)),
    e.body && h('p', {}, e.body),
    isSong(e) ? songPlayer(e, { choose: canEdit(e) && (() => entryEdit(e)) }) : null,
    n > 0 && svgIcon(h('div', { class: 'card-talk', role: 'img', 'aria-label': T('entries.commentsSay', { n }) }), `${TALK_ICON}${n}`)), entryNew(e));
}
// extra：はじめから入れておく値（年表の「足す枠」は、その頃の日付を入れてひらく。受け取ったものは、写真も photoBlob・moreBlobs で）。
// saved：保存できたとき
function addEntry(key, extra = {}, saved = null) {
  const S = SECTIONS[key];
  openForm({ title: T('entries.addTitle'), en: T(S.name), scope: S.own && 'me', lead: S.lead(), fields: S.fields(), initial: { ...(key === 'like' && likeFilter ? { category: likeFilter } : key === 'gift' ? { category: 'given' } : {}), ...extra },
    onSubmit: async (v) => { await store.saveEntry(newEntryRow(key, v)); await saved?.(); } });
}

// 写真をウィジェットに出すか（アプリの中だけ。この端末だけの設定。widget.js）。詳細と HOME の写真の画面から
const WIDGET_WAYS = [['auto', 'widget.auto', 'widget.autoLead'], ['pin', 'widget.pin', 'widget.pinLead'], ['hide', 'widget.hide', 'widget.hideLead']];
function widgetLink(e) {
  if (!widgetable(e)) return null;
  return h('button', { type: 'button', class: 'link widget-link', onclick: () => {
    const lead = h('p', { class: 'muted', role: 'status' });
    const chips = WIDGET_WAYS.map(([v, name]) => h('button', { type: 'button', class: 'chip', 'data-widget': v, onclick: () => { setWidgetChoice(e, v); paint(); } }, T(name)));
    const paint = () => WIDGET_WAYS.forEach(([v, , text], i) => {
      const on = widgetChoice(e) === v;
      chips[i].classList.toggle('on', on); chips[i].setAttribute('aria-pressed', String(on));
      if (on) lead.textContent = T(text);
    });
    paint();
    openSheet('widget', () => ({ title: T('widget.title'), tag: scopeTag('device'), body: [h('div', { class: 'chips' }, chips), lead] }));
  } }, T('widget.open'));
}

/* ---------- ひとつの思い出の詳細（モーダル） ---------- */

function entryEdit(e) {
  const S = SECTIONS[e.section];
  openForm({ title: T('entries.editTitle'), en: T(S.name), scope: S.own && 'me', fields: S.fields(), initial: editInitial(e),
    onSubmit: (v) => store.saveEntry({ id: e.id, title: v.title, body: v.body, date: v.date, category: v.category, ...placeOf(v), photo: v.photo, ...moreOf(v, e), ...creditOf(v, e), ...songOf(v, e) }) });
}
function entryWent(e) {
  openForm({ title: T('entries.beenThereTitle'), en: T('name.places'), lead: T('entries.whenDidWeGoTo', { title: e.title }), initial: { ...e, date: today() },
    fields: [F.date(T('entries.dateVisited')), F.body, ...(hasPlace(e) ? [] : [F.geo]), F.photo, F.morePhotos],
    onSubmit: (v) => store.saveEntry({ id: e.id, section: 'place', date: v.date, body: v.body, photo: v.photo, ...moreOf(v, e), ...creditOf(v, e), ...placeOf(v) }) });
}
// 写真が何枚かあるとき：横にめくって見る。下の数字と点で、いま何枚目か分かる（点をタップするとその写真へ）
function photoGallery(paths) {
  const track = h('div', { class: 'dgallery', tabindex: '0', 'aria-label': T('entries.photos', { n: paths.length }) }, paths.map((p) => photoImg(p, 'dphoto')));
  const num = h('span', { class: 'dg-num' });
  const dots = paths.map((_, i) => h('button', { type: 'button', class: 'dg-dot', 'aria-label': T('entries.photo', { num: i + 1 }),
    onclick: () => track.scrollTo({ left: track.children[i].offsetLeft - track.offsetLeft, behavior: 'smooth' }) }));
  let cur = -1;
  const mark = () => {
    const i = Math.min(paths.length - 1, Math.max(0, Math.round(track.scrollLeft / (track.clientWidth || 1))));
    if (i === cur) return;
    cur = i;
    num.textContent = `${i + 1} / ${paths.length}`;
    dots.forEach((d, k) => { d.classList.toggle('on', k === i); d.setAttribute('aria-current', String(k === i)); });
  };
  track.addEventListener('scroll', mark, { passive: true });
  mark();
  return h('div', { class: 'dgallery-wrap' }, track, h('div', { class: 'dg-foot' }, h('div', { class: 'dg-dots' }, dots), num));
}
function openDetail(id) {
  const dlg = h('dialog', { class: 'modal detail', 'aria-label': T('entries.details') });
  // 開いた時点の NEW を覚えておいて、ひとことに印をつける。開いたら「見た」ことにする
  const fresh = new Set(entryNew(data.entries.find((x) => x.id === id)).map(([k]) => k));
  openTalks.add(id);   // ひとことは、はじめからひらいておく
  const render = () => {
    const e = data.entries.find((x) => x.id === id);
    if (!e) { closeDialog(dlg, true); return; }
    markSeenNow(entryNew(e));
    const ok = canEdit(e);
    const meta = entryMeta(e);
    dlg.replaceChildren(h('div', { class: 'sheet' },
      h('div', { class: 'mhead' },
        h('div', {}, SECTIONS[e.section] && h('div', { class: `tag ${e.section}` }, T(SECTIONS[e.section].name)), SECTIONS[e.section]?.own && scopeTag('me'), e.title && h('h2', { class: 'dtitle' }, e.title), h('p', { class: 'lead' }, meta)),
        h('button', { type: 'button', class: 'x', 'aria-label': T('ui.close'), onclick: () => closeDialog(dlg) }, '×')),
      h('div', { class: 'mbody' },
        morePhotos(e).length ? photoGallery(allPhotos(e)) : e.photo && photoImg(e.photo, 'dphoto'), creditLine(e),
        widgetLink(e),
        e.body ? h('p', { class: 'dbody' }, linkText(e.body)) : null,
        isSong(e) ? songPlayer(e, { choose: canEdit(e) && (() => entryEdit(e)) }) : null,
        e.section === 'wish' && h('button', { class: 'btn', onclick: () => entryWent(e) }, T('entries.beenTherePlaces')),
        ok && h('div', { class: 'row' },
          !e.photo && SECTIONS[e.section]?.fields().some((f) => f.type === 'photo') && h('button', { class: 'btn ghost small', onclick: () => addPhotoTo(e) }, T('entries.addPhoto')),
          h('button', { class: 'btn ghost small', onclick: () => entryEdit(e) }, T('entries.edit')),
          h('button', { class: 'link', onclick: () => removeEntry(e) }, T('entries.delete'))),
        talkable(e) && talk(e, fresh))));
  };
  dlg.refresh = render;
  render();
  showDialog(dlg);
}

export { SECTIONS, fromLabel, catText, canEdit, likeFilter, setLikeFilter, newEntryRow, removeEntry, entryCard, addEntry, openDetail, widgetLink };
