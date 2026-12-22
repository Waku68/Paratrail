// MORE：Likes・Gifts・Values・Dislikes・Days をコルクボードで見せる一覧と、それぞれの「VIEW ALL」のページ。
// タブ（tabs.js）にしたものはここの一覧から出て、LIKES・VALUES はボードの画面（boardPage）になる。タブにない PLACES・MOOD はここに入る。
import { h, reduceMotion } from '../dom.js';
import { T } from '../i18n.js';
import { md, dots } from '../dates.js';
import { data, nameOf } from '../state.js';
import { entryNew, newMark, sectionNew } from '../seen.js';
import { CHOICES, isTab } from '../tabs.js';
import { photoImg } from '../photos.js';
import { catLabel, likeCats, isSong } from '../cats.js';
import { songBadge } from '../songs.js';
import { SECTIONS, fromLabel, catText, likeFilter, setLikeFilter, entryCard, addEntry, openDetail } from '../entries.js';
import { draw, backFrom, pageNav, pageHead } from '../shell.js';
import { scopeTag } from '../scope.js';
import { writeValue } from './values.js';
import { annivLines, addAnniv } from './anniv.js';
import { movable, noGlide, hasLayout, resetLayout, boardLook, boardSize, setBoardSize, boardCols, W_MAX, ROWS_MAX } from '../cork.js';

function sectionPage(key) {
  const S = SECTIONS[key];
  if (!S) return morePage();
  let items = data.entries.filter((e) => e.section === key);
  items.sort((a, b) => ((b.date || b.created_at) < (a.date || a.created_at) ? -1 : 1));
  const add = () => addEntry(key);
  let chips = null;
  if (key === 'like') {
    const cats = likeCats();
    if (likeFilter && !cats.includes(likeFilter)) setLikeFilter('');
    chips = h('div', { class: 'chips' }, ['', ...cats].map((c) =>
      h('button', { class: `chip${likeFilter === c ? ' on' : ''}`, onclick: () => { setLikeFilter(c); draw(); } }, c ? catLabel(c) : T('more.all'))));
    if (likeFilter) items = items.filter((e) => e.category === likeFilter);
  }
  return h('div', {}, pageNav(backFrom(key)),
    pageHead(T(S.name), S.own && scopeTag('me'), h('button', { class: 'btn', onclick: add }, T('more.add'))),
    S.own && h('p', { class: 'muted' }, S.lead()),
    chips,
    items.length ? h('div', { class: 'cards' }, items.map((e) => entryCard(e, key)))
      : h('p', { class: 'empty' }, T('more.nothingHereYetTapAdd')));
}

/* ---------- その他（その場で開く） ---------- */
const MORE = [
  { key: 'like', name: 'name.likes', sub: 'more.sub.like' },
  { key: 'gift', name: 'name.gifts', sub: 'more.sub.gift' },
  { key: 'values', name: 'name.values', sub: 'more.sub.values' },
  { key: 'dislike', name: 'name.dislikes', sub: 'more.sub.dislike' },
  { key: 'anniv', name: 'name.anniv', sub: 'more.sub.anniv' },
  { key: 'secret', name: 'name.secret', sub: 'more.sub.secret', scope: 'me' },
  // タブにないときだけ出る（その画面へ行くだけの行）
  { key: 'map', name: 'name.places', sub: 'more.sub.map', link: '#/map' },
  { key: 'mood', name: 'name.mood', sub: 'more.sub.mood', link: '#/mood', scope: 'me' },
  { key: 'settings', name: 'name.settings', sub: 'more.sub.settings', link: '#/more/settings' },
];

const moreOpen = new Set();

/* MORE はぜんぶコルクボード（開くと全部を貼る）：ポラロイド（写真あり）とメモ（写真なし）を画鋲で留める。
   大きさ・傾き・ずれ・浮き具合は項目ごとに id から決めるので、開くたびに変わらない */
function seeded(str) {
  let x = 2166136261;
  for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); }
  return () => { x = Math.imul(x ^ (x >>> 15), 2246822507); x = Math.imul(x ^ (x >>> 13), 3266489909); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
}
// ボードの大きさ（列の数・段）を、クラスと CSS の値として当てる。大きさを変えるときも、作り直さずにこれだけ入れかえる
// （作り直すと、横スクロールの位置がもどり、写真も読みなおしてちらつく）
function sizeBoard(board, key, n) {
  const { rows } = boardSize(key), cols = boardCols(key, n);
  board.classList.toggle('rows-fixed', rows > 0);
  board.classList.toggle('rows-auto', !rows);
  board.style.setProperty('--bw', String(cols / 3));
  board.style.setProperty('--rows', String(rows || 1));
  board.style.setProperty('--cols', String(cols));
}
// cards: { seed, title, sub, onclick, photo?, big?, cls? }。長押しで動かせる（cork.js）。{ el, mv, pols } を返す（pols は cards と同じ順のカード）
function corkBoard(key, cards, onChange) {
  const between = (r, a, b) => a + (b - a) * r();
  const look = boardLook();
  const grid = h('div', { class: 'cork-grid' });
  const moving = cards.map((c) => {
    const r = seeded(String(c.seed));
    const s = between(r, .88, 1.06);
    const style = `--s:${s.toFixed(3)};--r:${between(r, -4, 4).toFixed(2)}deg;--x:${between(r, -3, 4).toFixed(1)}px;--y:${between(r, -3, 10).toFixed(1)}px;--z:${between(r, 1, 3).toFixed(2)}`;
    // コルクには画鋲、ホワイトボードには磁石（色は同じく紺かピンク）
    const tone = r() < .5 ? 'pink' : 'navy';   // 色は色のテーマに合わせて回す（CSS の --turn / --ink-turn）
    const pin = h('img', { class: `tack ${tone}${look === 'white' ? ' magnet' : ''}`, src: `assets/${look === 'white' ? 'magnet' : 'pin'}-${tone}.webp`, alt: '' });
    const el = newMark(h('button', { class: ['pol', !c.photo && 'memo', c.cls].filter(Boolean).join(' '), type: 'button', style, onclick: c.onclick },
      pin, c.photo ? h('span', { class: 'pim' }, photoImg(c.photo, ''), c.badge || null) : null, c.big || null, h('b', {}, c.title), h('small', {}, c.sub),
      !c.photo && c.badge ? c.badge : null), c.fresh);
    grid.append(el);
    return { el, seed: String(c.seed), s: Number(s.toFixed(3)) };
  });
  const mv = movable(key, grid, moving, onChange);
  // 外側（.cork-board）が横にスクロールして、中の枠（.cork-frame）ごと動く。大きさはボードごとの SIZE
  const el = h('div', { class: `cork-board look-${look}` }, h('div', { class: 'cork-frame' }, h('div', { class: 'cork' }, grid)));
  sizeBoard(el, key, cards.length);
  noGlide(el);
  return { el, mv, pols: moving.map((m) => m.el) };
}

/* ---------- SIZE：ボードごとの大きさ（横幅と高さのスライダー） ---------- */
const sizeOpen = new Set();   // SIZE を開いているボード（相手の更新などで描きなおしても、開いたまま）
// 画面の中で anchor の位置を動かさないまま fn を行う（ボードが高く・低くなっても、指の下のスライダーやボタンが逃げない）
function keepPlace(anchor, fn) {
  const root = document.documentElement, y0 = anchor.getBoundingClientRect().top;
  root.style.overflowAnchor = 'none';   // ブラウザの自動の位置あわせと二重にならないように
  fn();
  const dy = anchor.getBoundingClientRect().top - y0;
  if (dy) window.scrollBy(0, dy);
  root.style.overflowAnchor = '';
}
function sizeControls(key, b, n, tidy) {
  const wLabel = (v) => T('more.widthTheScreen', { v });
  const hLabel = (v) => (v ? T('more.heightRows', { n: v }) : T('more.heightAutoGrowsDownward'));
  const AUTO = ROWS_MAX + 1;   // 高さのスライダーのいちばん右は「自動」
  const cur = boardSize(key);
  const wl = h('span', {}, wLabel(cur.w)), hl = h('span', {}, hLabel(cur.rows));
  const ws = h('input', { type: 'range', id: `size-w-${key}`, min: '1', max: String(W_MAX), step: '0.25', value: String(cur.w) });
  const hs = h('input', { type: 'range', id: `size-h-${key}`, min: '1', max: String(AUTO), step: '1', value: String(cur.rows || AUTO) });
  const apply = (anchor, size) => keepPlace(anchor, () => {
    setBoardSize(key, size);
    const z = boardSize(key);
    wl.textContent = wLabel(z.w); hl.textContent = hLabel(z.rows);
    sizeBoard(b.el, key, n);
    b.mv.rekey();
    tidy.hidden = !hasLayout(key);
  });
  ws.addEventListener('input', () => apply(ws, { w: +ws.value }));
  hs.addEventListener('input', () => apply(hs, { rows: +hs.value >= AUTO ? 0 : +hs.value }));
  const open = sizeOpen.has(key);
  const panel = h('div', { class: 'board-size', hidden: !open },
    h('div', { class: 'bs-title' }, T('more.sizeOfThisBoard'), scopeTag('device')),
    h('label', { class: 'board-slider', for: ws.id }, wl, ws),
    h('label', { class: 'board-slider', for: hs.id }, hl, hs));
  // SIZE / DONE はパネルを出し入れするだけ（ページは作り直さない）
  const toggle = (on) => {
    if (on) sizeOpen.add(key); else sizeOpen.delete(key);
    panel.hidden = !on; size.classList.toggle('on', on); size.setAttribute('aria-expanded', String(on));
  };
  const reset = h('button', { type: 'button', class: 'btn ghost small', onclick: () => { ws.value = '1'; hs.value = String(AUTO); apply(reset, { w: 1, rows: 0 }); } }, T('more.resetSize'));
  panel.append(h('div', { class: 'row bs-row' }, reset, h('button', { type: 'button', class: 'btn small', onclick: () => toggle(false) }, T('more.doneSize'))));
  const size = h('button', { type: 'button', class: `btn ghost small${open ? ' on' : ''}`, 'aria-expanded': String(open), onclick: () => toggle(!sizeOpen.has(key)) }, T('more.size'));
  return { size, panel };
}
const MORE_SECTIONS = { like: ['like'], gift: ['gift'], values: ['value'], dislike: ['dislike'], anniv: ['anniversary'] };
function morePreview(key) {
  const go = (k) => { location.hash = `#/more/${k}`; };
  // TIDY UP：動かした並びをやめて、もとの並びにもどす（動かしてあるときだけ出す）
  const tidy = h('button', { class: 'btn ghost small', type: 'button', hidden: !hasLayout(key), onclick: () => { resetLayout(key); draw(); } }, T('more.tidyUp'));
  const board = (n, cards, add) => {
    if (!cards.length) return { n, cards, pols: [], items: [], add, tidy, size: null, panel: null };
    const b = corkBoard(key, cards, () => { tidy.hidden = !hasLayout(key); });
    return { n, cards, pols: b.pols, items: [b.el], add, tidy, ...sizeControls(key, b, cards.length, tidy) };
  };
  if (key === 'values') {
    const all = data.entries.filter((e) => e.section === 'value');
    const topics = [...new Set(all.map((e) => e.title))];
    return board(topics.length, [...topics].reverse().map((tp) => {
      const both = new Set(all.filter((e) => e.title === tp).map((e) => e.author)).size >= 2;
      return { seed: `value:${tp}`, title: tp, fresh: all.filter((e) => e.title === tp).flatMap(entryNew), sub: both ? T('more.bothAnswered') : T('more.oneAnswerSoFar'), onclick: () => go('values') };
    }), () => writeValue());
  }
  if (key === 'anniv') {
    const lines = annivLines();
    return board(lines.length, lines.map((l) => ({
      seed: `anniv:${l.title}:${l.date}`, cls: 'days', title: l.title, sub: md(l.date), onclick: () => go('anniv'), fresh: entryNew(l.entry),
      left: l.left, big: h('span', { class: 'big' }, l.left === 0 ? T('ui.today') : String(l.left), l.left === 0 ? null : h('i', {}, T('ui.dayUnit', { n: l.left }))),
    })), addAnniv);
  }
  const items = data.entries.filter((e) => e.section === key).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return board(items.length, items.map((e) => ({
    seed: e.id, photo: e.photo, title: e.title, onclick: () => openDetail(e.id), fresh: entryNew(e), badge: isSong(e) ? songBadge(e) : null,
    sub: SECTIONS[key].own ? (e.date ? dots(e.date) : T('more.onlyYou'))
      : [catText(e), e.section === 'gift' ? fromLabel(e) : nameOf(e.author)].filter(Boolean).join('・'),
  })), () => addEntry(key));
}

/* ---------- のぞく写真（ユーザーが決めた、2026-12-22。前は歯車だった） ----------
   閉じている行の右はしに、ボードのはじめの3枚を小さく重ねて見せる。押すと、その3枚がボードの自分の場所へ飛んで広がる。
   何もなければ「+」の点線。開いているあいだは CLOSE の字。SECRET の写真は中を見せない（まだ写っていないポラロイド）：
   開くまで見えないはずの、相手にひみつの写真が、MORE を開いただけで見えてしまうため */
const PEEK = 3;
const peekPos = (i, n) => ({ x: (i + PEEK - n) * 24, r: [-9, 3, 8][i + PEEK - n] });
function peekCard(c, i, n, secret) {
  const { x, r } = peekPos(i, n);
  const style = `left: ${x}px; --r: ${r}deg`;
  if (secret) return h('span', { class: 'pp hush', style }, h('i'));
  if (c.photo) return h('span', { class: 'pp', style }, photoImg(c.photo, ''));
  return h('span', { class: `pp ${c.cls === 'days' ? 'days' : 'memo'}`, style }, c.cls === 'days' ? h('b', {}, c.left || '') : null);
}
function peek(key, cards) {
  const few = cards.slice(0, PEEK);
  return h('span', { class: 'peek', 'aria-hidden': 'true' },
    h('span', { class: 'pps' }, few.length ? few.map((c, i) => peekCard(c, i, few.length, key === 'secret')) : h('span', { class: 'pp none' }, '+')),
    h('span', { class: 'shut' }, T('more.close')));
}
// 開いた行で、のぞいていた写しを、ボードの同じカードの場所まで飛ばす。着くころに本物のカードと入れかわる。
// カードそのものは飛ばさない：ボードは横にスクロールする箱で、外にはみ出した分は見えないため
function spread(li, pps, pols) {
  if (reduceMotion() || !li.animate) return;
  const from = pps.map((el) => ({ el, at: el.getBoundingClientRect() })), base = li.getBoundingClientRect();
  return () => from.forEach(({ el, at }, i) => {
    const pol = pols[i], to = pol?.getBoundingClientRect();
    if (!at.width || !to?.width || to.left > window.innerWidth || to.right < 0) return;   // のぞいていない（狭い画面）・横にスクロールして見えていないカード
    const mid = (b) => b.left + b.width / 2 - base.left - el.offsetWidth / 2;
    const copy = el.cloneNode(true);
    copy.classList.add('fly');
    Object.assign(copy.style, { left: '0', top: '0' });
    li.append(copy);
    const move = `translate(${mid(to)}px, ${to.top - base.top}px) scale(${pol.offsetWidth / el.offsetWidth}) rotate(${pol.style.getPropertyValue('--r')})`;
    // 場所は行きすぎずに着く動き、入れかわりは時間どおり（別々の動きにしないと、着く前に本物が見えはじめる）
    const time = { duration: 420, delay: i * 45, fill: 'both' };
    copy.animate([{ transform: `translate(${mid(at)}px, ${at.top - base.top}px) rotate(${el.style.getPropertyValue('--r')})` }, { transform: move }],
      { ...time, easing: 'cubic-bezier(.2, .85, .3, 1)' });
    copy.animate([{ opacity: 1 }, { opacity: 1, offset: .75 }, { opacity: 0 }], time).onfinish = () => copy.remove();
    pol.animate([{ opacity: 0 }, { opacity: 0, offset: .65 }, { opacity: 1, offset: .9 }, { opacity: 1 }], time).onfinish = (ev) => ev.target.cancel();
  });
}

// ボードと、その下のボタン（MORE の開いた行と、タブのボードの画面で同じ）
const boardBody = (key, p) => [
  p.items.length ? p.items : h('p', { class: 'muted' }, T('more.nothingHereYet')),
  h('div', { class: 'row' },
    h('button', { class: 'btn small', type: 'button', onclick: p.add }, T('more.add')),
    h('a', { class: 'btn ghost small acc-all', href: `#/more/${key}` }, T('more.viewAll', { n: p.n })), p.tidy, p.size),
  p.panel];
// タブにした LIKES・VALUES の画面（#/board/◯◯）：ボードを開いたまま。一覧は VIEW ALL から
function boardPage(key) {
  const m = MORE.find((x) => x.key === key), p = morePreview(key);
  return h('div', {}, pageNav(), pageHead(T(m.name), h('p', { class: 'jp' }, `${T(m.sub)}・${p.n}`)),
    h('div', { class: 'acc-inner board-tab' }, boardBody(key, p)));
}
const newChip = (on, cls = '') => (on ? h('span', { class: `newchip${cls}` }, T('more.newChip')) : null);
function morePage() {
  return h('div', {}, pageNav(), pageHead(T('name.more')),
    h('ul', { class: 'acc' }, MORE.filter((m) => !isTab(m.key)).map((m) => {
      const sub = T(m.sub);
      if (m.link) {
        return h('li', {}, h('a', { class: 'acc-head', href: m.link },
          h('span', { class: 'en' }, T(m.name)), h('span', { class: 'jp' }, sub, newChip(CHOICES.find((c) => c.id === m.key)?.isNew()), m.scope && scopeTag(m.scope)),
          h('span', { class: 'chev', 'aria-hidden': 'true' }, '→')));
      }
      const p = morePreview(m.key);
      const open = moreOpen.has(m.key);
      const li = h('li', { class: open ? 'open' : '' });
      const peeks = peek(m.key, p.cards);
      const head = h('button', { class: 'acc-head', type: 'button', 'aria-expanded': String(open), onclick: () => {
        const now = !li.classList.contains('open');
        const fly = now && spread(li, [...peeks.querySelectorAll('.pp:not(.none)')], p.pols);   // 開く前に、いまの場所をはかる
        li.classList.toggle('open', now); head.setAttribute('aria-expanded', String(now));
        // 開け閉めのあいだだけ、ボードを別の層にする（CSS の .moving）。動きが終わるころに外す
        li.classList.add('moving'); clearTimeout(li.movingTimer);
        li.movingTimer = setTimeout(() => li.classList.remove('moving'), 600);
        if (fly) fly();
        if (now) moreOpen.add(m.key); else moreOpen.delete(m.key);
      } }, h('span', { class: 'en' }, T(m.name)),
      h('span', { class: 'jp' }, `${sub}・${p.n}`, m.scope && scopeTag(m.scope)),
      newChip(MORE_SECTIONS[m.key] && sectionNew(MORE_SECTIONS[m.key]), ' corner'), peeks);   // NEW は、のぞいている写真の角に貼る
      li.append(head, h('div', { class: 'acc-panel' }, h('div', { class: 'acc-inner' }, boardBody(m.key, p))));
      return li;
    })));
}

export { morePage, boardPage, sectionPage };
