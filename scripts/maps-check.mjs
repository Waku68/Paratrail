// Apple Maps Server API の確かめ（GitHub Actions の「Music check」から、曲のあとに動く）。
// サーバーで使うのと同じ部品（supabase/functions/_shared/apple-maps.js）で本物の Apple を呼ぶ。
// 1) scope つきのトークンを受けつけるか 2) 日本語・英語でさがせて、Place ID が返るか 3) Place ID から引けるか、一度に何個まで引けるか
// 環境変数：MAPKIT_KEY_*（なければ APPLE_KEY_*）・APPLE_TEAM_ID（Secrets）。鍵とトークンは出さない
import { envKey } from './jwt.mjs';
import { MAPS, MAX_IDS, mapsServer } from '../supabase/functions/_shared/apple-maps.js';
import { signJwt } from '../supabase/functions/_shared/apple-jwt.js';

const keys = envKey('MAPKIT');
const out = [];
const say = (s) => { console.log(s); out.push(s); };
let bad = 0;
const step = async (what, f) => { try { say(`${what}：${await f()}`); } catch (e) { bad++; say(`${what}：NG ${e.code ?? e.message}${e.status ? ` ${e.status}` : ''}`); } };
if (!keys) { bad++; say('MAPKIT_KEY_* か APPLE_KEY_*・APPLE_TEAM_ID がない'); } else {
  const maps = mapsServer({ keys });
  const found = new Map();
  for (const [q, lang, near] of [['江ノ島水族館', 'ja'], ['東京タワー', 'ja'], ['Eiffel Tower', 'en'], ['スターバックス', 'ja', { lat: 35.6595, lng: 139.7005 }], ['東京都千代田区丸の内1丁目9-1', 'ja']]) {
    await step(`さがす「${q}」${lang}${near ? '（渋谷の近く）' : ''}`, async () => {
      const r = await maps.search({ q, lang, near });
      r.forEach((p) => p.id && found.set(p.id, p));
      return `${r.length} 件・ID つき ${r.filter((p) => p.id).length}・先頭 ${r[0]?.name}（${r[0]?.sub}）`;
    });
  }
  for (const q of ['museum', 'park', 'cafe', 'station', 'hotel', 'library', 'restaurant', 'school']) {
    for (const near of [{ lat: 35.68, lng: 139.76 }, { lat: 34.7, lng: 135.5 }]) { try { (await maps.search({ q, lang: 'en', near })).forEach((p) => p.id && found.set(p.id, p)); } catch { /* 数を集めるだけ */ } }
  }
  const ids = [...found.keys()];
  const first = ids.slice(0, MAX_IDS);
  await step(`Place ID から引く（${first.length} 個）`, async () => {
    const r = await maps.places({ ids: first, lang: 'ja' });
    const same = r.filter((p) => Math.abs(p.lat - found.get(p.asked).lat) < 0.001 && Math.abs(p.lng - found.get(p.asked).lng) < 0.001).length;
    return `${r.length} 個引けた・同じ場所 ${same} 個`;
  });
  // 一度に何個まで引けるか（Apple の説明に書かれていない）
  await step('一度に引ける数', async () => {
    const tok = await fetch(`${MAPS}/v1/token`, { headers: { Authorization: `Bearer ${await signJwt({ ...keys, ttlSec: 600, header: { typ: 'JWT' }, claims: { scope: 'server_api' } })}` } }).then((r) => r.json());
    const seen = [];
    for (const n of [10, 25, 50, 100].filter((x) => x <= ids.length)) {
      const r = await fetch(`${MAPS}/v1/place?ids=${ids.slice(0, n).join(',')}&lang=ja`, { headers: { Authorization: `Bearer ${tok.accessToken}` } });
      const j = await r.json().catch(() => ({}));
      seen.push(`${n} 個→${r.status}・${j.results?.length ?? 0} 件`);
    }
    return `${seen.join('、')}（トークンの長さ ${tok.expiresInSeconds} 秒）`;
  });
}
if (process.env.GITHUB_ACTIONS) console.log(`::${bad ? 'error' : 'notice'} title=Maps check::${out.join('\n').replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A')}`);
process.exit(bad ? 1 : 0);
