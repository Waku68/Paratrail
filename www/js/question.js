// 今日の質問：VALUES のお題の例から、日ごとに1つ（VALUES の画面の上と、ホーム画面のウィジェット。設計書 §7.4）。
// ふたりで同じ日には同じお題になるように、日付と今のふたりの ID だけで決める（答えたかどうかでは変えない。答えても、その日のお題はそのまま）。
// お題の字は、その人の言語のまま（言語がちがうふたりは字がちがう。答えは VALUES と同じく、お題の字で並べる）。
import { T } from './i18n.js';
import { data, me } from './state.js';
import { daysBetween } from './dates.js';

// お題の例（VALUES の「お題を足す」でもえらべる）。えらんだときの言語のまま保存する
export const EXAMPLES = [
  'values.example1', 'values.example2', 'values.example3', 'values.example4', 'values.example5', 'values.example6', 'values.example7', 'values.example8',
  'values.example9', 'values.example10', 'values.example11', 'values.example12', 'values.example13', 'values.example14', 'values.example15', 'values.example16',
  'values.example17', 'values.example18', 'values.example19', 'values.example20', 'values.example21', 'values.example22', 'values.example23', 'values.example24',
  'values.example25', 'values.example26', 'values.example27', 'values.example28', 'values.example29', 'values.example30', 'values.example31', 'values.example32',
];

// ふたりごとに始まりをずらす（どのふたりも同じ日に同じお題、にならないように）
function offset(id) {
  let n = 0;
  for (const c of String(id || '')) n = (n * 31 + c.codePointAt(0)) % 100003;
  return n;
}
// その日（'YYYY-MM-DD'）のお題の字
export function questionOn(date) {
  const k = daysBetween('2026-01-01', date) + offset(data.couple?.id);
  return T(EXAMPLES[((k % EXAMPLES.length) + EXAMPLES.length) % EXAMPLES.length]);
}
// そのお題に、自分・相手が答えたか
export function answered(topic) {
  const rows = data.entries.filter((e) => e.section === 'value' && e.title === topic);
  return { me: rows.find((e) => e.author === me()) || null, partner: rows.find((e) => e.author !== me()) || null };
}
