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

export { format, parts, placeholders };
