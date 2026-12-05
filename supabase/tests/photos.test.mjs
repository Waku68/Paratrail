// 写真の置き場の 2組テスト（Phase 2 の 4。設計書 §4.6・§2.3 の 7）。
// photos：今のふたりの人だけ読める・自分のフォルダにだけ置ける・消せる。secret：本人だけ。JPEG だけ・10MB まで。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { sb } from './env.mjs';
import { person, removePerson, couple, admin } from './people.mjs';

let A1, A2, B1, B2, C1, L;
let coupleA, coupleB, coupleC;
const placed = [];   // 置いた写真（後かたづけ用）

// 小さな JPEG（中身は見ない。置き場は Content-Type で種類を見る）
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);
const rand = () => Math.random().toString(36).slice(2, 10);
const at = (c, p) => `${c}/${p.id}/${rand()}.jpg`;

// Storage API を、その人として（p が null ならログインしていない人）
async function storage(p, path, { method = 'GET', body, type, headers = {} } = {}) {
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
const put = (p, bucket, path, { bytes = JPEG, type = 'image/jpeg', upsert = false } = {}) =>
  storage(p, `object/${bucket}/${path}`, { method: 'POST', body: bytes, type, headers: upsert ? { 'x-upsert': 'true' } : {} });
const get = (p, bucket, path) => storage(p, `object/authenticated/${bucket}/${path}`);
const sign = (p, bucket, path) => storage(p, `object/sign/${bucket}/${path}`, { method: 'POST', body: JSON.stringify({ expiresIn: 60 }), type: 'application/json' });
const list = async (p, bucket, prefix) => {
  const r = await storage(p, `object/list/${bucket}`, { method: 'POST', body: JSON.stringify({ prefix, limit: 100 }), type: 'application/json' });
  return r;
};
const remove = (p, bucket, path) => storage(p, `object/${bucket}`, { method: 'DELETE', body: JSON.stringify({ prefixes: [path] }), type: 'application/json' });

const show = (r) => `${r.status} ${JSON.stringify(r.json)}`;
const ok = (r, what) => { assert.ok(r.status >= 200 && r.status < 300, `${what}：できるはずが ${show(r)}`); return r.json; };
// 止まった理由も見る（ほかのエラーで「止まった」ことにしない）
const denied = (r, what, why) => {
  assert.ok(r.status >= 400, `${what}：止まるはずが ${show(r)}`);
  assert.match(`${r.json?.message ?? ''} ${r.json?.error ?? ''} ${r.json?.statusCode ?? ''}`, why, `${what}：止まった理由がちがう ${show(r)}`);
};
const RLS = /row-level security/;             // 置く：決まりで止まった
const HIDDEN = /not.?found/i;                  // 読む・署名：決まりで見えないと「ない」と返る
const names = (r, what) => ok(r, what).map((o) => o.name);

async function placeOk(p, bucket, path, what) {
  ok(await put(p, bucket, path), what);
  placed.push({ bucket, path });
}

before(async () => {
  [A1, A2, B1, B2, C1, L] = await Promise.all(['pa1', 'pa2', 'pb1', 'pb2', 'pc1', 'ploner'].map((t) => person(t)));
  coupleA = await couple(A1, A2);
  coupleB = await couple(B1, B2);
  coupleC = await couple(C1);
});

after(async () => {
  for (const b of ['photos', 'secret']) {
    const paths = placed.filter((x) => x.bucket === b).map((x) => x.path);
    if (paths.length) await admin(`/storage/v1/object/${b}`, { method: 'DELETE', body: { prefixes: paths } });
  }
  for (const p of [A1, A2, B1, B2, C1, L]) if (p) await removePerson(p).catch(() => {});
  const cs = [coupleA, coupleB, coupleC].filter(Boolean);
  if (cs.length) await admin(`/rest/v1/couples?id=in.(${cs.join(',')})`, { method: 'DELETE' });
});

test('置き場は photos と secret の2つで、どちらも非公開・JPEG だけ・10MB まで', async () => {
  for (const id of ['photos', 'secret']) {
    const b = ok(await admin(`/storage/v1/bucket/${id}`), `${id} を読む`);
    assert.equal(b.public, false, `${id} が公開になっている`);
    assert.equal(Number(b.file_size_limit), 10485760);
    assert.deepEqual(b.allowed_mime_types, ['image/jpeg']);
  }
});

test('photos：今のふたりの人は読めて、となりの組は読めない（§2.3 の 7）', async () => {
  const path = at(coupleA, A1);
  await placeOk(A1, 'photos', path, 'A1 が自分のフォルダに置く');
  ok(await get(A1, 'photos', path), '本人が読む');
  ok(await get(A2, 'photos', path), '相手が読む');
  ok(await sign(A2, 'photos', path), '相手が署名つきの URL を作る');
  assert.ok(names(await list(A2, 'photos', `${coupleA}/${A1.id}`), '相手が一覧を見る').length === 1);
  for (const p of [B1, B2, L]) {
    denied(await get(p, 'photos', path), `${p.tag} が読む`, HIDDEN);
    denied(await sign(p, 'photos', path), `${p.tag} が署名つきの URL を作る`, HIDDEN);
    assert.deepEqual(names(await list(p, 'photos', `${coupleA}/${A1.id}`), `${p.tag} が一覧を見る`), [], `${p.tag} に一覧が見える`);
  }
  denied(await get(null, 'photos', path), 'ログインしていない人が読む', HIDDEN);
});

test('photos：置けるのは、今のふたりの中の自分のフォルダだけ', async () => {
  denied(await put(B1, 'photos', at(coupleA, B1)), 'となりの組のフォルダに置く', RLS);
  denied(await put(B1, 'photos', at(coupleB, B2)), '相手のフォルダに置く', RLS);
  denied(await put(B1, 'photos', `${coupleB}/${rand()}.jpg`), '自分のフォルダの外（ふたりのフォルダの直下）に置く', RLS);
  denied(await put(B1, 'photos', `${B1.id}/${rand()}.jpg`), '今の作り（ユーザーのフォルダだけ）で置く', RLS);
  denied(await put(L, 'photos', at(coupleA, L)), 'どこにも入っていない人が置く', RLS);
  denied(await put(null, 'photos', at(coupleA, A1)), 'ログインしていない人が置く', RLS);
});

test('photos：消せるのは自分の写真だけ。上書きもできない', async () => {
  const path = at(coupleA, A1);
  await placeOk(A1, 'photos', path, '置く');
  assert.deepEqual(ok(await remove(A2, 'photos', path), '相手が消す'), [], '相手が消せてしまう');
  assert.deepEqual(ok(await remove(B1, 'photos', path), 'となりが消す'), [], 'となりの組が消せてしまう');
  assert.ok((await put(A2, 'photos', path, { upsert: true })).status >= 400, '相手が上書きできてしまう');
  assert.ok((await put(A1, 'photos', path, { upsert: true })).status >= 400, '本人でも上書きできてしまう（新しい名前で置く）');
  ok(await get(A2, 'photos', path), 'まだある');
  assert.equal(ok(await remove(A1, 'photos', path), '本人が消す').length, 1);
  denied(await get(A1, 'photos', path), '消したあと', HIDDEN);
});

test('secret：本人だけが読めて、相手にも見えない', async () => {
  const path = at(coupleA, A1);
  await placeOk(A1, 'secret', path, '自分だけの写真を置く');
  ok(await get(A1, 'secret', path), '本人が読む');
  ok(await sign(A1, 'secret', path), '本人が署名つきの URL を作る');
  for (const p of [A2, B1]) {
    denied(await get(p, 'secret', path), `${p.tag} が読む`, HIDDEN);
    denied(await sign(p, 'secret', path), `${p.tag} が署名つきの URL を作る`, HIDDEN);
    assert.deepEqual(names(await list(p, 'secret', `${coupleA}/${A1.id}`), `${p.tag} が一覧を見る`), []);
  }
  assert.deepEqual(ok(await remove(A2, 'secret', path), '相手が消す'), [], '相手が消せてしまう');
  denied(await put(A2, 'secret', at(coupleA, A1)), '相手の secret のフォルダに置く', RLS);
  denied(await put(B1, 'secret', at(coupleA, B1)), 'となりの組の secret に置く', RLS);
});

test('JPEG だけ・10MB まで', async () => {
  const png = await put(A1, 'photos', at(coupleA, A1), { type: 'image/png' });
  denied(png, 'PNG を置く', /mime/i);
  const big = new Uint8Array(10485760 + 1024);
  big.set(JPEG.subarray(0, 4));
  denied(await put(A1, 'photos', at(coupleA, A1), { bytes: big }), '10MB をこえる写真を置く', /size|large/i);
});

test('解除中のふたりの写真は、メンバーにも見えない・置けない', async () => {
  const path = at(coupleC, C1);
  await placeOk(C1, 'photos', path, '置く');
  ok(await admin(`/rest/v1/couples?id=eq.${coupleC}`, { method: 'PATCH', body: { closing_at: new Date().toISOString() } }), '解除中にする（準備）');
  denied(await get(C1, 'photos', path), '解除中に読む', HIDDEN);
  denied(await put(C1, 'photos', at(coupleC, C1)), '解除中に置く', RLS);
});
