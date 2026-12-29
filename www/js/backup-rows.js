// バックアップのファイルから読んだ行の形を確かめる（画面にも言語にもさわらない。Node のテスト scripts/backup-rows.test.mjs からも使う）。
// ファイルはだれでも作れるので、中身はそのまま信じない。形は、データベースの決まり（supabase/migrations の entries・moods・comments）にそろえる：
//  ・なくても記録になる欄（日付・場所・曲など）がおかしければ、その欄だけ空にして、書いた文は残す
//  ・それがないと成り立たない欄（ID・だれの・どこの・気分の日付と高さ）がおかしければ、その行は入れない
import { parse, ymd, utc } from './calendar.js';

const SECTIONS = ['place', 'like', 'wish', 'gift', 'dislike', 'value', 'anniversary', 'hero', 'secret'];
const str = (v) => (typeof v === 'string' ? v : '');
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);
// 本当にある日付か（2026-02-31 はちがう）
function isDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const { y, m, d } = parse(v), t = new Date(utc(v));
  return y >= 1000 && ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()) === ymd(y, m, d);
}
const isTime = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[T ][\d:.]+(Z|[+-]\d{2}(:?\d{2})?)$/.test(v) && !Number.isNaN(Date.parse(v));
const isNum = (v, max) => typeof v === 'number' && Math.abs(v) <= max;
// 曲・写真の作者：文字と数だけの、浅いもの
const flat = (o) => (isObj(o) ? Object.fromEntries(Object.entries(o).filter(([, v]) => v === null || ['string', 'number', 'boolean'].includes(typeof v))) : null);
// もとの行にある欄だけを直す（ない欄は足さない）
const fix = (row, rules) => ({ ...row, ...Object.fromEntries(Object.entries(rules).filter(([k]) => row[k] !== undefined).map(([k, f]) => [k, f(row[k])])) });
const time = (v) => (isTime(v) ? v : new Date().toISOString());

function entry(r) {
  if (!isId(r.id) || !isId(r.author) || !SECTIONS.includes(r.section)) return null;
  const at = isNum(r.lat, 90) && isNum(r.lng, 180);
  return fix(r, { title: str, body: str, created_at: time,
    category: (v) => (typeof v === 'string' ? v : null),
    date: (v) => (isDate(v) ? v : null),
    lat: (v) => (at ? v : null), lng: (v) => (at ? v : null),
    place_id: (v) => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v) ? v : null),
    photo: (v) => (typeof v === 'string' ? v : null),
    more_photos: (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : null),
    song: flat, photo_credit: flat });
}
function mood(r) {
  if (!isId(r.id) || !isId(r.user_id) || !isDate(r.date) || !Number.isInteger(r.level) || r.level < 1 || r.level > 5) return null;
  return fix(r, { note: str, shared: (v) => v === true, created_at: time });
}
function comment(r) {
  if (!isId(r.id) || !isId(r.author) || !isId(r.entry_id) || typeof r.body !== 'string') return null;
  return fix(r, { created_at: time });
}

// { entries, moods, comments, dropped }。dropped：入れなかった行の数。記録の一覧がない・入れられる行が1つもなければ止める（読めないファイル）
function cleanBackup(b) {
  if (!Array.isArray(b?.entries)) throw new Error('entries');
  let all = 0;
  const pick = (list, f) => (Array.isArray(list) ? list : []).map((r) => { all++; return isObj(r) ? f(r) : null; }).filter(Boolean);
  const out = { entries: pick(b.entries, entry), moods: pick(b.moods, mood), comments: pick(b.comments, comment) };
  const kept = out.entries.length + out.moods.length + out.comments.length;
  if (all && !kept) throw new Error('rows');
  return { ...out, dropped: all - kept };
}

export { cleanBackup };
