// アプリと同じ道で本物の Supabase に話しかけるテスト（Phase 2 の 8）。
// アプリに入れた supabase-js（www/vendor/supabase.js）と、アプリの約束ごと（www/js/server.js：今のふたりの読み方・写真の置き場所・
// 知らせのチャンネル・呼べる関数の一覧）をそのまま使う。公開の鍵も、アプリと同じ新しい形（sb_publishable_…）。
// ほかの 2組テストは fetch と WebSocket を直接使っているので、アプリが本当に通る道はここで見る。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '../../www/vendor/supabase.js';
import { RPC, checkCall, callRpc, readCouple, photoPath, bucketOf, coupleChannel } from '../../www/js/server.js';
import { sb } from './env.mjs';
import { person, removePerson, couple, admin } from './people.mjs';
import { JPEG } from './files.mjs';
import { until, wait } from './channel.mjs';

let A1, A2, B1, X;
let coupleA, coupleB;
const clients = [];
const placed = [];   // 置いた写真（後かたづけ用）[bucket, name]

// アプリと同じ作り方（ログインの状態は覚えない・トークンを自動で新しくしない、だけがちがう）
async function client(p) {
  const c = createClient(sb.url, sb.publishable, { auth: { persistSession: false, autoRefreshToken: false } });
  clients.push(c);
  if (!p) return c;
  const { error } = await c.auth.signInWithPassword({ email: p.email, password: p.password });
  if (error) throw new Error(`${p.tag} が supabase-js でログインできない：${error.message}`);
  return c;
}
// アプリと同じ coupleChannel で入る。入れたら 'SUBSCRIBED'、断られたら 'CHANNEL_ERROR …'
function join(c, id, events) {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve('timeout'), 15000);
    coupleChannel(c, id, (payload) => events.push(payload), (status, err) => {
      if (!['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT'].includes(status)) return;
      clearTimeout(t);
      resolve(status === 'CHANNEL_ERROR' ? `CHANNEL_ERROR ${err?.message ?? ''}` : status);
    });
  });
}

before(async () => {
  assert.ok(sb.publishable, 'supabase status に PUBLISHABLE_KEY がない（アプリと同じ鍵で試せない）');
  [A1, A2, B1, X] = await Promise.all(['ca1', 'ca2', 'cb1', 'cx'].map((t) => person(t)));
  coupleA = await couple(A1, A2);
  coupleB = await couple(B1);
});

after(async () => {
  for (const c of clients) { await c.removeAllChannels().catch(() => {}); c.realtime.disconnect(); }
  for (const b of ['photos', 'secret']) {
    const names = placed.filter(([x]) => x === b).map(([, n]) => n);
    if (names.length) await admin(`/storage/v1/object/${b}`, { method: 'DELETE', body: { prefixes: names } });
  }
  const xs = X ? (await admin(`/rest/v1/couple_members?user_id=eq.${X.id}&select=couple_id`)).json ?? [] : [];
  for (const p of [A1, A2, B1, X]) if (p) await removePerson(p).catch(() => {});
  const cs = [coupleA, coupleB, ...xs.map((m) => m.couple_id)].filter(Boolean);
  if (cs.length) await admin(`/rest/v1/couples?id=in.(${cs.join(',')})`, { method: 'DELETE' });
});

test('公開の鍵が新しい形（sb_publishable_…）でも、決まりの見え方は同じ。今のふたりは readCouple で読める', async () => {
  assert.match(sb.publishable, /^sb_publishable_/, '公開の鍵が新しい形でない');
  const a1 = await client(A1), b1 = await client(B1);
  assert.equal((await readCouple(a1))?.id, coupleA, 'A1 の今のふたりがちがう');
  assert.equal((await readCouple(b1))?.id, coupleB, 'B1 の今のふたりがちがう');
  const mine = await a1.from('entries').insert({ couple_id: coupleA, author: A1.id, section: 'like', title: 'A の好き' }).select('id');
  assert.ifError(mine.error);
  assert.ifError((await b1.from('entries').insert({ couple_id: coupleB, author: B1.id, section: 'like', title: 'B の好き' })).error);
  const seen = await a1.from('entries').select('title');
  assert.ifError(seen.error);
  assert.deepEqual(seen.data.map((e) => e.title), ['A の好き'], 'となりの組の記録が見える');
  const wrong = await a1.from('entries').insert({ couple_id: coupleB, author: A1.id, section: 'like', title: 'となりに書く' });
  assert.match(wrong.error?.message ?? '', /row-level security/, `となりの組に書けてしまう：${JSON.stringify(wrong.error)}`);
  const nobody = await (await client(null)).from('entries').select('title');
  assert.ok(nobody.error || !nobody.data.length, 'ログインしていない人に記録が見える');
});

test('知らせ：アプリと同じ coupleChannel で、相手の書きこみが届く。となりの組は入れない', async () => {
  const a1 = await client(A1), a2 = await client(A2), b1 = await client(B1);
  const got = [], nextDoor = [];
  assert.equal(await join(a2, coupleA, got), 'SUBSCRIBED', '相手が今のふたりのチャンネルに入れない');
  const refused = await join(b1, coupleA, nextDoor);
  assert.notEqual(refused, 'SUBSCRIBED', 'となりの組が入れてしまう');
  await b1.removeAllChannels();   // 断られたチャンネルは外す（アプリと同じ。つなぎ直しをくり返させない）
  await wait(500);
  const e = await a1.from('entries').insert({ couple_id: coupleA, author: A1.id, section: 'place', title: 'とどく？' }).select('id');
  assert.ifError(e.error);
  const id = e.data[0].id;
  assert.ok(await until(() => got.some((p) => p.table === 'entries' && p.op === 'insert' && p.id === id)), `相手に届かない：${JSON.stringify(got)}`);
  assert.deepEqual(nextDoor, [], 'となりの組に届いた');
});

test('写真：アプリの置き場所（photoPath）なら置けて、相手が読める。secret は相手も読めない。となりの組には置けない', async () => {
  const a1 = await client(A1), a2 = await client(A2), b1 = await client(B1);
  const put = async (c, path) => { const [b, n] = bucketOf(path); const r = await c.storage.from(b).upload(n, new Blob([JPEG], { type: 'image/jpeg' }), { contentType: 'image/jpeg' }); if (!r.error) placed.push([b, n]); return r; };
  const signed = async (c, path) => { const [b, n] = bucketOf(path); const r = await c.storage.from(b).createSignedUrls([n], 60); return !r.error && !!r.data?.[0]?.signedUrl; };
  const shared = photoPath(coupleA, A1.id);
  assert.match(shared, new RegExp(`^${coupleA}/${A1.id}/[0-9a-f-]{36}\\.jpg$`));
  assert.ifError((await put(a1, shared)).error);
  assert.ok(await signed(a2, shared), '相手が読めない');
  assert.ok(!(await signed(b1, shared)), 'となりの組が読めてしまう');
  const own = photoPath(coupleA, A1.id, { secret: true });
  assert.equal(bucketOf(own)[0], 'secret');
  assert.ifError((await put(a1, own)).error);
  assert.ok(await signed(a1, own), '本人が自分だけの写真を読めない');
  assert.ok(!(await signed(a2, own)), '相手が自分だけの写真を読めてしまう');
  assert.ok((await put(a1, photoPath(coupleB, A1.id))).error, 'となりの組のフォルダに置けてしまう');
});

test('呼べる関数の一覧（server.js の RPC）が、本物にその名前と引数である', async () => {
  const x = await client(X);
  const sample = { date: '2024-02-03', text: 'ABCD-EFGH', uuid: crypto.randomUUID(), boolean: true };
  assert.equal(await readCouple(x), null, 'どこにも入っていないのに、ふたりがある');
  const seen = [];
  for (const [name, args] of Object.entries(RPC)) {
    const body = Object.fromEntries(Object.entries(args).map(([k, t]) => [k, sample[t]]));
    assert.ok(Object.values(body).every((v) => v !== undefined), `${name} の引数の型の、ためす値がない`);
    try {
      const out = await callRpc(x, name, body);
      if (name === 'create_couple') assert.equal((await readCouple(x))?.id, out, 'ふたりを作ったのに、今のふたりがちがう');
      if (name === 'unpair') assert.equal(await readCouple(x), null, '解除したのに、今のふたりが残っている');
      seen.push(`${name}:ok`);
    } catch (e) {
      assert.notEqual(e.code, 'PGRST202', `${name}(${Object.keys(args).join(', ')}) が本物にない：${e.message}`);
      assert.doesNotMatch(e.message, /permission denied/i, `${name} をログインした人が呼べない`);
      seen.push(`${name}:${e.message}`);
    }
  }
  assert.equal(seen.length, Object.keys(RPC).length);
  // 一覧にない名前・引数は、送る前に止まる
  assert.throws(() => checkCall(RPC, 'purge_due'), /一覧にない関数/);
  await assert.rejects(callRpc(x, 'join_couple', { code: 'ABCD-EFGH' }), /一覧にない引数/);
});

test('Apple でサインインのあとの名前：どのふたりにもいない人が、名前が空のときだけ入れられる（Phase 2 の 11。アプリと同じ書き方）', async () => {
  const n = await person('cn');   // はじめての人と同じく、名前は空（handle_new_user）
  try {
    const c = await client(n);
    const name = async () => (await c.from('profiles').select('display_name').eq('id', n.id)).data?.[0]?.display_name;
    assert.equal(await name(), '', 'はじめての人の名前が空でない');
    const put = (v) => c.from('profiles').update({ display_name: v }).eq('id', n.id).eq('display_name', '');
    assert.equal((await put('はじめの名前')).error, null, 'どのふたりにもいない人が、自分の名前を入れられない（知らせのトリガーで止まる？）');
    assert.equal(await name(), 'はじめの名前');
    assert.equal((await put('ちがう名前')).error, null);
    assert.equal(await name(), 'はじめの名前', '名前があるのに、上書きした');
  } finally { await removePerson(n).catch(() => {}); }
});
