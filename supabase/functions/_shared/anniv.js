// 今日が記念日かと、通知の文（Phase 4。設計書 §6.1）。数え方は www/js/calendar.js、文は www/i18n と同じ：
//  ・付き合いはじめた日：月ごと（1ヶ月・1年3ヶ月・2周年）と、100日ごと（ふたりの設定で、はじめの日を 1 日めと数えることもある）
//  ・足した記念日：その日・毎年・100日ごと
// 文は notify-text.js（scripts/notify-text.mjs が www/i18n から作る。手で直さない）。
// 日付の計算は、アプリの画面と同じ答えになることを notify-text.test がくらべる。
import { TEXT } from './notify-text.js';

const parse = (s) => s.split('-').map(Number);
const utc = (s) => { const [y, m, d] = parse(s); return Date.UTC(y, m - 1, d); };
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// 今日が start からちょうど何か月めか（月末は丸める：1/31 の1か月後は 2/28）。ちがう日なら null
export function monthsOn(start, today) {
  const [y, m, d] = parse(start);
  const [ty, tm, td] = parse(today);
  const months = (ty - y) * 12 + (tm - m);
  return months > 0 && td === Math.min(d, lastDay(ty, tm)) ? months : null;
}
export const daysSince = (start, today) => Math.round((utc(today) - utc(start)) / 864e5);

// 文言。その言語になければ英語。数で形が変わるものは、その言語の決まりでえらぶ（www/js/i18n-format.js と同じ）
export function textIn(lang) {
  const l = TEXT[lang] ? lang : 'en';
  return (key, params) => {
    const s = TEXT[l][key];
    const form = typeof s === 'object' ? s[new Intl.PluralRules(l).select(params.n)] ?? s.other : s;
    return form.replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(params, k) ? String(params[k]) : m));
  };
}

const MOST_LINES = 4;     // 通知に出る行はかぎられる。長い題は切る（APNs の中身は 4KB まで）
const MOST_TITLE = 40;
const short = (s) => { const c = [...String(s ?? '').replace(/\s+/g, ' ').trim()]; return c.length > MOST_TITLE ? `${c.slice(0, MOST_TITLE - 1).join('')}…` : c.join(''); };

// { start, fromOne, days: [{ title, date }], today, lang } → 文の並び（何もない日は空）
export function messagesFor({ start, fromOne = false, days = [], today, lang }) {
  const T = textIn(lang);
  const years = (n) => T('unit.years', { n });
  const out = [];
  if (start) {
    const months = monthsOn(start, today), n = daysSince(start, today) + (fromOne ? 1 : 0);
    if (months) {
      const y = Math.floor(months / 12), m = months % 12;
      const span = m === 0 ? T('dates.spanYears', { n: y }) : !y ? T('unit.months', { n: m })
        : T('dates.spanYearsMonths', { years: years(y), months: T('unit.months', { n: m }) });
      out.push(T('anniv.todayIsOurAnniversary', { span }));
    }
    if (n > 0 && n % 100 === 0) out.push(T('notify.hundred', { days: T('unit.days', { n }) }));
  }
  for (const { title, date } of days) {
    if (!date) continue;
    const t = short(title), months = monthsOn(date, today), n = daysSince(date, today);
    if (n === 0) out.push(T('notify.theDay', { title: t }));
    else if (months && months % 12 === 0) out.push(T('notify.yearsSince', { title: t, years: years(months / 12) }));
    else if (n > 0 && n % 100 === 0) out.push(T('notify.hundredSince', { title: t, days: T('unit.days', { n }) }));
  }
  return out.slice(0, MOST_LINES);
}
