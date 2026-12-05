// 相手の更新の知らせのテスト（Phase 2 の 6。設計書 §4.7・§2.3 の 9）。
// 本物の Realtime に WebSocket でつないで、ふたりごとの非公開チャンネル `couple:<ID>` を聞く。
//  ・相手には届く（中身なし：{table, op, id}）。となりの組には届かない・チャンネルに入れない
//  ・自分だけの記録・共有していない気分は届かない。アプリからは送れない
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { sb } from './env.mjs';
import { person, removePerson, couple, admin, as } from './people.mjs';

let A1, A2, B1, B2;
let coupleA, coupleB;
const ears = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// チャンネルを聞く（p が null ならログインしていない人）。join は 'ok' か、入れなかった理由
function listen(p, topic) {
  const ws = new WebSocket(`${sb.url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(sb.anon)}&vsn=1.0.0`);
  const ear = { events: [], system: [], ws };
  let ref = 0;
  const send = (m) => ws.send(JSON.stringify({ ...m, ref: String(++ref) }));
  ear.join = new Promise((resolve) => {
    const giveUp = setTimeout(() => resolve('timeout'), 10000);
    ws.addEventListener('open', () => {
      send({
        topic: `realtime:${topic}`, event: 'phx_join', join_ref: '1',
        payload: { config: { broadcast: { ack: false, self: false }, presence: { key: '', enabled: false }, private: true }, access_token: p?.token ?? sb.anon },
      });
      ear.beat = setInterval(() => send({ topic: 'phoenix', event: 'heartbeat', payload: {} }), 20000);
    });
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (m.event === 'phx_reply' && m.ref === '1') {
        clearTimeout(giveUp);
        resolve(m.payload?.status === 'ok' ? 'ok' : JSON.stringify(m.payload?.response ?? m.payload));
      } else if (m.event === 'broadcast') {
        ear.events.push(m.payload?.payload);
      } else if (m.event === 'system' || m.event === 'phx_error' || m.event === 'phx_close') {
        ear.system.push(m);
      }
    });
    ws.addEventListener('error', () => { clearTimeout(giveUp); resolve('socket error'); });
  });
  ear.close = () => { clearInterval(ear.beat); try { ws.close(); } catch { /* もう閉じている */ } };
  ears.push(ear);
  return ear;
}

// 届くまで待つ（cond が true になるまで。最大 timeout）
async function until(cond, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (cond()) return true;
    await wait(100);
  }
  return false;
}

const show = (r) => `${r.status} ${JSON.stringify(r.json)}`;
const ok = (r, what) => { assert.ok(r.status >= 200 && r.status < 300, `${what}：できるはずが ${show(r)}`); return r.json; };
const has = (ear, table, op, id) => ear.events.some((e) => e?.table === table && e?.op === op && (id === undefined || e?.id === id));
const add = async (p, table, body, c) => ok(await as(p, `/rest/v1/${table}`, { method: 'POST', body: { ...body, couple_id: c } }), `${p.tag} が ${table} に書く`)[0];

before(async () => {
  [A1, A2, B1, B2] = await Promise.all(['ra1', 'ra2', 'rb1', 'rb2'].map((t) => person(t)));
  coupleA = await couple(A1, A2);
  coupleB = await couple(B1, B2);
});

after(async () => {
  for (const e of ears) e.close();
  for (const p of [A1, A2, B1, B2]) if (p) await removePerson(p).catch(() => {});
  const cs = [coupleA, coupleB].filter(Boolean);
  if (cs.length) await admin(`/rest/v1/couples?id=in.(${cs.join(',')})`, { method: 'DELETE' });
});

test('チャンネルに入れるのは、今のふたりの人だけ', async () => {
  assert.equal(await listen(A2, `couple:${coupleA}`).join, 'ok', '相手が入れない');
  const nextDoor = await listen(B1, `couple:${coupleA}`).join;
  assert.notEqual(nextDoor, 'ok', 'となりの組が入れてしまう');
  assert.match(nextDoor, /unauthori[sz]ed|permission/i, `入れなかった理由：${nextDoor}`);
  const nobody = await listen(null, `couple:${coupleA}`).join;
  assert.notEqual(nobody, 'ok', 'ログインしていない人が入れてしまう');
});

test('相手には届き、となりの組には届かない（消した知らせも。§2.3 の 9）', async () => {
  const a2 = listen(A2, `couple:${coupleA}`);
  const b1 = listen(B1, `couple:${coupleB}`);
  assert.equal(await a2.join, 'ok');
  assert.equal(await b1.join, 'ok');
  await wait(500);
  const e = await add(A1, 'entries', { section: 'place', title: 'とどく？' }, coupleA);
  assert.ok(await until(() => has(a2, 'entries', 'insert', e.id)), `相手に届かない：${JSON.stringify(a2.events)}`);
  assert.deepEqual(Object.keys(a2.events.find((x) => x.id === e.id)).sort(), ['id', 'op', 'table'], '中身まで送っている');
  ok(await as(A1, `/rest/v1/entries?id=eq.${e.id}`, { method: 'PATCH', body: { title: 'なおした' } }), 'なおす');
  ok(await as(A1, `/rest/v1/entries?id=eq.${e.id}`, { method: 'DELETE' }), '消す');
  const c = await add(A2, 'comments', { entry_id: (await add(A1, 'entries', { section: 'like', title: 'すき' }, coupleA)).id, body: 'いいね' }, coupleA);
  assert.ok(await until(() => has(a2, 'entries', 'update', e.id) && has(a2, 'entries', 'delete', e.id) && has(a2, 'comments', 'insert', c.id)),
    `なおした・消した・ひとことが届かない：${JSON.stringify(a2.events)}`);
  await wait(1500);
  assert.deepEqual(b1.events, [], `となりの組に届いた：${JSON.stringify(b1.events)}`);
});

test('自分だけの記録・そのひとこと・共有していない気分は届かない。共有した気分・名前・付き合った日は届く', async () => {
  const a2 = listen(A2, `couple:${coupleA}`);
  assert.equal(await a2.join, 'ok');
  await wait(500);
  const s = await add(A1, 'entries', { section: 'secret', title: '自分だけ' }, coupleA);
  await add(A1, 'comments', { entry_id: s.id, body: '自分だけのメモ' }, coupleA);
  const m = await add(A1, 'moods', { date: '2026-11-28', level: 2 }, coupleA);
  ok(await as(A1, `/rest/v1/moods?id=eq.${m.id}`, { method: 'PATCH', body: { level: 3 } }), '共有しない気分をなおす');
  ok(await as(A1, `/rest/v1/entries?id=eq.${s.id}`, { method: 'PATCH', body: { title: 'まだ自分だけ' } }), 'secret をなおす');
  // 目印：これが届いたら、その前のものは届き終わっている（届くのは書いた順）
  const shared = await add(A1, 'moods', { date: '2026-11-27', level: 4, shared: true }, coupleA);
  assert.ok(await until(() => has(a2, 'moods', 'insert', shared.id)), `共有した気分が届かない：${JSON.stringify(a2.events)}`);
  await wait(1500);
  const leaked = a2.events.filter((e) => [s.id, m.id].includes(e?.id) || (e?.table === 'comments'));
  assert.deepEqual(leaked, [], `届いてはいけないものが届いた：${JSON.stringify(a2.events)}`);
  ok(await as(A1, `/rest/v1/moods?id=eq.${shared.id}`, { method: 'PATCH', body: { shared: false } }), '共有をやめる');
  ok(await as(A1, `/rest/v1/profiles?id=eq.${A1.id}`, { method: 'PATCH', body: { display_name: 'えーいち' } }), '名前を変える');
  ok(await as(A1, '/rest/v1/rpc/set_start_date', { method: 'POST', body: { new_date: '2024-02-02' } }), '付き合った日をなおす');
  assert.ok(await until(() => has(a2, 'moods', 'update', shared.id) && has(a2, 'profiles', 'update', A1.id) && has(a2, 'couples', 'update', coupleA)),
    `共有をやめた・名前・付き合った日が届かない：${JSON.stringify(a2.events)}`);
});

test('アプリからはチャンネルに送れない', async () => {
  const a2 = listen(A2, `couple:${coupleA}`);
  assert.equal(await a2.join, 'ok');
  // 相手（A1）として、同じチャンネルに Broadcast を送ってみる（Realtime の HTTP の送り口）
  const r = await fetch(`${sb.url}/realtime/v1/api/broadcast`, {
    method: 'POST',
    headers: { apikey: sb.anon, Authorization: `Bearer ${A1.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ topic: `couple:${coupleA}`, event: 'changed', payload: { table: 'entries', op: 'insert', id: 'にせもの' }, private: true }] }),
  });
  // 知らせを送る関数を直接呼ぶ（呼べたら、となりの組にもにせの知らせを送れてしまう）
  const direct = await as(B1, '/rest/v1/rpc/tell_couple', { method: 'POST', body: { couple: coupleA, tbl: 'entries', op: 'insert', row_id: 'にせもの' } });
  assert.ok(direct.status >= 400 && /permission denied/.test(direct.json?.message), `tell_couple が呼べる：${show(direct)}`);
  await wait(2000);
  assert.ok(!a2.events.some((e) => e?.id === 'にせもの'), `アプリから送れてしまう（${r.status}）：${JSON.stringify(a2.events)}`);
});

test('相手が入ったら、待っている人に届く', async () => {
  // B のふたりから B2 をはずして、B1 だけにする（準備）
  ok(await admin(`/rest/v1/couple_members?couple_id=eq.${coupleB}&user_id=eq.${B2.id}`, { method: 'DELETE' }), 'B2 をはずす（準備）');
  const b1 = listen(B1, `couple:${coupleB}`);
  assert.equal(await b1.join, 'ok');
  await wait(500);
  const code = ok(await as(B1, '/rest/v1/rpc/make_invite', { method: 'POST', body: {} }), 'B1 がコードを作る').code;
  ok(await as(B2, '/rest/v1/rpc/join_couple', { method: 'POST', body: { invite_code: code } }), 'B2 が入る');
  assert.ok(await until(() => has(b1, 'couple_members', 'insert', B2.id)), `相手が入ったのが届かない：${JSON.stringify(b1.events)}`);
});
