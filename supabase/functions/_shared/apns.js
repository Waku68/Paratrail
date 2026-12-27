// Apple の通知（APNs）を1通ずつ送る（Phase 4。設計書 §6.1）。HTTP/2 で、.p8 の鍵で作った JWT をつける。
// fetch は、相手が HTTP/2 なら HTTP/2 で話す（Deno）。鍵・JWT・宛先・文はログに出さない。
// 返すもの：'sent'（渡せた）・'gone'（もうない宛先。消してよい）・{ again: 理由 }（あとでもう一度）。
// 鍵の設定がちがうときは、全員分が同じ理由で断られるので、投げて止める（code: apns_refused）
import { signJwt } from './apple-jwt.js';
import { BUNDLE_ID } from './apple-jws.js';

export const APNS = 'https://api.push.apple.com';   // TestFlight と App Store のアプリ（Xcode から直接入れた開発用は送らない）
const GONE = new Set(['BadDeviceToken', 'Unregistered', 'ExpiredToken']);
const REFUSED = new Set(['InvalidProviderToken', 'ExpiredProviderToken', 'MissingProviderToken', 'BadTopic', 'TopicDisallowed', 'DeviceTokenNotForTopic', 'BadCertificate', 'Forbidden',
  'BadEnvironmentKeyInToken', 'BadEnvironmentKeyIdInToken']);
const fail = (code, reason) => Object.assign(new Error(code), { code, reason });

export function apnsSender({ keys, fetcher = fetch, now = () => Date.now() }) {
  if (!keys?.teamId || !keys.keyId || !keys.p8) throw fail('apns_not_configured');
  // JWT は1時間使える。Apple は 20 分より短い間かくで作りなおすと断るので、1回の仕事のあいだは同じものを使う（exp はつけない）
  let jwt = null;
  const token = () => (jwt ||= signJwt({ ...keys, ttlSec: 0, claims: { exp: undefined }, now: now() }));

  return async function send({ device, title, body, collapse, hours = 12 }) {
    // 鍵が読めないのは、全員分が送れない設定のまちがい（つながらないのとは分ける）
    const auth = await token().catch(() => { throw fail('apns_refused', 'bad_p8'); });
    let r;
    try {
      r = await fetcher(`${APNS}/3/device/${device}`, {
        method: 'POST',
        headers: {
          authorization: `bearer ${auth}`, 'content-type': 'application/json',
          'apns-topic': BUNDLE_ID, 'apns-push-type': 'alert', 'apns-priority': '10',
          'apns-expiration': String(Math.floor(now() / 1000) + hours * 3600),   // 電源が切れていたら、この時間まで Apple が待つ
          ...(collapse ? { 'apns-collapse-id': collapse } : {}),                // 同じ印の通知は1つにまとまる（2回送っても増えない）
        },
        body: JSON.stringify({ aps: { alert: { title, body }, sound: 'default' } }),
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      return { again: 'unreachable' };
    }
    const text = await r.text().catch(() => '');   // 読みきる（つながりを使いまわすため）
    if (r.ok) return 'sent';
    let reason = '';
    try { reason = JSON.parse(text).reason || ''; } catch { /* 理由なし */ }
    if (r.status === 410 || GONE.has(reason)) return 'gone';
    if (r.status === 403 || REFUSED.has(reason)) throw fail('apns_refused', reason || String(r.status));
    return { again: reason || String(r.status) };
  };
}
