// 審査用のコードのテスト（設計書 §5.3・§9.1 の 2.1。20261210130000_review.sql）。上から順に流れる（前のテストの状態を使う）。
// 審査用のコードは何回でも使えて、使うたびに新しいふたり（審査の人と審査用の相手・サンプルの記録）ができる。ほかのふたりは見えない。
// コードは毎回 review_code_new で作る（決まった値をここに書かない）。サンプルの中身もテスト用の仮のもの。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { sb } from './env.mjs';
import { person, removePerson, couple, admin, as, anon } from './people.mjs';
import { JPEG, rand, at, put, get } from './files.mjs';

const P = {};
const run = rand();
const SAMPLE_PHOTO = `review/test-${run}.jpg`;
let code, code2, coupleN, coupleR1, coupleR2, photoR1;
const placed = [];

const rpc = (p, name, args = {}) => (p ? as(p, `/rest/v1/rpc/${name}`, { method: 'POST', body: args }) : anon(`/rest/v1/rpc/${name}`, { method: 'POST', body: args }));
const show = (r) => `${r.status} ${JSON.stringify(r.json)}`;
const ok = (r, what) => { assert.ok(r.status >= 200 && r.status < 300, `${what}：できるはずが ${show(r)}`); return r.json; };
const denied = (r, what) => assert.ok(r.status >= 400 && /permission denied/.test(r.json?.message), `${what}：止まるはずが ${show(r)}`);
const refused = (r, key, what) => {
  assert.equal(r.status, 200, `${what}：${show(r)}`);
  assert.equal(r.json?.error, key, `${what}：理由がちがう ${show(r)}`);
};
const coupleOf = async (p) => (await admin(`/rest/v1/couple_members?user_id=eq.${p.id}&left_at=is.null&select=couple_id`)).json[0]?.couple_id ?? null;
const members = async (c) => ok(await admin(`/rest/v1/couple_members?couple_id=eq.${c}&left_at=is.null&select=user_id,review_partner`), 'メンバー')
  .sort((a, b) => (a.user_id < b.user_id ? -1 : 1));
const read = async (p, table, q = 'select=*') => ok(await as(p, `/rest/v1/${table}?${q}`), `${p.tag} が ${table} を読む`);
const attempts = async (p) => ok(await admin(`/rest/v1/join_attempts?user_id=eq.${p.id}`), 'まちがいの数').length;
// 何でもできる鍵で、サンプルの写真を置く・消す（ユーザーがダッシュボードで置くのと同じ）
const storageAdmin = (path, init) => fetch(`${sb.url}/storage/v1/${path}`, {
  ...init, headers: { apikey: sb.service, ...(sb.service.startsWith('eyJ') ? { Authorization: `Bearer ${sb.service}` } : {}), ...init.headers },
});
const spaced = (c) => `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8)}`;

before(async () => {
  const tags = ['partner', 'r1', 'r2', 'r3', 'r4', 'n1', 'n2'];
  (await Promise.all(tags.map((t) => person(`review-${t}`)))).forEach((p, i) => { P[tags[i]] = p; });
  coupleN = await couple(P.n1, P.n2);
  // 審査用の相手（ダッシュボードで作る管理用のアカウントのかわり）と、サンプル
  ok(await admin('/rest/v1/rpc/review_setup', { method: 'POST', body: { partner_id: P.partner.id, partner_name: 'テストの相手', start_days: 400 } }), '相手を決める');
  const es = ok(await admin('/rest/v1/review_entries', { method: 'POST', body: [
    { by_partner: true, days_ago: 30, data: { section: 'place', title: `サンプルの場所 ${run}`, body: '仮の本文', lat: 35.0, lng: 139.0, photo: SAMPLE_PHOTO } },
    { by_partner: true, days_ago: null, data: { section: 'wish', title: `行きたいところ ${run}` } },
    { by_partner: false, days_ago: null, data: { section: 'like', title: `自分の好きなもの ${run}` } },
  ] }), 'サンプルの記録');
  ok(await admin('/rest/v1/review_comments', { method: 'POST', body: [{ entry: es[0].id, by_partner: true, body: `ひとこと ${run}` }] }), 'サンプルのひとこと');
  ok(await admin('/rest/v1/review_moods', { method: 'POST', body: [{ by_partner: true, days_ago: 1, level: 4, note: '', shared: true }] }), 'サンプルの気分');
  const up = await storageAdmin(`object/photos/${SAMPLE_PHOTO}`, { method: 'POST', body: JPEG, headers: { 'Content-Type': 'image/jpeg' } });
  assert.ok(up.ok, `サンプルの写真を置けない：${up.status} ${await up.text()}`);
});

after(async () => {
  await storageAdmin('object/photos', { method: 'DELETE', body: JSON.stringify({ prefixes: [SAMPLE_PHOTO, ...placed] }), headers: { 'Content-Type': 'application/json' } }).catch(() => {});
  await admin('/rest/v1/review_entries?id=gt.0', { method: 'DELETE' });
  await admin('/rest/v1/review_moods?id=gt.0', { method: 'DELETE' });
  await admin('/rest/v1/review_codes?code_hash=neq.x', { method: 'DELETE' });
  await admin('/rest/v1/review_config?id=eq.true', { method: 'DELETE' });
  const all = Object.values(P);
  const cs = ok(await admin(`/rest/v1/couple_members?user_id=in.(${all.map((p) => p.id).join(',')})&select=couple_id`), 'あとかたづけ').map((m) => m.couple_id);
  if (cs.length) await admin(`/rest/v1/couples?id=in.(${[...new Set(cs)].join(',')})`, { method: 'DELETE' });
  for (const p of all) await removePerson(p).catch(() => {});
});

test('審査用の表と手入れ用の関数は、ログインしていない人にもふつうの人にも使えない。中で使う関数も呼べない', async () => {
  for (const t of ['review_config', 'review_codes', 'review_entries', 'review_comments', 'review_moods']) {
    for (const r of [await anon(`/rest/v1/${t}?select=*`), await as(P.n1, `/rest/v1/${t}?select=*`)]) {
      assert.ok(r.status >= 400, `${t} が読める：${show(r)}`);
    }
  }
  const fns = { review_setup: { partner_id: P.n1.id, partner_name: 'x' }, review_code_new: {}, review_code_stop: {}, review_close: {},
    review_code_hash: { code: 'x' }, usable_review_code: { wanted: 'x', who: P.n1.id }, couple_has_records: { c: coupleN }, join_review: { who: P.n1.id, code: 'x' } };
  for (const [f, args] of Object.entries(fns)) {
    denied(await rpc(null, f, args), `ログインなしで ${f}`);
    denied(await rpc(P.n1, f, args), `ふつうの人が ${f}`);
  }
});

test('サンプルの写真は review/<名前>.jpg だけ。まちがった名前は、入れるときに止まる（審査の人がコードを入れたときではなく）', async () => {
  for (const [data, what] of [
    [{ section: 'place', title: 'x', photo: 'review/a b.jpg' }, '名前に空白'],
    [{ section: 'place', title: 'x', photo: 'review/sub/a.jpg' }, 'review/ の下のフォルダ'],
    [{ section: 'place', title: 'x', photo: 'review/a.png' }, 'JPEG でない名前'],
    [{ section: 'place', title: 'x', photo: `${coupleN}/${P.n1.id}/a.jpg` }, 'ふたりのフォルダの写真'],
    [{ section: 'place', title: 'x', more_photos: ['review/a.jpg', 'review/../a.jpg'] }, 'ほかの写真に、まちがった名前'],
    [{ section: 'place', title: 'x', more_photos: 'review/a.jpg' }, 'ほかの写真が配列でない'],
  ]) {
    const r = await admin('/rest/v1/review_entries', { method: 'POST', body: [{ by_partner: true, days_ago: null, data }] });
    assert.ok(r.status >= 400 && /review_entries_data_check/.test(r.json?.message ?? ''), `${what}：止まるはずが ${show(r)}`);
  }
});

test('コードは 12 文字（XXXX-XXXX-XXXX）で、ハッシュだけを覚える', async () => {
  code = ok(await admin('/rest/v1/rpc/review_code_new', { method: 'POST', body: { memo: 'テスト' } }), 'コードを作る');
  assert.match(code, /^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
  const rows = ok(await admin('/rest/v1/review_codes?select=*'), 'コードの表');
  assert.equal(rows.length, 1);
  assert.ok(!JSON.stringify(rows).includes(code.replace(/-/g, '')), 'コードの値がそのまま残っている');
});

test('入る前に、審査用の相手の名前が見える。見るだけでは何もできない', async () => {
  const before = (await admin('/rest/v1/couples?select=id')).json.length;
  assert.deepEqual(ok(await rpc(P.r1, 'peek_invite', { invite_code: code.toLowerCase() }), '見る'), { name: 'テストの相手' });
  assert.equal(await coupleOf(P.r1), null, '見ただけで入ってしまった');
  assert.equal((await admin('/rest/v1/couples?select=id')).json.length, before, '見ただけでふたりができた');
  assert.equal(await attempts(P.r1), 0, '審査用のコードを、まちがいに数えた');
});

test('審査用のコードで入ると、相手とサンプルのある新しいふたりができる', async () => {
  coupleR1 = ok(await rpc(P.r1, 'join_couple', { invite_code: ` ${code} ` }), 'R1 が入る').couple_id;
  assert.ok(coupleR1);
  assert.notEqual(coupleR1, coupleN);
  assert.deepEqual(await members(coupleR1), [{ user_id: P.r1.id, review_partner: false }, { user_id: P.partner.id, review_partner: true }]
    .sort((a, b) => (a.user_id < b.user_id ? -1 : 1)));
  const k = (await read(P.r1, 'couples'))[0];
  assert.equal(k.id, coupleR1);
  const d = new Date(); d.setUTCDate(d.getUTCDate() - 400);
  assert.ok(Math.abs(Date.parse(k.start_date) - Date.parse(d.toISOString().slice(0, 10))) <= 864e5, `付き合った日が 400 日前でない：${k.start_date}`);
  const es = await read(P.r1, 'entries');
  assert.deepEqual(es.map((e) => e.title).sort(), [`サンプルの場所 ${run}`, `行きたいところ ${run}`, `自分の好きなもの ${run}`].sort());
  const placeE = es.find((e) => e.section === 'place');
  assert.equal(placeE.author, P.partner.id);
  assert.equal(placeE.photo, SAMPLE_PHOTO);
  assert.ok(placeE.date, '日付（30日前）がない');
  assert.equal(es.find((e) => e.section === 'like').author, P.r1.id, '審査の人の分が、審査の人のものになっていない');
  assert.deepEqual((await read(P.r1, 'comments')).map((c) => [c.body, c.entry_id, c.author]), [[`ひとこと ${run}`, placeE.id, P.partner.id]]);
  assert.equal((await read(P.r1, 'moods')).length, 1, '相手の共有した気分が見えない');
  assert.ok((await read(P.r1, 'profiles')).some((p) => p.display_name === 'テストの相手'), '相手の名前が見えない');
  assert.equal(ok(await admin('/rest/v1/review_codes?select=uses'), '回数')[0].uses, 1);
});

test('審査の人は、相手の「行きたいところ」を「行った！」にできて、自分の分はなおせる。サンプルの写真は読めるが消せない', async () => {
  const es = await read(P.r1, 'entries');
  const wish = es.find((e) => e.section === 'wish');
  ok(await as(P.r1, `/rest/v1/entries?id=eq.${wish.id}`, { method: 'PATCH', body: { section: 'place', body: '行った' } }), '行った！にする');
  const like = es.find((e) => e.section === 'like');
  ok(await as(P.r1, `/rest/v1/entries?id=eq.${like.id}`, { method: 'PATCH', body: { title: 'なおした' } }), '自分の分をなおす');
  const r = await get(P.r1, 'photos', SAMPLE_PHOTO);
  assert.equal(r.status, 200, `サンプルの写真が読めない：${show(r)}`);
  const del = await as(P.r1, '/storage/v1/object/photos', { method: 'DELETE', body: { prefixes: [SAMPLE_PHOTO] } });
  if (del.status === 200) assert.deepEqual(del.json, [], `サンプルの写真を消せた：${show(del)}`);
  assert.equal((await get(P.r1, 'photos', SAMPLE_PHOTO)).status, 200, 'サンプルの写真が消えた');
  // 審査の人が自分の写真を上げる（片づけで消えるかを、あとで見る）
  photoR1 = at(coupleR1, P.r1);
  ok(await put(P.r1, 'photos', photoR1), '審査の人が写真を上げる');
  placed.push(photoR1);
});

test('2人目の審査の人（1人だけの空のふたりがある）も、同じコードで別の新しいふたりに入る。おたがいのふたりは見えない', async () => {
  const empty = ok(await rpc(P.r2, 'create_couple', {}), 'R2 が空のふたりを作る');
  coupleR2 = ok(await rpc(P.r2, 'join_couple', { invite_code: spaced(code.replace(/-/g, '')) }), 'R2 が入る').couple_id;
  assert.ok(coupleR2 && coupleR2 !== coupleR1);
  assert.deepEqual((await admin(`/rest/v1/couples?id=eq.${empty}`)).json, [], '空のふたりが残っている');
  // 相手は2組に同時にいる
  assert.equal(ok(await admin(`/rest/v1/couple_members?user_id=eq.${P.partner.id}&left_at=is.null`), '相手の行').length, 2);
  const es2 = await read(P.r2, 'entries');
  assert.equal(es2.length, 3);
  assert.ok(es2.every((e) => e.couple_id === coupleR2), 'R2 にほかのふたりの記録が見える');
  assert.ok(es2.some((e) => e.section === 'wish'), 'R1 の「行った！」が R2 のサンプルにまで効いた');
  assert.ok((await read(P.r1, 'entries')).every((e) => e.couple_id === coupleR1), 'R1 にほかのふたりの記録が見える');
  assert.deepEqual((await read(P.r2, 'couples')).map((k) => k.id), [coupleR2]);
  assert.deepEqual((await read(P.r1, 'couple_members', 'select=user_id')).map((m) => m.user_id).sort(), [P.r1.id, P.partner.id].sort());
  // 審査の人の写真は、ほかの審査の人から読めない
  assert.notEqual((await get(P.r2, 'photos', photoR1)).status, 200, 'R2 が R1 の写真を読めた');
  assert.equal(ok(await admin('/rest/v1/review_codes?select=uses'), '回数')[0].uses, 2);
});

test('ふつうのふたりからは、審査用のふたりもサンプルの写真も見えない。「1人1つ」はふつうの人には今のまま', async () => {
  assert.ok((await read(P.n1, 'entries')).every((e) => e.couple_id === coupleN));
  assert.deepEqual((await read(P.n1, 'couples')).map((k) => k.id), [coupleN]);
  assert.ok(!(await read(P.n1, 'profiles')).some((p) => p.id === P.partner.id), 'ふつうの人に審査用の相手の名前が見える');
  assert.notEqual((await get(P.n1, 'photos', SAMPLE_PHOTO)).status, 200, 'ふつうの人がサンプルの写真を読めた');
  assert.notEqual((await get(P.r3, 'photos', SAMPLE_PHOTO)).status, 200, 'ふたりのいない人がサンプルの写真を読めた');
  const r = await admin('/rest/v1/couple_members', { method: 'POST', body: { couple_id: coupleR1, user_id: P.n1.id } });
  assert.equal(r.status, 409, `ふつうの人が2つのふたりに入れた：${show(r)}`);
});

test('すでに相手がいる人は入れない。1人だけで記録のある人も入れない', async () => {
  refused(await rpc(P.r1, 'join_couple', { invite_code: code }), 'already_in_couple', 'R1 がもう一度');
  refused(await rpc(P.n1, 'join_couple', { invite_code: code }), 'already_in_couple', 'ふつうのふたりの人が');
  const solo = ok(await rpc(P.r3, 'create_couple', {}), 'R3 がふたりを作る');
  ok(await as(P.r3, '/rest/v1/entries', { method: 'POST', body: { section: 'like', title: '残したい', couple_id: solo } }), 'R3 が書く');
  refused(await rpc(P.r3, 'join_couple', { invite_code: code }), 'has_records', '記録のある R3 が');
  assert.equal(await coupleOf(P.r3), solo);
  assert.equal(ok(await admin('/rest/v1/review_codes?select=uses'), '回数')[0].uses, 2, '入れなかったのに数えた');
});

test('止めたコード・期限切れのコード・ちがうコードは、ふつうのまちがいと同じ（invite_invalid で、数える）', async () => {
  code2 = ok(await admin('/rest/v1/rpc/review_code_new', { method: 'POST', body: { memo: '期限切れ', valid_for: '1 hour' } }), '2つ目のコード');
  ok(await admin(`/rest/v1/review_codes?note=eq.${encodeURIComponent('期限切れ')}`, { method: 'PATCH', body: { expires_at: new Date(Date.now() - 1000).toISOString() } }), '期限を切る（準備）');
  refused(await rpc(P.r4, 'peek_invite', { invite_code: code2 }), 'invite_invalid', '期限切れを見る');
  refused(await rpc(P.r4, 'join_couple', { invite_code: code2 }), 'invite_invalid', '期限切れで入る');
  const wrong = `${code.slice(0, -1)}${code.endsWith('2') ? '3' : '2'}`;
  refused(await rpc(P.r4, 'join_couple', { invite_code: wrong }), 'invite_invalid', 'ちがうコード');
  refused(await rpc(P.r4, 'join_couple', { invite_code: code.replace(/-/g, '').slice(0, 8) }), 'invite_invalid', '頭の8文字だけ');
  assert.equal(ok(await admin('/rest/v1/rpc/review_code_stop', { method: 'POST', body: { code } }), '止める'), 1);
  refused(await rpc(P.r4, 'peek_invite', { invite_code: code }), 'invite_invalid', '止めたコードを見る');
  refused(await rpc(P.r4, 'join_couple', { invite_code: code }), 'invite_invalid', '止めたコードで入る');
  assert.equal(await attempts(P.r4), 6, 'まちがいに数えていない');
  assert.equal(await coupleOf(P.r4), null);
  // 相手が決まっていなければ、止めていないコードでも使えない
  ok(await admin('/rest/v1/review_codes?code_hash=neq.x', { method: 'PATCH', body: { enabled: true, expires_at: null } }), 'もう一度使えるように（準備）');
  ok(await admin('/rest/v1/review_config?id=eq.true', { method: 'PATCH', body: { partner: null } }), '相手を外す（準備）');
  refused(await rpc(P.r4, 'join_couple', { invite_code: code }), 'invite_invalid', '相手のいないとき');
  ok(await admin('/rest/v1/review_config?id=eq.true', { method: 'PATCH', body: { partner: P.partner.id } }), '相手を戻す');
  assert.equal(ok(await admin('/rest/v1/rpc/review_code_stop', { method: 'POST', body: {} }), '全部止める'), 2);
});

test('片づけ：審査用のふたりを閉じて、次の purge で写真ごと消える。サンプルの写真と相手のアカウントは残る。ふつうのふたりはそのまま', async () => {
  ok(await rpc(P.r2, 'unpair'), 'R2 が解除する（30日待ちのふたりも片づけるか）');
  assert.equal(ok(await admin('/rest/v1/rpc/review_close', { method: 'POST', body: {} }), '片づける'), 2);
  const ks = ok(await admin(`/rest/v1/couples?id=in.(${coupleR1},${coupleR2})&select=id,closing_at,purge_after,closing_reason`), 'ふたり');
  assert.ok(ks.every((k) => k.closing_at && Date.parse(k.purge_after) <= Date.now()), `すぐ消してよいになっていない：${JSON.stringify(ks)}`);
  assert.equal(ks.find((k) => k.id === coupleR1).closing_reason, 'review_ended');
  assert.deepEqual(ok(await rpc(P.r1, 'my_closed_couples'), '解除したふたり'), [], '片づけたふたりが「元に戻す」に出る');
  assert.equal(await coupleOf(P.r1), null);
  // ほかのテストのファイル（closing.test）が同時に purge を呼ぶと、ここより先に消えていることがある。そのときは消えたことを見る
  const due = ok(await admin('/rest/v1/rpc/purge_due', { method: 'POST', body: {} }), '消すふたり');
  for (const c of [coupleR1, coupleR2]) {
    if (!due.some((d) => d.couple_id === c)) assert.deepEqual(ok(await admin(`/rest/v1/couples?id=eq.${c}`), 'ふたり'), [], `${c} が消すものに入っていない`);
  }
  const dueR1 = due.find((d) => d.couple_id === coupleR1);
  if (dueR1) assert.ok(dueR1.photos.some((x) => x.path === photoR1), '審査の人の写真が消すものに入っていない');
  assert.ok(!due.some((d) => d.photos.some((x) => x.path.startsWith('review/'))), 'サンプルの写真を消そうとしている');
  assert.ok(!due.some((d) => d.couple_id === coupleN), 'ふつうのふたりまで消そうとしている');
  for (const c of [coupleR1, coupleR2]) ok(await admin('/rest/v1/rpc/purge_couple', { method: 'POST', body: { couple: c } }), '消す');
  assert.deepEqual(ok(await admin(`/rest/v1/couples?id=in.(${coupleR1},${coupleR2})`), 'ふたり'), []);
  assert.equal(ok(await admin(`/rest/v1/couple_members?user_id=eq.${P.partner.id}`), '相手の行').length, 0);
  assert.equal((await admin(`/auth/v1/admin/users/${P.partner.id}`)).status, 200, '相手のアカウントが消えた');
  const r = await storageAdmin(`object/authenticated/photos/${SAMPLE_PHOTO}`, { method: 'GET', headers: {} });
  assert.equal(r.status, 200, 'サンプルの写真が消えた');
  assert.equal((await read(P.n1, 'couples')).length, 1, 'ふつうのふたりが消えた');
});
