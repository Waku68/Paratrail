// 地図（Leaflet）と、場所さがし・場所の写真さがし。
import { h } from './dom.js';
import { lang, T } from './i18n.js';
import { said, why } from './errors.js';
import { TH } from './theme.js';

let leafletP;
function leaflet() {
  leafletP ??= new Promise((ok, ng) => {
    document.head.append(h('link', { rel: 'stylesheet', href: 'vendor/leaflet/leaflet.css' }));
    const s = h('script', { src: 'vendor/leaflet/leaflet.js' });
    s.onload = () => ok(window.L); s.onerror = () => ng(said(T('places.couldntLoadTheMap')));
    document.head.append(s);
  });
  return leafletP;
}
const TILE = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
// 地図を引きすぎないようにする：世界地図の高さが地図の枠の高さより小さくなる手前（世界がほぼ見えるくらい）で止め、
// 上下は地図の端（北極・南極の手前）より外へ動かせないようにする（外の灰色が見えないように）。
// 左右は世界をつなげて、どこまでも回していける（地図の絵は Leaflet がくり返して出す。ピンは wrapPins でくり返す）
const MIN_ZOOM = 1;
const WRAP_LNG = 360 * 100;
// 地図の感度：ピンチやホイールで細かく反応させ（整数の段にはまらないように）、指を離したあとも少し長めにすべらせる。
// bounceAtZoomLimits: false で、ピンチ中に一番小さい倍率より先へ縮んで（外の灰色が見えて）からもどる動きをなくす
const MAP_FEEL = { zoomSnap: 0.25, zoomDelta: 0.75, wheelPxPerZoomLevel: 40, wheelDebounceTime: 20, inertiaDeceleration: 2000, maxBoundsViscosity: 1, bounceAtZoomLimits: false };
function limitMap(L, map, el) {
  map.setMaxBounds(L.latLngBounds([-85, -WRAP_LNG], [85, WRAP_LNG]));
  map.options.maxBoundsViscosity = 1;
  const fit = () => {
    const h = el.clientHeight || 0;
    map.setMinZoom(Math.max(MIN_ZOOM, Math.ceil(Math.log2(Math.max(1, h) / 256))));
  };
  fit();
  return fit;
}
// 左右につなげた地図で、同じ場所のピンを 360° ずつずらして、いま見えている範囲（と少し外）に入るぶんだけ出す。
// make(item, lng) は lng の位置に置くレイヤーを返す。地図の中心と倍率を決めてから呼ぶ
function wrapPins(map, items, make) {
  const shown = new Map();
  const sync = () => {
    const b = map.getBounds();
    const west = b.getWest() - 180, east = b.getEast() + 180;
    const want = new Set();
    items.forEach((it, i) => {
      for (let k = Math.ceil((west - it.lng) / 360); it.lng + k * 360 <= east; k++) {
        const key = `${i}:${k}`;
        want.add(key);
        if (!shown.has(key)) shown.set(key, make(it, it.lng + k * 360).addTo(map));
      }
    });
    for (const [key, m] of shown) if (!want.has(key)) { m.remove(); shown.delete(key); }
  };
  map.on('move zoomend resize', sync);
  sync();
}
const pin = (L, lat, lng, fill = TH.navy) =>
  L.circleMarker([lat, lng], { radius: 9, color: TH.navy, weight: 2, fillColor: fill, fillOpacity: 1 });

/* ---------- 写真をさがす（Wikipedia の記事の写真と Wikimedia Commons） ----------
   使えるのは自由なライセンスの写真だけ。作者とライセンスを、写真といっしょに保存して見せる（設計書 §8.5）。
   候補は { url, title, from, host, file }。作者は、えらんだときに photoCredit で聞く */
const COMMONS = 'commons.wikimedia.org';
const wikiHost = (lc = lang) => `${lc}.wikipedia.org`;
async function wikiApi(host, params) {
  const q = new URLSearchParams({ action: 'query', format: 'json', origin: '*', ...params });
  // Wikimedia の決まり：どのアプリからかを名乗る（ブラウザでは User-Agent を変えられないので、この名前で）
  const r = await fetch(`https://${host}/w/api.php?${q}`, { headers: { 'Api-User-Agent': 'Paratrail (iOS app)' } });
  if (!r.ok) throw new Error(`${host}: ${r.status}`);
  return (await r.json()).query || {};
}
const pagesOf = (q) => Object.values(q.pages || {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
// 記事の表紙の写真（pilicense=free：自由なライセンスのものだけ）
const PAGE_IMAGE = { prop: 'pageimages', piprop: 'thumbnail|name', pithumbsize: 1280, pilicense: 'free' };
const pageCand = (host, p) => (p?.thumbnail?.source && p.pageimage
  ? { url: p.thumbnail.source, title: p.title, from: 'Wikipedia', host, file: `File:${p.pageimage}` } : null);
// 作者とライセンス。作者の欄は HTML で来るので、文字だけにする。ライセンスがわからない・自由でないものは null（その写真は使わない）
const plain = (html) => (new DOMParser().parseFromString(html || '', 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);
const webUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : /^\/\//.test(u || '') ? `https:${u}` : null);
async function photoCredit({ host, file }) {
  const page = pagesOf(await wikiApi(host, { prop: 'imageinfo', iiprop: 'url|extmetadata', iiextmetadatalanguage: lang, titles: file }))[0];
  const info = page?.imageinfo?.[0], m = info?.extmetadata || {};
  const license = plain(m.LicenseShortName?.value);
  if (!license || /^(true|1)$/i.test(String(m.NonFree?.value ?? ''))) return null;
  return { by: plain(m.Attribution?.value) || plain(m.Artist?.value) || null, license, license_url: webUrl(m.LicenseUrl?.value),
    url: webUrl(info.descriptionurl), from: host === COMMONS || page.imagerepository === 'shared' ? 'Wikimedia Commons' : 'Wikipedia' };
}
async function wikiThumb(lc, title) {
  return pageCand(wikiHost(lc), pagesOf(await wikiApi(wikiHost(lc), { ...PAGE_IMAGE, redirects: 1, titles: title }))[0]);
}
const wikiTag = (tag) => { const i = tag.indexOf(':'); return i > 0 && i < 4 ? [tag.slice(0, i), tag.slice(i + 1)] : [lang, tag]; };
async function wikiNear(lat, lng, name) {
  const list = (await wikiApi(wikiHost(), { list: 'geosearch', gscoord: `${lat}|${lng}`, gsradius: 1000, gslimit: 20 })).geosearch || [];
  const norm = (x) => x.replace(/[\s　・()（）「」]/g, '').toLowerCase();
  const n = name ? norm(name) : '';
  // 書いた名前と記事名が重なるものを優先。なければ、すぐそば（150m以内）の記事
  const cands = [...(n ? list.filter((g) => { const t = norm(g.title); return t.length > 1 && (n.includes(t) || t.includes(n)); }) : []),
    ...list.filter((g) => g.dist <= 150)];
  for (const g of cands) { const t = await wikiThumb(lang, g.title); if (t) return t; }
  return null;
}
async function placePhoto({ lat, lng, wiki, name }) {
  try {
    if (wiki) { const t = await wikiThumb(...wikiTag(wiki)); if (t) return t; }
    return lat != null ? await wikiNear(lat, lng, name) : null;
  } catch { return null; }
}
// 名前から写真をさがす：アプリの言語の Wikipedia の記事の写真＋Wikimedia Commons の写真
async function namePhotos(q) {
  const wiki = wikiApi(wikiHost(), { ...PAGE_IMAGE, generator: 'search', gsrsearch: q, gsrlimit: 6 })
    .then((r) => pagesOf(r).map((p) => pageCand(wikiHost(), p)).filter(Boolean)).catch(() => []);
  const commons = wikiApi(COMMONS, { generator: 'search', gsrnamespace: 6, gsrsearch: `${q} filetype:bitmap`, gsrlimit: 8, prop: 'imageinfo', iiprop: 'url|mime', iiurlwidth: 1280 })
    .then((r) => pagesOf(r).map((p) => ({ i: p.imageinfo?.[0], t: p.title })).filter(({ i }) => i && /jpeg|png|webp/.test(i.mime || ''))
      .map(({ i, t }) => ({ url: i.thumburl || i.url, title: t.replace(/^File:/, '').replace(/\.[a-z]+$/i, ''), from: 'Wikimedia Commons', host: COMMONS, file: t }))).catch(() => []);
  const [a, b] = await Promise.all([wiki, commons]);
  return [...a, ...b];
}
// 候補の列に出す小さな画像（Wikimedia の決まった大きさの縮小版）
const smallThumb = (u) => u.replace(/\/\d+px-/, '/250px-');

/* 場所の名前から地図の位置をさがす。
   1) OpenStreetMap（Nominatim）で名前をさがす（施設・駅・お店など）
   2) 見つからなければ、国土地理院の検索（日本の地名・住所）でさがす
   見つかった候補はいくつか並べて、タップでえらび直せる */
async function geoSearch(q) {
  const out = [];
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&extratags=1&accept-language=${lang}&q=${encodeURIComponent(q)}`);
    for (const x of await r.json()) {
      out.push({ lat: +x.lat, lng: +x.lon, name: x.name || x.display_name.split(',')[0],
        sub: x.display_name.split(',').slice(1, 4).join(',').trim(), wiki: x.extratags?.wikipedia });
    }
  } catch { /* 次の検索へ */ }
  if (!out.length) {
    try {
      const r = await fetch(`https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(q)}`);
      for (const x of (await r.json()).slice(0, 5)) {
        const [lng, lat] = x.geometry?.coordinates || [];
        if (lat != null) out.push({ lat, lng, name: x.properties?.title || q, sub: T('places.gsiJapan') });
      }
    } catch { /* どちらもだめ */ }
  }
  return out;
}
function geoField(v, onSet = () => {}) {
  const box = h('div', { hidden: true });
  const picked = () => T('places.locationSet');
  const status = h('span', { class: 'muted' }, v.lat != null ? picked() : '');
  const hits = h('div', { class: 'geo-hits', hidden: true });
  let map, marker, L, seq = 0;
  // shownLng は地図の上でピンを置く経度（左右につなげた地図で、となりの世界をタップしたとき）。保存するのは -180〜180 にもどした値
  const put = (lat, lng, wiki, shownLng = lng) => {
    v.lat = lat; v.lng = lng; status.textContent = picked();
    if (marker) marker.remove();
    marker = pin(L, lat, shownLng).addTo(map);
    onSet({ lat, lng, wiki });
  };
  const q = h('input', { type: 'text', placeholder: T('places.searchByPlaceName'), enterkeyhint: 'search' });
  const choose = (list, i) => {
    const x = list[i];
    map.setView([x.lat, x.lng], 15); put(x.lat, x.lng, x.wiki);
    [...hits.children].forEach((c, j) => c.classList.toggle('on', j === i));
  };
  const search = async () => {
    const text = q.value.trim();
    if (!text || !map) return;
    const my = ++seq;
    status.textContent = T('places.searching');
    const list = await geoSearch(text);
    if (my !== seq) return;
    hits.hidden = list.length < 2;
    hits.replaceChildren(...list.map((x, i) => h('button', { type: 'button', class: 'geo-hit', onclick: () => choose(list, i) },
      h('b', {}, x.name), x.sub && h('small', {}, x.sub))));
    if (!list.length) { status.textContent = T('places.notFoundTryAShorter'); return; }
    choose(list, 0);
    if (list.length > 1) status.textContent = T('places.notRightPickAnotherBelow');
  };
  // 日本語入力の「確定」の Enter では検索しない
  q.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing && ev.keyCode !== 229) { ev.preventDefault(); search(); } });
  const mapEl = h('div', { class: 'map pick' });
  box.append(h('div', { class: 'row search-row' }, q, h('button', { type: 'button', class: 'btn ghost small', onclick: search }, T('places.search'))), hits, mapEl,
    h('p', { class: 'hint' }, T('places.youCanAlsoTapThe')));
  const open = async () => {
    box.hidden = false;
    if (map) return;
    try { L = await leaflet(); } catch (e) { status.textContent = why(e); return; }
    map = L.map(mapEl, { ...MAP_FEEL }).setView(v.lat != null ? [v.lat, v.lng] : [36.2, 138.2], v.lat != null ? 14 : 4);
    const refit = limitMap(L, map, mapEl);
    L.tileLayer(TILE, { attribution: ATTR, maxZoom: 19 }).addTo(map);
    if (v.lat != null) marker = pin(L, v.lat, v.lng).addTo(map);
    map.on('click', (ev) => { const w = ev.latlng.wrap(); put(w.lat, w.lng, undefined, ev.latlng.lng); });
    setTimeout(() => { map.invalidateSize(); refit(); }, 60);
    // まだ場所がなければ、書いてある名前でそのままさがす
    if (v.lat == null && (v.title || '').trim()) { q.value = v.title.trim(); search(); }
  };
  const clear = () => { v.lat = null; v.lng = null; status.textContent = ''; if (marker) marker.remove(); onSet(null); };
  return h('div', {},
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn ghost small', onclick: open }, T('places.pickOnMap')),
      h('button', { type: 'button', class: 'link', onclick: clear }, T('places.clear')), status),
    box);
}

export { leaflet, TILE, ATTR, MAP_FEEL, limitMap, wrapPins, placePhoto, namePhotos, photoCredit, smallThumb, geoField };
