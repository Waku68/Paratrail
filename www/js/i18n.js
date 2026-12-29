// 言語（日本語＋ボタンだけ英語・韓国語＋ボタンだけ英語・全部英語）。はじめは端末の言語に合わせ、設定で変えたら、この端末だけに覚えておく。
// 画面の文言はキーで書く：T('settings.language')。文言は www/i18n/<言語>.json、キーの説明は locales/keys.json（設計書 §3.7）。
// 関数の名前が T（大文字）なのは、画面のコードで t を「今日」や「文字」の変数名にたくさん使っているため（重ならないように）。
import { format, parts, lookup } from './i18n-format.js';
import { prefs } from './native.js';

const LANG_KEY = 'paratrail-lang';
const LANGS = ['ja', 'en', 'ko'];
// まだえらんでいなければ、端末の言語のうち、アプリにあるいちばん上のもの。どれもなければ英語（設計書 §8.8）
const deviceLang = () => (navigator.languages || [navigator.language]).map((l) => String(l).toLowerCase().split('-')[0]).find((l) => LANGS.includes(l)) || 'en';
const saved = prefs.get(LANG_KEY);
let lang = LANGS.includes(saved) ? saved : deviceLang();
document.documentElement.lang = lang;

// 言語のファイルは、最初に1回だけ読む（アプリに入っているので速い）。読めなければ、真っ白にせずに理由を出す
const dict = {};
try {
  await Promise.all(LANGS.map(async (l) => {
    const r = await fetch(new URL(`../i18n/${l}.json`, import.meta.url));
    if (!r.ok) throw new Error(`${l}.json: ${r.status}`);
    dict[l] = await r.json();
  }));
} catch (e) {
  const app = document.getElementById('app');
  if (app) app.textContent = `言語のファイルを読めませんでした / Couldn't load the language files (${e.message || e})`;
  throw e;
}

// その言語になければ英語、それもなければ日本語（くわしくは i18n-format.js の lookup）。どこにもないキーはエラーにする（テストで気づけるように）
function raw(key) {
  const found = lookup(dict, lang, key);
  if (!found) console.error(`i18n: キーがありません：${key}`);
  return found || [key, lang];
}
const T = (key, params) => { const [s, l] = raw(key); return format(s, params, l); };
// 差しこみに要素を入れるとき（文字と要素の並びを返す。h() の子にそのまま渡せる）
const Tn = (key, params) => { const [s, l] = raw(key); return parts(s, params, l); };

function setLang(v) {
  lang = LANGS.includes(v) ? v : 'en';
  prefs.set(LANG_KEY, lang);   // 保存できなくても今回は切りかえる
  document.documentElement.lang = lang;
}

export { lang, T, Tn, setLang };
