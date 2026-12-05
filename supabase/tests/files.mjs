// Storage API を、その人として呼ぶ（テスト用）。
import { sb } from './env.mjs';

// 小さな JPEG（中身は見ない。置き場は Content-Type で種類を見る）
export const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);
export const rand = () => Math.random().toString(36).slice(2, 10);
export const at = (c, p) => `${c}/${p.id}/${rand()}.jpg`;

// Storage API を、その人として（p が null ならログインしていない人）
export async function storage(p, path, { method = 'GET', body, type, headers = {} } = {}) {
  const key = sb.anon;
  const r = await fetch(`${sb.url}/storage/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      ...(p ? { Authorization: `Bearer ${p.token}` } : key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
      ...(type ? { 'Content-Type': type } : {}),
      ...headers,
    },
    body,
  });
  const text = await r.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: r.status, json };
}
export const put = (p, bucket, path, { bytes = JPEG, type = 'image/jpeg', upsert = false } = {}) =>
  storage(p, `object/${bucket}/${path}`, { method: 'POST', body: bytes, type, headers: upsert ? { 'x-upsert': 'true' } : {} });
export const get = (p, bucket, path) => storage(p, `object/authenticated/${bucket}/${path}`);
export const sign = (p, bucket, path) => storage(p, `object/sign/${bucket}/${path}`, { method: 'POST', body: JSON.stringify({ expiresIn: 60 }), type: 'application/json' });
export const list = async (p, bucket, prefix) => {
  const r = await storage(p, `object/list/${bucket}`, { method: 'POST', body: JSON.stringify({ prefix, limit: 100 }), type: 'application/json' });
  return r;
};
export const remove = (p, bucket, path) => storage(p, `object/${bucket}`, { method: 'DELETE', body: JSON.stringify({ prefixes: [path] }), type: 'application/json' });

