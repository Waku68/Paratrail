// 文言の確かめ（GitHub Actions で毎回。設計書 §3.7、locales/README.md）。
//   node scripts/i18n-check.mjs                       確かめる
//   node scripts/i18n-check.mjs --record en key …     en の訳を直したキーについて「訳したときの日本語」を控える
//   node scripts/i18n-check.mjs --record en --all     en の全部のキーを控える（言語を足した・全部を訳しなおしたとき）
//
// 見ること：
//  ・keys.json：どのキーにも説明がある。差しこみ（params）にも説明がある。知らない欄がない
//  ・「ふだんは英語」のキー（english: true）は en.json にだけある。それ以外のキーは、どの言語にもある
//  ・文言の差しこみ {name} は keys.json の params の中にある（言語ごとに、使わないものがあってもよい）。数で形が変わる文は params に n がある
//  ・コードに書いてあるキーは全部ある。使っていないキーは残っていない。T('key', { … }) の呼び出しが、文言の差しこみを全部わたしている
//  ・訳が古くないか：日本語を変えたキーは、ほかの言語の「訳したときの日本語」（locales/from-ja/<言語>.json）とちがうので知らせる
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { placeholders } from '../www/js/i18n-format.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const rel = (p) => relative(root, p).replace(/\\/g, '/');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const writeJson = (p, v) => writeFileSync(p, JSON.stringify(v, null, 2) + '\n');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const I18N = join(root, 'www/i18n');
const LANGS = readdirSync(I18N).filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5)).sort((a, b) => (a === 'ja' ? -1 : b === 'ja' ? 1 : a.localeCompare(b)));
const dict = Object.fromEntries(LANGS.map((l) => [l, readJson(join(I18N, `${l}.json`))]));
const keys = readJson(join(root, 'locales/keys.json'));
const FROM = join(root, 'locales/from-ja');
const fromFile = (l) => join(FROM, `${l}.json`);
const from = Object.fromEntries(LANGS.filter((l) => l !== 'ja').map((l) => [l, existsSync(fromFile(l)) ? readJson(fromFile(l)) : {}]));
const isEnglish = (k) => keys[k]?.english === true;
const translated = (k) => !isEnglish(k); // 訳すキー（日本語が元）

// ---------- 控える ----------
const ri = process.argv.indexOf('--record');
if (ri >= 0) {
  const l = process.argv[ri + 1];
  const list = process.argv.slice(ri + 2);
  if (!l || l === 'ja' || !dict[l]) { console.error('使い方：--record <言語> <キー …> または --record <言語> --all'); process.exit(2); }
  const want = list.includes('--all') ? Object.keys(dict[l]).filter(translated) : list;
  if (!want.length) { console.error('控えるキーを書いてください（全部なら --all）'); process.exit(2); }
  const rec = from[l];
  for (const k of want) {
    if (dict.ja[k] == null || dict[l][k] == null || !translated(k)) { console.error(`控えられない（日本語か ${l} にない、または「ふだんは英語」）：${k}`); process.exit(2); }
    rec[k] = dict.ja[k];
  }
  // なくなったキーの控えは消す。並びは日本語のファイルにそろえる
  const out = {};
  for (const k of Object.keys(dict.ja)) if (rec[k] != null && dict[l][k] != null && translated(k)) out[k] = rec[k];
  mkdirSync(FROM, { recursive: true });
  writeJson(fromFile(l), out);
  console.log(`${rel(fromFile(l))} に ${want.length} 件控えた`);
  process.exit(0);
}

// ---------- 確かめる ----------
const errors = [];
const bad = (msg) => errors.push(msg);

// keys.json
const PLURAL_FORMS = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);
for (const [k, v] of Object.entries(keys)) {
  if (!/^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9]+)+$/.test(k)) bad(`キーの形がおかしい：${k}`);
  for (const f of Object.keys(v)) if (!['desc', 'params', 'english'].includes(f)) bad(`keys.json の知らない欄：${k}.${f}`);
  if (typeof v.desc !== 'string' || !v.desc.trim()) bad(`説明がない：${k}`);
  // 道具で作った仮の説明（「…（entries.js の draw）」）のままにしない
  else if (/（[\w/.-]+\.js( の \w+)?）$/.test(v.desc)) bad(`説明が仮のまま：${k}：${v.desc}`);
  if ('english' in v && v.english !== true) bad(`english は true のときだけ書く：${k}`);
  for (const [p, d] of Object.entries(v.params || {})) {
    if (typeof d !== 'string' || !d.trim()) bad(`差しこみの説明がない：${k} {${p}}`);
    else if (/^コードでは/.test(d)) bad(`差しこみの説明が仮のまま：${k} {${p}}：${d}`);
  }
}

// 言語のファイル
const all = new Set(LANGS.flatMap((l) => Object.keys(dict[l])));
for (const k of all) if (!keys[k]) bad(`keys.json に説明がない：${k}`);
for (const k of Object.keys(keys)) {
  const params = new Set(Object.keys(keys[k].params || {}));
  const where = isEnglish(k) ? ['en'] : LANGS;
  for (const l of LANGS) {
    const has = dict[l][k] != null;
    if (where.includes(l) && !has) bad(`${l}.json にない：${k}`);
    if (!where.includes(l) && has) bad(`「ふだんは英語」のキーが ${l}.json にある（en.json にだけ書く）：${k}`);
  }
  const usedParams = new Set();
  for (const l of where) {
    const s = dict[l][k];
    if (s == null) continue;
    if (typeof s === 'object') {
      if (Array.isArray(s) || typeof s.other !== 'string') bad(`数で形が変わる文に other がない：${l} ${k}`);
      for (const f of Object.keys(s)) if (!PLURAL_FORMS.has(f)) bad(`数の形の名前がおかしい：${l} ${k}.${f}`);
      if (!params.has('n')) bad(`数で形が変わる文なのに params に n がない：${k}`);
    } else if (typeof s !== 'string') bad(`文言が文字でない：${l} ${k}`);
    for (const p of placeholders(s)) {
      const name = p.slice(1, -1);
      usedParams.add(name);
      if (!params.has(name)) bad(`keys.json の params にない差しこみ：${l} ${k} ${p}`);
    }
  }
  for (const p of params) if (!usedParams.has(p) && !(p === 'n' && where.some((l) => typeof dict[l][k] === 'object'))) bad(`どの言語でも使っていない差しこみ（keys.json）：${k} {${p}}`);
}

// 訳が古くないか（日本語が元のキーだけ）
for (const l of LANGS.filter((x) => x !== 'ja')) {
  const rec = from[l];
  for (const k of Object.keys(dict[l]).filter(translated)) {
    if (dict.ja[k] == null) continue;
    if (!(k in rec)) bad(`訳したときの日本語が控えていない：${l} ${k}（訳を確かめたら --record ${l} ${k}）`);
    else if (!same(rec[k], dict.ja[k])) bad(`日本語が変わったので、${l} の訳が古いかもしれない：${k}\n    訳したとき：${JSON.stringify(rec[k])}\n    いま　　　：${JSON.stringify(dict.ja[k])}\n    （${l} を直したら --record ${l} ${k}）`);
  }
  for (const k of Object.keys(rec)) if (dict[l][k] == null || !translated(k)) bad(`使っていない控え：${rel(fromFile(l))} ${k}（--record ${l} --all で消える）`);
}

// ---------- コード ----------
// 文字列リテラルを1つ読む（テンプレートの ${…} は入れ子を数えて飛ばす）
function readString(src, i) {
  const q = src[i];
  let j = i + 1;
  while (j < src.length) {
    const c = src[j];
    if (c === '\\') { j += 2; continue; }
    if (c === q) return j + 1;
    if (q === '`' && c === '$' && src[j + 1] === '{') {
      let depth = 1, k = j + 2;
      while (k < src.length && depth) {
        const d = src[k];
        if (d === "'" || d === '"' || d === '`') { k = readString(src, k); continue; }
        if (d === '{') depth++;
        else if (d === '}') depth--;
        k++;
      }
      j = k; continue;
    }
    j++;
  }
  throw new Error('文字列が閉じていない');
}
// i から、かっこの深さ 0 の , か閉じかっこまで（toClose のときは , では止まらない）
function readArg(src, i, toClose = false) {
  let depth = 0, j = i;
  while (j < src.length) {
    const c = src[j];
    if (c === "'" || c === '"' || c === '`') { j = readString(src, j); continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) { if (!depth) return j; depth--; }
    else if (c === ',' && !depth && !toClose) return j;
    j++;
  }
  return j;
}
const NS = new Set(Object.keys(keys).map((k) => k.split('.')[0]));
const KEY_LIT = /'([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+)'/g;
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
// 確かめ用の画面（js/check.js）とログの仕組み（js/log.js）は文言のキーを使わない。pages/ の下の同じ名前のファイルはのぞかない
const code = walk(join(root, 'www/js')).filter((p) => p.endsWith('.js') && !/[\\/]www[\\/]js[\\/](check|log)\.js$/.test(p));
code.push(join(root, 'supabase/functions/_shared/anniv.js'));   // 通知の文（サーバーで作る。scripts/notify-text.mjs が写す）
const used = new Set();
for (const f of code) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(KEY_LIT)) {
    if (!NS.has(m[1].split('.')[0])) continue;
    used.add(m[1]);
    if (!keys[m[1]]) bad(`コードのキーが辞書にない：${rel(f)}：${m[1]}`);
  }
  // T('key', { a, b: … }) の差しこみの名前
  for (const m of src.matchAll(/(?<![\w$.])Tn?\(/g)) {
    const a = m.index + m[0].length;
    const e1 = readArg(src, a);
    const ks = [...src.slice(a, e1).matchAll(KEY_LIT)].map((x) => x[1]).filter((k) => keys[k]);
    if (!ks.length) continue; // T(k)：表から（キーは表に書いてある）
    const names = new Set();
    if (src[e1] === ',') {
      let o = e1 + 1;
      while (/\s/.test(src[o])) o++;
      if (src[o] !== '{') { bad(`差しこみは { 名前: 値 } でわたす：${rel(f)}：${ks.join(' / ')}`); continue; }
      const end = readArg(src, o + 1, true);
      let p = o + 1;
      while (p < end) {
        const q = readArg(src, p);
        const name = src.slice(p, q).trim().match(/^(\w+)/)?.[1];
        if (name) names.add(name);
        p = q + 1;
      }
    }
    const line = src.slice(0, m.index).split('\n').length;
    for (const k of ks) {
      const where = isEnglish(k) ? ['en'] : LANGS;
      const need = new Set(where.flatMap((l) => (dict[l][k] != null ? placeholders(dict[l][k]).map((p) => p.slice(1, -1)) : [])));
      if (where.some((l) => typeof dict[l][k] === 'object')) need.add('n');
      for (const n of need) if (!names.has(n)) bad(`差しこみをわたしていない：${rel(f)}:${line} ${k} {${n}}`);
      for (const n of names) if (!need.has(n)) bad(`文言で使っていない差しこみをわたしている：${rel(f)}:${line} ${k} {${n}}`);
    }
  }
}
for (const k of Object.keys(keys)) if (!used.has(k)) bad(`コードで使っていないキー：${k}`);

if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`\n${errors.length} 件の問題（言語：${LANGS.join('・')}、キー：${Object.keys(keys).length}）`);
  process.exit(1);
}
console.log(`OK（言語：${LANGS.join('・')}、キー：${Object.keys(keys).length}、うち「ふだんは英語」${Object.keys(keys).filter(isEnglish).length}）`);
