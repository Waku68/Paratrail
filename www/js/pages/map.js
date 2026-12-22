// PLACES：過ごした場所と行きたいところの地図と一覧。
import { h } from '../dom.js';
import { T } from '../i18n.js';
import { dots } from '../dates.js';
import { store, data } from '../state.js';
import { newMark, entryNew } from '../seen.js';
import { photoImg, allPhotos } from '../photos.js';
import { leaflet, TILE, ATTR, MAP_FEEL, limitMap, wrapPins } from '../places.js';
import { inlineForm } from '../forms.js';
import { SECTIONS, fromLabel, newEntryRow, openDetail } from '../entries.js';
import { draw, backFrom, pageNav, pageHead } from '../shell.js';

let mapFilter = 'all';
let mapView = null;
let addKind = 'place';
// 地図の下の一覧は、最近足したものから LIST_SHORT 件だけ出す。MORE で全部ひらく（ひらいたままにしておく）
const LIST_SHORT = 5;
let listOpen = false;
function pinIcon(L, e) {
  const el = h('div', { class: `pin ${e.section}${e.photo ? ' ph' : ''}` });
  if (e.photo) {
    const img = h('img', { alt: '' });
    el.append(img);
    store.photoUrl(e.photo).then((u) => { img.src = u; }).catch(() => {});
  }
  const box = h('div', { class: `pin-box${e.photo ? ' ph' : ''}` }, el, h('span', { class: 'pin-label' }, e.title));
  return e.photo
    ? L.divIcon({ html: box, className: 'pin-wrap', iconSize: [50, 58], iconAnchor: [25, 58] })
    : L.divIcon({ html: box, className: 'pin-wrap', iconSize: [24, 24], iconAnchor: [12, 12] });
}
// 地図の上のぼかしが終わる所（見出しの下から何 px か）。ピンと吹き出しは、その下に入れる
const FADE_BELOW = 26;
// ピンをタップしたときの吹き出し。地図は動かさず、ピンの上に出す（上に入りきらないときは下に出す。ピンは隠さない）
function mapBubble(L, map, mapEl, topInset) {
  const pop = h('div', { class: 'mpop-bubble', hidden: true, role: 'dialog' });
  mapEl.append(pop);
  L.DomEvent.disableClickPropagation(pop);
  L.DomEvent.disableScrollPropagation(pop);
  let cur = null, curLng = null;   // curLng はタップしたピンの経度（左右につなげた地図で、どの世界のピンか）
  const place = () => {
    if (!cur) return;
    const { x: w, y: hgt } = map.getSize();
    const p = map.latLngToContainerPoint([cur.lat, curLng]);
    const bw = pop.offsetWidth, bh = pop.offsetHeight;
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
  const hide = () => { cur = null; pop.hidden = true; };
  const show = (e, lng = e.lng) => {
    if (cur?.id === e.id && curLng === lng) { hide(); return; }
    cur = e; curLng = lng;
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
    place();
    pop.classList.remove('pop-in'); void pop.offsetWidth; pop.classList.add('pop-in');
  };
  map.on('move zoom resize', place);
  map.on('click', hide);
  return { show, hide };
}
function mapPage() {
  const all = data.entries.filter((e) => e.section === 'place' || e.section === 'wish')
    .sort((a, b) => ((b.date || b.created_at) < (a.date || a.created_at) ? -1 : 1));
  const shownList = all.filter((e) => mapFilter === 'all' || e.section === mapFilter);
  const pts = shownList.filter((e) => e.lat != null);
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
  leaflet().then((L) => {
    const map = L.map(mapEl, { ...MAP_FEEL, zoomControl: false });
    const refit = limitMap(L, map, mapEl);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.tileLayer(TILE, { attribution: ATTR, maxZoom: 19 }).addTo(map);
    syncInset();
    map.on('resize', syncInset);
    const bubble = mapBubble(L, map, mapEl, topInset);
    // 上は、写真のピン（高さ 58）がぼかしにかからないように空ける
    const fit = { paddingTopLeft: [40, topInset() + 60], paddingBottomRight: [40, botInset() + 40] };
    if (mapView) map.setView(mapView.c, mapView.z);
    else if (pts.length === 1) map.fitBounds([[pts[0].lat, pts[0].lng], [pts[0].lat, pts[0].lng]], { ...fit, maxZoom: 13 });
    else if (pts.length) map.fitBounds(pts.map((e) => [e.lat, e.lng]), { ...fit, maxZoom: 14 });
    else map.setView([36.2, 138.2], 5);
    // 地図は左右につながっているので、ピンも見えている世界ごとにくり返して出す
    wrapPins(map, pts, (e, lng) => L.marker([e.lat, lng], { icon: pinIcon(L, e), title: e.title, keyboard: true }).on('click', () => bubble.show(e, lng)));
    map.on('moveend', () => { mapView = { c: map.getCenter(), z: map.getZoom() }; });
    // 日本全体が見えるくらい引いたときは、名前が重なるので出さない
    const labels = () => mapEl.classList.toggle('labels-off', map.getZoom() < 7);
    map.on('zoomend', labels); labels();
    // 見出しのフォントが後から読みこまれるなどして地図の大きさが変わったら、すぐに測り直す（地図は動かさない）。
    // 放っておくと、スマホで最初に触ったときの画面サイズの通知でまとめて測り直され、地図がずれて見える
    let lastSize = '';
    const fitSize = () => {
      const key = `${mapEl.clientWidth}x${mapEl.clientHeight}`;
      if (key === lastSize || !mapEl.clientWidth) return;
      lastSize = key;
      map.invalidateSize({ pan: false });
      refit();
      syncInset();
    };
    if ('ResizeObserver' in window) new ResizeObserver(fitSize).observe(mapEl);
    setTimeout(fitSize, 380);
  }).catch(() => { syncInset(); mapEl.replaceChildren(h('p', { class: 'map-err' }, T('map.couldntLoadTheMap'))); });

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
      h('small', {}, [e.section === 'place' ? T('map.placesLabel') : T('map.wishesLabel'), e.date && dots(e.date), e.lat == null && T('map.noPin')].filter(Boolean).join(' ・ '))),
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
