// Apple の地図の部品（supabase/functions/_shared/apple-maps.js）のテスト。Apple の代役（fetch を替える）で確かめる。
// データベースを使わないので、手元でも node --test で流せる。本物の Apple は scripts/maps-check.mjs（Actions の Music check）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { isPlaceId, mapkitToken, mapsServer, MAPS, MAX_IDS } from '../functions/_shared/apple-maps.js';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const keys = { teamId: 'ZQXTEAM001', keyId: 'ZQXKEY0001', p8: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
const part = (jwt, i) => JSON.parse(Buffer.from(jwt.split('.')[i], 'base64url').toString());
const signed = (jwt) => { const [h, b, s] = jwt.split('.'); return verify('sha256', Buffer.from(`${h}.${b}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')); };
const place = (id, o = {}) => ({ id, name: `場所 ${id}`, formattedAddressLines: ['〒000', '東京都'], coordinate: { latitude: 35, longitude: 139 }, ...o });

function apple(answer) {
  const calls = [];
  let n = 0;
  const fetcher = async (url, init) => {
    const u = new URL(url), auth = init.headers.Authorization.replace('Bearer ', '');
    calls.push({ path: u.pathname, q: Object.fromEntries(u.searchParams), auth, origin: u.origin });
    const [status, body] = u.pathname === '/v1/token' ? [200, { accessToken: `access-${++n}`, expiresInSeconds: 1800 }] : answer(u, auth);
    return new Response(JSON.stringify(body), { status });
  };
  return { calls, fetcher };
}

test('MapKit JS のトークン：30分・署名が合う・余計なものを入れない。鍵がなければ maps_not_configured', async () => {
  const now = Date.UTC(2026, 11, 22);
  const jwt = await mapkitToken({ keys, now });
  assert.deepEqual(part(jwt, 0), { alg: 'ES256', kid: keys.keyId, typ: 'JWT' });
  assert.deepEqual(part(jwt, 1), { iss: keys.teamId, iat: now / 1000, exp: now / 1000 + 1800 });
  assert.ok(signed(jwt));
  await assert.rejects(mapkitToken({ keys: { ...keys, p8: undefined } }), { code: 'maps_not_configured' });
});

test('さがす：scope つきのトークンを短いトークンに引きかえ、2回目は使いまわす。座標のないものは返さない', async () => {
  const { calls, fetcher } = apple(() => [200, { results: [place('IA'), place('IB', { coordinate: undefined }), place(undefined)] }]);
  const maps = mapsServer({ keys, fetcher });
  const r = await maps.search({ q: '江ノ島 & 水族館', lang: 'ja', near: { lat: 35.3, lng: 139.4 } });
  assert.deepEqual(r, [{ id: 'IA', name: '場所 IA', sub: '〒000 東京都', lat: 35, lng: 139 }, { id: null, name: '場所 undefined', sub: '〒000 東京都', lat: 35, lng: 139 }]);
  await maps.search({ q: 'x', lang: 'en' });
  assert.deepEqual(calls.map((c) => c.path), ['/v1/token', '/v1/search', '/v1/search']);
  assert.ok(calls.every((c) => c.origin === MAPS));
  assert.equal(part(calls[0].auth, 1).scope, 'server_api');
  assert.ok(signed(calls[0].auth));
  assert.equal(calls[1].auth, 'access-1');
  assert.deepEqual(calls[1].q, { q: '江ノ島 & 水族館', lang: 'ja', searchLocation: '35.3,139.4' });
  assert.deepEqual(calls[2].q, { q: 'x', lang: 'en' });
});

test('短いトークン：時間が来たら・401 なら取りなおす（401 は1回だけ）', async () => {
  let t = 0;
  const a = apple(() => [200, { results: [] }]);
  const maps = mapsServer({ keys, fetcher: a.fetcher, clock: () => t });
  await maps.search({ q: 'x', lang: 'ja' }); t = 1800_000; await maps.search({ q: 'x', lang: 'ja' });
  assert.equal(a.calls.filter((c) => c.path === '/v1/token').length, 2);
  const b = apple((_, auth) => (auth === 'access-1' ? [401, {}] : [200, { results: [place('IA')] }]));
  assert.equal((await mapsServer({ keys, fetcher: b.fetcher }).search({ q: 'x', lang: 'ja' })).length, 1);
  const c = apple(() => [401, {}]);
  await assert.rejects(mapsServer({ keys, fetcher: c.fetcher }).search({ q: 'x', lang: 'ja' }), { code: 'maps_failed', status: 401 });
  assert.equal(c.calls.length, 4);
});

test('Place ID から引く：1回でまとめて・同じ ID は1つに・ID が新しくなっていてもたのんだ ID で返す・なくなった場所は入らない', async () => {
  const { calls, fetcher } = apple(() => [200, { results: [place('IB'), place('INEW', { alternateIds: ['IOLD'] })], errors: [{ id: 'IGONE' }] }]);
  const r = await mapsServer({ keys, fetcher }).places({ ids: ['IOLD', 'IB', 'IB', 'IGONE'], lang: 'ja' });
  assert.deepEqual(r.map((p) => [p.asked, p.id]), [['IOLD', 'INEW'], ['IB', 'IB']]);
  assert.deepEqual(calls[1].q, { ids: 'IOLD,IB,IGONE', lang: 'ja' });
  const many = apple(() => [200, { results: [] }]);
  await mapsServer({ keys, fetcher: many.fetcher }).places({ ids: Array.from({ length: 80 }, (_, i) => `I${i}`), lang: 'ja' });
  assert.equal(many.calls[1].q.ids.split(',').length, MAX_IDS);
});

test('うまくいかないとき：混んでいる・Apple のエラー・つながらない。鍵の中身は出さない', async () => {
  const run = (fetcher) => mapsServer({ keys, fetcher }).search({ q: 'x', lang: 'ja' });
  await assert.rejects(run(apple(() => [429, {}]).fetcher), { code: 'maps_busy' });
  await assert.rejects(run(apple(() => [500, {}]).fetcher), { code: 'maps_failed' });
  await assert.rejects(run(async () => { throw new TypeError(`secret ${keys.p8}`); }), (e) => e.code === 'maps_unreachable' && e.message === 'maps_unreachable');
  assert.ok(isPlaceId('I63802885C8189B2B') && !isPlaceId('A,B') && !isPlaceId('') && !isPlaceId(5) && !isPlaceId('x'.repeat(129)));
});
