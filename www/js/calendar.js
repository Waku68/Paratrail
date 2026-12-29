// 日付の計算（画面にも言語にもさわらない。Node のテストからも使う）。日付は 'YYYY-MM-DD' の文字で持つ。
// 記念日の通知（supabase/functions/_shared/anniv.js）も同じ数え方をする。ここを変えたら、あちらも直す（notify-text.test が全部の日でくらべる）。
const pad = (n) => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
const utc = (s) => { const { y, m, d } = parse(s); return Date.UTC(y, m - 1, d); };
const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
// 付き合いはじめた日から t までの日数。fromOne：はじめの日を 1 日めと数える（ふたりの設定 couples.count_from_one）。はじめの日より前は、どちらでも同じ
const dayNumber = (start, t, fromOne) => { const n = daysBetween(start, t); return fromOne && n >= 0 ? n + 1 : n; };
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// start から数えて k か月後の日付（月末は丸める）
function addMonths(start, k) {
  const s = parse(start);
  const y = s.y + Math.floor((s.m - 1 + k) / 12);
  const m = ((s.m - 1 + k) % 12) + 1;
  return ymd(y, m, Math.min(s.d, lastDay(y, m)));
}
// 次に来る「月ごとの記念日」。今日が当日なら今日を返す。
function nextMonthly(start, t) {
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

export { pad, ymd, parse, utc, daysBetween, dayNumber, lastDay, addMonths, nextMonthly, nextYearly };
