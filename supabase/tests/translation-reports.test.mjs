// 「訳がおかしい」の知らせ（translation_reports.sql。設計書 §3.7）：自分の分を足すだけ。だれも読めない。数の上限。退会で消える。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { person, removePerson, admin, as, anon } from './people.mjs';

let L, M;
const T = '/rest/v1/translation_reports', F = '/rest/v1/rpc/report_translation';
const text = { lang: 'ko', version: '1.0 (12)', screens: 'map > more/like', wrong: '  zqxおかしい文  ', better: 'zqx直した文' };
const show = (r) => `${r.status} ${JSON.stringify(r.json)}`;
const send = (p, o = {}) => as(p, F, { method: 'POST', body: { ...text, ...o } });
const rows = async (p) => (await admin(`${T}?user_id=eq.${p.id}&select=*`)).json;

before(async () => { [L, M] = await Promise.all([person('report1'), person('report2')]); });
after(async () => { for (const p of [L, M]) if (p) await removePerson(p).catch(() => {}); });

test('送ると、自分の名前で1件入る（前後の空白は取る。どのふたりにもいなくても送れる）', async () => {
  const r = await send(L);
  assert.ok(r.status < 300, show(r));
  const [x, ...more] = await rows(L);
  assert.equal(more.length, 0);
  assert.deepEqual([x.lang, x.version, x.screens, x.wrong, x.better, x.done], ['ko', '1.0 (12)', 'map > more/like', 'zqxおかしい文', 'zqx直した文', false]);
});

test('ログインしていない人は送れない', async () => {
  const r = await anon(F, { method: 'POST', body: text });
  assert.ok(r.status >= 400 && r.json?.code === '42501', `止まるはずが ${show(r)}`);
});

test('アプリの人は、表を読めない・じかに足せない・なおせない・消せない（自分の分も）', async () => {
  const [x] = await rows(L);
  for (const [what, r] of [
    ['読む', await as(L, `${T}?select=*`)],
    ['足す', await as(L, T, { method: 'POST', body: { ...text, user_id: L.id } })],
    ['なおす', await as(L, `${T}?id=eq.${x.id}`, { method: 'PATCH', body: { done: true } })],
    ['消す', await as(L, `${T}?id=eq.${x.id}`, { method: 'DELETE' })]]) {
    assert.ok(r.status >= 400 && r.json?.code === '42501', `${what}：止まるはずが ${show(r)}`);
  }
});

test('空・長すぎる文・おかしな言語は入らない', async () => {
  for (const [what, o] of [['空', { wrong: '   ' }], ['長い文', { wrong: 'あ'.repeat(501) }], ['長い直し方', { better: 'あ'.repeat(501) }], ['言語', { lang: 'ko-KR!' }]]) {
    const r = await send(L, o);
    assert.equal(r.json?.code, '23514', `${what}：止まるはずが ${show(r)}`);
  }
  assert.equal((await rows(L)).length, 1);
});

test('24時間に20件まで（同時に送っても。ほかの人の分は数えない）。退会すると消える', async () => {
  const all = await Promise.all(Array.from({ length: 23 }, (_, i) => send(M, { wrong: `zqx${i}` })));
  const refused = all.filter((r) => r.status >= 400);
  assert.equal(refused.length, 3, `断ったのは ${refused.length} 件`);
  assert.ok(refused.every((r) => r.json?.message === 'too_many_reports'), show(refused[0]));
  assert.ok((await send(L, { wrong: 'zqxべつの人' })).status < 300);
  const id = M.id;
  await removePerson(M); M = null;
  assert.deepEqual(await rows({ id }), []);
});
