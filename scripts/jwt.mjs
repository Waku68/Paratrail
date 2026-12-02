// Apple の鍵（.p8）で JWT（ES256）を作る。MapKit JS・MusicKit・APNs の確かめで使う。
// 鍵は環境変数（GitHub の Secrets）から受けとる。鍵やトークンを画面やログに出さないこと。
import { createPrivateKey, sign } from 'node:crypto';

const b64u = (b) => Buffer.from(b).toString('base64url');

/**
 * @param {{ keyId: string, teamId: string, p8: string, ttlSec?: number, claims?: object }} o
 *   p8 は .p8 の中身（-----BEGIN PRIVATE KEY----- から）。base64 にしたものでもよい
 */
export function appleJwt({ keyId, teamId, p8, ttlSec = 3600, claims = {} }) {
  const pem = p8.includes('BEGIN') ? p8 : Buffer.from(p8, 'base64').toString('utf8');
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'ES256', kid: keyId, typ: 'JWT' };
  const payload = { iss: teamId, iat: now, ...(ttlSec ? { exp: now + ttlSec } : {}), ...claims };
  const input = `${b64u(JSON.stringify(header))}.${b64u(JSON.stringify(payload))}`;
  const sig = sign('sha256', Buffer.from(input), { key: createPrivateKey(pem), dsaEncoding: 'ieee-p1363' });
  return `${input}.${b64u(sig)}`;
}

/**
 * 必要な環境変数がそろっているか。そろっていなければ null。
 * <prefix>_KEY_ID / <prefix>_KEY_P8 がなければ、共通の APPLE_KEY_ID / APPLE_KEY_P8 を使う
 * （1つの鍵で APNs・MapKit JS・MusicKit をまとめて作った場合）
 */
export function envKey(prefix) {
  const keyId = process.env[`${prefix}_KEY_ID`] || process.env.APPLE_KEY_ID;
  const p8 = process.env[`${prefix}_KEY_P8`] || process.env.APPLE_KEY_P8;
  const teamId = process.env.APPLE_TEAM_ID;
  return keyId && p8 && teamId ? { keyId, p8, teamId } : null;
}
