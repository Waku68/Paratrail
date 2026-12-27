// Apple Music の部品（supabase/functions/_shared/apple-music.js）のテスト。Apple の代役（fetch を替える）で確かめる。
// データベースを使わないので、手元でも node --test で流せる。本物の Apple は scripts/music-check.mjs（Actions の Music check）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { isSongId, isStorefront, MUSIC, musicServer } from '../functions/_shared/apple-music.js';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const keys = { teamId: 'ZQXTEAM001', keyId: 'ZQXKEY0001', p8: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
const part = (jwt, i) => JSON.parse(Buffer.from(jwt.split('.')[i], 'base64url').toString());
const signed = (jwt) => { const [h, b, s] = jwt.split('.'); return verify('sha256', Buffer.from(`${h}.${b}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')); };
const song = (id, o = {}) => ({ id, type: 'songs', attributes: { name: `曲 ${id}`, artistName: '人', url: `https://music.apple.com/jp/song/${id}`, previews: [{ url: `https://audio.example/${id}.m4a` }],
  artwork: { url: 'https://img.example/{w}x{h}bb.{f}', width: 3000 }, albumName: 'zqx', ...o } });
const slim = (id) => ({ id, name: `曲 ${id}`, artist: '人', url: `https://music.apple.com/jp/song/${id}`, preview: `https://audio.example/${id}.m4a`, art: 'https://img.example/600x600bb.jpg' });

function apple(answer) {
  const calls = [];
  const fetcher = async (url, init) => {
    const u = new URL(url);
    calls.push({ origin: u.origin, path: u.pathname, q: Object.fromEntries(u.searchParams), auth: init.headers.Authorization.replace('Bearer ', '') });
    const [status, body] = answer(u);
    return new Response(JSON.stringify(body ?? {}), { status });
  };
  return { calls, fetcher };
}

test('さがす：要るものだけ返す。トークンは30分で、切れるまで使いまわす', async () => {
  let now = Date.UTC(2026, 11, 25);
  const { calls, fetcher } = apple(() => [200, { results: { songs: { data: [song('1'), song('2', { previews: [], artwork: undefined, url: undefined })] } } }]);
  const m = musicServer({ keys, fetcher, clock: () => now });
  assert.deepEqual(await m.search({ q: 'A & B=c', sf: 'jp' }), [slim('1'), { ...slim('2'), url: null, preview: null, art: null }]);
  await m.search({ q: 'x', sf: 'jp' });
  assert.deepEqual([calls[0].origin, calls[0].path, calls[0].q], [MUSIC, '/v1/catalog/jp/search', { term: 'A & B=c', types: 'songs', limit: '10' }]);
  assert.deepEqual(part(calls[0].auth, 1), { iss: keys.teamId, iat: now / 1000, exp: now / 1000 + 1800 });
  assert.ok(signed(calls[0].auth));
  assert.equal(calls[1].auth, calls[0].auth);
  now += 1800_000; await m.search({ q: 'x', sf: 'jp' });
  assert.notEqual(calls[2].auth, calls[0].auth);
});

test('ID から引く：重なりは1つに。1曲も見つからなければ空', async () => {
  const { calls, fetcher } = apple((u) => (u.searchParams.get('ids') === '9' ? [404] : [200, { data: [song('1')] }]));
  const m = musicServer({ keys, fetcher });
  assert.deepEqual(await m.songs({ ids: ['1', '2', '1'], sf: 'jp' }), [slim('1')]);
  assert.deepEqual([calls[0].path, calls[0].q], ['/v1/catalog/jp/songs', { ids: '1,2' }]);
  assert.deepEqual(await m.songs({ ids: ['9'], sf: 'us' }), []);
});

test('Apple Music がない国：us でもう一度。鍵のまちがい（401）や混みあい（429）ではやりなおさない', async () => {
  const a = apple((u) => (u.pathname.includes('/us/') ? [200, { results: { songs: { data: [song('1')] } } }] : [400]));
  assert.equal((await musicServer({ keys, fetcher: a.fetcher }).search({ q: 'x', sf: 'zz' })).length, 1);
  assert.deepEqual(a.calls.map((c) => c.path), ['/v1/catalog/zz/search', '/v1/catalog/us/search']);
  for (const [status, code] of [[401, 'music_failed'], [429, 'music_busy'], [500, 'music_failed']]) {
    const b = apple(() => [status]);
    await assert.rejects(musicServer({ keys, fetcher: b.fetcher }).search({ q: 'x', sf: 'jp' }), { code, status });
    await assert.rejects(musicServer({ keys, fetcher: b.fetcher }).songs({ ids: ['1'], sf: 'jp' }), { code, status });
    assert.equal(b.calls.length, 2);
  }
});

test('結果が空なら空。つながらない・鍵がない', async () => {
  assert.deepEqual(await musicServer({ keys, fetcher: apple(() => [200, { results: {} }]).fetcher }).search({ q: 'x', sf: 'jp' }), []);
  await assert.rejects(musicServer({ keys, fetcher: async () => { throw new TypeError('x'); } }).search({ q: 'x', sf: 'jp' }), { code: 'music_unreachable' });
  await assert.rejects(musicServer({ keys: { ...keys, p8: undefined }, fetcher: apple(() => [200]).fetcher }).search({ q: 'x', sf: 'jp' }), { code: 'music_not_configured' });
});

test('ID と国の形', () => {
  for (const x of ['1', '1440873107']) assert.ok(isSongId(x));
  for (const x of ['', 'a', '1,2', 1, null, '1'.repeat(21)]) assert.ok(!isSongId(x));
  for (const x of ['jp', 'us']) assert.ok(isStorefront(x));
  for (const x of ['JP', 'j', 'jpn', '', '../', undefined]) assert.ok(!isStorefront(x));
});
