// リポジトリ全体の確かめ（GitHub Actions の Linux で毎回）。www・scripts・tests・supabase など
// ・JS の文法が正しいか（node --check）
// ・鍵らしいものがリポジトリに入っていないか
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  if (['node_modules', '.git', 'App.xcodeproj', 'public', 'DerivedData'].includes(n)) return [];
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const files = walk(root);
let bad = 0;

for (const f of files.filter((p) => /\.(m?js)$/.test(p))) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { bad++; console.error(`文法エラー：${f}\n${e.stderr}`); }
}
for (const f of files) {
  if (/\.(png|jpe?g|webp|gif|ico)$/i.test(f)) continue;
  const text = readFileSync(f, 'utf8');
  // 見出しのあとに、鍵の中身（base64 の長い文字）が続いていたら鍵とみなす（説明の文の中の見出しだけなら通す）
  if (/-----BEGIN (EC |RSA )?PRIVATE KEY-----\s*[A-Za-z0-9+/=]{40,}/.test(text)) { bad++; console.error(`鍵らしいものがあります：${f}`); }
  // 本物の Supabase のプロジェクト（20 文字の英数字の名前）と、その鍵を入れない。テストの代役（fake.supabase.co）は通す。
  // 形だけで見る（本物の値をここに書くと、それ自体が漏れになる）
  if (/\b[a-z0-9]{20}\.supabase\.co\b/.test(text)) { bad++; console.error(`本物の Supabase の URL らしいものがあります：${f}`); }
  if (/\bsb_(publishable|secret)_[A-Za-z0-9_-]{10,}/.test(text)) { bad++; console.error(`Supabase の鍵らしいものがあります：${f}`); }
  // 昔の形の鍵（anon・service_role）と、ログインの JWT。手元の Supabase の決まった鍵も入れない（テストは動かすたびに CLI から読む）
  if (/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(text)) { bad++; console.error(`JWT（Supabase の昔の形の鍵など）らしいものがあります：${f}`); }
  if (/VAPID_PUBLIC_KEY:\s*'[A-Za-z0-9_-]{20,}'/.test(text)) { bad++; console.error(`Web Push の鍵が入っています：${f}`); }
}
// 画面の文言はキーで書く（T('settings.language')）。日本語と英語を並べる昔の tr('…', '…') は戻さない（設計書 §3.7）
for (const f of files.filter((p) => /[\\/]www[\\/]js[\\/].*\.js$/.test(p))) {
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (/\btr\(/.test(line)) { bad++; console.error(`tr( が残っています（T('キー') で書く）：${f}:${i + 1}`); }
  });
}
// やめた通信先（地図・場所さがし・CDN。規約で公開するアプリに使えない・アプリに入れることにした）が戻っていないか（docs/phase3.md の 10）
for (const f of files.filter((p) => /[\\/]www[\\/]/.test(p) && !/[\\/]vendor[\\/]/.test(p) && /\.(js|css|html)$/.test(p))) {
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (/openstreetmap\.org|gsi\.go\.jp|unpkg\.com|esm\.sh|jsdelivr|cdnjs|fonts\.(googleapis|gstatic)\.com|itunes\.apple\.com|api\.deezer\.com|js-cdn\.music\.apple\.com/.test(line)) { bad++; console.error(`使わないことにした通信先があります：${f}:${i + 1}`); }
  });
}
// ライセンスの画面の一覧（www/vendor/licenses/index.json）に、アプリに入れているものが全部、同じ版で載っているか（設計書 §8.6）
{
  const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
  const list = json('www/vendor/licenses/index.json');
  const { esbuild, ...bundled } = json('scripts/vendor/package.json').devDependencies;   // esbuild は作る道具で、アプリには入らない
  for (const [name, version] of Object.entries({ ...json('package.json').dependencies, ...bundled })) {
    const x = list.find((l) => l.name === name.replace('@fontsource/', ''));
    if (x?.version !== version) { bad++; console.error(`ライセンスの一覧と合いません（scripts/vendor で node vendor.mjs）：${name} ${version}（一覧は ${x?.version ?? 'なし'}）`); }
  }
  for (const x of list) if (readFileSync(join(root, 'www/vendor/licenses', x.file), 'utf8').length < 300) { bad++; console.error(`ライセンスの全文がありません：${x.name}`); }
  if (!esbuild) { bad++; console.error('scripts/vendor/package.json に esbuild がない'); }
}
// ネイティブのプラグインは js/native.js を通して呼ぶ（ブラウザ用の代わりもそこにある。設計書 §3.5）。確かめ用の画面（check.js）はのぞく
for (const f of files.filter((p) => /[\\/]www[\\/]js[\\/].*\.js$/.test(p) && !/[\\/]www[\\/]js[\\/](native|check)\.js$/.test(p))) {
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (/\bCapacitor\b/.test(line)) { bad++; console.error(`Capacitor を直接使っています（js/native.js を通す）：${f}:${i + 1}`); }
  });
}
// アプリが呼べる関数の一覧（www/js/server.js）と、データベース・Edge Functions がそろっているか（Phase 2 の 8）。
// マイグレーションを順に読み、ログインした人（authenticated）に EXECUTE を与えた関数の名前・引数の名前・型を、一覧（RPC と INTERNAL_RPC）とくらべる
{
  const { RPC, INTERNAL_RPC, FUNCTIONS, PRODUCT } = await import(new URL('../www/js/server.js', import.meta.url));
  const dir = join(root, 'supabase/migrations');
  const sql = readdirSync(dir).filter((n) => n.endsWith('.sql')).sort().map((n) => readFileSync(join(dir, n), 'utf8').replace(/--[^\n]*/g, '')).join('\n');
  const defs = {};   // 名前 → { 引数の名前: 型 }（あとの定義が勝つ）
  for (const [, name, args] of sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+public\.(\w+)\s*\(([^)]*)\)/gi)) {
    defs[name] = Object.fromEntries(args.split(',').map((a) => a.trim()).filter(Boolean).map((a) => { const [n, t] = a.split(/\s+/); return [n, t.toLowerCase()]; }));
  }
  const granted = new Set();
  for (const [, verb, list, who] of sql.matchAll(/(grant|revoke)\s+execute\s+on\s+function\s+([\s\S]*?)\s+(?:to|from)\s+([^;]+);/gi)) {
    if (!/\bauthenticated\b/.test(who)) continue;
    for (const [, name] of list.matchAll(/public\.(\w+)\s*\(/g)) { if (/grant/i.test(verb)) granted.add(name); else granted.delete(name); }
  }
  const listed = { ...RPC, ...INTERNAL_RPC };
  for (const name of granted) if (!(name in listed)) { bad++; console.error(`ログインした人が呼べる関数が、server.js の一覧にない：${name}`); }
  for (const [name, args] of Object.entries(listed)) {
    if (!granted.has(name)) { bad++; console.error(`server.js の一覧の関数を、ログインした人が呼べない（マイグレーションにない・与えていない）：${name}`); continue; }
    if (JSON.stringify(defs[name]) !== JSON.stringify(args)) { bad++; console.error(`server.js の一覧の引数が、マイグレーションとちがう：${name} 一覧 ${JSON.stringify(args)}・SQL ${JSON.stringify(defs[name])}`); }
  }
  for (const [name, body] of Object.entries(FUNCTIONS)) {
    let code = '';
    try { code = readFileSync(join(root, 'supabase/functions', name, 'index.ts'), 'utf8'); } catch { bad++; console.error(`server.js の一覧の Edge Function がない：supabase/functions/${name}`); continue; }
    for (const k of Object.keys(body)) if (!code.includes(`body?.${k}`)) { bad++; console.error(`Edge Function ${name} が本文の ${k} を読んでいない`); }
  }
  // 写真の上限を外す製品 ID（設計書 D1）：アプリ（server.js の PRODUCT）と、Apple の取引を確かめる Edge Functions の部品が同じか
  const jws = readFileSync(join(root, 'supabase/functions/_shared/apple-jws.js'), 'utf8');
  if (!jws.includes(`export const PRODUCT_ID = '${PRODUCT}';`)) { bad++; console.error(`製品 ID が server.js（${PRODUCT}）と supabase/functions/_shared/apple-jws.js でちがう`); }
}
console.log(bad ? `${bad} 件の問題` : `OK（${files.length} ファイル）`);
process.exit(bad ? 1 : 0);
