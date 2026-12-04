// 文言の組み立て（画面にもネットにもさわらない。Node のテストからも使う）。
// 文言の中の {名前} を差しこむ。数で形が変わるものは { "one": …, "other": … } と書き、params.n でえらぶ。

const PLACE = /\{(\w+)\}/g;

// 数で形が変わる文言なら、その言語の決まり（Intl.PluralRules）で1つえらぶ
function pick(s, params, lang) {
  if (s && typeof s === 'object') {
    const n = Number(params?.n);
    const form = Number.isFinite(n) ? new Intl.PluralRules(lang).select(n) : 'other';
    return s[form] ?? s.other;
  }
  return s;
}

// 差しこみは1回で置きかえる（差しこんだ値の中の {…} や $& を、もう一度読まないように）
function format(s, params, lang) {
  const text = pick(s, params, lang);
  if (!params) return text;
  return text.replace(PLACE, (m, k) => (Object.hasOwn(params, k) ? String(params[k]) : m));
}

// 差しこみに画面の部品（要素）を入れたいとき：文字と部品の並びにして返す（h() の子にそのまま渡せる）
function parts(s, params, lang) {
  const text = pick(s, params, lang);
  const out = [];
  let last = 0;
  for (const m of text.matchAll(PLACE)) {
    out.push(text.slice(last, m.index));
    out.push(Object.hasOwn(params || {}, m[1]) ? params[m[1]] : m[0]);
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out.filter((x) => x !== '');
}

// 文言の中の差しこみの名前（i18n-check で、言語どうしでそろっているかを見る）
const placeholders = (s) => [...new Set((typeof s === 'object' ? Object.values(s).join(' ') : s).match(PLACE) || [])].sort();

// キーをさがす：その言語 → 英語 → 日本語。[文言, 見つかった言語] を返す（ないときは null）。
// 「ふだんは英語」のキー（keys.json の english）は en.json にだけあるので、どの言語でも英語が出る。
// 数で形が変わる文は、見つかった言語の決まりでえらぶ（日本語の画面で英語の DAY／DAYS をえらぶときも、英語の決まりで）
function lookup(dict, lang, key) {
  for (const l of [lang, 'en', 'ja']) {
    const s = dict[l]?.[key];
    if (s != null) return [s, l];
  }
  return null;
}

export { format, parts, placeholders, lookup };
