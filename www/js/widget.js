// ホーム画面・ロック画面のウィジェットに渡すもの（Phase 5b。設計書 §7.4、docs/phase5b.md）。
// ウィジェット（ios/App/ParatrailWidget/）はネットにもログインにもさわらない。ここで「1日ごとの数字と文」と「縮めた写真」を作って、App Group に置く（native.js の widgets）。
//  ・渡すのは、ふたりで見ている記録（HOME の写真・行った場所・贈りもの）の写真だけ。自分だけの写真（Secret）と気分は渡さない
//  ・Wikipedia などの写真（photo_credit）は、作者の名前を出す場所がないので渡さない
//  ・サインアウト・解除・退会のときは、全部消す（ウィジェットは空の表示になる）
// ログには枚数だけを出す（題・場所・ファイルの名前は出さない）。
import { widgets, prefs } from './native.js';
import { T } from './i18n.js';
import { today, daysBetween, addDays, addMonths, nextMonthly, nextYearly, spanLabel, dots } from './dates.js';
import { store, data, byCreated, startDate } from './state.js';
import { morePhotos } from './photos.js';
import { TH } from './theme.js';

const KEY = 'paratrail-widget';   // 記録ごとのえらび方：{ 記録の id: 'pin'（固定用にえらべる）・'hide'（出さない） }。この端末だけ
const DAYS_AHEAD = 400;           // アプリを開かなくても、ここまでは記念日の文が出る（そのあとは日数だけ）
const RANDOM_MAX = 20, PIN_MAX = 12;
const BACK_SIDE = 1400, SNAP_SIDE = 800;   // 日数のうしろに敷く写真と、ポラロイドの写真の長い辺（px）
const SECTIONS = ['hero', 'place', 'gift'];

const canWidget = !!widgets;
const choices = () => prefs.getJSON(KEY) || {};
const widgetChoice = (e) => choices()[e.id] || 'auto';
function setWidgetChoice(e, v) {
  const all = choices();
  if (v === 'auto') delete all[e.id]; else all[e.id] = v;
  prefs.setJSON(KEY, all);
  widgetSoon();
}
// ウィジェットに出せる写真（1つの記録から1枚。表紙が Wikipedia などの写真なら、ほかの写真の1枚目）。なければ null
const photoOf = (e) => (SECTIONS.includes(e.section) ? (e.photo_credit ? null : e.photo) || morePhotos(e)[0] || null : null);
const widgetable = (e) => canWidget && !!photoOf(e);

/* ---------- 1日ごとの数字と文 ---------- */
// つぎの記念日（ふたりの記念日と、足した記念日のうち、いちばん近いもの）
function nextDay(t) {
  const sd = startDate(), list = [];
  if (sd && sd <= t) {
    let { date, months } = nextMonthly(sd, t);
    if (!months) { months = 1; date = addMonths(sd, 1); }   // 付き合った日の当日は、1ヶ月の日を出す
    list.push({ date, what: spanLabel(months) });
  }
  for (const e of data.entries) {
    if (e.section !== 'anniversary' || !e.date) continue;
    if (e.date >= t) { list.push({ date: e.date, what: e.title }); continue; }
    const { date, years } = nextYearly(e.date, t);
    list.push({ date, what: T('anniv.titleYears', { title: e.title, years: T('unit.years', { n: years }) }) });
  }
  return list.reduce((a, b) => (a && a.date <= b.date ? a : b), null);
}
function dayRow(t) {
  const sd = startDate(), next = nextDay(t), row = {};
  if (sd) { row.n = daysBetween(sd, t); row.say = T('widget.say', { n: row.n }); }
  if (next) {
    const left = daysBetween(t, next.date);
    row.next = left ? T('widget.next', { what: next.what }) : next.what;
    row.left = left ? T('widget.left', { days: T('unit.days', { n: left }) }) : T('widget.today');
  }
  return row;
}

/* ---------- 写真えらび ---------- */
// 名前は、置き場の名前から作った目印（ふたりや自分の ID を、ウィジェットのファイル名に残さない）
async function mark(text) {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...b.slice(0, 12)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function plan() {
  const all = choices(), month = today().slice(0, 7);
  const list = await Promise.all(data.entries.filter((e) => photoOf(e) && all[e.id] !== 'hide').map(async (e) => {
    const path = photoOf(e), id = await mark(path);
    return { e, path, file: `s-${id}.jpg`, side: SNAP_SIDE, order: await mark(`${month} ${id}`),
      row: { file: `s-${id}.jpg`, title: e.title || '', date: e.date ? dots(e.date) : '' } };
  }));
  // ランダム：月ごとに顔ぶれと順番を変える。固定用：新しくえらんだ記録ほどうしろ
  const random = [...list].sort((a, b) => (a.order < b.order ? -1 : 1)).slice(0, RANDOM_MAX);
  const pinned = list.filter((x) => all[x.e.id] === 'pin').sort((a, b) => Object.keys(all).indexOf(a.e.id) - Object.keys(all).indexOf(b.e.id)).slice(-PIN_MAX);
  // 日数のうしろ：HOME に出ている左の写真、なければ右の写真
  const back = ['a', 'b'].map((k) => data.entries.filter((e) => e.section === 'hero' && e.category === k).sort(byCreated).pop())
    .find((e) => e && photoOf(e) && all[e.id] !== 'hide');
  return { random, pinned, back: back && { path: photoOf(back), file: `b-${await mark(photoOf(back))}.jpg`, side: BACK_SIDE } };
}
async function shrink(path, side) {
  const r = await fetch(await store.photoUrl(path));
  if (!r.ok) throw new Error(`photo ${r.status}`);
  const bmp = await createImageBitmap(await r.blob());
  const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
  if (!blob) throw new Error('photo: no blob');
  return blob;
}

/* ---------- 置く・消す ---------- */
let gen = 0;              // 消したら進める。作っている途中のものを、消したあとに置かないため
let saved = null;         // さいごに置いた中身（同じなら、もう一度は置かない）
let cleared = false;
let chain = Promise.resolve(), timer = 0;
const inLine = (fn) => { chain = chain.then(fn).catch((e) => console.warn('widget:', e?.message || e)); return chain; };

async function sync() {
  const at = gen, stale = () => at !== gen || !store?.user() || !data.couple;
  if (stale()) return;
  cleared = false;   // ここから先は置くので、消すときは必ず消す
  const { random, pinned, back } = await plan();
  const have = new Set(await widgets.files()), lost = new Set();
  for (const p of [back, ...pinned, ...random].filter(Boolean)) {
    if (have.has(p.file) || lost.has(p.file)) continue;
    if (stale()) return;
    try {
      const blob = await shrink(p.path, p.side);
      if (stale()) return;
      await widgets.put(p.file, blob);
      have.add(p.file);
    } catch (e) { lost.add(p.file); console.warn('widget photo:', e?.message || e); }   // ネットがないなど。次のときにまた
  }
  if (stale()) return;
  const from = today(), days = {};
  for (let i = 0; i < DAYS_AHEAD; i++) { const d = addDays(from, i); days[d] = dayRow(d); }
  const rows = (list) => list.filter((p) => have.has(p.file)).map((p) => p.row);
  const summary = JSON.stringify({ v: 1, start: startDate(), days, back: back && have.has(back.file) ? back.file : null,
    random: rows(random), pinned: rows(pinned), colors: { pink: TH.pink, navy: TH.navy } });
  if (summary === saved) return;
  await widgets.save(summary, [...new Set([back, ...pinned, ...random].filter((p) => p && have.has(p.file)).map((p) => p.file))]);
  if (at === gen) saved = summary;
  console.log(`widget: ${random.length} photos, ${pinned.length} pinned${lost.size ? `, ${lost.size} not ready` : ''}`);
}
// サインアウト・解除・退会：すぐに消す
function widgetClear() {
  if (!widgets || cleared) return;
  gen++; saved = null; cleared = true; clearTimeout(timer);
  inLine(() => widgets.clear().catch((e) => { cleared = false; throw e; }));   // 消せなかったら、次に描くときにもう一度
}
// 画面を描いたあと・表に戻ったとき・えらび方を変えたとき。続けて呼ばれたら、最後の1回だけ
function widgetSoon() {
  if (!widgets) return;
  if (!store?.user() || data.couple === null) { widgetClear(); return; }
  if (!data.couple) return;   // まだ読めていない
  clearTimeout(timer); timer = setTimeout(() => inLine(sync), 1200);
}

export { canWidget, widgetable, widgetChoice, setWidgetChoice, widgetSoon, widgetClear };
