// 場所さがしと曲のサーバー側（20261222130000_places.sql・20261225120000_music.sql・Edge Functions の maps・maps-token・music）。
// CI には Apple の鍵がないので、本物の答えの手前（ログイン・頼み方のまちがい・1日の上限・鍵がないとき）までを見る。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { sb } from './env.mjs';
import { person, removePerson, couple, admin, as, anon } from './people.mjs';

let A, B, coupleA;
const fn = (name, token, body = {}) => fetch(`${sb.url}/functions/v1/${name}`, {
  method: 'POST', headers: { apikey: sb.anon, ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
const use = async (who, what) => { const r = await admin('/rest/v1/rpc/use_maps', { method: 'POST', body: { who: who.id, what } }); assert.equal(r.status, 200, JSON.stringify(r.json)); return r.json; };

before(async () => {
  [A, B] = [await person('maps1'), await person('maps2')];
  coupleA = await couple(A, B);
});
after(async () => {
  await admin(`/rest/v1/couples?id=eq.${coupleA}`, { method: 'DELETE' });
  for (const p of [A, B]) if (p) await removePerson(p);
});

test('place_id：Place ID の形だけ入る。前からの記録（空）も、今までどおり足せる', async () => {
  const add = (o) => as(A, '/rest/v1/entries', { method: 'POST', body: { section: 'place', title: 'x', couple_id: coupleA, ...o } });
  const r = await add({ place_id: 'I63802885C8189B2B' });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json[0].place_id, 'I63802885C8189B2B');
  assert.equal((await add({})).status, 201);
  for (const place_id of ['A,B', '', 'あ', 'x'.repeat(129)]) assert.equal((await add({ place_id })).status, 400, `入ってしまう：${place_id.slice(0, 10)}`);
});

test('1日の上限：届いたら false。種類ごと・人ごとに数える。前の日の数は消える', async () => {
  const day = new Date().toISOString().slice(0, 10);
  const set = (d, n) => admin('/rest/v1/maps_usage', { method: 'POST', body: { user_id: A.id, day: d, kind: 'search', n } });
  assert.ok((await set('2026-01-01', 200)).status < 300);
  assert.equal(await use(A, 'search'), true, '前の日の数で止まる');
  const rows = async () => (await admin(`/rest/v1/maps_usage?user_id=eq.${A.id}&select=day,kind,n`)).json;
  assert.deepEqual(await rows(), [{ day, kind: 'search', n: 1 }]);
  await admin(`/rest/v1/maps_usage?user_id=eq.${A.id}`, { method: 'PATCH', body: { n: 199 } });
  assert.equal(await use(A, 'search'), true, '200 回目');
  assert.equal(await use(A, 'search'), false, '201 回目が通る');
  assert.equal((await rows())[0].n, 200);
  assert.equal(await use(A, 'places'), true, 'ほかの種類まで止まる');
  assert.equal(await use(B, 'search'), true, 'ほかの人まで止まる');
});

test('回数の表と use_maps は、アプリからは読めない・呼べない', async () => {
  for (const r of [await as(A, '/rest/v1/maps_usage?select=n'), await anon('/rest/v1/maps_usage?select=n'),
    await as(A, '/rest/v1/rpc/use_maps', { method: 'POST', body: { who: A.id, what: 'search' } })]) assert.ok(r.status >= 400, `通ってしまう：${r.status} ${JSON.stringify(r.json)}`);
});

test('maps・maps-token：ログインしていないと 401、頼み方がちがうと 400、上限なら 429、鍵がなければ 503', async () => {
  for (const name of ['maps', 'maps-token']) assert.equal((await fn(name, null, { q: 'x' })).status, 401, name);
  for (const body of [{}, { q: '  ' }, { q: 'x'.repeat(201) }, { ids: [] }, { ids: 'IA' }, { ids: ['A,B'] }, { ids: Array(51).fill('IA') }]) {
    const r = await fn('maps', B.token, body);
    assert.deepEqual([r.status, r.json?.error], [400, 'bad_request'], JSON.stringify(body).slice(0, 40));
  }
  const full = await fn('maps', A.token, { q: '水族館', lang: 'ja' });   // A は前のテストで、さがす上限に届いている
  assert.deepEqual([full.status, full.json?.error], [429, 'too_many']);
  for (const [name, body] of [['maps', { q: '水族館', lang: 'ja', near: { lat: 35, lng: 139 } }], ['maps', { ids: ['IA'] }], ['maps-token', {}]]) {
    const r = await fn(name, B.token, body);
    assert.deepEqual([r.status, r.json?.error], [503, 'maps_not_configured'], name);
  }
});

test('music：ログインしていないと 401、頼み方がちがうと 400、上限（地図とは別に数える）なら 429、鍵がなければ 503', async () => {
  assert.equal((await fn('music', null, { q: 'x' })).status, 401);
  for (const body of [{}, { q: '  ' }, { q: 'x'.repeat(201) }, { ids: [] }, { ids: '1' }, { ids: ['1,2'] }, { ids: ['a'] }, { ids: [1] }, { ids: Array(51).fill('1') }]) {
    const r = await fn('music', B.token, body);
    assert.deepEqual([r.status, r.json?.error], [400, 'bad_request'], JSON.stringify(body).slice(0, 40));
  }
  const day = new Date().toISOString().slice(0, 10);
  assert.ok((await admin('/rest/v1/maps_usage', { method: 'POST', body: { user_id: A.id, day, kind: 'song_search', n: 300 } })).status < 300);
  const full = await fn('music', A.token, { q: '曲', sf: 'jp' });   // A は、場所さがしも曲さがしも上限
  assert.deepEqual([full.status, full.json?.error], [429, 'too_many']);
  for (const [who, body] of [[B, { q: '曲', sf: 'jp' }], [B, { q: '曲', sf: '../' }], [A, { ids: ['1440873107'], sf: 'jp' }]]) {
    const r = await fn('music', who.token, body);
    assert.deepEqual([r.status, r.json?.error], [503, 'music_not_configured'], JSON.stringify(body));
  }
});
