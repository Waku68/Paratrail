// テスト用の人とふたりを作る・消す。どれも何でもできる鍵（service）で作り、ふつうの人としては JWT で動く。
import { sb, call } from './env.mjs';

// 動かすたびにちがう名前（前に落ちたテストの残りや、同時に流れるほかのテストのファイルとまざらない）
const run = `${Date.now().toString(36)}${process.pid.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const json = { Prefer: 'return=representation' };

// 何でもできる鍵で（決まりを通らない。準備と確かめだけに使う）
export const admin = (path, opts = {}) => call(path, { key: sb.service, ...opts, headers: { ...json, ...opts.headers } });
// その人として（ログインした JWT で。アプリと同じ）
export const as = (p, path, opts = {}) => call(path, { token: p.token, ...opts, headers: { ...json, ...opts.headers } });
// ログインしていない人として
export const anon = (path, opts = {}) => call(path, { ...opts, headers: { ...json, ...opts.headers } });

export async function person(tag, meta) {
  const email = `${tag}-${run}@example.test`;
  const password = `pw-${Math.random().toString(36).slice(2)}-${run}`;
  const made = await call('/auth/v1/admin/users', {
    key: sb.service, method: 'POST',
    body: { email, password, email_confirm: true, ...(meta ? { user_metadata: meta } : {}) },
  });
  if (made.status !== 200) throw new Error(`${tag} を作れない：${made.status} ${JSON.stringify(made.json)}`);
  const login = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
  if (login.status !== 200) throw new Error(`${tag} がログインできない：${login.status} ${JSON.stringify(login.json)}`);
  return { tag, id: made.json.id, token: login.json.access_token, email, password };
}

export async function removePerson(p) {
  const r = await call(`/auth/v1/admin/users/${p.id}`, { key: sb.service, method: 'DELETE' });
  if (r.status !== 200) throw new Error(`${p.tag} を消せない：${r.status} ${JSON.stringify(r.json)}`);
}

// ふたりを作って、メンバーを入れる（ペアの関数は 5 で作る。ここでは表に直接）
export async function couple(...members) {
  const c = await admin('/rest/v1/couples', { method: 'POST', body: { start_date: '2024-01-01' } });
  if (c.status !== 201) throw new Error(`ふたりを作れない：${c.status} ${JSON.stringify(c.json)}`);
  const id = c.json[0].id;
  if (members.length) {
    const m = await admin('/rest/v1/couple_members', { method: 'POST', body: members.map((p) => ({ couple_id: id, user_id: p.id })) });
    if (m.status !== 201) throw new Error(`メンバーを入れられない：${m.status} ${JSON.stringify(m.json)}`);
  }
  return id;
}
