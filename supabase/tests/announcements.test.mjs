// 運営者からのお知らせ（announcements.sql。設計書 §4.10）：ログインした人は、公開していて期間の中のものだけ読める。書くのは運営者だけ。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '../../www/vendor/supabase.js';
import { readAnnouncements } from '../../www/js/server.js';
import { sb } from './env.mjs';
import { person, removePerson, admin, as, anon } from './people.mjs';

let L;
const made = {};
const T = '/rest/v1/announcements';
const at = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const text = { title_ja: '題', body_ja: '文', title_en: 'Title', body_en: 'Body' };
const show = (r) => `${r.status} ${JSON.stringify(r.json)}`;
const add = async (name, row) => {
  const r = await admin(T, { method: 'POST', body: { ...text, ...row } });
  assert.equal(r.status, 201, `${name}：${show(r)}`);
  made[name] = r.json[0].id;
};
const mine = (rows) => rows.filter((x) => Object.values(made).includes(x.id)).map((x) => Object.keys(made).find((k) => made[k] === x.id));

before(async () => {
  L = await person('announce');   // どのふたりにもいない人（最初の画面でも読める）
  await add('old', { published: true, starts_at: at(-48) });
  await add('now', { published: true, starts_at: at(-1), ends_at: at(24) });
  await add('draft', { published: false, starts_at: at(-1) });
  await add('later', { published: true, starts_at: at(24) });
  await add('over', { published: true, starts_at: at(-48), ends_at: at(-1) });
});
after(async () => {
  if (L) await removePerson(L).catch(() => {});
  const ids = Object.values(made);
  if (ids.length) await admin(`${T}?id=in.(${ids.join(',')})`, { method: 'DELETE' });
});

test('ログインした人は、公開していて期間の中のお知らせだけを、新しい順に読める（アプリと同じ readAnnouncements）', async () => {
  const c = createClient(sb.url, sb.publishable ?? sb.anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email: L.email, password: L.password });
  assert.equal(error, null);
  assert.deepEqual(mine(await readAnnouncements(c)), ['now', 'old']);
});

test('ログインしていない人は読めない', async () => {
  const r = await anon(`${T}?select=*`);
  assert.ok(r.status >= 400, `読めてしまう：${show(r)}`);
});

test('アプリの人は、足せない・なおせない・消せない', async () => {
  for (const [what, r] of [
    ['足す', await as(L, T, { method: 'POST', body: { ...text, published: true } })],
    ['なおす', await as(L, `${T}?id=eq.${made.now}`, { method: 'PATCH', body: { title_ja: 'x' } })],
    ['消す', await as(L, `${T}?id=eq.${made.now}`, { method: 'DELETE' })]]) {
    assert.ok(r.status >= 400 && r.json?.code === '42501', `${what}：止まるはずが ${show(r)}`);
  }
});

test('日本語か英語が空のままでは公開できない。終わりは始まりよりあと', async () => {
  for (const [what, body] of [['英語なし', { title_ja: '題', body_ja: '文', published: true }], ['空白だけ', { ...text, body_ja: '  ', published: true }], ['期間が逆', { ...text, starts_at: at(1), ends_at: at(0) }]]) {
    const r = await admin(T, { method: 'POST', body });
    assert.equal(r.json?.code, '23514', `${what}：止まるはずが ${show(r)}`);
  }
});
