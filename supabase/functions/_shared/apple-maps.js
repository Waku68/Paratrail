// Apple の地図（設計書 §8.2・§8.3、docs/phase3.md）：MapKit JS のトークンと、Apple Maps Server API（さがす・Place ID から引く）。
// 規約：さがした結果（座標・住所）はどこにも保存しない。保存してよいのは Place ID だけ。ここでも、答えをためない・ログに出さない。
// 鍵は Edge Functions の Secrets（APPLE_TEAM_ID・APPLE_MAPS_KEY_ID・APPLE_MAPS_KEY_P8）。
// Deno でも Node（テスト・scripts/maps-check.mjs）でも動くように、fetch と WebCrypto だけを使う。
import { signJwt } from './apple-jwt.js';

export const MAPS = 'https://maps-api.apple.com';
export const MAX_IDS = 50;    // 一度に引ける Place ID の数（アプリとの約束）
const CHUNK = 10;             // Apple に一度にたのむ数（Apple の上限は書かれていない）
const TIMEOUT = 10_000;
export const TOKEN_TTL = 1800;

const fail = (code) => Object.assign(new Error(code), { code });
const JWT = { typ: 'JWT' };
const hasKeys = (k) => !!(k?.teamId && k?.keyId && k?.p8);

// 画面の地図（MapKit JS）のトークン。30分で切れ、切れる前に MapKit がもう一度たのむ。
// Apple の説明では scope を mapkit_js にすると origin が要るが、capacitor:// は書けない。Phase 0 で動いた、scope のない形にする
export async function mapkitToken({ keys, now }) {
  if (!hasKeys(keys)) throw fail('maps_not_configured');
  return signJwt({ ...keys, ttlSec: TOKEN_TTL, now, header: JWT });
}

// Place ID の形（中身は決まっていない文字列。区切りのカンマや空白が入らないことだけを見る）
export const isPlaceId = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(s);

// アプリに返す形（要るものだけ）
const slim = (p) => ({ id: p.id ?? null, name: p.name ?? '', sub: (p.formattedAddressLines ?? []).join(' '),
  lat: p.coordinate?.latitude, lng: p.coordinate?.longitude });
const placed = (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng);

export function mapsServer({ keys, fetcher = fetch, clock = Date.now }) {
  let access = null;   // { token, until }：Apple の短いトークン（約30分）。切れる1分前に取りなおす
  async function get(path, token) {
    let res;
    try { res = await fetcher(`${MAPS}${path}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(TIMEOUT) }); } catch { throw fail('maps_unreachable'); }
    if (res.ok) return res.json();
    throw Object.assign(fail(res.status === 429 ? 'maps_busy' : 'maps_failed'), { status: res.status });
  }
  async function accessToken() {
    if (access && access.until > clock()) return access.token;
    if (!hasKeys(keys)) throw fail('maps_not_configured');
    const r = await get('/v1/token', await signJwt({ ...keys, ttlSec: 600, now: clock(), header: JWT, claims: { scope: 'server_api' } }));
    access = { token: r.accessToken, until: clock() + (Number(r.expiresInSeconds) || 0) * 1000 - 60_000 };
    return access.token;
  }
  async function api(path, params) {
    const url = `${path}?${new URLSearchParams(params)}`;
    try { return await get(url, await accessToken()); } catch (e) {
      if (e.status !== 401) throw e;
      access = null;   // トークンが先に切れていた：1回だけ取りなおす
      return get(url, await accessToken());
    }
  }
  return {
    // 名前でさがす。near（地図で見ている場所）があれば、その近くを先に
    async search({ q, lang, near }) {
      const r = await api('/v1/search', { q, lang, ...(near ? { searchLocation: `${near.lat},${near.lng}` } : {}) });
      return (r.results ?? []).map(slim).filter(placed).slice(0, 8);
    },
    // Place ID から引く。asked：たのんだ ID（ID が新しくなっていても、たのんだ ID で返す）。引けなかったものは入らない
    async places({ ids, lang }) {
      const want = [...new Set(ids)], out = [];
      for (let i = 0; i < want.length; i += CHUNK) {
        const part = want.slice(i, i + CHUNK);
        const r = await api('/v1/place', { ids: part.join(','), lang });
        for (const id of part) {
          const p = (r.results ?? []).find((x) => x.id === id || (x.alternateIds ?? []).includes(id));
          if (p && placed(slim(p))) out.push({ ...slim(p), asked: id });
        }
      }
      return out;
    },
  };
}
