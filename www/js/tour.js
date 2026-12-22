// 初めての人へのツアー：ふだんの画面（HOME → まんなかのタブ〔はじめは PLACES・MOOD〕 → MORE）を、光らせた所を指さしながら見て回る（ユーザーが決めた。2026-12-10）。
//  ・説明だけの所は NEXT。タブの所は、光っているタブをタップすると本当にその画面へ行く（ほかの所は押せない・スクロールしない）。
//  ・どこでも SKIP（Esc でも）。終える・飛ばすと prefs の paratrail-tour に印をつけて、二度と出さない（端末ごと）。
//  ・はじまるのは、ふだんの画面を初めて描いたとき（ペアの場所ができたあと。お試しモードは開いてすぐ）。ロード画面（splash.js）が消えてから。
//  ・設定の TAKE THE TOUR で、もう一度（startTour）。
//  ・最後の文だけ、相手がもういるかで変える（まだなら招待コードの場所、いれば NEW! の印）。
// 画面は #app の外（body の下）に置く。#app は描きなおすたびに入れかわるので、光らせる所は毎フレーム探しなおして追いかける。
import { h, reduceMotion } from './dom.js';
import { T } from './i18n.js';
import { prefs } from './native.js';
import { partner } from './state.js';
import { midTabs } from './tabs.js';
import { hideSplash } from './splash.js';

const KEY = 'paratrail-tour';
// at：その手順の画面、el：光らせる所、go：タップで行く画面（タブの手順）、scroll：光らせる所までスクロールする、tab：読み上げのタブの名前
// tall：長いもの（年表）は、画面の高さのこれだけを光らせる。タブの名前は画面のタブと同じ大文字で文に入れる
const up = (key) => T(key).toUpperCase();
const HOME = [
  { at: '#/', el: '.home .stage', say: () => [T('tour.photos')] },
  { at: '#/', el: '.home-tl', scroll: true, tall: 0.45, say: () => [T('tour.timeline')] },
];
// まんなかのタブ（tabs.js）は、いまタブになっているものだけを回る。はじめは PLACES と MOOD（LIKES・VALUES は、MORE のボードと同じなので回らない）
const MID = {
  map: [
    { el: '.tabbar a[href="#/map"]', go: '#/map', tab: () => T('name.places'), say: () => [T('tour.tapPlaces', { tab: up('name.places') })] },
    { at: '#/map', el: '.places-top', say: () => [T('tour.map', { add: up('map.addTitle') })] },
  ],
  mood: [
    { el: '.tabbar a[href="#/mood"]', go: '#/mood', tab: () => T('name.mood'), say: () => [T('tour.tapMood', { tab: up('name.mood') })] },
    { at: '#/mood', el: '.mood-top', say: () => [T('tour.mood'), T('tour.moodSwap', { settings: up('name.settings') })] },
  ],
};
const LAST = [
  { el: '.tabbar a[href="#/more"]', go: '#/more', tab: () => T('name.more'), say: () => [T('tour.tapMore', { tab: up('name.more') })] },
  { at: '#/more', el: '.view .acc', say: () => [T('tour.more'), partner() ? T('tour.morePair', { new: T('ui.newMark') }) : T('tour.moreSolo', { settings: up('name.settings') })] },
];
// タブの手順の画面（at）は、ひとつ前の手順の画面
function makeSteps() {
  let at = '#/';
  return [...HOME, ...midTabs().flatMap((id) => MID[id] || []), ...LAST].map((s) => { at = s.at || at; return { ...s, at }; });
}
const PAD = 6;          // 光らせる所のまわりのすきま

let tour = null;        // 動いているツアー
let waiting = false;    // ロード画面が消えるのを待っている
const hereNow = () => location.hash || '#/';

// ふだんの画面を描くたびに shell.js が呼ぶ。まだ見ていなければ、ロード画面が消えてからはじめる
export function maybeStartTour() {
  if (tour || waiting || prefs.get(KEY) === 'done') return;
  waiting = true;
  hideSplash().then(() => {
    waiting = false;
    // そのあいだにログアウトした・最初の画面にもどった（タブがない）ときは、次にふだんの画面を描いたときに
    if (!tour && prefs.get(KEY) !== 'done' && document.querySelector('#app .tabbar')) open();
  });
}
// 設定の TAKE THE TOUR から：HOME にもどってから、はじめから
export function startTour() {
  if (tour) return;
  if (hereNow() === '#/') { open(); return; }
  window.addEventListener('hashchange', open, { once: true });   // shell.js が HOME を描いたあとに呼ばれる（先に登録しているので）
  location.hash = '#/';
}

function open() {
  if (tour) return;
  if (hereNow() !== '#/') location.hash = '#/';
  window.scrollTo(0, 0);
  const ring = h('div', { class: 'tour-ring', 'aria-hidden': 'true' });
  // 光らせた所の上の透明なボタン。タブの手順のときだけ押せる（押すと、その画面へ）
  const hole = h('button', { type: 'button', class: 'tour-hole', tabindex: '-1', onclick: () => { const s = tour.steps[tour.i]; if (s.go) location.hash = s.go; } });
  const text = h('div', { class: 'tour-text', 'aria-live': 'polite' });
  const count = h('span', { class: 'tour-n', 'aria-hidden': 'true' });
  const next = h('button', { type: 'button', class: 'btn small', onclick: () => step(tour.i + 1) });
  const skip = h('button', { type: 'button', class: 'link', onclick: () => close() }, T('tour.skip'));
  const bub = h('div', { class: 'tour-bub', role: 'dialog', 'aria-label': T('tour.label') },
    text, h('div', { class: 'tour-row' }, count, h('span', { class: 'tour-btns' }, skip, next)));
  // うしろの画面を押せない・動かせないようにする幕（光らせた所の穴も、ふさぐのは hole）
  const catcher = h('div', { class: 'tour-catch' });
  catcher.addEventListener('wheel', (ev) => ev.preventDefault(), { passive: false });
  catcher.addEventListener('touchmove', (ev) => ev.preventDefault(), { passive: false });
  const root = h('div', { class: 'tour' }, catcher, ring, hole, bub);
  const onHash = () => { const s = tour.steps[tour.i]; if (s.go && hereNow() === s.go) step(tour.i + 1); };
  const onKey = (ev) => { if (ev.key === 'Escape' && !document.querySelector('dialog[open]')) close(); };
  window.addEventListener('hashchange', onHash);
  document.addEventListener('keydown', onKey);
  document.body.append(root);
  document.getElementById('app').inert = true;   // うしろの画面には、キーボード・読み上げでも行けない（タブは hole が代わりに押す）
  tour = { i: -1, steps: makeSteps(), root, ring, hole, bub, text, count, next, raf: 0, last: '', onHash, onKey };
  step(0);
  // ふだんの画面でなくなった（ログインが切れた・最初の画面にもどった）ら、見た印をつけずに閉じる（次にふだんの画面を描いたときに、また出る）
  const loop = () => { if (!tour) return; if (!document.querySelector('#app .tabbar')) { close(false); return; } place(); tour.raf = requestAnimationFrame(loop); };
  tour.raf = requestAnimationFrame(loop);
}

function step(i) {
  if (i >= tour.steps.length) { close(); location.hash = '#/'; return; }   // DONE：HOME にもどる
  tour.i = i;
  const s = tour.steps[i], last = i === tour.steps.length - 1;
  tour.text.replaceChildren(...s.say().map((t) => h('p', {}, t)));
  tour.count.textContent = `${i + 1} / ${tour.steps.length}`;
  tour.next.hidden = !!s.go;
  tour.next.textContent = last ? T('tour.done') : T('tour.next');
  tour.hole.classList.toggle('go', !!s.go);
  tour.ring.classList.toggle('go', !!s.go);
  tour.hole.tabIndex = s.go ? 0 : -1;
  if (s.go) tour.hole.setAttribute('aria-label', T('tour.openTab', { tab: s.tab() })); else tour.hole.removeAttribute('aria-label');
  if (s.scroll) {
    const el = document.querySelector(s.el);
    if (el) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 72), behavior: reduceMotion() ? 'auto' : 'smooth' });
  }
  tour.last = '';
  place();
  (s.go ? tour.hole : tour.next).focus({ preventScroll: true });
}

// 光らせる所・穴・吹き出しを、今の場所に置く（変わったときだけ書きかえる）
function place() {
  const s = tour.steps[tour.i], vh = window.innerHeight, vw = window.innerWidth;
  const el = hereNow() === s.at ? document.querySelector(s.el) : null;
  let r = el?.getBoundingClientRect();
  if (r) {
    // タブ（下に浮いている）の手順でなければ、タブの上で切る
    const floor = s.go ? vh - 8 : (document.querySelector('.tabbar')?.getBoundingClientRect().top ?? vh) - PAD - 6;
    const top = Math.max(r.top, 8), bottom = Math.min(r.bottom, floor, s.tall ? top + vh * s.tall : Infinity);
    r = bottom - top > 4 ? { left: Math.max(r.left, 4), right: Math.min(r.right, vw - 4), top, bottom } : null;
  }
  const bh = tour.bub.offsetHeight;
  let box, bubTop;
  if (r) {
    box = [r.left - PAD, r.top - PAD, r.right - r.left + PAD * 2, r.bottom - r.top + PAD * 2].map(Math.round);
    const below = box[1] + box[3] + 12, above = box[1] - 12 - bh;
    bubTop = below + bh <= vh - 12 ? below : above >= 12 ? above : Math.max(12, vh - bh - 12);
  } else {
    box = [Math.round(vw / 2), Math.round(vh / 2), 0, 0];   // 光らせる所がない：ぜんぶ暗くして、まんなかに吹き出し
    bubTop = Math.max(12, (vh - bh) / 2);
  }
  const sig = `${box}|${Math.round(bubTop)}`;
  if (sig === tour.last) return;
  tour.last = sig;
  const [x, y, w, hh] = box;
  for (const n of [tour.ring, tour.hole]) Object.assign(n.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${hh}px` });
  tour.hole.hidden = !r || !s.go;
  tour.bub.style.top = `${Math.round(bubTop)}px`;
}

function close(seen = true) {
  if (!tour) return;
  if (seen) prefs.set(KEY, 'done');
  cancelAnimationFrame(tour.raf);
  window.removeEventListener('hashchange', tour.onHash);
  document.removeEventListener('keydown', tour.onKey);
  tour.root.remove();
  document.getElementById('app').inert = false;
  tour = null;
}
