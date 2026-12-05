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

for (const f of files.filter((p) => /\.(m?js)$/.test(p) && !p.endsWith('phase0-config.js'))) {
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
// ネイティブのプラグインは js/native.js を通して呼ぶ（ブラウザ用の代わりもそこにある。設計書 §3.5）。確かめ用の画面（check.js）はのぞく
for (const f of files.filter((p) => /[\\/]www[\\/]js[\\/].*\.js$/.test(p) && !/[\\/]www[\\/]js[\\/](native|check)\.js$/.test(p))) {
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (/\bCapacitor\b/.test(line)) { bad++; console.error(`Capacitor を直接使っています（js/native.js を通す）：${f}:${i + 1}`); }
  });
}
console.log(bad ? `${bad} 件の問題` : `OK（${files.length} ファイル）`);
process.exit(bad ? 1 : 0);
