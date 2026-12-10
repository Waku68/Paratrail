// 写真の上限と買い切りの 2組テスト（設計書 D1。20261210120000_photo_quota.sql）。
// 本物の Apple の署名は作れないので、買ったことは service の鍵で apply_transaction を直接呼んで書く
// （Edge Function の verify-purchase は、署名を確かめてから同じ関数を呼ぶ。署名の確かめは apple-jws.test）。
// 上から順に流れる（前のテストの状態を使う）。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { sb } from './env.mjs';
import { person, removePerson, couple, admin, as, anon } from './people.mjs';
import { JPEG, at, put, get, remove } from './files.mjs';

const P = {};
let coupleA, coupleB;
const couples = [];
const placed = [];

const rpc = (p, name, args = {}) => (p ? as(p, `/rest/v1/rpc/${name}`, { method: 'POST', body: args }) : anon(`/rest/v1/rpc/${name}`, { method: 'POST', body: args }));
const show = (r) => `${r.status} ${JSON.stringify(r.json)}`;
const ok = (r, what) => { assert.ok(r.status >= 200 && r.status < 300, `${what}：できるはずが ${show(r)}`); return r.json; };
const quota = async (p) => ok(await rpc(p, 'photo_quota'), `${p.tag} の枚数と上限`);
const RLS = /row-level security/;
const denied = (r, what) => {
  assert.ok(r.status >= 400, `${what}：止まるはずが ${show(r)}`);
  assert.match(`${r.json?.message ?? ''} ${r.json?.error ?? ''}`, RLS, `${what}：止まった理由がちがう ${show(r)}`);
};
async function place(p, c, bucket = 'photos') {
  const path = at(c, p);
  const r = await put(p, bucket, path);
  if (r.status < 300) placed.push({ bucket, path });
  return { r, path };
}
// 準備：service の鍵で、決まりを通らずにまとめて置く（上限の手前まで埋める）
async function fill(c, who, n) {
  const key = sb.service;
  for (let i = 0; i < n; i += 20) {
    await Promise.all(Array.from({ length: Math.min(20, n - i) }, async (_, j) => {
      const bucket = (i + j) % 5 === 0 ? 'secret' : 'photos';   // 自分だけの写真（secret）も数える
      const path = at(c, who[(i + j) % who.length]);
      const r = await fetch(`${sb.url}/storage/v1/object/${bucket}/${path}`, {
        method: 'POST', body: JPEG,
        headers: { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}), 'Content-Type': 'image/jpeg' },
      });
      assert.ok(r.status < 300, `準備の写真を置けない：${r.status} ${await r.text()}`);
      placed.push({ bucket, path });
    }));
  }
}
// 確かめた取引（verify-purchase が作るもの。日時は 1970 年からのミリ秒）
let seq = 0;
const T0 = Date.now();
const txn = (otid, o = {}) => ({ original_transaction_id: otid, transaction_id: `${otid}-${++seq}`, product_id: 'com.waku68.paratrail.photos',
  environment: 'Sandbox', purchased_at: T0 - 1000, revoked_at: null, signed_at: T0 + seq, ...o });
const apply = async (who, t) => ok(await admin('/rest/v1/rpc/apply_transaction', { method: 'POST', body: { who: who?.id ?? null, t } }), 'apply_transaction');
const OT1 = `test-${T0}-1`, OT2 = `test-${T0}-2`;
const fn = (name, token, body = {}) => fetch(`${sb.url}/functions/v1/${name}`, {
  method: 'POST', headers: { apikey: sb.anon, ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

before(async () => {
  const tags = ['a1', 'a2', 'b1', 'b2', 'n1', 'l1'];
  (await Promise.all(tags.map((t) => person(`quota-${t}`)))).forEach((p, i) => { P[tags[i]] = p; });
  coupleA = await couple(P.a1, P.a2);
  coupleB = await couple(P.b1, P.b2);
  couples.push(coupleA, coupleB);
});

after(async () => {
  for (const b of ['photos', 'secret']) {
    const paths = placed.filter((x) => x.bucket === b).map((x) => x.path);
    for (let i = 0; i < paths.length; i += 100) await admin(`/storage/v1/object/${b}`, { method: 'DELETE', body: { prefixes: paths.slice(i, i + 100) } });
  }
  const all = Object.values(P);
  const cs = (await admin(`/rest/v1/couple_members?user_id=in.(${all.map((p) => p.id).join(',')})&select=couple_id`)).json?.map((m) => m.couple_id) ?? [];
  for (const p of all) await removePerson(p).catch(() => {});
  const ids = [...new Set([...couples, ...cs])];
  if (ids.length) await admin(`/rest/v1/couples?id=in.(${ids.join(',')})`, { method: 'DELETE' });
});

test('はじめは 0 / 100 枚。どのふたりにもいない人も 100 枚。ログインしていない人は読めない', async () => {
  assert.deepEqual(await quota(P.a1), { used: 0, limit: 100, free: 100, paid_limit: 5000, paid: false, buyer: null });
  assert.deepEqual(await quota(P.l1), { used: 0, limit: 100, free: 100, paid_limit: 5000, paid: false, buyer: null });
  assert.ok((await rpc(null, 'photo_quota')).status >= 400, 'ログインしていない人が枚数を読める');
});

test('買ったことの表は、だれも直接読めない・書けない。apply_transaction はログインした人には呼べない', async () => {
  for (const p of [P.a1, null]) {
    const who = p ? as.bind(null, p) : anon;
    assert.ok((await who('/rest/v1/purchases?select=*')).status >= 400, '買ったことの表が読める');
    assert.ok((await who('/rest/v1/purchases', { method: 'POST', body: { original_transaction_id: 'x', user_id: P.a1.id } })).status >= 400, '買ったことを書ける');
    assert.ok((await rpc(p, 'apply_transaction', { who: P.a1.id, t: txn('x') })).status >= 400, 'apply_transaction を呼べる');
  }
});

test('無料のふたりは 100 枚で止まる（ふたりで合わせて・secret も数える）。消せばまた置ける。となりの組には効かない', async () => {
  await fill(coupleA, [P.a1, P.a2], 99);
  assert.equal((await quota(P.a2)).used, 99);
  const hundredth = await place(P.a1, coupleA);
  ok(hundredth.r, '100 枚目');
  assert.equal((await quota(P.a1)).used, 100);
  denied((await place(P.a2, coupleA)).r, '101 枚目（相手）');
  denied((await place(P.a1, coupleA, 'secret')).r, '101 枚目（自分だけの写真）');
  ok(await get(P.a2, 'photos', hundredth.path), '上限でも前の写真は読める');
  // 消すと1枚あく
  ok(await remove(P.a1, 'photos', hundredth.path), '1枚消す');
  placed.splice(placed.findIndex((x) => x.path === hundredth.path), 1);
  ok((await place(P.a2, coupleA)).r, '消したあとの 100 枚目');
  denied((await place(P.a2, coupleA)).r, 'また 101 枚目');
  // となりの組はふつうに置ける
  ok((await place(P.b1, coupleB)).r, 'となりの組が置く');
  assert.equal((await quota(P.b2)).used, 1);
});

test('記録の写真の列には、置き場の場所の形しか入れられない（列に画像を詰めて上限をすり抜けない）', async () => {
  const entry = (photo, more) => as(P.a1, '/rest/v1/entries', { method: 'POST', body: { section: 'like', title: 'x', couple_id: coupleA, photo, ...(more ? { more_photos: more } : {}) } });
  const good = `${coupleA}/${P.a1.id}/abc-123.jpg`;
  ok(await entry(good), '場所の形の写真');
  ok(await entry(`secret/${good}`), '自分だけの写真の場所');
  ok(await entry(null, [good, good]), 'ほかの写真（場所の形）');
  for (const [photo, more, what] of [
    ['data:image/jpeg;base64,/9j/4AAQ', null, '画像の中身（data URL）'],
    ['https://example.com/a.jpg', null, '外の URL'],
    [`${coupleA}/${P.a1.id}/../x.jpg`, null, 'フォルダをさかのぼる'],
    [null, [good, 'data:image/jpeg;base64,/9j'], 'ほかの写真に画像の中身'],
    [null, { a: good }, 'ほかの写真が配列でない'],
    [null, Array(51).fill(good), 'ほかの写真が 51 枚'],
  ]) {
    const r = await entry(photo, more);
    assert.ok(r.status >= 400 && /entries_(more_)?photo/.test(r.json?.message ?? ''), `${what}：止まるはずが ${show(r)}`);
  }
});

test('買い切り：買った人のふたりは 5,000 枚。となりの組の買いものは効かない。同じ購入はほかの人に使えない', async () => {
  assert.equal(await apply(P.b1, txn(OT1)), 'active');
  assert.deepEqual(await quota(P.b1), { used: 1, limit: 5000, free: 100, paid_limit: 5000, paid: true, buyer: 'me' });
  assert.deepEqual(await quota(P.b2), { used: 1, limit: 5000, free: 100, paid_limit: 5000, paid: true, buyer: 'partner' });
  // となりの組（A）は 100 枚のまま
  assert.equal((await quota(P.a1)).limit, 100);
  denied((await place(P.a1, coupleA)).r, 'となりの組が買ったあとの A の 101 枚目');
  // 同じ購入を A1 が使おうとしても、だめ（何回送っても）
  assert.equal(await apply(P.a1, txn(OT1)), 'taken');
  assert.equal(await apply(P.a1, txn(OT1)), 'taken');
  assert.equal((await quota(P.a1)).paid, false);
  // 買った本人がもう一度送るのはかまわない（買えたのに返事が届かなかったとき・復元）
  assert.equal(await apply(P.b1, txn(OT1)), 'active');
  // A2 が自分で買うと、A は 5,000 枚になって置ける
  assert.equal(await apply(P.a2, txn(OT2)), 'active');
  assert.equal((await quota(P.a1)).buyer, 'partner');
  ok((await place(P.a1, coupleA)).r, '買ったあとの 101 枚目');
});

test('返金で外れて（前の写真は読める・置くのは止まる）、古い取引を送っても戻らず、返金の取り消しで戻る', async () => {
  assert.equal(await apply(null, txn(OT2, { revoked_at: Date.now() })), 'revoked');
  assert.deepEqual(await quota(P.a2), { used: 101, limit: 100, free: 100, paid_limit: 5000, paid: false, buyer: null });
  denied((await place(P.a2, coupleA)).r, '返金のあと');
  const one = placed.find((x) => x.path.startsWith(`${coupleA}/`) && x.bucket === 'photos');
  ok(await get(P.a1, 'photos', one.path), '返金のあとも前の写真は読める');
  // 端末に残っていた、返金より前に署名された取引を送ってきても、外れたまま
  assert.equal(await apply(P.a2, txn(OT2, { signed_at: T0 - 5000 })), 'revoked');
  assert.equal((await quota(P.a2)).paid, false);
  // 返金の取り消し（新しい署名の、返金なしの取引）で戻る
  assert.equal(await apply(null, txn(OT2)), 'active');
  assert.equal((await quota(P.a2)).paid, true);
  // 記録していない購入の知らせは、何もしない
  assert.equal(await apply(null, txn(`unknown-${T0}`)), 'unknown');
  assert.equal((await admin(`/rest/v1/purchases?original_transaction_id=eq.unknown-${T0}`)).json.length, 0);
});

test('解除したら、買ったことは買った人についていく（次の相手とのふたりも 5,000 枚。買っていない人は 100 枚）', async () => {
  ok(await rpc(P.b2, 'unpair'), 'B を解除');
  assert.deepEqual(await quota(P.b1), { used: 0, limit: 5000, free: 100, paid_limit: 5000, paid: true, buyer: 'me' });
  assert.deepEqual(await quota(P.b2), { used: 0, limit: 100, free: 100, paid_limit: 5000, paid: false, buyer: null });
  // B1 が新しいふたりを作って、N1 が入る：N1 から見ても 5,000 枚（買ったのは相手）
  const nb = ok(await rpc(P.b1, 'create_couple', { first_date: null }), 'B1 が新しいふたりを作る');
  couples.push(nb);
  const { code } = ok(await rpc(P.b1, 'make_invite'), '招待コード');
  ok(await rpc(P.n1, 'join_couple', { invite_code: code }), 'N1 が入る');
  assert.deepEqual(await quota(P.n1), { used: 0, limit: 5000, free: 100, paid_limit: 5000, paid: true, buyer: 'partner' });
  // B2 の新しいふたりは 100 枚
  couples.push(ok(await rpc(P.b2, 'create_couple', { first_date: null }), 'B2 が新しいふたりを作る'));
  assert.equal((await quota(P.b2)).limit, 100);
});

test('買った人がアカウントを削除すると、その購入は空き、作りなおしたアカウントで復元できる', async () => {
  assert.equal(await apply(P.n1, txn(OT1)), 'taken', '削除の前は使えない');
  await removePerson(P.b1);
  delete P.b1;
  assert.equal((await quota(P.n1)).paid, false, '買った人がいなくなったら外れる');
  assert.equal(await apply(P.n1, txn(OT1)), 'active', '削除のあとは、ほかのアカウントで復元できる');
  assert.equal((await quota(P.n1)).buyer, 'me');
});

test('verify-purchase：ログインしていないと 401、Apple の署名でないものは 400', async () => {
  const no = await fn('verify-purchase', null, { jws: 'a.b.c' });
  assert.equal(no.status, 401, `ログインしていないのに通る：${show(no)}`);
  for (const jws of ['a.b.c', 'not-a-jws', '']) {
    const r = await fn('verify-purchase', P.a1.token, { jws });
    assert.equal(r.status, 400, `署名のない取引が通る：${show(r)}`);
    assert.equal(r.json?.error, 'bad_jws');
  }
  const n = await fn('appstore-notify', null, { signedPayload: 'a.b.c' });
  assert.equal(n.status, 400, `署名のない知らせが通る：${show(n)}`);
});

// 5,000 枚で止まるか：本当に 5,000 枚置くかわりに、psql でデータベースに直接つないで、置き場の行を足して数えさせる（最後に取り消す）
const hasPsql = !spawnSync('psql', ['--version']).error;
test('買ったふたりは 5,000 枚で止まる', { skip: !hasPsql && !process.env.CI && 'psql がない（CI では必ず流す）' }, () => {
  assert.ok(hasPsql && sb.db, 'psql か DB_URL がない');
  const claims = JSON.stringify({ sub: P.a1.id, role: 'authenticated' });
  const sql = `
begin;
insert into storage.objects (bucket_id, name) select 'photos', '${coupleA}/${P.a1.id}/fill-' || g || '.jpg' from generate_series(1, 4999 - (select public.photos_used('${coupleA}'))) as g;
set local role authenticated;
select set_config('request.jwt.claims', '${claims}', true);
select public.photo_room('${coupleA}');
reset role;
insert into storage.objects (bucket_id, name) values ('photos', '${coupleA}/${P.a1.id}/fill-last.jpg');
set local role authenticated;
select public.photo_room('${coupleA}');
select (public.photo_quota() ->> 'used');
rollback;`;
  const r = spawnSync('psql', [sb.db, '-X', '-At', '-v', 'ON_ERROR_STOP=1'], { input: sql, encoding: 'utf8' });
  assert.equal(r.status, 0, `psql が通らない：${r.stderr}`);
  const lines = r.stdout.trim().split(/\r?\n/).filter((l) => !/^(BEGIN|INSERT|SET|RESET|ROLLBACK)/.test(l));
  assert.deepEqual(lines.filter((l) => /^(t|f|\d+)$/.test(l)), ['t', 'f', '5000'], `4,999 枚なら置けて、5,000 枚で止まるはず：${r.stdout}`);
});

test('枚数を読む関数（photo_quota）は、相手の自分だけの写真の中身を見せない（数だけ）', async () => {
  // secret の写真は本人しか読めない（photos.test でも確かめている）。枚数には入るが、場所や中身は返さない
  const q = await quota(P.a1);
  assert.deepEqual(Object.keys(q).sort(), ['buyer', 'free', 'limit', 'paid', 'paid_limit', 'used']);
  const theirs = placed.find((x) => x.bucket === 'secret' && x.path.includes(`/${P.a2.id}/`));
  assert.ok(theirs, '準備で相手の secret を置いていない');
  assert.ok((await get(P.a1, 'secret', theirs.path)).status >= 400, '相手の自分だけの写真が読める');
});
