// 退会のときの Apple のトークンの取り消し（supabase/functions/_shared/apple-revoke.js）のテスト。
// 本物の Apple は呼べないので、Apple の代役（fetch を替える）と、自分で作った鍵（.p8 と同じ PKCS#8 の P-256）で確かめる。
// データベースを使わないので、手元（Windows）でも node --test で流せる。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createPublicKey, verify } from 'node:crypto';
import { revokeAppleToken, clientSecret, p8Bytes, APPLE } from '../functions/_shared/apple-revoke.js';
import { BUNDLE_ID } from '../functions/_shared/apple-jws.js';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const P8 = privateKey.export({ type: 'pkcs8', format: 'pem' });
const KEYS = { teamId: 'ZQXTEAM001', keyId: 'ZQXKEY0001', p8: P8 };
const SUB = '000123.zqxapplesub.0456';
const CODE = 'zqx-code-from-the-sheet';
const REFRESH = 'zqx-refresh-token';

const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const idToken = (c) => `${b64u({ alg: 'RS256', kid: 'zqx' })}.${b64u(c)}.zqxsig`;
const part = (jwt, i) => JSON.parse(Buffer.from(jwt.split('.')[i], 'base64url').toString());

// Apple の代役。呼ばれた中身を calls に残す。answers でパスごとの答えを決める
function fakeApple(answers = {}) {
  const calls = [];
  const fetcher = async (url, init) => {
    const path = url.slice(APPLE.length);
    const form = Object.fromEntries(new URLSearchParams(init.body));
    calls.push({ url, path, method: init.method, type: init.headers['Content-Type'], form, signal: init.signal });
    const a = answers[path] ?? (path === '/auth/token'
      ? { status: 200, body: { access_token: 'zqx-access', refresh_token: REFRESH, id_token: idToken({ sub: SUB, aud: BUNDLE_ID, iss: APPLE }) } }
      : { status: 200, body: '' });
    if (a.throw) throw a.throw;
    return new Response(typeof a.body === 'string' ? a.body : JSON.stringify(a.body), { status: a.status });
  };
  return { calls, fetcher };
}
const run = (over = {}) => {
  const apple = fakeApple(over.answers);
  return revokeAppleToken({ keys: KEYS, clientId: BUNDLE_ID, code: CODE, appleSub: SUB, fetcher: apple.fetcher, ...over.args })
    .then((r) => ({ r, calls: apple.calls }));
};
// 答え（ログに出す理由）に、コード・トークン・鍵の中身が入っていない
const clean = (r) => {
  const s = JSON.stringify(r);
  for (const v of [CODE, REFRESH, 'zqx-access', KEYS.keyId, KEYS.teamId, P8.split('\n')[1]]) assert.ok(!s.includes(v), `答えに値が入っている：${s}`);
};

test('client_secret：ES256 の JWT で、Apple の決まりの中身。.p8 の鍵の署名が合う', async () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  const jwt = await clientSecret({ ...KEYS, clientId: BUNDLE_ID, now });
  assert.deepEqual(part(jwt, 0), { alg: 'ES256', kid: KEYS.keyId });
  const c = part(jwt, 1);
  assert.deepEqual(c, { iss: KEYS.teamId, iat: now / 1000, exp: now / 1000 + 300, aud: APPLE, sub: BUNDLE_ID });
  const [h, p, s] = jwt.split('.');
  const sig = Buffer.from(s, 'base64url');
  assert.equal(sig.length, 64, 'ES256 の署名は r と s をつなげた 64 バイト');
  assert.ok(verify('sha256', Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, sig), '署名が合わない');
  // ほかの鍵では合わない
  const other = generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey;
  assert.equal(verify('sha256', Buffer.from(`${h}.${p}`), { key: other, dsaEncoding: 'ieee-p1363' }, sig), false);
});

test('.p8：Secrets の画面で改行が \\n の文字になっても、頭と終わりの行がなくても読める。でたらめは断る', async () => {
  const want = Buffer.from(privateKey.export({ type: 'pkcs8', format: 'der' }));
  assert.deepEqual(Buffer.from(p8Bytes(P8)), want);
  assert.deepEqual(Buffer.from(p8Bytes(P8.replace(/\n/g, '\\n'))), want);
  assert.deepEqual(Buffer.from(p8Bytes(P8.replace(/-----[A-Z ]+-----/g, '').replace(/\s/g, ''))), want);
  assert.deepEqual(Buffer.from(p8Bytes(P8.replace(/\n/g, '\r\n'))), want);
  assert.throws(() => p8Bytes('これは鍵ではない'), /p8/);
  // 中身が P-256 の鍵でなければ失敗（削除は続く）。理由に鍵の中身は出さない
  const { r, calls } = await run({ args: { keys: { ...KEYS, p8: Buffer.from('zqx-not-a-key').toString('base64') } } });
  assert.equal(r.result, 'failed');
  assert.equal(calls.length, 0, '鍵が読めないのに Apple を呼んだ');
  clean(r);
});

test('取り消し：コードをトークンに引きかえて、refresh_token を取り消す', async () => {
  const { r, calls } = await run();
  assert.deepEqual(r, { result: 'revoked' });
  assert.deepEqual(calls.map((c) => c.path), ['/auth/token', '/auth/revoke']);
  for (const c of calls) {
    assert.equal(c.url.startsWith('https://appleid.apple.com/'), true);
    assert.equal(c.method, 'POST');
    assert.equal(c.type, 'application/x-www-form-urlencoded');
    assert.ok(c.signal, '時間切れがない');
    assert.equal(c.form.client_id, BUNDLE_ID);
    assert.equal(part(c.form.client_secret, 1).sub, BUNDLE_ID);
  }
  assert.deepEqual(Object.keys(calls[0].form).sort(), ['client_id', 'client_secret', 'code', 'grant_type']);
  assert.equal(calls[0].form.code, CODE);
  assert.equal(calls[0].form.grant_type, 'authorization_code');
  assert.equal(calls[1].form.token, REFRESH);
  assert.equal(calls[1].form.token_type_hint, 'refresh_token');
});

test('refresh_token がなければ access_token を取り消す', async () => {
  const { r, calls } = await run({ answers: { '/auth/token': { status: 200, body: { access_token: 'zqx-access', id_token: idToken({ sub: SUB, aud: BUNDLE_ID }) } } } });
  assert.equal(r.result, 'revoked');
  assert.equal(calls[1].form.token, 'zqx-access');
  assert.equal(calls[1].form.token_type_hint, 'access_token');
});

test('鍵・コード・Apple の sub がなければ、Apple を呼ばずに skipped', async () => {
  for (const [why, args] of [
    ['no_keys', { keys: undefined }],
    ['no_keys', { keys: { ...KEYS, p8: '' } }],
    ['no_keys', { keys: { ...KEYS, teamId: undefined } }],
    ['no_keys', { keys: { ...KEYS, keyId: '' } }],
    ['no_code', { code: undefined }],
    ['no_code', { code: '' }],
    ['no_apple_identity', { appleSub: undefined }],
  ]) {
    const { r, calls } = await run({ args });
    assert.deepEqual(r, { result: 'skipped', why }, JSON.stringify(args));
    assert.equal(calls.length, 0);
  }
});

test('ちがう人のトークン（sub がちがう・アプリがちがう・id_token がない）は取り消さない', async () => {
  for (const id of [idToken({ sub: '000999.someone.else', aud: BUNDLE_ID }), idToken({ sub: SUB, aud: 'com.example.other' }), undefined, 'zqx.not-json.zqx']) {
    const { r, calls } = await run({ answers: { '/auth/token': { status: 200, body: { refresh_token: REFRESH, id_token: id } } } });
    assert.deepEqual(r, { result: 'failed', why: 'not_this_user' });
    assert.deepEqual(calls.map((c) => c.path), ['/auth/token'], '取り消しを呼んだ');
  }
});

test('Apple が断った・つながらない：failed（理由は Apple の error の種類だけ。値は出さない）', async () => {
  let x = await run({ answers: { '/auth/token': { status: 400, body: { error: 'invalid_grant' } } } });
  assert.deepEqual(x.r, { result: 'failed', why: 'token 400 invalid_grant' });
  assert.equal(x.calls.length, 1);
  x = await run({ answers: { '/auth/token': { status: 500, body: '<html>' } } });
  assert.deepEqual(x.r, { result: 'failed', why: 'token 500' });
  x = await run({ answers: { '/auth/revoke': { status: 400, body: { error: 'invalid_client' } } } });
  assert.deepEqual(x.r, { result: 'failed', why: 'revoke 400 invalid_client' });
  clean(x.r);
  x = await run({ answers: { '/auth/token': { status: 200, body: { id_token: idToken({ sub: SUB, aud: BUNDLE_ID }) } } } });
  assert.deepEqual(x.r, { result: 'failed', why: 'no_token' });
  const boom = Object.assign(new Error(`接続できない ${CODE}`), { name: 'TimeoutError' });
  x = await run({ answers: { '/auth/token': { throw: boom } } });
  assert.deepEqual(x.r, { result: 'failed', why: 'TimeoutError' });
  clean(x.r);
});
