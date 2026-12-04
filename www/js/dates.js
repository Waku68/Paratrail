// 日付の計算と表示。日付は 'YYYY-MM-DD' の文字で持つ。
import { lang, T } from './i18n.js';

// 月と曜日の短い名前（「ふだんは英語」のキー）
const MONTHS = ['dates.month1', 'dates.month2', 'dates.month3', 'dates.month4', 'dates.month5', 'dates.month6', 'dates.month7', 'dates.month8', 'dates.month9', 'dates.month10', 'dates.month11', 'dates.month12'];
const WEEK = ['dates.weekday0', 'dates.weekday1', 'dates.weekday2', 'dates.weekday3', 'dates.weekday4', 'dates.weekday5', 'dates.weekday6'];
const monthShort = (m) => T(MONTHS[m - 1]);
const weekdayShort = (d) => T(WEEK[d]);

const pad = (n) => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
const today = () => { const d = new Date(); return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const utc = (s) => { const { y, m, d } = parse(s); return Date.UTC(y, m - 1, d); };
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
const dots = (s) => s.replaceAll('-', '.');
// 月日（日本語は 12月4日、英語は Dec 4）。言語ごとの書き方は Intl にまかせる
const md = (s) => { const { m, d } = parse(s); return new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, m - 1, d))); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// start から数えて k か月後の日付（月末は丸める）
function addMonths(start, k) {
  const s = parse(start);
  const y = s.y + Math.floor((s.m - 1 + k) / 12);
  const m = ((s.m - 1 + k) % 12) + 1;
  return ymd(y, m, Math.min(s.d, lastDay(y, m)));
}
// 次に来る「月ごとの記念日」。今日が当日なら今日を返す。
export function nextMonthly(start, t) {
  const s = parse(start), n = parse(t);
  let months = (n.y - s.y) * 12 + (n.m - s.m);
  if (addMonths(start, months) < t) months++;
  return { date: addMonths(start, months), months };
}
function nextYearly(start, t) {
  const s = parse(start), n = parse(t);
  let years = n.y - s.y;
  if (addMonths(start, years * 12) < t) years++;
  return { date: addMonths(start, years * 12), years };
}
// 記念日の長さ（1年3ヶ月・2周年 など）
export const spanLabel = (months) => {
  const y = Math.floor(months / 12), m = months % 12;
  if (m === 0) return T('dates.spanYears', { n: y });
  if (!y) return T('unit.months', { n: m });
  return T('dates.spanYearsMonths', { years: T('unit.years', { n: y }), months: T('unit.months', { n: m }) });
};

function addDays(s, n) {
  const d = new Date(utc(s) + n * 864e5);
  return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export { monthShort, weekdayShort, pad, ymd, parse, today, utc, dots, md, plural, lastDay, addMonths, nextYearly, addDays };
