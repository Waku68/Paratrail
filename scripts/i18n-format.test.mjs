// 文言の組み立て（www/js/i18n-format.js）の確かめ。node --test scripts/i18n-format.test.mjs
// 本物の辞書（www/i18n/*.json）を使って、手で直した文（数で形が変わるもの・要素をはさむもの）が
// 置きかえる前の tr('…', '…') と同じ文字になることを見る。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { format, parts, placeholders, lookup } from '../www/js/i18n-format.js';

const dict = Object.fromEntries(['ja', 'en'].map((l) => [l, JSON.parse(readFileSync(new URL(`../www/i18n/${l}.json`, import.meta.url), 'utf8'))]));
const T = (lang, key, params) => {
  const s = dict[lang][key];
  assert.ok(s != null, `キーがない：${lang} ${key}`);
  return format(s, params, lang);
};
// 置きかえる前の英語の数の書き方（dates.js の plural と同じ）
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

test('差しこみ：ふつう・ないもの・1回だけ置きかえる', () => {
  assert.equal(format('そのまま', undefined, 'ja'), 'そのまま');
  assert.equal(format('{name}から', { name: 'はる' }, 'ja'), 'はるから');
  assert.equal(format('{a}と{b}', { a: 1 }, 'ja'), '1と{b}');
  // 差しこんだ値の中の {…} や $& は、そのまま（もう一度読まない）
  assert.equal(format('{a}{b}', { a: '{b}', b: '$&' }, 'en'), '{b}$&');
  // 0 も差しこむ
  assert.equal(format('{n}', { n: 0 }, 'en'), '0');
});

test('数で形が変わる：英語は 1 だけ単数、日本語は 1 つの形', () => {
  for (const n of [0, 1, 2, 11]) {
    assert.equal(T('en', 'unit.days', { n }), plural(n, 'day'));
    assert.equal(T('en', 'unit.years', { n }), plural(n, 'year'));
    assert.equal(T('ja', 'unit.days', { n }), `${n}日`);
    assert.equal(T('ja', 'unit.years', { n }), `${n}年`);
  }
  // n がないときは other
  assert.equal(format({ one: 'one', other: 'other' }, {}, 'en'), 'other');
  assert.equal(format({ other: '{n}件' }, { n: 1 }, 'ja'), '1件');
});

test('手で直した文が、前と同じ文字になる', () => {
  for (const n of [1, 2]) {
    const date = 'Dec 4';
    assert.equal(T('en', 'anniv.daysUntilDate', { date, days: T('en', 'unit.days', { n }) }), `${plural(n, 'day')} until ${date}.`);
    assert.equal(T('ja', 'anniv.daysUntilDate', { date: '12月4日', days: T('ja', 'unit.days', { n }) }), `12月4日まで、あと${n}日。`);
    assert.equal(T('en', 'anniv.nextYearly', { years: T('en', 'unit.years', { n }), date, days: T('en', 'unit.days', { n: 3 }) }), `3 days until ${plural(n, 'year')} (${date}).`);
    assert.equal(T('en', 'anniv.titleYears', { title: 'Trip', years: T('en', 'unit.years', { n }) }), `Trip (${plural(n, 'year')})`);
    assert.equal(T('ja', 'keepsake.yearsSince', { title: '旅', years: T('ja', 'unit.years', { n }) }), `「旅」から ${n}年`);
    assert.equal(T('ja', 'home.yearsSince', { title: '旅', years: T('ja', 'unit.years', { n }) }), `「旅」から${n}年`);
    assert.equal(T('en', 'home.yearsSince', { title: 'Trip', years: T('en', 'unit.years', { n }) }), `${plural(n, 'year')} since "Trip"`);
    assert.equal(T('en', 'home.yearsAgo', { n }), n === 1 ? 'A year ago' : `${n} years ago`);
    assert.equal(T('ja', 'home.yearsAgo', { n }), `${n}年前の今ごろ`);
    assert.equal(T('en', 'more.heightRows', { n }), `Height: ${n} ${n === 1 ? 'row' : 'rows'}`);
    assert.equal(T('en', 'forms.photosLoadFailed', { n }), `Couldn't load ${n} photo${n > 1 ? 's' : ''}`);
    // 日本語はあと何枚、英語は上限（使わない差しこみがあってもよい）
    assert.equal(T('en', 'forms.morePhotosCount', { n, left: 6 - n, max: 6 }), `${n} photo${n > 1 ? 's' : ''} (up to 6)`);
    assert.equal(T('ja', 'forms.morePhotosCount', { n, left: 6 - n, max: 6 }), `${n}枚（あと${6 - n}枚まで）`);
  }
  assert.equal(T('ja', 'home.aroundMonth', { month: '2024.08' }), '2024.08 ごろ');
  assert.equal(T('en', 'home.aroundMonth', { month: '2024.08' }), '2024.08');
  assert.equal(T('en', 'forms.pleaseChoose', { label: 'Mood' }), 'Please choose "Mood".');
  assert.equal(T('ja', 'forms.pleaseFillIn', { label: '題' }), '「題」を書いてください。');
  assert.equal(T('en', 'moodChart.averageNote', { level: 'Good', levelLower: 'good' }), 'of 5 · mostly good');
  assert.equal(T('ja', 'moodChart.averageNote', { level: 'いい', levelLower: 'いい' }), '5段階で・いい寄り');
  assert.equal(T('ja', 'moodChart.level1'), 'とても\nつらい');
  // 復元の確認（画面のテストは日本語のときしか通らない）
  const counts = (l) => T(l, 'settings.restoreCounts', { entries: 3, moods: 1, comments: 0 });
  assert.equal(T('en', 'settings.restoreWill', { counts: counts('en') }), '3 entries, 1 moods, 0 comments will be restored. Nothing that exists now will change.');
  assert.equal(T('ja', 'settings.restoreWill', { counts: counts('ja') }), '記録 3件、気分 1件、ひとこと 0件を戻します。いまある記録は変わりません。');
  assert.equal(T('en', 'settings.othersRestore', { n: 2 }), '2 item(s) written by your partner have to be restored from their device.');
  // エラーの原文は文に差しこまない（画面には出さず、ログにだけ残す。www/js/errors.js）
  for (const l of ['ja', 'en']) for (const key of ['shell.loadFailed', 'keepsake.imageFailed']) {
    assert.doesNotMatch(T(l, key, { error: 'zqx' }), /zqx|\{/);
  }
});

test('長さの書き方（7b）：前の lang === \'en\' の分かれ道と同じ文字', () => {
  // dates.js の spanLabel（2周年・1年3ヶ月・3ヶ月）
  for (const y of [1, 2]) {
    assert.equal(T('en', 'dates.spanYears', { n: y }), plural(y, 'year'));
    assert.equal(T('ja', 'dates.spanYears', { n: y }), `${y}周年`);
    for (const m of [1, 3]) {
      const span = (l) => T(l, 'dates.spanYearsMonths', { years: T(l, 'unit.years', { n: y }), months: T(l, 'unit.months', { n: m }) });
      assert.equal(span('en'), `${plural(y, 'year')} ${plural(m, 'month')}`);
      assert.equal(span('ja'), `${y}年${m}ヶ月`);
    }
  }
  for (const m of [1, 11]) {
    assert.equal(T('en', 'unit.months', { n: m }), plural(m, 'month'));
    assert.equal(T('ja', 'unit.months', { n: m }), `${m}ヶ月`);
  }
  // mood-chart.js の spanText（〜くらい）
  for (const n of [1, 3]) {
    assert.equal(T('en', 'moodChart.aboutDays', { n }), `~${plural(n, 'day')}`);
    assert.equal(T('en', 'moodChart.aboutWeeks', { n }), `~${plural(n, 'week')}`);
    assert.equal(T('en', 'moodChart.aboutMonths', { n }), `~${plural(n, 'month')}`);
    assert.equal(T('ja', 'moodChart.aboutWeeks', { n }), `${n}週間くらい`);
  }
  assert.equal(T('en', 'moodChart.aboutYears', { n: 1.2 }), '~1.2 yrs');
  assert.equal(T('ja', 'moodChart.aboutYears', { n: 1 }), '1年くらい');
  // 決まった種類と色のテーマ（日本語は保存する値・前の jp と同じ）
  assert.equal(T('ja', 'cats.drinks'), '飲み物');
  assert.equal(T('en', 'cats.drinks'), 'Drinks');
  assert.equal(T('ja', 'theme.sky'), 'そら');
  assert.equal(T('en', 'theme.sky'), 'SKY');
});

test('要素をはさむ（parts）：文字と要素の並び', () => {
  const tag = { node: 'tag' };
  const en = parts(dict.en['settings.sharedLead'], { tag }, 'en');
  assert.deepEqual(en, ['Your name and entries are visible to your partner, except things marked ', tag, ' (MOOD, SECRET).']);
  assert.equal(en[1], tag); // 同じ要素そのもの
  const ja = parts(dict.ja['settings.sharedLead'], { tag }, 'ja');
  assert.deepEqual(ja, ['名前や記録は相手にも見えます。', tag, ' のもの（MOOD・SECRET）だけは見えません。']);
  // 差しこみがないとき・先頭と最後の空の文字は入れない
  assert.deepEqual(parts('ただの文', undefined, 'ja'), ['ただの文']);
  assert.deepEqual(parts('{a}', { a: tag }, 'ja'), [tag]);
});

test('lookup：その言語 → 英語 → 日本語。数の形は、見つかった言語の決まりでえらぶ', () => {
  const d = { ja: { a: 'あ', j: 'にほんご' }, en: { a: 'A', unit: { one: 'DAY', other: 'DAYS' } } };
  assert.deepEqual(lookup(d, 'ja', 'a'), ['あ', 'ja']);
  assert.deepEqual(lookup(d, 'en', 'a'), ['A', 'en']);
  assert.deepEqual(lookup(d, 'en', 'j'), ['にほんご', 'ja']);
  assert.equal(lookup(d, 'ja', 'nope'), null);
  // 「ふだんは英語」のキー（en.json にだけある）を日本語の画面で使う：1 は DAY
  const [s, l] = lookup(d, 'ja', 'unit');
  assert.equal(l, 'en');
  assert.equal(format(s, { n: 1 }, l), 'DAY');
  assert.equal(format(s, { n: 2 }, l), 'DAYS');
  // 日本語の決まりでえらぶと、1 でも DAYS になってしまう（だから見つかった言語を返す）
  assert.equal(format(s, { n: 1 }, 'ja'), 'DAYS');
});

test('placeholders：差しこみの名前を、重ねずに並べる', () => {
  assert.deepEqual(placeholders('{b}と{a}と{b}'), ['{a}', '{b}']);
  assert.deepEqual(placeholders({ one: '{n} photo (up to {max})', other: '{n} photos (up to {max})' }), ['{max}', '{n}']);
  assert.deepEqual(placeholders('なし'), []);
});
