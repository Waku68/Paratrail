// 通知の文を、アプリの文言（www/i18n）から Edge Function 用に写す（Phase 4。設計書 §6.1）。
//   node scripts/notify-text.mjs          supabase/functions/_shared/notify-text.js を作りなおす
//   node scripts/notify-text.mjs --check  ずれていないかだけ見る（Check で流れる）
// 写すのは supabase/functions/_shared/anniv.js が使うキーだけ。言語を足しても、文言を変えても、これを流せばそろう。
// 関数を出しなおすまで、届く通知は前の文のまま（docs/supabase-setup.md の 12）
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'supabase/functions/_shared/notify-text.js');
const keys = [...new Set([...readFileSync(join(root, 'supabase/functions/_shared/anniv.js'), 'utf8').matchAll(/\bT\('([\w.]+)'/g)].map((m) => m[1]))].sort();
const langs = readdirSync(join(root, 'www/i18n')).filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5)).sort();
const text = Object.fromEntries(langs.map((l) => {
  const d = JSON.parse(readFileSync(join(root, 'www/i18n', `${l}.json`), 'utf8'));
  for (const k of keys) if (d[k] == null) { console.error(`通知の文がない：${l} ${k}`); process.exit(1); }
  return [l, Object.fromEntries(keys.map((k) => [k, d[k]]))];
}));
const body = `// 通知の文。scripts/notify-text.mjs が www/i18n から作る（手で直さない）\nexport const TEXT = ${JSON.stringify(text, null, 2)};\n`;
let now = '';
try { now = readFileSync(out, 'utf8').replace(/\r\n/g, '\n'); } catch { /* まだない */ }
if (process.argv.includes('--check')) {
  if (now !== body) { console.error('通知の文が www/i18n とずれている。node scripts/notify-text.mjs を流す'); process.exit(1); }
  console.log(`通知の文 OK（${langs.join('・')}、${keys.length} キー）`);
} else { writeFileSync(out, body); console.log(`通知の文を写した（${langs.join('・')}、${keys.length} キー）`); }
