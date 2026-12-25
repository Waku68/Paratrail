// Apple Music API の確かめ（GitHub Actions の「Music check」から動かす）。
// 1) 利用者の契約なし（開発者のトークンだけ）でカタログをさがせるか
// 2) 試聴の URL（previews）が返ってくるか
// 3) iTunes Search API の曲の ID と、Apple Music の曲の ID が同じか（今の Our Odyssey の曲を移すため）
// 4) Edge Function music の部品（supabase/functions/_shared/apple-music.js）が、本物の Apple で通るか（さがす・ID から引く・Apple Music がない国）
// 環境変数：MUSICKIT_KEY_ID・MUSICKIT_KEY_P8・APPLE_TEAM_ID（Secrets）
import { appleJwt, envKey } from './jwt.mjs';
import { musicServer } from '../supabase/functions/_shared/apple-music.js';

const key = envKey('MUSICKIT');
if (!key) { console.error('MUSICKIT_KEY_ID / MUSICKIT_KEY_P8 / APPLE_TEAM_ID がそろっていません'); process.exit(1); }
const token = appleJwt({ ...key, ttlSec: 3600 });
const terms = [['jp', 'マリーゴールド あいみょん'], ['jp', '夜に駆ける YOASOBI'], ['us', 'Viva la Vida Coldplay']];

async function api(path) {
  const r = await fetch(`https://api.music.apple.com${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await r.json().catch(() => ({}));
  return { status: r.status, body };
}

let failed = false;
const out = [];
const say = (s) => { console.log(s); out.push(s.trim()); };
// 結果を注釈にも出す（Actions のログはサインインしないと読めないが、注釈はだれでも読める。鍵やトークンは入らない）
const annotate = (level, title, lines) => {
  if (!process.env.GITHUB_ACTIONS) return;
  const m = lines.join('\n').replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
  console.log(`::${level} title=${title}::${m}`);
};
for (const [sf, term] of terms) {
  const { status, body } = await api(`/v1/catalog/${sf}/search?types=songs&limit=3&term=${encodeURIComponent(term)}`);
  say(`\n[${sf}] 「${term}」→ ${status}`);
  if (status !== 200) { failed = true; say(JSON.stringify(body.errors || body).slice(0, 300)); continue; }
  const songs = body.results?.songs?.data || [];
  for (const s of songs) {
    const a = s.attributes || {};
    say(`  - ${a.name} / ${a.artistName}  id=${s.id}  previews=${a.previews?.length || 0}  url=${a.url ? 'あり' : 'なし'}`);
  }
  // iTunes Search の trackId と同じ番号か
  const first = songs[0];
  if (first) {
    try {
      const it = await (await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${sf}&media=music&entity=song&limit=5`)).json();
      const ids = (it.results || []).map((x) => String(x.trackId));
      say(`  iTunes Search の trackId に Apple Music の id ${first.id} が${ids.includes(first.id) ? 'ある（同じ番号）' : 'ない'}（iTunes：${ids.join(', ')}）`);
    } catch (e) { say(`  iTunes Search を読めませんでした：${e.message}`); }
  }
}
try {
  const m = musicServer({ keys: key });
  const full = (x) => x.id && x.name && x.artist && x.url?.startsWith('https://') && x.preview?.startsWith('https://') && /600x600/.test(x.art);
  const found = await m.search({ q: terms[0][1], sf: 'jp' });
  const same = await m.songs({ ids: found.map((x) => x.id), sf: 'jp' });
  const nowhere = await m.search({ q: terms[2][1], sf: 'zz' });   // ない国 → us
  const none = await m.songs({ ids: ['1'], sf: 'jp' });
  const good = found.length > 0 && found.some(full) && same.length === found.length && nowhere.length > 0 && none.length === 0;
  if (!good) failed = true;
  say(`\nmusic の部品：${good ? 'OK' : 'NG'}（さがす ${found.length}・全部そろった曲 ${found.filter(full).length}・ID から ${same.length}・ない国 ${nowhere.length}・ない ID ${none.length}）`);
} catch (e) { failed = true; say(`\nmusic の部品：NG（${e.code || e.message} ${e.status || ''}）`); }
annotate(failed ? 'error' : 'notice', 'Music check', out);
process.exit(failed ? 1 : 0);
