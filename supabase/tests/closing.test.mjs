// ペア解除・元に戻す・自分の分を保存・片づけ・退会のテスト（Phase 2 の 7。設計書 §4.5・§5.4・§2.3 の 12）。
// 上から順に流れる（前のテストの状態を使う）。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { sb, call } from './env.mjs';
import { person, removePerson, couple, admin, as, anon } from './people.mjs';
import { at, put, get, sign } from './files.mjs';
import { listen, until, wait, closeAll, has } from './channel.mjs';

const P = {};
let coupleA, coupleD, coupleF, coupleG, coupleH;
const placed = [];

const rpc = (p, name, args = {}) => (p ? as(p, `/rest/v1/rpc/${name}`, { method: 'POST', body: args }) : anon(`/rest/v1/rpc/${name}`, { method: 'POST', body: args }));
const show = (r) => `${r.status} ${JSON.stringify(r.json)}`;
const ok = (r, what) => { assert.ok(r.status >= 200 && r.status < 300, `${what}：できるはずが ${show(r)}`); return r.json; };
const fails = (r, key, what) => {
  assert.equal(r.status, 400, `${what}：止まるはずが ${show(r)}`);
  assert.equal(r.json?.message, key, `${what}：理由がちがう ${show(r)}`);
};
const add = async (p, table, body, c) => ok(await as(p, `/rest/v1/${table}`, { method: 'POST', body: { ...body, couple_id: c } }), `${p.tag} が ${table} に書く`)[0];
const ids = async (p, table) => ok(await as(p, `/rest/v1/${table}?select=id`), `${p.tag} が ${table} を読む`).map((x) => x.id);
const place = async (p, c, bucket = 'photos') => {
  const path = at(c, p);
  ok(await put(p, bucket, path), `${p.tag} が写真を置く`);
  placed.push({ bucket, path });
  return path;
};
const exists = async (bucket, path) => {
  const folder = path.split('/').slice(0, -1).join('/');
  const r = await admin(`/storage/v1/object/list/${bucket}`, { method: 'POST', body: { prefix: folder, limit: 100 } });
  return ok(r, '一覧').some((o) => `${folder}/${o.name}` === path);
};
const fn = (name, token, body = {}, apikey = sb.anon) => fetch(`${sb.url}/functions/v1/${name}`, {
  method: 'POST',
  headers: { apikey, ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
}).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
const userGone = async (p) => (await call(`/auth/v1/admin/users/${p.id}`, { key: sb.service })).status === 404;
const row = async (table, filter) => (await admin(`/rest/v1/${table}?${filter}`)).json;

before(async () => {
  const tags = ['a1', 'a2', 'd1', 'd2', 'e1', 'f1', 'f2', 'g1', 'g2', 'h1', 'h2', 'n1'];
  (await Promise.all(tags.map((t) => person(`close-${t}`)))).forEach((p, i) => { P[tags[i]] = p; });
  coupleA = await couple(P.a1, P.a2);
  coupleD = await couple(P.d1, P.d2);
  coupleF = await couple(P.f1, P.f2);
  coupleG = await couple(P.g1, P.g2);
  coupleH = await couple(P.h1, P.h2);
});

after(async () => {
  closeAll();
  for (const b of ['photos', 'secret']) {
    const paths = placed.filter((x) => x.bucket === b).map((x) => x.path);
    if (paths.length) await admin(`/storage/v1/object/${b}`, { method: 'DELETE', body: { prefixes: paths } });
  }
  const all = Object.values(P);
  const cs = (await admin(`/rest/v1/couple_members?user_id=in.(${all.map((p) => p.id).join(',')})&select=couple_id`)).json?.map((m) => m.couple_id) ?? [];
  for (const p of all) await removePerson(p).catch(() => {});
  const list = [...new Set([...cs, coupleA, coupleD, coupleF, coupleG, coupleH].filter(Boolean))];
  if (list.length) await admin(`/rest/v1/couples?id=in.(${list.join(',')})`, { method: 'DELETE' });
});

test('ログインしていない人は解除の関数を呼べない。片づけ・退会の下ごしらえの関数は service だけ', async () => {
  const ZERO = '00000000-0000-0000-0000-000000000000';
  for (const [f, args] of Object.entries({ unpair: {}, my_closed_couples: {}, restore_couple: { couple: ZERO }, export_mine: { couple: ZERO } })) {
    const r = await rpc(null, f, args);
    assert.ok(r.status >= 400 && /permission denied/.test(r.json?.message), `ログインなしで ${f} が呼べる：${show(r)}`);
  }
  const inner = { leavers: { c: ZERO }, purge_due: {}, purge_couple: { couple: ZERO }, purge_small: {}, photos_of: { who: ZERO }, close_for_deletion: { who: ZERO }, solo_photos_of: { who: ZERO } };
  for (const [f, args] of Object.entries(inner)) {
    const r = await rpc(P.n1, f, args);
    assert.ok(r.status >= 400 && /permission denied/.test(r.json?.message), `ログインした人が ${f} を呼べる：${show(r)}`);
  }
});

test('解除：ふたりとも共有の記録が見えなくなり、相手に知らせが届く。チャンネルにはもう入れない', async () => {
  const e1 = await add(P.a1, 'entries', { section: 'place', title: 'A1 の場所' }, coupleA);
  await add(P.a1, 'entries', { section: 'secret', title: 'A1 だけ' }, coupleA);
  const e2 = await add(P.a2, 'entries', { section: 'like', title: 'A2 の好き' }, coupleA);
  await add(P.a1, 'comments', { entry_id: e2.id, body: 'A1 のひとこと' }, coupleA);
  await add(P.a2, 'comments', { entry_id: e1.id, body: 'A2 のひとこと' }, coupleA);
  await add(P.a1, 'moods', { date: '2026-11-28', level: 3 }, coupleA);
  await add(P.a2, 'moods', { date: '2026-11-28', level: 4, shared: true }, coupleA);
  P.a1.photo = await place(P.a1, coupleA);
  P.a1.secretPhoto = await place(P.a1, coupleA, 'secret');
  P.a2.photo = await place(P.a2, coupleA);
  const ear = listen(P.a2, `couple:${coupleA}`);
  assert.equal(await ear.join, 'ok');
  await wait(500);

  assert.equal(ok(await rpc(P.a1, 'unpair'), 'A1 が解除する'), coupleA);
  for (const p of [P.a1, P.a2]) {
    assert.deepEqual(await ids(p, 'entries'), [], `${p.tag} に記録が見える`);
    assert.deepEqual(await ids(p, 'couples'), [], `${p.tag} にふたりが見える`);
    assert.deepEqual(await ids(p, 'profiles'), [p.id], `${p.tag} に相手の名前が見える`);
  }
  assert.ok((await as(P.a2, '/rest/v1/entries', { method: 'POST', body: { section: 'place', couple_id: coupleA } })).status >= 400, '解除したふたりに書ける');
  denied(await get(P.a2, 'photos', P.a1.photo), '相手の写真を読む');
  assert.ok(await until(() => has(ear, 'couples', 'update', coupleA) && has(ear, 'couple_members', 'update')), `解除が相手に届かない：${JSON.stringify(ear.events)}`);
  assert.notEqual(await listen(P.a2, `couple:${coupleA}`).join, 'ok', '解除したふたりのチャンネルに入れる');
  fails(await rpc(P.a1, 'unpair'), 'not_in_couple', 'もう一度解除する');
  const mine = ok(await rpc(P.a1, 'my_closed_couples'), '解除したふたり');
  assert.equal(mine.length, 1);
  assert.equal(mine[0].couple_id, coupleA);
  assert.equal(mine[0].restorable, true);
  const days = (new Date(mine[0].purge_after) - Date.now()) / 864e5;
  assert.ok(days > 29.9 && days <= 30, `30日でない：${days}`);
});

function denied(r, what) {
  assert.ok(r.status >= 400, `${what}：止まるはずが ${show(r)}`);
}

test('自分の分を保存：自分が書いたものと自分の写真だけ。相手の分は入らない', async () => {
  const a1 = ok(await rpc(P.a1, 'export_mine', { couple: coupleA }), 'A1 が書き出す');
  assert.deepEqual(a1.entries.map((e) => e.title).sort(), ['A1 だけ', 'A1 の場所']);
  assert.deepEqual(a1.comments.map((c) => c.body), ['A1 のひとこと']);
  assert.equal(a1.moods.length, 1);
  assert.deepEqual(a1.photos.map((x) => `${x.bucket}/${x.path}`).sort(), [`photos/${P.a1.photo}`, `secret/${P.a1.secretPhoto}`].sort());
  assert.ok(a1.entries.every((e) => e.author === P.a1.id) && a1.comments.every((c) => c.author === P.a1.id) && a1.moods.every((m) => m.user_id === P.a1.id));
  const a2 = ok(await rpc(P.a2, 'export_mine', { couple: coupleA }), 'A2 が書き出す');
  assert.deepEqual(a2.entries.map((e) => e.title), ['A2 の好き']);
  assert.deepEqual(a2.photos.map((x) => x.path), [P.a2.photo]);
  ok(await get(P.a1, 'photos', P.a1.photo), 'A1 が自分の写真を読む');
  ok(await sign(P.a1, 'secret', P.a1.secretPhoto), 'A1 が自分だけの写真の URL を作る');
  denied(await get(P.a1, 'photos', P.a2.photo), 'A1 が相手の写真を読む');
  fails(await rpc(P.n1, 'export_mine', { couple: coupleA }), 'restore_unavailable', 'メンバーでない人が書き出す');
});

test('元に戻す：ふたりとも押したら戻る。片方だけでは戻らない', async () => {
  assert.deepEqual(ok(await rpc(P.a1, 'restore_couple', { couple: coupleA }), 'A1 が押す'), { restored: false });
  assert.deepEqual(await ids(P.a1, 'entries'), [], '片方だけで戻った');
  const seen = ok(await rpc(P.a2, 'my_closed_couples'), 'A2 が見る')[0];
  assert.equal(seen.partner_wants_back, true);
  assert.equal(seen.i_want_back, false);
  assert.deepEqual(ok(await rpc(P.a2, 'restore_couple', { couple: coupleA }), 'A2 も押す'), { restored: true });
  assert.equal((await ids(P.a2, 'entries')).length, 2, '戻ったら共有の記録が見える（secret はのぞく）');
  assert.deepEqual((await ids(P.a1, 'couples')), [coupleA]);
  ok(await get(P.a2, 'photos', P.a1.photo), '戻ったら相手の写真も見える');
  assert.deepEqual(ok(await rpc(P.a1, 'my_closed_couples'), '解除したふたり'), []);
  fails(await rpc(P.n1, 'restore_couple', { couple: coupleA }), 'restore_unavailable', 'メンバーでない人が戻す');
});

test('相手が別のふたりに入っていたら戻せない。30日すぎたら戻せない', async () => {
  ok(await rpc(P.f1, 'unpair'), 'F1 が解除する');
  ok(await rpc(P.f2, 'create_couple', {}), 'F2 はすぐ新しいふたりを作れる');
  fails(await rpc(P.f1, 'restore_couple', { couple: coupleF }), 'partner_moved_on', '相手が別のふたりにいるときに戻す');
  fails(await rpc(P.f2, 'restore_couple', { couple: coupleF }), 'already_in_couple', '自分が別のふたりにいるときに戻す');
  P.f1.photo = await place(P.f1, coupleF).catch(() => null);   // 解除したふたりには置けない
  assert.equal(P.f1.photo, null, '解除したふたりに写真を置けてしまう');
  // 片づけのテスト用に、F のふたりに写真を入れておく（service で）
  const path = `${coupleF}/${P.f1.id}/old.jpg`;
  const r = await fetch(`${sb.url}/storage/v1/object/photos/${path}`, {
    method: 'POST', body: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
    headers: { apikey: sb.service, ...(sb.service.startsWith('eyJ') ? { Authorization: `Bearer ${sb.service}` } : {}), 'Content-Type': 'image/jpeg' },
  });
  assert.equal(r.status, 200, `準備の写真を置けない：${await r.text()}`);
  placed.push({ bucket: 'photos', path });
  P.f1.oldPhoto = path;
  ok(await admin(`/rest/v1/couples?id=eq.${coupleF}`, { method: 'PATCH', body: { purge_after: new Date(Date.now() - 1000).toISOString() } }), '30日すぎたことにする（準備）');
  fails(await rpc(P.f1, 'restore_couple', { couple: coupleF }), 'restore_unavailable', '30日すぎてから戻す');
  fails(await rpc(P.f1, 'export_mine', { couple: coupleF }), 'restore_unavailable', '30日すぎてから書き出す');
  assert.deepEqual(ok(await rpc(P.f1, 'my_closed_couples'), '解除したふたり'), []);
});

test('片づけ：呼べるのは新しい形の secret key だけ。30日すぎたふたりを写真ごと消し、ほかはさわらない', async () => {
  assert.ok(sb.secret?.startsWith('sb_secret_'), 'supabase status に新しい形の secret key（SECRET_KEY）がない');
  ok(await rpc(P.h1, 'unpair'), 'H1 が解除する（まだ30日たっていない）');
  ok(await admin('/rest/v1/join_attempts', { method: 'POST', body: [
    { user_id: P.n1.id, at: new Date(Date.now() - 2 * 864e5).toISOString() },
    { user_id: P.n1.id, at: new Date().toISOString() },   // まとめて入れるときは、どの行も同じ欄にする
  ] }), 'まちがいの記録（古いのと新しいの）');
  // service だと名のる、署名のでたらめな JWT（その場で作る）
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const forged = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role: 'service_role', iss: 'supabase-demo', exp: Math.floor(Date.now() / 1000) + 3600 })}.${'x'.repeat(43)}`;
  const wrong = `sb_secret_${'x'.repeat(31)}`;
  // 入口の確かめ（verify_jwt）は切ってあるので、関数の中のくらべで止まる（403。入口の kong が知らない鍵を断れば 401）
  for (const [who, token, apikey] of [
    ['ログインしていない人', null, sb.anon],
    ['ふつうの人', P.n1.token, sb.anon],
    ['公開の鍵（昔の形）', sb.anon.startsWith('eyJ') ? sb.anon : null, sb.anon],
    ['公開の鍵（新しい形）', null, sb.publishable],
    ['昔の形の service の鍵', sb.service.startsWith('eyJ') ? sb.service : null, sb.anon],
    ['署名のでたらめな service の JWT', forged, sb.anon],
    ['でたらめな secret key（apikey の欄）', null, wrong],
    ['でたらめな secret key（Authorization の欄）', wrong, sb.anon],
    ['本物の secret key でも Authorization の欄だけ', sb.secret, sb.anon],
  ]) {
    if (!apikey || (who.includes('昔の形') && !token)) continue;
    const r = await fn('purge', token, {}, apikey);
    assert.ok(r.status === 401 || r.status === 403, `${who}で片づけが呼べる：${show(r)}`);
  }
  assert.ok(await exists('photos', P.f1.oldPhoto), '呼べないはずの片づけが動いた');
  // データベースの時計と同じ呼び方：secret key を apikey の欄に入れるだけ（Authorization はなし）
  const r = await fn('purge', null, {}, sb.secret);
  assert.equal(r.status, 200, `片づけ：${show(r)}`);
  assert.ok(r.json.purged.includes(coupleF), `F が消えていない：${show(r)}`);
  assert.deepEqual(await row('couples', `id=eq.${coupleF}`), [], 'F の行が残っている');
  assert.equal(await exists('photos', P.f1.oldPhoto), false, 'F の写真が残っている');
  assert.equal((await row('couples', `id=eq.${coupleH}`)).length, 1, 'まだ30日たっていない H まで消えた');
  assert.equal((await row('couples', `id=eq.${coupleA}`)).length, 1, '使っている A まで消えた');
  assert.equal(await exists('photos', P.a1.photo), true, 'A の写真まで消えた');
  assert.equal((await row('join_attempts', `user_id=eq.${P.n1.id}`)).length, 1, '古いまちがいの記録だけ消える');
});

// 毎日の時計（20261206130000_purge_daily.sql）：psql でデータベースに直接つないで確かめる。
// Vault に URL と鍵を入れて private.purge_now() を呼び、pg_net が purge に届けた答え（net._http_response）を見る
const hidden = (t) => String(t).replace(/sb_secret_[\w-]+/g, 'sb_secret_…').replace(/eyJ[\w-]{10,}(\.[\w-]+)*/g, 'eyJ…');
function psql(sql, vars = {}) {
  const args = Object.entries(vars).flatMap(([k, v]) => ['-v', `${k}=${v}`]);
  const r = spawnSync('psql', [sb.db, '-X', '-At', '-v', 'ON_ERROR_STOP=1', ...args], { input: sql, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: hidden(r.stderr || '') };
}
const hasPsql = !spawnSync('psql', ['--version']).error;

test('毎日の片づけ：時計は毎日 18:00 UTC。Vault の URL と secret key で purge に届き、通る', { skip: !hasPsql && !process.env.CI && 'psql がない（CI では必ず流す）' }, async () => {
  assert.ok(hasPsql, 'psql がない');
  assert.ok(sb.db, 'supabase status に DB_URL がない');
  const job = psql(`select schedule || ' ' || active || ' ' || command from cron.job where jobname = 'paratrail-purge';`);
  assert.equal(job.out, '0 18 * * * true select private.purge_now()', `時計がちがう：${job.out} ${job.err}`);
  // API（PostgREST）からは見えない・呼べない
  const exposed = await as(P.n1, '/rest/v1/rpc/purge_now', { method: 'POST', body: {} });
  assert.ok(exposed.status >= 400, `purge_now が API から呼べる：${show(exposed)}`);
  // Vault に入っていなければ、呼ぶところで止まる（何も送らない）
  const none = psql(`select count(*) from vault.decrypted_secrets where name in ('project_url', 'purge_key');`);
  if (none.out === '0') {
    const stop = psql('select private.purge_now();');
    assert.ok(!stop.ok && stop.err.includes('purge_not_configured'), `Vault が空なのに呼べる・止まり方がちがう：${stop.out} ${stop.err}`);
  }
  // 手元の Docker の中では、データベースから見た Supabase の入口は kong のコンテナ（本物では https://<project-ref>.supabase.co）。
  // 名前は動かすたびに docker から読む（中の番号 8000 は kong の決まり）。手元でもう一度流したときは、入っている値を書きかえる
  const names = () => (spawnSync('docker', ['ps', '--format', '{{.Names}}'], { encoding: 'utf8' }).stdout || '').trim().split(/\s+/);
  const kong = names().find((n) => n.startsWith('supabase_kong_'));
  assert.ok(kong, `kong のコンテナが見つからない（コンテナ：${names().join(' ')}）`);
  const put = psql(['project_url', 'purge_key'].map((name, i) => `
select vault.create_secret(:'v${i}', '${name}') where not exists (select 1 from vault.decrypted_secrets where name = '${name}');
select vault.update_secret(id, :'v${i}') from vault.decrypted_secrets where name = '${name}';`).join(''),
  { v0: `http://${kong}:8000`, v1: sb.secret });
  assert.ok(put.ok, `Vault に入れられない：${put.err}`);
  const sent = psql('select private.purge_now();');
  assert.ok(sent.ok && /^\d+$/.test(sent.out), `purge_now が呼べない：${sent.out} ${sent.err}`);
  let got = '';
  for (let i = 0; i < 60 && !got; i++) {
    await new Promise((res) => setTimeout(res, 500));
    got = psql(`select coalesce(status_code::text, '-') || ' ' || coalesce(error_msg, '') || ' ' || coalesce(content, '') from net._http_response where id = ${sent.out};`).out;
  }
  assert.ok(got, `purge の答えが来ない（入口：${kong}）`);
  assert.match(got, /^200 /, `purge に届かない・断られた：${hidden(got).slice(0, 300)}（入口：${kong}、コンテナ：${names().join(' ')}）`);
  assert.ok(Array.isArray(JSON.parse(got.replace(/^200\s+/, '')).purged), `purge の答えの形がちがう：${hidden(got).slice(0, 300)}`);
});

test('退会（相手がいる）：自分の写真・記録・アカウントが消え、ふたりは解除中に。相手は自分の分を保存できるが、戻せない', async () => {
  const e1 = await add(P.d1, 'entries', { section: 'place', title: 'D1 の場所' }, coupleD);
  const c2 = await add(P.d2, 'comments', { entry_id: e1.id, body: 'D2 のひとこと' }, coupleD);
  const e2 = await add(P.d2, 'entries', { section: 'like', title: 'D2 の好き' }, coupleD);
  const p1 = await place(P.d1, coupleD);
  const s1 = await place(P.d1, coupleD, 'secret');
  const p2 = await place(P.d2, coupleD);
  const ear = listen(P.d2, `couple:${coupleD}`);
  assert.equal(await ear.join, 'ok');
  await wait(500);

  const r = await fn('delete-account', P.d1.token, { authorizationCode: 'テストなので本物ではない' });
  assert.equal(r.status, 200, `退会：${show(r)}`);
  assert.equal(r.json.deleted, true);
  assert.equal(r.json.apple, 'skipped', 'CI には Apple の鍵がないので、取り消しは呼ばない（中身は apple-revoke.test）');
  assert.equal(r.json.photos, 2);
  assert.ok(await userGone(P.d1), 'アカウントが残っている');
  assert.equal(await exists('photos', p1), false, '写真が残っている');
  assert.equal(await exists('secret', s1), false, '自分だけの写真が残っている');
  assert.equal(await exists('photos', p2), true, '相手の写真まで消えた');
  assert.deepEqual(await row('entries', `id=eq.${e1.id}`), [], '記録が残っている');
  assert.deepEqual(await row('comments', `id=eq.${c2.id}`), [], '自分の記録についた相手のひとことが残っている');
  assert.deepEqual(await row('profiles', `id=eq.${P.d1.id}`), [], 'プロフィールが残っている');
  const k = (await row('couples', `id=eq.${coupleD}`))[0];
  assert.ok(k.closing_at && k.closing_reason === 'account_deleted', `ふたりが解除中になっていない：${JSON.stringify(k)}`);
  assert.ok(await until(() => has(ear, 'couples', 'update', coupleD)), `相手に届かない：${JSON.stringify(ear.events)}`);
  assert.deepEqual(await ids(P.d2, 'entries'), [], '相手にまだ記録が見える');
  const seen = ok(await rpc(P.d2, 'my_closed_couples'), 'D2 が見る');
  assert.equal(seen[0].restorable, false);
  fails(await rpc(P.d2, 'restore_couple', { couple: coupleD }), 'restore_unavailable', '退会した人のふたりを戻す');
  const mine = ok(await rpc(P.d2, 'export_mine', { couple: coupleD }), 'D2 が自分の分を保存');
  assert.deepEqual(mine.entries.map((e) => e.id), [e2.id]);
  assert.deepEqual(mine.photos.map((x) => x.path), [p2]);
  ok(await rpc(P.d2, 'create_couple', {}), 'D2 はすぐ新しいふたりを作れる');
  P.d1.removed = true;
});

test('退会（1人だけのふたり）：ふたりごと写真も消える。何回呼んでも困らない', async () => {
  const solo = ok(await rpc(P.e1, 'create_couple', {}), 'E1 が1人で作る');
  await add(P.e1, 'entries', { section: 'place', title: 'E1 の場所' }, solo);
  const p = await place(P.e1, solo);
  const r = await fn('delete-account', P.e1.token);
  assert.equal(r.status, 200, `退会：${show(r)}`);
  assert.ok(await userGone(P.e1));
  assert.deepEqual(await row('couples', `id=eq.${solo}`), [], '1人だけのふたりが残っている');
  assert.equal(await exists('photos', p), false, '写真が残っている');
  const again = await fn('delete-account', P.e1.token);
  assert.ok(again.status === 401 || again.status === 403, `消したアカウントでまた呼べる：${show(again)}`);
});

test('退会：前に解除したふたりも、もう戻せない。ログインしていない人は呼べない', async () => {
  ok(await rpc(P.g1, 'unpair'), 'G1 が解除する');
  assert.deepEqual(ok(await rpc(P.g2, 'restore_couple', { couple: coupleG }), 'G2 が戻すを押す'), { restored: false });
  const r = await fn('delete-account', P.g1.token);
  assert.equal(r.status, 200, `退会：${show(r)}`);
  assert.equal(ok(await rpc(P.g2, 'my_closed_couples'), 'G2 が見る')[0].restorable, false);
  fails(await rpc(P.g2, 'restore_couple', { couple: coupleG }), 'restore_unavailable', '退会した人と解除したふたりを、1人で戻す');
  const nobody = await fn('delete-account', null);
  assert.ok(nobody.status === 401 || nobody.status === 403, `ログインなしで呼べる：${show(nobody)}`);
});
