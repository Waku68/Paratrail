// PLACES：過ごした場所と行きたいところの地図と一覧。
import { h } from '../dom.js';
import { T } from '../i18n.js';
import { dots } from '../dates.js';
import { store, data } from '../state.js';
import { newMark, entryNew } from '../seen.js';
import { photoImg, allPhotos } from '../photos.js';
import { mapkit, makeMap, makePin, regionOf, pointIn } from '../mapkit.js';
import { startAt, hasPlace, posOf, isGone, locate } from '../places.js';
import { inlineForm } from '../forms.js';
import { SECTIONS, fromLabel, newEntryRow, openDetail } from '../entries.js';
import { draw, backFrom, pageNav, pageHead } from '../shell.js';

let mapFilter = 'all';
let mapView = null;   // 前に見ていたところ（中心と、カメラの高さ）
let addKind = 'place';
// 地図の下の一覧は、最近足したものから LIST_SHORT 件だけ出す。MORE で全部ひらく（ひらいたままにしておく）
const LIST_SHORT = 5;
let listOpen = false;
function pinFor(mk, e, onTap) {
  const el = h('div', { class: `pin ${e.section}${e.photo ? ' ph' : ''}` });
  if (e.photo) {
    const img = h('img', { alt: '' });
    el.append(img);
    store.photoUrl(e.photo).then((u) => { img.src = u; }).catch(() => {});
  }
  const box = h('div', { class: `pin-box${e.photo ? ' ph' : ''}` }, el, h('span', { class: 'pin-label' }, e.title));
  return makePin(mk, posOf(e), box, { ...(e.photo ? { w: 50, h: 58 } : { w: 24, h: 24, middle: true }), label: e.title, onTap });
}
// 地図の上のぼかしが終わる所（見出しの下から何 px か）。ピンと吹き出しは、その下に入れる
const FADE_BELOW = 26;
// ピンをタップしたときの吹き出し。地図は動かさず、ピンの上に出す（上に入りきらないときは下に出す。ピンは隠さない）
function mapBubble(mk, map, mapEl, topInset) {
  const pop = h('div', { class: 'mpop-bubble', hidden: true, role: 'dialog' });
  mapEl.append(pop);
  let cur = null, last = '', following = false;
  const place = () => {
    const w = mapEl.clientWidth, hgt = mapEl.clientHeight;
    const p = pointIn(mk, map, mapEl, posOf(cur));
    const bw = pop.offsetWidth, bh = pop.offsetHeight;
    const key = [p.x, p.y, w, hgt, bw, bh].map(Math.round).join();
    if (key === last) return;
    last = key;
    const left = Math.min(Math.max(p.x - bw / 2, 10), w - bw - 10);
    const head = p.y - (cur.photo ? 64 : 18);   // ピンの頭の少し上
    const foot = p.y + (cur.photo ? 6 : 14);    // ピンの少し下
    const room = head - 11 - 8 - topInset(), roomBelow = hgt - foot - 11 - 8;
    const below = bh > room && roomBelow > room;
    pop.classList.toggle('below', below);
    pop.style.left = `${left}px`;
    pop.style.top = `${below ? foot : head}px`;
    pop.style.setProperty('--tail', `${Math.min(Math.max(p.x - left, 16), bw - 16)}px`);
  };
  // 開いているあいだは、地図を動かしている途中もピンについていく（MapKit は、動いている途中を知らせない）
  const follow = () => { following = !!cur && mapEl.isConnected; if (following) { place(); requestAnimationFrame(follow); } };
  const hide = () => { cur = null; pop.hidden = true; };
  const show = (e) => {
    if (cur?.id === e.id) { hide(); return; }
    cur = e; last = '';
    const wish = e.section === 'wish';
    const meta = [wish ? T('map.wantToGo') : T('map.beenThere'), e.date && dots(e.date), fromLabel(e)].filter(Boolean).join(' ・ ');
    pop.className = `mpop-bubble ${e.section}`;
    pop.replaceChildren(
      h('button', { type: 'button', class: 'mpop-x', 'aria-label': T('ui.close'), onclick: hide }, '×'),
      h('div', { class: 'mpop-in' },
        e.photo && photoImg(e.photo, 'mpop-ph'),
        h('div', { class: 'mpop-txt' },
          h('small', {}, meta),
          h('b', {}, e.title),
          e.body ? h('p', {}, e.body)
            : h('p', { class: 'none' }, wish ? T('map.noReasonWrittenYet') : T('map.noNoteYet')))),
      h('button', { type: 'button', class: 'mpop-more', onclick: () => openDetail(e.id) }, T('map.details')));
    pop.hidden = false;
    if (following) place(); else follow();
    pop.classList.remove('pop-in'); void pop.offsetWidth; pop.classList.add('pop-in');
  };
  map.addEventListener('single-tap', hide);   // ピンの上のタップでは来ない
  return { show, hide };
}
function mapPage() {
  const all = data.entries.filter((e) => e.section === 'place' || e.section === 'wish')
    .sort((a, b) => ((b.date || b.created_at) < (a.date || a.created_at) ? -1 : 1));
  const shownList = all.filter((e) => mapFilter === 'all' || e.section === mapFilter);
  const count = (k) => all.filter((e) => e.section === k).length;
  // しぼりこみは、地図のピンと下の一覧の両方にきくので、そのあいだに置く
  const chips = h('div', { class: 'chips' }, [['all', T('map.chipAll', { n: all.length })], ['place', T('map.chipPlaces', { n: count('place') })], ['wish', T('map.chipWishes', { n: count('wish') })]].map(([k, label]) =>
    h('button', { class: `chip ${k}${mapFilter === k ? ' on' : ''}`, onclick: () => { mapFilter = k; draw(); } }, label)));

  const mapEl = h('div', { class: 'map big-map' });
  // 見出しの裏にも地図を出すが、そこは見るだけ（触るとページのスクロール）。
  // shield がその帯を覆って、地図に指が届かないようにしている
  const shield = h('div', { class: 'places-shield', 'aria-hidden': 'true' });
  const topInset = () => shield.offsetHeight + FADE_BELOW;
  // 地図の下端は凡例の行の裏まで伸ばし、その文字の高さでぼかす（凡例の上は触ってもページのスクロール）
  const legend = h('p', { class: 'legend' },
    h('span', { class: 'lgi' }, h('span', { class: 'lg place' }), T('map.beenThere')),
    h('span', { class: 'lgi' }, h('span', { class: 'lg wish' }), T('map.wantToGo')),
    h('span', { class: 'lgi' }, T('map.tapAPinToPeek')));
  const botInset = () => legend.offsetHeight;
  const head = pageHead(T('name.places'));
  // 地図のぼかしは、見出しの文字の高さの半分あたりから始める（終わりは見出しの少し下）
  const fadeStart = () => {
    const t = head.querySelector('h1');
    if (!t || !mapEl.isConnected) return 0;
    const a = t.getBoundingClientRect(), b = mapEl.getBoundingClientRect();
    return Math.max(0, Math.round(a.top + a.height / 2 - b.top));
  };
  const syncInset = () => {
    mapEl.style.setProperty('--inset', `${topInset()}px`); mapEl.style.setProperty('--leg', `${botInset()}px`);
    mapEl.style.setProperty('--fstart', `${fadeStart()}px`);
  };
  const failed = () => { syncInset(); mapEl.replaceChildren(h('p', { class: 'map-err' }, T('map.couldntLoadTheMap'))); };
  const openMap = async () => {
    // さがしてえらんだ場所の位置は、まとめて引く。引けるのを待たずに、地図とほかのピンを先に出す
    const rest = shownList.filter((e) => hasPlace(e) && !posOf(e) && !isGone(e));
    const more = rest.length ? locate(rest).catch((e) => console.warn('maps:', e?.message || e)) : null;
    const mk = await mapkit();
    if (!mapEl.isConnected) return;
    syncInset();
    const from = startAt();
    const pad = () => new mk.Padding(topInset(), 0, botInset(), 0);   // ロゴとボタンは、見出しと凡例にかからないところに入る
    const map = makeMap(mk, mapEl, { padding: pad(), ...(mapView ? { center: mapView.c, cameraDistance: mapView.d } : { region: regionOf(mk, from.at, from.span) }) }, failed);
    const bubble = mapBubble(mk, map, mapEl, topInset);
    const pins = [];
    const add = (list) => { const p = list.filter(posOf).map((e) => pinFor(mk, e, () => bubble.show(e))); pins.push(...p); map.addAnnotations(p); };
    // はじめは、ピンが全部入るところ。前に見ていたところがあるとき・自分で動かしたあとは、勝手に動かさない
    let mine = !!mapView;
    const frame = () => {
      if (mine || !pins.length) return;
      const min = pins.length === 1 ? 0.06 : 0.03;
      map.showItems(pins, { animate: false, padding: new mk.Padding(24, 40, 24, 40), minimumSpan: new mk.CoordinateSpan(min, min) });
    };
    for (const n of ['scroll-start', 'zoom-start']) map.addEventListener(n, () => { mine = true; });
    // 日本全体が見えるくらい引いたときは、名前が重なるので出さない
    const labels = () => mapEl.classList.toggle('labels-off', map.region.span.longitudeDelta > 4.3);
    map.addEventListener('region-change-end', () => { labels(); if (mine) mapView = { c: map.center, d: map.cameraDistance }; });
    add(shownList.filter(posOf)); frame(); labels();
    // 見出しのフォントが後から読みこまれるなどして大きさが変わったら、余白を合わせなおす
    let last = `${topInset()} ${botInset()}`;
    const fitSize = () => {
      if (!mapEl.isConnected) { watch.disconnect(); return; }
      syncInset();
      const key = `${topInset()} ${botInset()}`;
      if (key !== last) { last = key; map.padding = pad(); frame(); }
    };
    const watch = new ResizeObserver(fitSize);
    watch.observe(mapEl);
    if (!more) return;
    await more;
    if (!mapEl.isConnected) return;
    add(rest); frame(); labels();
    if (rest.some(isGone)) paintList();
  };
  openMap().catch(failed);

  // 写真が何枚かあるときは、3枚まで少しずつ傾けて重ねる（いちばん上が表紙）
  const thumbOf = (e) => {
    const ps = allPhotos(e).slice(0, 3);
    if (ps.length < 2) return e.photo ? photoImg(e.photo, 'lthumb') : h('span', { class: `lthumb dot ${e.section}` });
    return h('span', { class: `lthumb lstack n${ps.length}`, 'aria-label': T('map.photos', { allPhotos: allPhotos(e).length }) },
      ps.map((p, i) => photoImg(p, `ls ls${i}`)).reverse());
  };
  const row = (e) => newMark(h('button', { class: 'lrow', type: 'button', onclick: () => openDetail(e.id) },
    thumbOf(e),
    h('span', { class: 'ltext' }, h('b', {}, e.title),
      h('small', {}, [e.section === 'place' ? T('map.placesLabel') : T('map.wishesLabel'), e.date && dots(e.date), (!hasPlace(e) || isGone(e)) && T('map.noPin')].filter(Boolean).join(' ・ '))),
    h('span', { 'aria-hidden': 'true' }, '›')), entryNew(e));

  // 一覧は足した順（新しいものが上）。地図のピンは shownList のまま全部
  const listed = [...shownList].sort((a, b) => (b.created_at < a.created_at ? -1 : 1));
  const list = h('div', { class: 'list' });
  const paintList = () => {
    const open = listOpen || listed.length <= LIST_SHORT;
    const hidden = listed.slice(LIST_SHORT);
    const more = !open && h('button', { type: 'button', class: 'btn ghost small list-more', 'aria-expanded': 'false', onclick: () => { listOpen = true; paintList(); } },
      T('map.moreCount', { n: hidden.length }));
    // 隠れている中に NEW! があれば、ボタンにも出す（ひらくまで「見た」ことにはしない）
    if (more && hidden.some((e) => entryNew(e).length)) { more.classList.add('is-new'); more.append(h('span', { class: 'newtag', 'aria-label': T('ui.newLabel') }, T('ui.newMark'))); }
    const less = open && listed.length > LIST_SHORT && h('button', { type: 'button', class: 'btn ghost small list-more', 'aria-expanded': 'true', onclick: () => { listOpen = false; paintList(); list.lastElementChild?.scrollIntoView({ block: 'nearest' }); } }, T('map.less'));
    // 閉じているときは、MORE の上に縦の点（⋮）を出して、まだ下に続くのが分かるようにする
    const dots = more && h('span', { class: 'list-dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
    list.replaceChildren(...(open ? listed : listed.slice(0, LIST_SHORT)).map(row), dots || '', more || less || '');
  };
  paintList();

  const addBox = h('div', { class: 'addbox mcard' });
  const renderAdd = () => {
    const S = SECTIONS[addKind];
    const form = inlineForm({ fields: S.fields(),
      onSubmit: (v) => store.saveEntry(newEntryRow(addKind, v)) });
    addBox.replaceChildren(
      h('div', { class: 'seg', role: 'group', 'aria-label': T('map.whatToAdd') }, [['place', 'map.placesLabel'], ['wish', 'map.wishesLabel']].map(([k, label]) =>
        h('button', { type: 'button', class: `${k}${addKind === k ? ' on' : ''}`, 'aria-pressed': String(addKind === k), onclick: () => { addKind = k; renderAdd(); } }, T(label)))),
      h('p', { class: 'muted' }, S.lead()), form);
  };
  renderAdd();

  return h('div', {}, pageNav(backFrom('map')),
    h('div', { class: 'places-top' }, head, mapEl, shield, h('div', { class: 'places-spacer' }), legend, chips),
    shownList.length ? list : h('p', { class: 'empty' }, T('map.nothingHereYetAddThe')),
    h('section', { class: 'madd', id: 'place-add' },
      h('h2', { class: 'en madd-title' }, T('map.addTitle')), h('p', { class: 'jp' }, T('map.addAPlace')), addBox));
}

export { mapPage };
