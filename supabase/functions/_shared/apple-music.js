// Apple Music のカタログ（設計書 §8.4、docs/phase3.md の 9）：曲をさがす・ID から引く。開発者のトークンだけで呼ぶ（利用者の契約は要らない）。
// 規約：ジャケットと曲の文字は、再生といっしょにだけ使う。ジャケットと試聴の URL はどこにも保存しない。ここでも、答えをためない・ログに出さない。
// 鍵は Edge Functions の Secrets（APPLE_TEAM_ID・APPLE_MUSIC_KEY_ID・APPLE_MUSIC_KEY_P8）。
// Deno でも Node（テスト・scripts/music-check.mjs）でも動くように、fetch と WebCrypto だけを使う。
import { signJwt } from './apple-jwt.js';

export const MUSIC = 'https://api.music.apple.com';
export const MAX_SONGS = 50;      // 一度に引ける曲の数
export const FALLBACK = 'us';     // Apple Music がない国のとき
const TIMEOUT = 10_000;
const TOKEN_TTL = 1800;
const ART = 600;                  // ジャケットの大きさ（px）

const fail = (code) => Object.assign(new Error(code), { code });
const hasKeys = (k) => !!(k?.teamId && k?.keyId && k?.p8);

export const isSongId = (s) => typeof s === 'string' && /^\d{1,20}$/.test(s);
export const isStorefront = (s) => typeof s === 'string' && /^[a-z]{2}$/.test(s);

// アプリに返す形（要るものだけ）。試聴のない曲は preview が null
const slim = (s) => {
  const a = s.attributes ?? {};
  return { id: s.id, name: a.name ?? '', artist: a.artistName ?? '', url: a.url ?? null, preview: a.previews?.[0]?.url ?? null,
    art: a.artwork?.url?.replace('{w}', ART).replace('{h}', ART).replace('{f}', 'jpg') ?? null };
};

export function musicServer({ keys, fetcher = fetch, clock = Date.now }) {
  let made = null;   // { token, until }：30分のトークン。切れる1分前に作りなおす
  async function token() {
    if (made && made.until > clock()) return made.token;
    if (!hasKeys(keys)) throw fail('music_not_configured');
    made = { token: await signJwt({ ...keys, ttlSec: TOKEN_TTL, now: clock() }), until: clock() + (TOKEN_TTL - 60) * 1000 };
    return made.token;
  }
  async function get(path) {
    const Authorization = `Bearer ${await token()}`;
    let res;
    try { res = await fetcher(`${MUSIC}${path}`, { headers: { Authorization }, signal: AbortSignal.timeout(TIMEOUT) }); } catch { throw fail('music_unreachable'); }
    if (res.ok) return res.json();
    throw Object.assign(fail(res.status === 429 ? 'music_busy' : 'music_failed'), { status: res.status });
  }
  // Apple Music がない国は 400・404 になるので、そのときだけ FALLBACK の国でもう一度
  async function catalog(sf, rest) {
    try { return await get(`/v1/catalog/${sf}/${rest}`); } catch (e) {
      if (sf === FALLBACK || ![400, 404].includes(e.status)) throw e;
      return get(`/v1/catalog/${FALLBACK}/${rest}`);
    }
  }
  return {
    // 曲名・アーティスト名でさがす
    async search({ q, sf }) {
      const r = await catalog(sf, `search?${new URLSearchParams({ term: q, types: 'songs', limit: '10' })}`);
      return (r.results?.songs?.data ?? []).map(slim);
    },
    // ID から引く。その国で配信していない曲は入らない（1曲もないときだけ、FALLBACK の国のものになる）
    async songs({ ids, sf }) {
      const want = [...new Set(ids)].slice(0, MAX_SONGS);
      if (!want.length) return [];
      try { return ((await catalog(sf, `songs?ids=${want.join(',')}`)).data ?? []).map(slim); } catch (e) {
        if ([400, 404].includes(e.status)) return [];   // 1曲も見つからない
        throw e;
      }
    },
  };
}
