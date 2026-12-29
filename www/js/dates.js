// 日付の表示（計算は calendar.js）。日付は 'YYYY-MM-DD' の文字で持つ。
import { lang, T } from './i18n.js';
import { pad, ymd, parse, utc, daysBetween, dayNumber, lastDay, addMonths, nextMonthly, nextYearly } from './calendar.js';

// 月と曜日の短い名前（「ふだんは英語」のキー）
const MONTHS = ['dates.month1', 'dates.month2', 'dates.month3', 'dates.month4', 'dates.month5', 'dates.month6', 'dates.month7', 'dates.month8', 'dates.month9', 'dates.month10', 'dates.month11', 'dates.month12'];
const WEEK = ['dates.weekday0', 'dates.weekday1', 'dates.weekday2', 'dates.weekday3', 'dates.weekday4', 'dates.weekday5', 'dates.weekday6'];
const monthShort = (m) => T(MONTHS[m - 1]);
const weekdayShort = (d) => T(WEEK[d]);

const today = () => { const d = new Date(); return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const dots = (s) => s.replaceAll('-', '.');
// 月日（日本語は 12月4日、英語は Dec 4）。言語ごとの書き方は Intl にまかせる
const md = (s) => { const { m, d } = parse(s); return new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, m - 1, d))); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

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

export { monthShort, weekdayShort, pad, ymd, parse, today, utc, daysBetween, dayNumber, dots, md, plural, lastDay, addMonths, nextMonthly, nextYearly, addDays };
