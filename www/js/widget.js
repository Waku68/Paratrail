// ホーム画面のウィジェットにわたすもの（設計書 §7.4）。描きなおすたびに中身を見て、変わっていたら App Group に置きなおす（native.js の widgetShelf）。
// ウィジェットは Swift（ios/App/Widgets/）。ネットにもログインにもさわらず、ここで置いたまとめ（data.json）と縮めた写真だけを使う。
//  ・字は、アプリでえらんでいる言語で、ここで作って入れておく（ウィジェットの側で訳さない。編集の画面の字だけは Swift の lproj）
//  ・日数・次の記念日・今日の質問・N年前の今日は、先の DAYS 日ぶんを日ごとに入れておく（アプリを開かなくても、日付が変わると進む）
//  ・写真は、ふたりの記録（場所・贈りもの）の表紙だけ。自分だけの写真（Secret）と気分は、どのウィジェットにも出さない
//  ・どのふたりにもいない・ログアウト：中身を消す（ウィジェットは「ふたりの場所を作る」などの空の表示）
import { widgetShelf, prefs } from './native.js';
import { T, lang } from './i18n.js';
import { store, data, me, startDate } from './state.js';
import { today, addDays, daysBetween, nextMonthly, nextYearly, spanLabel, dots } from './dates.js';
import { TH } from './theme.js';
import { questionOn, answered } from './question.js';
import { fitImage } from './photos.js';

const DAYS = 62;        // 先の何日ぶん書いておくか
const RANDOM = 30;      // ランダムに出す写真の数（1日1回、ウィジェットが日付で入れかえる）
const PICKS = 20;       // 「ウィジェットの候補」に入れておける数
const ON_DAY = 31;      // N年前の今日を、先の何日ぶんさがすか
const ON_DAY_EACH = 3;  // 1日に何枚まで
const SIDE = 600;       // 置く写真の長い辺
const MEMORY = ['place', 'gift'];   // 写真を出す記録の種類（ふたりの思い出。Secret は入れない）

const hasPhoto = (e) => e && e.photo && MEMORY.includes(e.section);
// 置くファイルの名前：写真の置き場所から決める（同じ写真なら、何度書いても同じ名前。置き場所そのものは書かない）
function fileOf(path) {
  let a = 0x811c9dc5, b = 5381;
  for (const c of path) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 16777619) >>> 0; b = (Math.imul(b, 33) + n) >>> 0; }
  return `${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}.jpg`;
}

/* ---------- ウィジェットの候補（記録の詳細の「ウィジェットの候補に入れる」） ----------
   ウィジェットの編集（長押し →「ウィジェットを編集」）の「固定のときの写真」に出る。この端末・この人だけ（ホーム画面は端末ごとなので） */
const picksKey = () => `paratrail-widget-picks:${me()}`;
const readPicks = () => { const l = prefs.getJSON(picksKey()); return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []; };
export const widgetPicks = widgetShelf && {
  has: (id) => readPicks().includes(id),
  // 入れる・外す。入っていれば true を返す
  toggle(id) {
    const l = readPicks();
    const next = l.includes(id) ? l.filter((x) => x !== id) : [id, ...l].slice(0, PICKS);
    prefs.setJSON(picksKey(), next);
    updateWidgets();
    return next.includes(id);
  },
};

/* ---------- まとめを作る ---------- */
function dayInfo(d) {
  const sd = startDate();
  if (!sd || d < sd) return null;
  const n = daysBetween(sd, d);
  // 次の記念日（ホームの年表の終わりのカードと同じ決め方）
  const nm = nextMonthly(sd, d);
  let best = nm.months > 0 ? { date: nm.date, label: T('home.anniversary2', { span: spanLabel(nm.months) }) } : null;
  for (const e of data.entries.filter((x) => x.section === 'anniversary' && x.date)) {
    const ny = nextYearly(e.date, d);
    if (ny.years > 0 && (!best || ny.date < best.date)) best = { date: ny.date, label: T('home.yearsSince', { title: e.title, years: T('unit.years', { n: ny.years }) }) };
  }
  const left = best ? daysBetween(d, best.date) : -1;
  return { d, count: String(n), unit: T('home.dayUnitBig', { n }), since: T('home.since', { date: dots(sd) }),
    next: !best ? '' : left === 0 ? T('home.today', { label: best.label }) : T('widget.nextIn', { n: left, label: best.label }) };
}
const texts = () => ({
  none: T('widget.none'), noPhotos: T('widget.noPhotos'), question: T('widget.question'), me: T('widget.me'), partner: T('widget.partner'),
  answered: T('widget.answered'), notYet: T('widget.notYet'), onThisDay: T('widget.onThisDay'), noMemory: T('widget.noMemory'),
});
const theme = () => ({ pink: TH.pink, paper: TH.paper, navy: TH.navy, accent: TH.accent });
// photos：まとめに入れる写真（id → { id, file, title, date }）と、置く写真（file → 置き場所）
function build() {
  const t = today();
  const days = Array.from({ length: DAYS }, (_, i) => addDays(t, i));
  const memories = data.entries.filter((e) => hasPhoto(e));
  const photos = new Map(), paths = new Map();
  const use = (e) => {
    if (!photos.has(e.id)) {
      const file = fileOf(e.photo);
      photos.set(e.id, { id: e.id, file, title: e.title || '', date: e.date ? dots(e.date) : '' });
      paths.set(file, e.photo);
    }
    return e.id;
  };
  // ランダム：写真の名前の順（でたらめに見えて、写真が増えても前の分はあまり入れかわらない）に RANDOM 枚
  const random = [...memories].sort((a, b) => (fileOf(a.photo) < fileOf(b.photo) ? -1 : 1)).slice(0, RANDOM).map(use);
  const picks = readPicks().map((id) => memories.find((e) => e.id === id)).filter(Boolean).map(use);
  // N年前の今日：月日が同じで、前の年の記録（新しい年から）
  const onThisDay = [];
  for (const d of days.slice(0, ON_DAY)) {
    const items = memories.filter((e) => e.date && e.date.slice(5) === d.slice(5) && e.date < d).sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, ON_DAY_EACH).map((e) => ({ id: use(e), label: T('widget.yearsAgoToday', { n: Number(d.slice(0, 4)) - Number(e.date.slice(0, 4)) }) }));
    if (items.length) onThisDay.push({ d, items });
  }
  const questions = days.map((d) => { const q = questionOn(d), a = answered(q); return { d, text: q, me: !!a.me, partner: !!a.partner }; });
  const json = { v: 1, state: 'ok', lang, made: new Date().toISOString(), theme: theme(), text: texts(),
    days: days.map(dayInfo).filter(Boolean), photos: [...photos.values()], random, picks, questions, onThisDay };
  return { json, paths };
}
const noneData = () => ({ v: 1, state: 'none', lang, made: new Date().toISOString(), theme: theme(), text: texts(),
  days: [], photos: [], random: [], picks: [], questions: [], onThisDay: [] });

// 中身が変わったかの目印（写真の中身までは見ない。写真が変わると置き場所が変わる）
function signature() {
  const rows = data.entries.filter((e) => hasPhoto(e) || e.section === 'value' || e.section === 'anniversary')
    .map((e) => [e.id, e.section, e.title, e.date, e.photo, e.author]);
  return JSON.stringify([lang, today(), data.couple?.id ?? data.couple, data.couple?.start_date, TH.pink, TH.navy, readPicks(), rows]);
}

/* ---------- 置く ---------- */
async function shrink(path) {
  const url = await store.photoUrl(path);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`photo ${r.status}`);
  return fitImage(await r.blob(), SIDE);
}
// うまく置けたら true（置けなかった写真があれば false。次に描きなおすときにもう一度ためす）
async function write() {
  if (data.couple === null) { await widgetShelf.save(noneData(), []); console.log('widget: no couple'); return true; }
  const { json, paths } = build();
  const have = new Set(await widgetShelf.files());
  const failed = new Set();
  let added = 0;
  for (const [file, path] of paths) {
    if (have.has(file)) continue;
    try { await widgetShelf.put(file, await shrink(path)); added++; } catch (e) { failed.add(file); console.warn('widget photo:', e?.message || e); }
  }
  if (failed.size) {
    // 置けなかった写真は、まとめから外す
    const gone = new Set(json.photos.filter((p) => failed.has(p.file)).map((p) => p.id));
    json.photos = json.photos.filter((p) => !gone.has(p.id));
    json.random = json.random.filter((id) => !gone.has(id));
    json.picks = json.picks.filter((id) => !gone.has(id));
    json.onThisDay = json.onThisDay.map((x) => ({ ...x, items: x.items.filter((i) => !gone.has(i.id)) })).filter((x) => x.items.length);
  }
  await widgetShelf.save(json, json.photos.map((p) => p.file));
  console.log(`widget: ${json.photos.length} photos (${added} new${failed.size ? `, ${failed.size} failed` : ''}), ${json.days.length} days`);
  return !failed.size;
}

let timer = 0, busy = false, again = false, lastSig = '';
async function run() {
  if (busy) { again = true; return; }
  if (!store?.user() || data.couple === undefined) return;
  const sig = signature();
  if (sig === lastSig) return;
  busy = true;
  try { if (await write()) lastSig = sig; } catch (e) { console.warn('widget:', e?.message || e); }
  finally {
    busy = false;
    if (again) { again = false; run(); }
  }
}
// 画面を描きなおすたびに呼ぶ（shell.js）。少し待ってから、中身が変わっていたときだけ書く
export function updateWidgets() {
  if (!widgetShelf) return;
  clearTimeout(timer);
  timer = setTimeout(run, 1200);
}
// ログアウトしたとき（shell.js）：ウィジェットの中身を消す
export async function clearWidgets() {
  if (!widgetShelf) return;
  clearTimeout(timer); lastSig = '';
  try { await widgetShelf.clear(); } catch (e) { console.warn('widget clear:', e?.message || e); }
}
