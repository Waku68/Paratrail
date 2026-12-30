// 紹介ページの動き：日付を変えると日数とテープが変わる・色を着がえる。何も保存しない・どこにも送らない。
// 日付の計算はアプリの www/js/calendar.js と同じ数え方（変えたらここも直す）。
{
  const $ = (id) => document.getElementById(id), text = JSON.parse($('text').textContent);
  const pad = (n) => String(n).padStart(2, '0'), ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const parse = (s) => s.split('-').map(Number), utc = (s) => { const [y, m, d] = parse(s); return Date.UTC(y, m - 1, d); };
  const between = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const addMonths = (s, k) => { const [y, m, d] = parse(s), Y = y + Math.floor((m - 1 + k) / 12), M = ((m - 1 + k) % 12) + 1; return ymd(Y, M, Math.min(d, lastDay(Y, M))); };
  const today = () => { const d = new Date(); return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // いちばん近い記念日（100日ごと・月ごと・年ごと）
  function next(start, t, n) {
    if (!between(start, t)) return text.start;
    const hundred = Math.ceil(n / 100) * 100;
    let k = (parse(t)[0] - parse(start)[0]) * 12 + parse(t)[1] - parse(start)[1];
    if (addMonths(start, k) < t) k++;
    const month = { d: between(t, addMonths(start, k)), y: Math.floor(k / 12), m: k % 12 };
    const byDay = { n: hundred.toLocaleString('en-US'), d: hundred - n };
    const kind = !month.m ? 'years' : month.y ? 'months' : 'monthsOnly', v = { ...month, n: month.y };
    const cap = (s) => `x${s[0].toUpperCase()}${s.slice(1)}`;
    // 同じ日なら、年 → 100日 → 月の順に大事にする
    const [name, val] = byDay.d < month.d || (byDay.d === month.d && kind !== 'years') ? ['days', byDay] : [kind, v];
    return val.d ? fill(text[name], val) : fill(text.today, { x: fill(text[cap(name)], val) });
  }

  let shown = 0, run = 0;
  const put = (n) => { shown = n; $('n').textContent = n; $('n').parentElement.style.setProperty('--len', String(n).length); };
  function roll(to) {
    const id = ++run, from = shown, t0 = performance.now();
    if (calm.matches || document.hidden) return put(to);
    const step = (t) => { if (id !== run) return; const p = Math.min(1, Math.max(0, (t - t0) / 700)); put(Math.round(from + (to - from) * (1 - (1 - p) ** 4))); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function draw(first) {
    const start = $('since').value, t = today();
    if (!start || start > t || start < $('since').min) return;   // 書きかけの日付では動かさない
    const n = between(start, t) + ($('one').checked ? 1 : 0);
    if (first === true) put(n); else roll(n);
    const s = next(start, t, n);
    $('next').textContent = s;
    document.querySelector('.again').textContent = Array(11).fill(s).join('　✦　').replace(/^/, '　✦　');
  }
  $('since').max = today();
  $('since').addEventListener('input', draw); $('one').addEventListener('change', draw);
  draw(true);

  for (const b of document.querySelectorAll('button[data-tint]')) b.addEventListener('click', () => {
    document.documentElement.dataset.tint = b.dataset.tint;
    for (const x of document.querySelectorAll('button[data-tint]')) x.setAttribute('aria-pressed', x === b);
    $('home').src = `../img/home-${b.dataset.tint}.webp`;
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--pink').trim();
  });
}
