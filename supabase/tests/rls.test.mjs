// 2組テスト（Phase 2 の 3。設計書 §4.8）：どの表も、となりの組のものを読めない・足せない・なおせない・消せない。
// 組 A（A1・A2）と B（B1・B2）、消す・解除を試す組 C（C1・C2）、どこにも入っていない L。
// 上から順に流れる（あとのテストは前のテストで作った記録を使う）。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { person, removePerson, couple, admin, as, anon } from './people.mjs';

let A1, A2, B1, B2, C1, C2, L, N;
let coupleA, coupleB, coupleC;
const made = {};   // 作った記録の id

const show = (r) => `${r.status} ${JSON.stringify(r.json)}`;
const ok = (r, what) => {
  assert.ok(r.status >= 200 && r.status < 300, `${what}：できるはずが ${show(r)}`);
  return r.json;
};
// 止まるはずのものが、ねらった理由で止まったかも見る（ほかの理由のエラーで「止まった」ことにしない）。
// 決まり（RLS）と権限で止まると 42501。トリガーで止めたものは、そのメッセージで見る
const denied = (r, what, why = '42501') => {
  assert.ok(r.status >= 400, `${what}：止まるはずが ${show(r)}`);
  const code = r.json?.code;
  if (why instanceof RegExp) assert.match(String(r.json?.message), why, `${what}：止まった理由がちがう ${show(r)}`);
  else assert.ok([why].flat().includes(code), `${what}：止まった理由がちがう（${[why].flat().join(' か ')} のはず）${show(r)}`);
};
const RLS = /row-level security/;          // 決まりで止まった
const NO_GRANT = /permission denied/;      // 権限がない
const GUARD = /相手の記録は/;              // entries_guard
const KEEP = /は変えられません/;           // keep_owner
// 決まりで見えない行は、なおす・消すが「0 行」で返る
const nothing = (r, what) => {
  assert.equal(r.status, 200, `${what}：${show(r)}`);
  assert.deepEqual(r.json, [], `${what}：0 行のはず`);
};
const ids = (r) => ok(r, '読む').map((x) => x.id).sort();
const sorted = (...a) => a.sort();
const row = async (table, id) => (await admin(`/rest/v1/${table}?id=eq.${id}`)).json[0];

before(async () => {
  [A1, A2, B1, B2, C1, C2, L] = await Promise.all(['a1', 'a2', 'b1', 'b2', 'c1', 'c2', 'loner'].map((t) => person(t)));
  N = await person('named', { full_name: ' Ao ' });
  coupleA = await couple(A1, A2);
  coupleB = await couple(B1, B2);
  coupleC = await couple(C1, C2);
});

after(async () => {
  for (const p of [A1, A2, B1, B2, C1, C2, L, N]) if (p) await removePerson(p).catch(() => {});
  const list = [coupleA, coupleB, coupleC].filter(Boolean);
  if (list.length) await admin(`/rest/v1/couples?id=in.(${list.join(',')})`, { method: 'DELETE' });
});

test('ログインしていない人は、どの表も読めない・書けない', async () => {
  for (const t of ['couples', 'couple_members', 'invites', 'join_attempts', 'profiles', 'entries', 'comments', 'moods']) {
    const r = await anon(`/rest/v1/${t}?select=*`);
    assert.ok(r.status >= 400 || (Array.isArray(r.json) && r.json.length === 0), `${t} が読めてしまう：${show(r)}`);
  }
  denied(await anon('/rest/v1/entries', { method: 'POST', body: { section: 'place', couple_id: coupleA, author: A1.id } }), 'ログインなしで記録を足す', NO_GRANT);
});

test('プロフィール：自分と今の相手だけ読める（§2.3 の 1）', async () => {
  assert.deepEqual(ids(await as(A1, '/rest/v1/profiles?select=id')), sorted(A1.id, A2.id));
  assert.deepEqual(ids(await as(B1, '/rest/v1/profiles?select=id')), sorted(B1.id, B2.id));
  assert.deepEqual(ids(await as(L, '/rest/v1/profiles?select=id')), [L.id]);
  nothing(await as(A1, `/rest/v1/profiles?id=eq.${A2.id}`, { method: 'PATCH', body: { display_name: 'のっとり' } }), '相手の名前を変える');
  nothing(await as(A1, `/rest/v1/profiles?id=eq.${B1.id}`, { method: 'PATCH', body: { display_name: 'のっとり' } }), 'となりの組の名前を変える');
  const mine = ok(await as(A1, `/rest/v1/profiles?id=eq.${A1.id}`, { method: 'PATCH', body: { display_name: 'えー' } }), '自分の名前を変える');
  assert.equal(mine[0].display_name, 'えー');
  denied(await as(A1, '/rest/v1/profiles', { method: 'POST', body: { id: B1.id, display_name: 'にせもの' } }), 'ほかの人のプロフィールを作る', RLS);
});

test('プロフィールの名前はメールから作らない（§2.3 の 11）', async () => {
  assert.equal((await row('profiles', L.id)).display_name, '');
  assert.equal((await row('profiles', N.id)).display_name, 'Ao');   // Apple が最初に渡す名前があれば、それ（前後の空白は取る）
});

test('記録：となりの組のものは読めない・足せない・なおせない・消せない（§2.3 の 2）', async () => {
  const [e] = ok(await as(A1, '/rest/v1/entries', { method: 'POST', body: { section: 'place', title: 'A の場所', couple_id: coupleA } }), 'A1 が記録を足す');
  made.place = e.id;
  assert.equal(e.couple_id, coupleA);
  // couple_id は自動では入らない（解除して別のふたりに入ったあとに、前のふたりで書いたものが新しいふたりに入らないように）
  denied(await as(A1, '/rest/v1/entries', { method: 'POST', body: { section: 'place' } }), 'どのふたりかを書かずに記録を足す', /row-level security|null value/);
  denied(await as(A1, '/rest/v1/moods', { method: 'POST', body: { date: '2026-11-28', level: 3 } }), 'どのふたりかを書かずに気分を足す', /row-level security|null value/);
  denied(await as(A2, '/rest/v1/comments', { method: 'POST', body: { entry_id: e.id, body: 'x' } }), 'どのふたりかを書かずにひとこと', /row-level security|null value/);
  assert.equal(e.author, A1.id);
  assert.ok(ids(await as(A2, '/rest/v1/entries?select=id')).includes(e.id), '相手は読める');
  for (const p of [B1, B2, L]) assert.ok(!ids(await as(p, '/rest/v1/entries?select=id')).includes(e.id), `${p.tag} に見えてしまう`);
  denied(await as(B1, '/rest/v1/entries', { method: 'POST', body: { section: 'place', couple_id: coupleA } }), 'となりの組に記録を足す', RLS);
  denied(await as(B1, '/rest/v1/entries', { method: 'POST', body: { section: 'place', author: B2.id, couple_id: coupleB } }), '相手の名前で記録を足す', RLS);
  denied(await as(L, '/rest/v1/entries', { method: 'POST', body: { section: 'place', couple_id: coupleA } }), 'どこにも入っていない人が記録を足す', RLS);
  nothing(await as(B1, `/rest/v1/entries?id=eq.${e.id}`, { method: 'PATCH', body: { title: 'のっとり' } }), 'となりの組の記録をなおす');
  nothing(await as(B1, `/rest/v1/entries?id=eq.${e.id}`, { method: 'DELETE' }), 'となりの組の記録を消す');
  nothing(await as(A2, `/rest/v1/entries?id=eq.${e.id}`, { method: 'PATCH', body: { title: '相手が変えた' } }), '相手の「過ごした場所」をなおす');
  nothing(await as(A2, `/rest/v1/entries?id=eq.${e.id}`, { method: 'DELETE' }), '相手の「過ごした場所」を消す');
  assert.equal((await row('entries', e.id)).title, 'A の場所', '中身は変わっていない');
});

test('自分だけの記録（secret）は、相手にも見えない・ひとことをつけられない', async () => {
  const [s] = ok(await as(A1, '/rest/v1/entries', { method: 'POST', body: { section: 'secret', title: '自分だけ', couple_id: coupleA } }), 'secret を足す');
  made.secret = s.id;
  assert.ok(ids(await as(A1, '/rest/v1/entries?select=id')).includes(s.id), '本人は読める');
  assert.ok(!ids(await as(A2, '/rest/v1/entries?select=id')).includes(s.id), '相手に見えてしまう');
  denied(await as(A2, '/rest/v1/comments', { method: 'POST', body: { entry_id: s.id, body: 'みえた', couple_id: coupleA } }), '相手の secret にひとこと', RLS);
});

test('ひとこと：自分のふたりの、読める記録にだけ（§2.3 の 3）', async () => {
  const [c] = ok(await as(A2, '/rest/v1/comments', { method: 'POST', body: { entry_id: made.place, body: 'いいね', couple_id: coupleA } }), '相手の記録にひとこと');
  made.comment = c.id;
  assert.equal(c.couple_id, coupleA);
  denied(await as(B1, '/rest/v1/comments', { method: 'POST', body: { entry_id: made.place, body: 'となりから', couple_id: coupleB } }), 'となりの組の記録にひとこと', RLS);
  denied(await as(B1, '/rest/v1/comments', { method: 'POST', body: { entry_id: made.place, body: 'となりから', couple_id: coupleA } }), 'となりの組の id でひとこと', RLS);
  denied(await as(A1, '/rest/v1/comments', { method: 'POST', body: { entry_id: made.place, body: 'なりすまし', author: A2.id, couple_id: coupleA } }), '相手の名前でひとこと', RLS);
  assert.deepEqual(ids(await as(B1, '/rest/v1/comments?select=id')), [], 'となりの組のひとことが見える');
  assert.ok(ids(await as(A1, '/rest/v1/comments?select=id')).includes(c.id), '記録を書いた人は読める');
  nothing(await as(A1, `/rest/v1/comments?id=eq.${c.id}`, { method: 'DELETE' }), '相手のひとことを消す');
  denied(await as(A2, `/rest/v1/comments?id=eq.${c.id}`, { method: 'PATCH', body: { body: 'なおした' } }), 'ひとことはなおせない', NO_GRANT);
});

test('気分：自分の分と、相手が共有した分だけ（§2.3 の 4）', async () => {
  const [shared] = ok(await as(A1, '/rest/v1/moods', { method: 'POST', body: { date: '2026-11-27', level: 4, shared: true, couple_id: coupleA } }), '共有する気分');
  const [own] = ok(await as(A1, '/rest/v1/moods', { method: 'POST', body: { date: '2026-11-28', level: 2, couple_id: coupleA } }), '共有しない気分');
  made.mood = own.id;
  assert.equal(shared.couple_id, coupleA);
  assert.deepEqual(ids(await as(A1, '/rest/v1/moods?select=id')), sorted(shared.id, own.id));
  assert.deepEqual(ids(await as(A2, '/rest/v1/moods?select=id')), [shared.id], '相手には共有した分だけ');
  assert.deepEqual(ids(await as(B1, '/rest/v1/moods?select=id')), [], 'となりの組の共有した気分が見える');
  denied(await as(B1, '/rest/v1/moods', { method: 'POST', body: { date: '2026-11-28', level: 3, couple_id: coupleA } }), 'となりの組に気分を足す', RLS);
  nothing(await as(A2, `/rest/v1/moods?id=eq.${shared.id}`, { method: 'PATCH', body: { level: 1 } }), '相手の気分をなおす');
  nothing(await as(A2, `/rest/v1/moods?id=eq.${shared.id}`, { method: 'DELETE' }), '相手の気分を消す');
});

test('行きたいところ → 行った！：相手は種類・日付・本文・写真だけ変えられる（§2.3 の 5）', async () => {
  const [w] = ok(await as(A1, '/rest/v1/entries', { method: 'POST', body: { section: 'wish', title: '行きたい', body: 'メモ', lat: 35, lng: 139, photo_credit: { by: '前の人', license: 'CC BY 4.0' }, couple_id: coupleA } }), 'A1 が行きたいところを足す');
  nothing(await as(B1, `/rest/v1/entries?id=eq.${w.id}`, { method: 'PATCH', body: { section: 'place' } }), 'となりの組が「行った！」にする');
  const [went] = ok(await as(A2, `/rest/v1/entries?id=eq.${w.id}`, {
    method: 'PATCH', body: { section: 'place', date: '2026-11-01', body: '行った', photo: `${coupleA}/${A2.id}/p.jpg`, title: '名前も変える', lat: 0, photo_credit: null },
  }), 'A2 が「行った！」にする');
  assert.equal(went.section, 'place');
  assert.equal(went.date, '2026-11-01');
  assert.equal(went.body, '行った');
  assert.equal(went.photo, `${coupleA}/${A2.id}/p.jpg`);
  assert.equal(went.photo_credit, null, '写真を差しかえたら、前の写真の作者は残らない');
  assert.equal(went.title, '行きたい', '名前は元のまま');
  assert.equal(went.lat, 35, '位置は元のまま');
  assert.equal(went.author, A1.id, '書いた人は元のまま');

  const [w2] = ok(await as(A1, '/rest/v1/entries', { method: 'POST', body: { section: 'wish', title: 'もうひとつ', couple_id: coupleA } }), 'もうひとつ');
  // 場所がまだ決まっていなければ、「行った！」のときに相手が入れられる（決まっていれば上のとおり変えられない）
  const [w3] = ok(await as(A1, '/rest/v1/entries', { method: 'POST', body: { section: 'wish', title: '場所なし', couple_id: coupleA } }), '場所なし');
  const [went3] = ok(await as(A2, `/rest/v1/entries?id=eq.${w3.id}`, { method: 'PATCH', body: { section: 'place', place_id: 'I1234ABC' } }), '場所といっしょに「行った！」');
  assert.equal(went3.place_id, 'I1234ABC');
  const [w4] = ok(await as(A1, '/rest/v1/entries', { method: 'POST', body: { section: 'wish', title: '場所あり', place_id: 'IOLD', couple_id: coupleA } }), 'Place ID あり');
  const [went4] = ok(await as(A2, `/rest/v1/entries?id=eq.${w4.id}`, { method: 'PATCH', body: { section: 'place', place_id: 'INEW', lat: 1, lng: 2 } }), 'Place ID があるものを「行った！」');
  assert.deepEqual([went4.place_id, went4.lat, went4.lng], ['IOLD', null, null], '決まっている場所は元のまま');

  denied(await as(A2, `/rest/v1/entries?id=eq.${w2.id}`, { method: 'PATCH', body: { section: 'value' } }), '相手の行きたいところをお題に変える（今の作りの小さな穴）', GUARD);
  denied(await as(A2, `/rest/v1/entries?id=eq.${w2.id}`, { method: 'PATCH', body: { section: 'secret' } }), '相手の行きたいところを secret に変える', GUARD);
  denied(await as(A2, `/rest/v1/entries?id=eq.${w2.id}`, { method: 'PATCH', body: { title: '名前だけ' } }), '相手の行きたいところの名前だけ変える', GUARD);
  assert.equal((await row('entries', w2.id)).section, 'wish');
});

test('Values のお題：相手は名前だけ変えられて、お題ごと消せる（§2.3 の 5）', async () => {
  const [v] = ok(await as(A1, '/rest/v1/entries', { method: 'POST', body: { section: 'value', title: 'お題', body: 'A の答え', couple_id: coupleA } }), 'お題に答える');
  nothing(await as(B1, `/rest/v1/entries?id=eq.${v.id}`, { method: 'PATCH', body: { title: 'となりから' } }), 'となりの組がお題の名前を変える');
  nothing(await as(B1, `/rest/v1/entries?id=eq.${v.id}`, { method: 'DELETE' }), 'となりの組がお題を消す');
  const [renamed] = ok(await as(A2, `/rest/v1/entries?id=eq.${v.id}`, { method: 'PATCH', body: { title: '新しいお題', body: '書きかえ' } }), '相手がお題の名前を変える');
  assert.equal(renamed.title, '新しいお題');
  assert.equal(renamed.body, 'A の答え', '答えは元のまま');
  denied(await as(A2, `/rest/v1/entries?id=eq.${v.id}`, { method: 'PATCH', body: { section: 'place' } }), '相手のお題を場所に変える', GUARD);
  ok(await as(A2, `/rest/v1/entries?id=eq.${v.id}`, { method: 'DELETE' }), '相手がお題ごと消す');
  assert.equal(await row('entries', v.id), undefined);
});

test('ふたり・書いた人・作った日時は、なおすときに変えられない（§2.3 の 6）', async () => {
  const id = made.place;
  denied(await as(A1, `/rest/v1/entries?id=eq.${id}`, { method: 'PATCH', body: { couple_id: coupleB } }), '記録をとなりの組へ移す', KEEP);
  denied(await as(A1, `/rest/v1/entries?id=eq.${id}`, { method: 'PATCH', body: { author: A2.id } }), '書いた人を変える', KEEP);
  denied(await as(A1, `/rest/v1/entries?id=eq.${id}`, { method: 'PATCH', body: { created_at: '2020-01-01T00:00:00Z' } }), '作った日時を変える', KEEP);
  denied(await as(A1, `/rest/v1/moods?id=eq.${made.mood}`, { method: 'PATCH', body: { user_id: A2.id } }), '気分の持ち主を変える', KEEP);
  denied(await as(A1, `/rest/v1/moods?id=eq.${made.mood}`, { method: 'PATCH', body: { couple_id: coupleB } }), '気分をとなりの組へ移す', KEEP);
  const before = await row('entries', id);
  const [same] = ok(await as(A1, `/rest/v1/entries?id=eq.${id}`, {
    method: 'PATCH', body: { couple_id: coupleA, author: A1.id, created_at: before.created_at, title: 'なおした' },
  }), '同じ値を送るのはかまわない（アプリが記録をまるごと送っても困らない）');
  assert.equal(same.title, 'なおした');
  assert.ok(new Date(same.updated_at) > new Date(before.updated_at), 'なおした日時が進む');
});

test('ふたり・メンバー・招待コード：自分のふたりの分だけ読めて、直接は書けない', async () => {
  assert.deepEqual(ids(await as(A1, '/rest/v1/couples?select=id')), [coupleA]);
  assert.deepEqual(ids(await as(L, '/rest/v1/couples?select=id')), []);
  const members = ok(await as(A1, '/rest/v1/couple_members?select=user_id'), 'メンバーを読む').map((m) => m.user_id).sort();
  assert.deepEqual(members, sorted(A1.id, A2.id));
  denied(await as(L, '/rest/v1/couples', { method: 'POST', body: {} }), 'ふたりを直接作る', NO_GRANT);
  denied(await as(A1, `/rest/v1/couples?id=eq.${coupleA}`, { method: 'PATCH', body: { start_date: '2020-02-02' } }), '付き合った日を直接なおす（5 の関数で）', NO_GRANT);
  denied(await as(L, '/rest/v1/couple_members', { method: 'POST', body: { couple_id: coupleA, user_id: L.id } }), '人のふたりに直接入る', NO_GRANT);
  denied(await as(A1, `/rest/v1/couple_members?user_id=eq.${A2.id}`, { method: 'DELETE' }), '相手を直接追い出す', NO_GRANT);
  ok(await admin('/rest/v1/invites', { method: 'POST', body: { code: `T${Date.now().toString(36).toUpperCase()}`.slice(0, 8), couple_id: coupleB, created_by: B1.id, expires_at: new Date(Date.now() + 864e5).toISOString() } }), '招待コードを作る（準備）');
  assert.deepEqual(ok(await as(A1, '/rest/v1/invites?select=code'), 'A1 が読む'), [], 'となりの組の招待コードが見える');
  assert.equal(ok(await as(B1, '/rest/v1/invites?select=code'), 'B1 が読む').length, 1);
  denied(await as(A1, '/rest/v1/invites', { method: 'POST', body: { code: 'ZZZZZZZZ', couple_id: coupleA, created_by: A1.id, expires_at: new Date().toISOString() } }), '招待コードを直接作る', NO_GRANT);
  denied(await as(A1, '/rest/v1/join_attempts?select=*'), '当てずっぽう対策の表を読む', NO_GRANT);
});

test('アカウントを消すと、書いたものも消える（§2.3 の 8。退会の最後の安全網）', async () => {
  const [e1] = ok(await as(C1, '/rest/v1/entries', { method: 'POST', body: { section: 'place', title: 'C1 の場所', couple_id: coupleC } }), 'C1 の記録');
  const [e2] = ok(await as(C2, '/rest/v1/entries', { method: 'POST', body: { section: 'place', title: 'C2 の場所', couple_id: coupleC } }), 'C2 の記録');
  const [m2] = ok(await as(C2, '/rest/v1/moods', { method: 'POST', body: { date: '2026-11-28', level: 3, shared: true, couple_id: coupleC } }), 'C2 の気分');
  const [c2] = ok(await as(C2, '/rest/v1/comments', { method: 'POST', body: { entry_id: e1.id, body: 'C2 から', couple_id: coupleC } }), 'C2 のひとこと');
  const [c1] = ok(await as(C1, '/rest/v1/comments', { method: 'POST', body: { entry_id: e2.id, body: 'C1 から', couple_id: coupleC } }), 'C2 の記録への C1 のひとこと');
  await removePerson(C2);
  assert.equal(await row('entries', e2.id), undefined, 'C2 の記録が残っている');
  assert.equal(await row('moods', m2.id), undefined, 'C2 の気分が残っている');
  assert.equal(await row('comments', c2.id), undefined, 'C2 のひとことが残っている');
  assert.equal(await row('comments', c1.id), undefined, 'C2 の記録についたひとことが残っている');
  assert.equal(await row('profiles', C2.id), undefined, 'C2 のプロフィールが残っている');
  assert.ok(await row('entries', e1.id), 'C1 の記録まで消えた');
  made.c1entry = e1.id;
  const left = ok(await admin(`/rest/v1/couple_members?couple_id=eq.${coupleC}&select=user_id`), 'メンバー').map((m) => m.user_id);
  assert.deepEqual(left, [C1.id]);
});

test('解除中のふたりは、メンバーにも見えない', async () => {
  ok(await admin(`/rest/v1/couples?id=eq.${coupleC}`, { method: 'PATCH', body: { closing_at: new Date().toISOString() } }), '解除中にする（準備）');
  assert.deepEqual(ids(await as(C1, '/rest/v1/entries?select=id')), [], '解除中の記録が見える');
  assert.deepEqual(ids(await as(C1, '/rest/v1/couples?select=id')), []);
  assert.deepEqual(ids(await as(C1, '/rest/v1/profiles?select=id')), [C1.id]);
  denied(await as(C1, '/rest/v1/entries', { method: 'POST', body: { section: 'place', couple_id: coupleC } }), '解除中のふたりに記録を足す', RLS);
  nothing(await as(C1, `/rest/v1/entries?id=eq.${made.c1entry}`, { method: 'DELETE' }), '解除中のふたりの記録を消す');
});
