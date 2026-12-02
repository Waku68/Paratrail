// Apple Music API の確かめ（GitHub Actions の「Music check」から動かす）。
// 1) 利用者の契約なし（開発者のトークンだけ）でカタログをさがせるか
// 2) 試聴の URL（previews）が返ってくるか
// 3) iTunes Search API の曲の ID と、Apple Music の曲の ID が同じか（今の Our Odyssey の曲を移すため）
// 環境変数：MUSICKIT_KEY_ID・MUSICKIT_KEY_P8・APPLE_TEAM_ID（Secrets）
import { appleJwt, envKey } from './jwt.mjs';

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
for (const [sf, term] of terms) {
  const { status, body } = await api(`/v1/catalog/${sf}/search?types=songs&limit=3&term=${encodeURIComponent(term)}`);
  console.log(`\n[${sf}] 「${term}」→ ${status}`);
  if (status !== 200) { failed = true; console.log(JSON.stringify(body.errors || body).slice(0, 300)); continue; }
  const songs = body.results?.songs?.data || [];
  for (const s of songs) {
    const a = s.attributes || {};
    console.log(`  - ${a.name} / ${a.artistName}  id=${s.id}  previews=${a.previews?.length || 0}  url=${a.url ? 'あり' : 'なし'}`);
  }
  // iTunes Search の trackId と同じ番号か
  const first = songs[0];
  if (first) {
    try {
      const it = await (await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${sf}&media=music&entity=song&limit=5`)).json();
      const ids = (it.results || []).map((x) => String(x.trackId));
      console.log(`  iTunes Search の trackId に Apple Music の id ${first.id} が${ids.includes(first.id) ? 'ある（同じ番号）' : 'ない'}（iTunes：${ids.join(', ')}）`);
    } catch (e) { console.log(`  iTunes Search を読めませんでした：${e.message}`); }
  }
}
process.exit(failed ? 1 : 0);
