// Apple の地図（MapKit JS 6。設計書 §8.2、docs/phase3.md の 6・7）。
//  ・本体は Apple の配信から読む（アプリに入れて配れない決まり）。トークンは Edge Function の maps-token から短いものをもらい、
//    切れる前に MapKit がもう一度たのむ。トークンはログに出さない
//  ・左右のつながり・引きすぎない・北極と南極の外へ出ないのは、MapKit がする
//    （2026-12-22 に本物で確かめた。scripts/mapkit-check.mjs）
//  ・Apple のロゴと規約のリンクは隠さない決まり。文字を重ねる地図は padding で、ロゴを見えるところへ入れる
import { lang, T } from './i18n.js';
import { store } from './state.js';
import { said } from './errors.js';
import { TH } from './theme.js';

const SRC = 'https://cdn.apple-mapkit.com/mk/6/mapkit.core.js';
const live = new Set();   // 今出ている地図（{ fail }）
let ready = null, started = false;

// お試しモードにはサーバーがないので、トークンもない（本物の Apple の地図は出ない）
const token = async () => (store.mode === 'demo' ? '' : (await store.fn('maps-token')).token);
const script = () => new Promise((ok, ng) => {
  const s = document.createElement('script');
  s.src = SRC; s.crossOrigin = 'anonymous';
  s.onload = ok; s.onerror = () => { s.remove(); ng(said(T('places.couldntLoadTheMap'))); };
  document.head.append(s);
});
async function load() {
  let first = started ? null : await token();   // つながらない・今日の上限なら、ここで止まる
  if (!window.mapkit?.load) await script();
  const mk = window.mapkit;
  if (!started) {
    started = true;
    mk.addEventListener('error', (e) => {
      console.warn('mapkit:', e.status);
      if (e.status === 'Unauthorized' || e.status === 'Too Many Requests') live.forEach((m) => m.fail());
    });
    const give = (done, left = 3) => token().then(done, (e) => {
      console.warn('maps-token:', e?.message || e);
      if (left) setTimeout(() => give(done, left - 1), 15000);
    });
    mk.init({ language: lang, authorizationCallback: (done) => { if (first) { done(first); first = null; } else give(done); } });
  }
  await mk.load(['map', 'annotations']);
  return mk;
}
// 読みこめなかったら、次に地図をひらいたときにもう一度ためす
export const mapkit = () => (ready ??= load().catch((e) => { ready = null; console.warn('mapkit load:', e?.message || e); throw e; }))
  .then((mk) => { mk.language = lang; return mk; });   // 途中で言語を変えたとき

// 地図を作る。el が画面からなくなったら、かたづける（残すと、地図をひらくたびに重くなる）。
// onFail：出したあとで、Apple に断られたとき
export function makeMap(mk, el, opts = {}, onFail = () => {}) {
  const map = new mk.Map(el, {
    colorScheme: mk.ColorScheme.Light, isRotationEnabled: false, showsCompass: mk.FeatureVisibility.Hidden, showsScale: mk.FeatureVisibility.Hidden,
    showsMapTypeControl: false, showsZoomControl: true, tintColor: TH.navy, ...opts,
  });
  const me = { fail: onFail };
  live.add(me);
  const gone = new ResizeObserver(() => { if (!el.isConnected) { gone.disconnect(); live.delete(me); map.destroy(); } });
  gone.observe(el);
  return map;
}
export const coord = (mk, { lat, lng }) => new mk.Coordinate(lat, lng);
// span は見える広さ（度）
export const regionOf = (mk, { lat, lng }, span) => new mk.CoordinateRegion(coord(mk, { lat, lng }), new mk.CoordinateSpan(span, span));

// 自分の絵のピン。el の大きさは w×h。いつもは下のまんなかが場所を指す（middle なら、まんなか）。
// ほかのピンと重なっても隠さない（MapKit は、ふつうは重なったピンを間引く）
export function makePin(mk, pos, el, { w, h, middle = false, label = '', onTap }) {
  el.style.width = `${w}px`; el.style.height = `${h}px`;
  if (label) el.setAttribute('aria-label', label);
  if (onTap) {
    el.setAttribute('role', 'button'); el.tabIndex = 0;
    el.addEventListener('click', onTap);
    el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onTap(ev); } });
  }
  return new mk.Annotation(coord(mk, pos), () => el, {
    size: { width: w, height: h }, anchorOffset: new DOMPoint(0, middle ? -h / 2 : 0), calloutEnabled: false, animates: false, accessibilityLabel: label,
    displayPriority: mk.AnnotationDisplayPriority.Required, collisionMode: mk.AnnotationCollisionMode.None,
  });
}
// 地図の枠の左上から見た、その場所の位置（px）
export function pointIn(mk, map, el, pos) {
  const p = map.convertCoordinateToPointOnPage(coord(mk, pos)), r = el.getBoundingClientRect();
  return { x: p.x - r.left - window.scrollX, y: p.y - r.top - window.scrollY };
}
// 地図をタップした場所。左右につながっているので、経度は -180〜180 にそろえる
export function tapped(map, ev) {
  const c = map.convertPointOnPageToCoordinate(ev.pointOnPage);
  const lng = ((c.longitude + 180) % 360 + 360) % 360 - 180;
  return { lat: +c.latitude.toFixed(6), lng: +lng.toFixed(6) };
}
