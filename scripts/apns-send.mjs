// 通知（APNs）を1通だけ送って、届くかを確かめる。GitHub Actions の「APNs test」から動かす。
// 環境変数：APNS_KEY_ID・APNS_KEY_P8・APPLE_TEAM_ID（Secrets）、DEVICE_TOKEN・APNS_ENV（実行のときに入れる）
// TestFlight で入れたアプリは production、Xcode から直接入れたアプリは sandbox。
import http2 from 'node:http2';
import { readFileSync } from 'node:fs';
import { appleJwt, envKey } from './jwt.mjs';

// 宛先は GitHub Actions の実行のときの入力から読む（ログに出さないため、環境変数では渡さない）
function deviceToken() {
  if (process.env.DEVICE_TOKEN) return process.env.DEVICE_TOKEN.trim();
  try { return String(JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')).inputs?.device_token || '').trim(); } catch { return ''; }
}
const key = envKey('APNS');
const token = deviceToken();
if (token && process.env.GITHUB_ACTIONS) console.log(`::add-mask::${token}`);
const env = process.env.APNS_ENV === 'sandbox' ? 'sandbox' : 'production';
const topic = process.env.BUNDLE_ID || 'com.waku68.paratrail';
if (!key) { console.error('APNS_KEY_ID / APNS_KEY_P8 / APPLE_TEAM_ID がそろっていません'); process.exit(1); }
if (!/^[0-9a-f]{64,200}$/i.test(token)) { console.error('DEVICE_TOKEN の形がちがいます（アプリの COPY TOKEN で写したもの）'); process.exit(1); }

const host = env === 'sandbox' ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com';
const jwt = appleJwt({ ...key, ttlSec: 0 });   // APNs の JWT は exp なし（iat から1時間有効）
const body = JSON.stringify({ aps: { alert: { title: 'Paratrail', body: 'テストの通知です。届きましたか？' }, sound: 'default' } });

const client = http2.connect(host);
client.on('error', (e) => { console.error(`つながりませんでした：${e.message}`); process.exit(1); });
const req = client.request({
  ':method': 'POST',
  ':path': `/3/device/${token}`,
  authorization: `bearer ${jwt}`,
  'apns-topic': topic,
  'apns-push-type': 'alert',
  'apns-priority': '10',
  'content-type': 'application/json',
});
let status = 0, text = '';
req.on('response', (headers) => { status = headers[':status']; });
req.setEncoding('utf8');
req.on('data', (c) => { text += c; });
req.on('end', () => {
  client.close();
  console.log(`APNs（${env}）の返事：${status} ${text || ''}`);
  // 結果を注釈にも出す（Actions のログはサインインしないと読めないが、注釈はだれでも読める。宛先や鍵は入れない）
  if (process.env.GITHUB_ACTIONS) {
    const msg = `${env}：${status} ${text || ''}`.replace(/%/g, '%25').replace(/\r?\n/g, '%0A');
    console.log(`::${status === 200 ? 'notice' : 'error'} title=APNs test::${msg}`);
  }
  process.exit(status === 200 ? 0 : 1);
});
req.end(body);
