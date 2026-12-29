// ペアの関数のテスト（Phase 2 の 5。設計書 §4.4・B5）：作る・招待・入る・付き合った日。端のこと（3人目・期限切れ・
// 使用ずみ・同時に入る・当てずっぽう・1人だけのふたり）も。上から順に流れる（前のテストの状態を使う）。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { person, removePerson, admin, as, anon } from './people.mjs';

const P = {};   // テストの人（名前 → 人）
const rpc = (p, name, args = {}) => (p ? as(p, `/rest/v1/rpc/${name}`, { method: 'POST', body: args }) : anon(`/rest/v1/rpc/${name}`, { method: 'POST', body: args }));
const show = (r) => `${r.status} ${JSON.stringify(r.json)}`;
const ok = (r, what) => { assert.ok(r.status >= 200 && r.status < 300, `${what}：できるはずが ${show(r)}`); return r.json; };
// エラー（P0001）で止まる関数：メッセージがキー
const fails = (r, key, what) => {
  assert.equal(r.status, 400, `${what}：止まるはずが ${show(r)}`);
  assert.equal(r.json?.message, key, `${what}：理由がちがう ${show(r)}`);
};
// {"error": キー} を返す関数（招待コードを見る・入る）
const refused = (r, key, what) => {
  assert.equal(r.status, 200, `${what}：${show(r)}`);
  assert.equal(r.json?.error, key, `${what}：理由がちがう ${show(r)}`);
};
const members = async (c) => ok(await admin(`/rest/v1/couple_members?couple_id=eq.${c}&left_at=is.null&select=user_id`), 'メンバー').map((m) => m.user_id).sort();
const coupleOf = async (p) => (await admin(`/rest/v1/couple_members?user_id=eq.${p.id}&left_at=is.null&select=couple_id`)).json[0]?.couple_id ?? null;
const startOf = async (p) => ok(await as(p, '/rest/v1/couples?select=*'), 'ふたりを読む')[0];
const CODE = /^[2-9A-HJ-NP-Z]{8}$/;   // 0 O 1 I をのぞいた 32 種類
// 関数の名前と、呼ぶときの引数（引数の名前が合わないと「関数がない」になり、権限のテストにならない）
const ZERO = '00000000-0000-0000-0000-000000000000';
const PUBLIC_FNS = { create_couple: {}, make_invite: {}, peek_invite: { invite_code: 'X' }, join_couple: { invite_code: 'X' }, set_start_date: { new_date: '2024-01-01' }, revert_start_date: {}, set_count_from_one: { from_one: true } };
const INNER_FNS = { new_invite_code: {}, clean_invite_code: { invite_code: 'x' }, me: {}, active_members: { c: ZERO }, too_many_tries: { who: ZERO }, usable_invite: { wanted: 'AAAAAAAA' } };

let codeP, codeP3, codeV;

before(async () => {
  const tags = ['p1', 'p2', 'p3', 's1', 'r1', 'v1', 'u1', 'q1', 'q2', 'w1', 'y1', 'x1', 't1', 'l1', 'n1'];
  (await Promise.all(tags.map((t) => person(`pair-${t}`)))).forEach((p, i) => { P[tags[i]] = p; });
});

after(async () => {
  const all = Object.values(P);
  const cs = ok(await admin(`/rest/v1/couple_members?user_id=in.(${all.map((p) => p.id).join(',')})&select=couple_id`), 'あとかたづけ').map((m) => m.couple_id);
  for (const p of all) await removePerson(p).catch(() => {});
  if (cs.length) await admin(`/rest/v1/couples?id=in.(${[...new Set(cs)].join(',')})`, { method: 'DELETE' });
});

test('ログインしていない人はどの関数も呼べない。中で使うだけの関数は、ログインしていても呼べない', async () => {
  for (const [f, args] of Object.entries(PUBLIC_FNS)) {
    const r = await rpc(null, f, args);
    assert.ok(r.status >= 400 && /permission denied/.test(r.json?.message), `ログインなしで ${f} が呼べる：${show(r)}`);
  }
  // 中で使うだけの関数（usable_invite を直接呼ばれると、どのコードがあるかわかってしまう）
  for (const [f, args] of Object.entries(INNER_FNS)) {
    const r = await rpc(P.l1, f, args);
    assert.ok(r.status >= 400 && /permission denied/.test(r.json?.message), `${f} が呼べる：${show(r)}`);
  }
});

test('ふたりを作る：1人だけのふたりができて、1人のまま書ける。2つ目は作れない', async () => {
  const c = ok(await rpc(P.p1, 'create_couple', { first_date: '2024-06-01' }), 'P1 が作る');
  assert.equal(await coupleOf(P.p1), c);
  assert.equal((await startOf(P.p1)).start_date, '2024-06-01');
  ok(await as(P.p1, '/rest/v1/entries', { method: 'POST', body: { section: 'place', title: '1人で', couple_id: c } }), '1人のまま書く');
  fails(await rpc(P.p1, 'create_couple', {}), 'already_in_couple', '2つ目を作る');
});

test('招待コード：8文字・32種類・7日。作り直すと前のは使えない。ふたりがいない人は作れない', async () => {
  const first = ok(await rpc(P.p1, 'make_invite'), 'コードを作る');
  assert.match(first.code, CODE);
  const days = (new Date(first.expires_at) - Date.now()) / 864e5;
  assert.ok(days > 6.9 && days <= 7, `期限が7日でない：${days}`);
  const again = ok(await rpc(P.p1, 'make_invite'), '作り直す');
  assert.notEqual(again.code, first.code);
  codeP = again.code;
  refused(await rpc(P.p2, 'peek_invite', { invite_code: first.code }), 'invite_invalid', '前のコードを見る');
  refused(await rpc(P.p2, 'join_couple', { invite_code: first.code }), 'invite_invalid', '前のコードで入る');
  const listed = ok(await as(P.p1, '/rest/v1/invites?select=code'), '招待コードを読む').map((i) => i.code);
  assert.deepEqual(listed, [codeP], '使えるコードは最後の1つだけ');
  fails(await rpc(P.l1, 'make_invite'), 'not_in_couple', 'ふたりがいない人が作る');
});

test('入る前に、相手の名前が見える（ハイフン・小文字でもよい）。見るだけでは入らない', async () => {
  ok(await as(P.p1, `/rest/v1/profiles?id=eq.${P.p1.id}`, { method: 'PATCH', body: { display_name: 'ぴー' } }), '名前を入れる');
  const typed = `${codeP.slice(0, 4)}-${codeP.slice(4)}`.toLowerCase();
  assert.deepEqual(ok(await rpc(P.p2, 'peek_invite', { invite_code: typed }), '見る'), { name: 'ぴー' });
  assert.equal(await coupleOf(P.p2), null, '見ただけで入ってしまった');
  refused(await rpc(P.p1, 'peek_invite', { invite_code: codeP }), 'own_couple', '自分のコードを見る');
  refused(await rpc(P.p1, 'join_couple', { invite_code: codeP }), 'own_couple', '自分のコードで入る');
});

test('招待コードで入る。使ったコードはもう使えない。3人目は入れない', async () => {
  const c = await coupleOf(P.p1);
  assert.deepEqual(ok(await rpc(P.p2, 'join_couple', { invite_code: ` ${codeP.toLowerCase()} ` }), 'P2 が入る'), { couple_id: c });
  assert.deepEqual(await members(c), [P.p1.id, P.p2.id].sort());
  assert.ok(ok(await as(P.p2, '/rest/v1/entries?select=title'), '読む').some((e) => e.title === '1人で'), '入ったら相手の記録が見える');
  assert.ok(ok(await as(P.p1, '/rest/v1/profiles?select=id'), '読む').some((p) => p.id === P.p2.id), '相手の名前が見える');
  const used = await admin(`/rest/v1/invites?code=eq.${codeP}`);
  assert.equal(used.json[0].used_by, P.p2.id);
  refused(await rpc(P.p3, 'join_couple', { invite_code: codeP }), 'invite_invalid', '使ったコードで3人目が入る');
  refused(await rpc(P.p3, 'peek_invite', { invite_code: codeP }), 'invite_invalid', '使ったコードを見る');
  fails(await rpc(P.p1, 'make_invite'), 'couple_full', 'ふたりがそろったあとにコードを作る');
  // 3人目：そろったふたりの古いコードが残っていても入れない（関数がコードを消すので、表に直接入れて確かめる）
  ok(await admin('/rest/v1/invites', { method: 'POST', body: { code: 'FULL2345', couple_id: c, created_by: P.p1.id, expires_at: new Date(Date.now() + 864e5).toISOString() } }), '残ったコード（準備）');
  refused(await rpc(P.p3, 'peek_invite', { invite_code: 'FULL2345' }), 'couple_full', 'そろったふたりのコードを見る');
  refused(await rpc(P.p3, 'join_couple', { invite_code: 'FULL2345' }), 'couple_full', 'そろったふたりに3人目が入る');
  assert.deepEqual(await members(c), [P.p1.id, P.p2.id].sort());
});

test('相手がいる人は、ほかのふたりに入れない。期限切れのコードは使えない', async () => {
  ok(await rpc(P.p3, 'create_couple', {}), 'P3 が作る');
  codeP3 = ok(await rpc(P.p3, 'make_invite'), 'P3 のコード').code;
  refused(await rpc(P.p2, 'join_couple', { invite_code: codeP3 }), 'already_in_couple', '相手がいる人がほかに入る');
  assert.equal(await coupleOf(P.p2), await coupleOf(P.p1));
  ok(await admin('/rest/v1/invites', { method: 'POST', body: { code: 'XPRD2345', couple_id: await coupleOf(P.p3), created_by: P.p3.id, expires_at: new Date(Date.now() - 1000).toISOString() } }), '期限切れのコード（準備）');
  refused(await rpc(P.s1, 'peek_invite', { invite_code: 'XPRD2345' }), 'invite_invalid', '期限切れのコードを見る');
  refused(await rpc(P.s1, 'join_couple', { invite_code: 'XPRD2345' }), 'invite_invalid', '期限切れのコードで入る');
});

test('1人だけのふたりがある人：中が空なら消して入る。記録があれば断る', async () => {
  const empty = ok(await rpc(P.s1, 'create_couple', {}), 'S1 が空のふたりを作る');
  assert.deepEqual(ok(await rpc(P.s1, 'join_couple', { invite_code: codeP3 }), 'S1 が入る'), { couple_id: await coupleOf(P.p3) });
  assert.deepEqual((await admin(`/rest/v1/couples?id=eq.${empty}`)).json, [], '空のふたりが残っている');

  const full = ok(await rpc(P.r1, 'create_couple', {}), 'R1 がふたりを作る');
  ok(await as(P.r1, '/rest/v1/entries', { method: 'POST', body: { section: 'like', title: '残したい', couple_id: full } }), 'R1 が書く');
  ok(await rpc(P.v1, 'create_couple', {}), 'V1 が作る');
  codeV = ok(await rpc(P.v1, 'make_invite'), 'V1 のコード').code;
  refused(await rpc(P.r1, 'join_couple', { invite_code: codeV }), 'has_records', '記録のある人が入る');
  assert.equal(await coupleOf(P.r1), full, 'R1 のふたりはそのまま');
  assert.deepEqual(await members(await coupleOf(P.v1)), [P.v1.id]);
});

test('2人が同時に同じコードで入っても、3人にならない', async () => {
  const c = ok(await rpc(P.u1, 'create_couple', {}), 'U1 が作る');
  const code = ok(await rpc(P.u1, 'make_invite'), 'U1 のコード').code;
  const rs = await Promise.all([P.q1, P.q2].map((p) => rpc(p, 'join_couple', { invite_code: code })));
  const won = rs.filter((r) => r.json?.couple_id === c);
  assert.equal(won.length, 1, `入れたのが1人でない：${rs.map(show).join(' / ')}`);
  const lost = rs.find((r) => r !== won[0]);
  assert.ok(['invite_invalid', 'couple_full'].includes(lost.json?.error), `入れなかった方の理由：${show(lost)}`);
  assert.equal((await members(c)).length, 2);
});

test('1人が同時に2つのふたりに入ろうとしても、入れるのは1つだけ', async () => {
  ok(await rpc(P.w1, 'create_couple', {}), 'W1 が作る');
  ok(await rpc(P.y1, 'create_couple', {}), 'Y1 が作る');
  const codes = await Promise.all([P.w1, P.y1].map(async (p) => ok(await rpc(p, 'make_invite'), 'コード').code));
  const rs = await Promise.all(codes.map((code) => rpc(P.x1, 'join_couple', { invite_code: code })));
  assert.equal(rs.filter((r) => r.json?.couple_id).length, 1, `入れたのが1つでない：${rs.map(show).join(' / ')}`);
  assert.equal(rs.find((r) => !r.json?.couple_id).json?.error, 'already_in_couple');
  const active = ok(await admin(`/rest/v1/couple_members?user_id=eq.${P.x1.id}&left_at=is.null`), 'X1 のメンバー');
  assert.equal(active.length, 1);
});

test('当てずっぽう：1時間に10回まちがえたら、正しいコードでも受けつけない', async () => {
  for (let i = 0; i < 10; i++) refused(await rpc(P.t1, 'join_couple', { invite_code: 'AAAA-AAAA' }), 'invite_invalid', `${i + 1} 回目`);
  refused(await rpc(P.t1, 'join_couple', { invite_code: codeV }), 'too_many_tries', '11 回目は正しいコードで');
  refused(await rpc(P.t1, 'peek_invite', { invite_code: codeV }), 'too_many_tries', '見るのも止まる');
  assert.equal(ok(await admin(`/rest/v1/join_attempts?user_id=eq.${P.t1.id}`), '数').length, 10, '止まってからは数えない');
  assert.equal(await coupleOf(P.t1), null);
  assert.deepEqual(await members(await coupleOf(P.v1)), [P.v1.id], 'V1 のふたりに入ってしまった');
});

test('付き合った日は空のまま作れて、あとから入れられる（入れたときは、戻す先がない）', async () => {
  ok(await rpc(P.n1, 'create_couple', {}), 'N1 が日付なしで作る');
  assert.equal((await startOf(P.n1)).start_date, null, '空のまま作れない');
  const set = ok(await rpc(P.n1, 'set_start_date', { new_date: '2024-05-05' }), 'あとから入れる');
  assert.equal(set.start_date, '2024-05-05');
  assert.equal(set.start_date_prev, null, '前の日付（空）のかわりに何かを覚えている');
  assert.equal(set.start_date_changed_by, P.n1.id);
  assert.equal(set.start_date_change, 'set', '空から入れたことがわからない');
  assert.ok(set.start_date_changed_at, 'なおした日時がない（相手に知らせられない）');
  fails(await rpc(P.n1, 'revert_start_date'), 'revert_unavailable', '空に戻せてしまう');
  assert.equal((await startOf(P.n1)).start_date, '2024-05-05');
});

test('付き合った日：ふたりともなおせて、前の日付を覚えておき、30日のあいだ戻せる', async () => {
  fails(await rpc(P.l1, 'set_start_date', { new_date: '2024-01-01' }), 'not_in_couple', 'ふたりがいない人がなおす');
  fails(await rpc(P.l1, 'revert_start_date'), 'not_in_couple', 'ふたりがいない人が戻す');
  const changed = ok(await rpc(P.p2, 'set_start_date', { new_date: '2024-07-01' }), 'P2 がなおす');
  assert.equal(changed.start_date, '2024-07-01');
  assert.equal(changed.start_date_prev, '2024-06-01');
  assert.equal(changed.start_date_changed_by, P.p2.id);
  assert.equal(changed.start_date_change, 'change');
  assert.equal((await startOf(P.p1)).start_date, '2024-07-01', '相手にも見える');
  ok(await rpc(P.v1, 'set_start_date', { new_date: '1999-09-09' }), 'となりの組がなおす');
  assert.equal((await startOf(P.p1)).start_date, '2024-07-01', 'となりの組がなおしたのに変わった');
  const same = ok(await rpc(P.p1, 'set_start_date', { new_date: '2024-07-01' }), '同じ日付にする');
  assert.equal(same.start_date_prev, '2024-06-01', '同じ日付では前の日付を書きかえない');
  const back = ok(await rpc(P.p1, 'revert_start_date'), 'P1 が戻す');
  assert.equal(back.start_date, '2024-06-01');
  assert.equal(back.start_date_prev, null);
  assert.equal(back.start_date_changed_by, P.p1.id);
  assert.equal(back.start_date_change, 'revert', '戻したことがわからない（空から入れたのと見分けられない）');
  fails(await rpc(P.p1, 'revert_start_date'), 'revert_unavailable', 'もう一度戻す');
  ok(await rpc(P.p1, 'set_start_date', { new_date: '2024-08-01' }), 'またなおす');
  const c = await coupleOf(P.p1);
  ok(await admin(`/rest/v1/couples?id=eq.${c}`, { method: 'PATCH', body: { start_date_changed_at: new Date(Date.now() - 31 * 864e5).toISOString() } }), '31日前にする（準備）');
  fails(await rpc(P.p2, 'revert_start_date'), 'revert_unavailable', '30日すぎてから戻す');
  assert.equal((await startOf(P.p1)).start_date, '2024-08-01');
});

test('日数の数え方：はじめは次の日が 1 日め。ふたりとも変えられて、相手にも見える。日付とその知らせは変わらない', async () => {
  fails(await rpc(P.l1, 'set_count_from_one', { from_one: true }), 'not_in_couple', 'ふたりがいない人が変える');
  const was = await startOf(P.p1);
  assert.equal(was.count_from_one, false, 'はじめの値がちがう');
  const on = ok(await rpc(P.p1, 'set_count_from_one', { from_one: true }), 'P1 が変える');
  assert.deepEqual(on, { ...was, count_from_one: true }, 'ほかの欄まで変わった');
  assert.equal((await startOf(P.p2)).count_from_one, true, '相手に見えない');
  assert.equal((await startOf(P.v1)).count_from_one, false, 'となりの組まで変わった');
  assert.equal(ok(await rpc(P.p2, 'set_count_from_one', { from_one: false }), 'P2 が戻す').count_from_one, false);
  assert.equal(ok(await rpc(P.p2, 'set_count_from_one', { from_one: null }), '空').count_from_one, false, '空で変わった');
});
