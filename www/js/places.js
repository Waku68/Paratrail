// 場所：記録の場所を地図の位置にする・場所さがし・場所えらびの地図・場所の写真さがし。
//  ・さがしてえらんだ場所は、Apple の Place ID（place_id）だけを保存する。座標・住所・名前は Apple の規約で保存できないので、
//    見るときに maps（Edge Function）で引いて、開いているあいだだけ覚える（known。どこにも書かない・ログに出さない）
//  ・地図をタップして自分で置いたピンは、今までどおり lat・lng を保存する（place_id は空）
import { SITE } from './links.js';
import { h } from './dom.js';
import { lang, T } from './i18n.js';
import { why } from './errors.js';
import { store, data, byCreated } from './state.js';
import { mapkit, makeMap, makePin, regionOf, tapped } from './mapkit.js';

const callMaps = async (body) => (store.mode === 'demo' ? [] : (await store.fn('maps', { ...body, lang })).places);
const ONCE = 50;   // 一度に引ける数（supabase/functions/_shared/apple-maps.js の MAX_IDS）
const known = new Map();   // Place ID → { lat, lng }。Apple の地図からなくなっていれば null
let asking = Promise.resolve();

const hasPlace = (e) => !!e.place_id || e.lat != null;
// 地図の位置。まだ引いていない・場所がない・なくなった場所は null
const posOf = (e) => (e.place_id ? known.get(e.place_id) || null : e.lat != null ? { lat: e.lat, lng: e.lng } : null);
const isGone = (e) => !!e.place_id && known.get(e.place_id) === null;
// まだ引いていない Place ID をまとめて引く。同じときに2回呼ばれても、同じ ID を2回は聞かない
function locate(entries) {
  const run = async () => {
    const ids = [...new Set(entries.map((e) => e.place_id).filter((id) => id && !known.has(id)))];
    for (let i = 0; i < ids.length; i += ONCE) {
      const part = ids.slice(i, i + ONCE), got = await callMaps({ ids: part });
      for (const id of part) { const p = got.find((x) => x.asked === id); known.set(id, p ? { lat: p.lat, lng: p.lng } : null); }
    }
  };
  const mine = asking.then(run);
  asking = mine.catch(() => {});
  return mine;
}
// 地図の最初のところ（設計書 §8.8）：場所のある、いちばん新しい記録のあたり。なければ端末の地域（日本なら日本、
// ほかは時差からだいたいの経度を出して、広く見せる。位置情報は使わない）
function startAt() {
  const last = data.entries.filter(posOf).sort(byCreated).pop();
  if (last) return { at: posOf(last), span: 4 };
  if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Tokyo') return { at: { lat: 36.2, lng: 138.2 }, span: 16 };
  return { at: { lat: 25, lng: -new Date().getTimezoneOffset() / 4 }, span: 70 };
}

/* ---------- 写真をさがす（Wikipedia の記事の写真と Wikimedia Commons） ----------
   使えるのは自由なライセンスの写真だけ。作者とライセンスを、写真といっしょに保存して見せる（設計書 §8.5）。
   候補は { url, title, from, host, file }。作者は、えらんだときに photoCredit で聞く */
const COMMONS = 'commons.wikimedia.org';
const wikiHost = (lc = lang) => `${lc}.wikipedia.org`;
async function wikiApi(host, params) {
  const q = new URLSearchParams({ action: 'query', format: 'json', origin: '*', ...params });
  // Wikimedia の決まり：どのアプリからかと、連絡先のあるページを名乗る（ブラウザでは User-Agent を変えられないので、この名前で）
  const r = await fetch(`https://${host}/w/api.php?${q}`, { headers: { 'Api-User-Agent': `Paratrail (iOS app; ${SITE})` } });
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
async function placePhoto({ lat, lng, name }) {
  try { return lat != null ? await wikiNear(lat, lng, name) : null; } catch { return null; }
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

/* 場所えらび（フォームの「場所」）。
   さがすのは Enter か SEARCH を押したときだけ（回数に上限があるので、打つたびにはさがさない）。
   onSet：自分でタップして置いた場所を知らせる（場所の写真さがしに使う）。それ以外は null。
   見つかった候補は番号つきで下の列と地図に出し、えらんでもらう（いちばん上を勝手にえらばない：住所でさがすと、近くの別の施設が出ることがある） */
function geoField(v, onSet = () => {}) {
  const box = h('div', { hidden: true });
  const status = h('span', { class: 'muted', role: 'status' }, hasPlace(v) ? T('places.locationSet') : '');
  const hits = h('div', { class: 'geo-hits', hidden: true });
  const mapEl = h('div', { class: 'map pick' });
  // 候補をえらんだのに、そのままでは保存できなかったときのわけ（地図のすぐ上に出す）
  const note = h('p', { class: 'err geo-note', role: 'alert' });
  let mk = null, map = null, mark = null, found = [], seq = 0;
  const putMark = (pos) => {
    if (mark) map.removeAnnotation(mark);
    mark = pos && map.addAnnotation(makePin(mk, pos, h('div', { class: 'pin place' }), { w: 24, h: 24, middle: true }));
  };
  const clearFound = () => { found.forEach((a) => map.removeAnnotation(a)); found = []; hits.replaceChildren(); hits.hidden = true; };
  const mark1 = (i) => {   // i 番目の候補だけに、えらんだ印（-1 はどれでもない）
    [...hits.children].forEach((c, j) => { c.classList.toggle('on', j === i); c.setAttribute('aria-pressed', String(j === i)); });
    found.forEach((a, j) => a.element.classList.toggle('on', j === i));
  };
  const choose = (list, i) => {
    const x = list[i];
    putMark(null);
    if (!x.id) {
      // 国・都市・住所には Place ID が付かず、保存できない。えらんだ印は付けず、その番号も外して（上からタップできるように）、
      // 広めに見せて、自分でピンを置いてもらう。置くまでは保存を止める（problem）
      mark1(-1);
      map.removeAnnotation(found[i]);
      map.region = regionOf(mk, x, 2);
      v.place_id = null; v.lat = null; v.lng = null;
      status.textContent = '';
      note.textContent = T('places.tapToPlace', { name: x.name });
      onSet(null);
      return;
    }
    mark1(i);
    note.textContent = '';
    map.region = regionOf(mk, x, 0.012);
    known.set(x.id, { lat: x.lat, lng: x.lng });
    v.place_id = x.id; v.lat = null; v.lng = null;
    status.textContent = T('places.locationSet');
    onSet(null);   // Apple からもらった座標はほかへ送らない（規約。写真は、書いた名前でさがす）
  };
  const q = h('input', { type: 'text', placeholder: T('places.searchByPlaceName'), enterkeyhint: 'search' });
  const search = async () => {
    const text = q.value.trim();
    if (!text || !map) return;
    const my = ++seq;
    status.textContent = T('places.searching');
    // 地図で見ている場所の近くを優先する（広く見ているときは、どこの近くでもない）
    const { center, span } = map.region;
    let list;
    try { list = await callMaps({ q: text.slice(0, 200), ...(span.latitudeDelta < 3 ? { near: { lat: center.latitude, lng: center.longitude } } : {}) }); }
    catch (e) {
      console.warn('maps:', e?.message || e);
      if (my === seq) status.textContent = e?.message === 'too_many' ? T('places.tooMany') : why(e);
      return;
    }
    if (my !== seq || !mapEl.isConnected) return;
    clearFound();
    if (!list.length) { status.textContent = T('places.notFoundTryAShorter'); return; }
    hits.hidden = false;
    hits.replaceChildren(...list.map((x, i) => h('button', { type: 'button', class: 'geo-hit', 'aria-pressed': 'false', onclick: () => choose(list, i) },
      h('b', {}, `${i + 1}. ${x.name}`), x.sub && h('small', {}, x.sub))));
    found = list.map((x, i) => makePin(mk, x, h('div', { class: 'pin-num' }, String(i + 1)), { w: 26, h: 26, middle: true, label: x.name, onTap: () => choose(list, i) }));
    map.showItems(found, { animate: false, padding: new mk.Padding(30, 30, 30, 30), minimumSpan: new mk.CoordinateSpan(0.012, 0.012) });
    status.textContent = T('places.pickFromResults');
  };
  // 日本語入力の「確定」の Enter では検索しない
  q.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing && ev.keyCode !== 229) { ev.preventDefault(); search(); } });
  box.append(h('div', { class: 'row search-row' }, q, h('button', { type: 'button', class: 'btn ghost small', onclick: search }, T('places.search'))), hits, note, mapEl,
    h('p', { class: 'hint' }, T('places.youCanAlsoTapThe')));
  let opening = false;
  const open = async () => {
    box.hidden = false;
    if (map || opening) return;
    opening = true;
    const failed = () => { status.textContent = T('places.couldntLoadTheMap'); };
    try {
      mk = await mapkit();
      if (!mapEl.isConnected) return;
      const pos = posOf(v);
      const from = startAt();
      map = makeMap(mk, mapEl, { region: pos ? regionOf(mk, pos, 0.03) : regionOf(mk, from.at, from.span) }, failed);
      if (pos) putMark(pos);
      map.addEventListener('single-tap', (ev) => {
        const at = tapped(map, ev);
        seq++; mark1(-1); putMark(at);   // 候補は残す（消すと列の高さの分、地図がずれる）
        v.lat = at.lat; v.lng = at.lng; v.place_id = null;
        note.textContent = '';
        status.textContent = T('places.locationSet');
        onSet(at);
      });
    } catch { failed(); return; } finally { opening = false; }
    if (v.place_id && !posOf(v)) {   // 保存してある場所を、まだ引いていない
      const id = v.place_id;
      await locate([v]).catch((e) => console.warn('maps:', e?.message || e));
      if (v.place_id === id && posOf(v) && mapEl.isConnected) { putMark(posOf(v)); map.region = regionOf(mk, posOf(v), 0.03); }
    } else if (!hasPlace(v) && (v.title || '').trim()) { q.value = v.title.trim(); search(); }   // まだ場所がなければ、書いてある名前でそのままさがす
  };
  const clear = () => {
    seq++; v.lat = null; v.lng = null; v.place_id = null; status.textContent = ''; note.textContent = '';
    if (map) { putMark(null); clearFound(); }
    onSet(null);
  };
  const el = h('div', {},
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn ghost small', onclick: open }, T('places.pickOnMap')),
      h('button', { type: 'button', class: 'link', onclick: clear }, T('places.clear')), status),
    box);
  // 保存できない候補をえらんだまま、ピンを置いていない（だまって場所なしで保存しない）
  return { el, problem: () => (note.textContent ? T('places.pinNotPlaced') : '') };
}

export { startAt, hasPlace, posOf, isGone, locate, placePhoto, namePhotos, photoCredit, smallThumb, geoField };
