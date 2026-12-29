// 記念日の朝の通知（20261226120000_notify.sql と Edge Function の notify。設計書 §6.1、docs/phase4.md）。上から順に流れる。
// 宛先はでたらめ。CI の Edge Function には、その場で作ったでたらめな鍵を渡してある（check.yml）ので、本物の Apple に話しかけて「鍵がちがう」と断られる
// ＝ Edge Function から Apple へ HTTP/2 で届くことが、本物の鍵なしで分かる
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { sb, call } from './env.mjs';
import { person, removePerson, couple, admin, as, anon } from './people.mjs';

const P = {};
const couples = [];
const rpc = (p, name, args = {}) => (p ? as : (_, path, o) => anon(path, o))(p, `/rest/v1/rpc/${name}`, { method: 'POST', body: args });
const inner = (name, args) => admin(`/rest/v1/rpc/${name}`, { method: 'POST', body: args });
const show = (r) => `${r.status} ${JSON.stringify(r.json)}`;
const ok = (r, what) => { assert.ok(r.status >= 200 && r.status < 300, `${what}：できるはずが ${show(r)}`); return r.json; };
const device = () => randomBytes(32).toString('hex');
const rows = async (p) => (await admin(`/rest/v1/device_tokens?user_id=eq.${p.id}&order=updated_at&select=*`)).json;
// 今、その時間（だいたい）になっている時間帯。Etc/GMT-9 は UTC+9（符号がさかさま）
const zoneAt = (hour) => {
  let off = ((hour - new Date().getUTCHours()) % 24 + 24) % 24;
  if (off > 14) off -= 24;
  return off === 0 ? 'Etc/GMT' : `Etc/GMT${off > 0 ? '-' : '+'}${Math.abs(off)}`;
};
const localDay = (tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const MORNING = zoneAt(9);
const save = (p, d, o = {}) => rpc(p, 'save_device', { device: d, platform: 'ios', lang: 'ja', tz: MORNING, ...o });
// ほかのテストの端末とまざらないように、自分の分だけ見る
const due = async (...ds) => ok(await inner('notify_due', { after_token: '', most: 1000 }), 'notify_due').filter((x) => ds.includes(x.token));

before(async () => {
  for (const t of ['a1', 'a2', 'b1', 'n1']) P[t] = await person(`notify-${t}`);
  couples.push(await couple(P.a1, P.a2), await couple(P.b1));
});
after(async () => {
  for (const p of Object.values(P)) if (!p.removed) await removePerson(p).catch(() => {});
  if (couples.length) await admin(`/rest/v1/couples?id=in.(${couples.join(',')})`, { method: 'DELETE' });
});

test('宛先の表はアプリから見えない・さわれない。送る側の関数は service だけ', async () => {
  for (const who of [(path, o) => as(P.a1, path, o), anon]) {
    assert.ok((await who('/rest/v1/device_tokens?select=token')).status >= 400, '宛先の表が読める');
    assert.ok((await who('/rest/v1/device_tokens', { method: 'POST', body: { token: device(), user_id: P.a1.id, lang: 'ja', tz: 'Asia/Tokyo' } })).status >= 400, '宛先の表に書ける');
    for (const [f, body] of Object.entries({ notify_due: { after_token: '', most: 1 }, notify_done: { sent: {}, gone: [] }, local_now: { zone: 'Asia/Tokyo' } })) {
      const r = await who(`/rest/v1/rpc/${f}`, { method: 'POST', body });
      assert.ok(r.status >= 400 && /permission denied/.test(r.json?.message), `${f} が呼べる：${show(r)}`);
    }
  }
  for (const f of ['save_device', 'drop_device']) {
    const r = await rpc(null, f, f === 'drop_device' ? { device: device() } : { device: device(), platform: 'ios', lang: 'ja', tz: 'Asia/Tokyo' });
    assert.ok(r.status >= 400, `ログインなしで ${f} が呼べる：${show(r)}`);
  }
});

test('あずける・新しくする・消す。おかしな値は断る。別の人がサインインしたら、その人のものになる。10 台まで', async () => {
  const d = device();
  ok(await save(P.a1, d.toUpperCase(), { tz: 'Asia/Tokyo' }), 'オンにする');
  ok(await save(P.a1, d, { lang: 'en', tz: 'Europe/Paris' }), '言語と時間帯を変える');
  let r = await rows(P.a1);
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].token, r[0].lang, r[0].tz, r[0].platform], [d, 'en', 'Europe/Paris', 'ios']);
  for (const [what, x] of Object.entries({ '知らない時間帯': { tz: 'Mars/Zqx' }, '長い言語': { lang: 'japanese' }, 'ちがう機種': { platform: 'zqx' } })) assert.ok((await save(P.a1, device(), x)).status >= 400, `${what}が通った`);
  assert.ok((await save(P.a1, 'zqx-not-a-token')).status >= 400, '宛先の形でないものが通った');
  // ほかの人には消せない
  ok(await rpc(P.b1, 'drop_device', { device: d }), 'B1 が呼ぶ');
  assert.equal((await rows(P.a1)).length, 1, 'ほかの人の宛先を消せた');
  ok(await save(P.b1, d), '同じ端末で B1 がオンにする');
  assert.equal((await rows(P.a1)).length, 0, '前の人の宛先が残っている');
  ok(await rpc(P.b1, 'drop_device', { device: d }), 'オフ');
  assert.equal((await rows(P.b1)).length, 0);
  const many = Array.from({ length: 12 }, device);
  for (const x of many) ok(await save(P.b1, x), '12 台');
  assert.deepEqual((await rows(P.b1)).map((x) => x.token).sort(), many.slice(2).sort(), '古い2台が消えていない');
  for (const x of many) await rpc(P.b1, 'drop_device', { device: x });
});

test('朝の端末だけ：中身はその人の今のふたりの分。送った日はもう出ない。解除・退会のあとは出ない', async () => {
  const [d1, d2, noon, none, bd] = [device(), device(), device(), device(), device()];
  const today = localDay(MORNING);
  ok(await admin(`/rest/v1/couples?id=eq.${couples[0]}`, { method: 'PATCH', body: { start_date: '2024-01-01' } }), '付き合いはじめた日');
  const add = async (p, c, title, date, section = 'anniversary') => ok(await as(p, '/rest/v1/entries', { method: 'POST', body: { couple_id: c, section, title, date } }), title);
  await add(P.a2, couples[0], 'zqx記念', '2024-05-05');
  await add(P.a1, couples[0], 'zqxまだ先', '2999-01-01');
  await add(P.a1, couples[0], 'zqx場所', '2024-05-05', 'place');
  await add(P.a1, couples[0], 'zqxひみつ', '2024-05-05', 'secret');
  await add(P.b1, couples[1], 'zqxよそ', '2024-05-05');
  ok(await save(P.a1, d1), 'A1'); ok(await save(P.a2, d2, { lang: 'en' }), 'A2');
  ok(await save(P.a1, noon, { tz: zoneAt(14) }), '昼の端末'); ok(await save(P.n1, none), 'ふたりのいない人'); ok(await save(P.b1, bd), 'B1');
  const got = await due(d1, d2, noon, none, bd);
  assert.deepEqual(got.map((x) => x.token).sort(), [d1, d2, bd].sort(), '朝の端末・ふたりのいる人だけのはず');
  assert.deepEqual(got.find((x) => x.token === d1), { token: d1, platform: 'ios', lang: 'ja', today, start: '2024-01-01', from_one: false, days: [{ title: 'zqx記念', date: '2024-05-05' }] });
  assert.equal(got.find((x) => x.token === d2).lang, 'en');
  ok(await rpc(P.a2, 'set_count_from_one', { from_one: true }), '数え方を変える');
  assert.deepEqual(Object.fromEntries((await due(d1, d2, bd)).map((x) => [x.token, x.from_one])), { [d1]: true, [d2]: true, [bd]: false }, '数え方が、そのふたりの分だけ変わるはず');
  assert.deepEqual(got.find((x) => x.token === bd).days.map((x) => x.title), ['zqxよそ'], 'となりの組の記念日がまざった');
  // 分けて読んでも、もれない・重ならない
  const all = []; let after = '';
  for (;;) { const page = ok(await inner('notify_due', { after_token: after, most: 1 }), '1台ずつ'); if (!page.length) break; all.push(page[0].token); after = page[0].token; }
  for (const x of [d1, d2, bd]) assert.equal(all.filter((y) => y === x).length, 1);
  // 送れた・もうない
  ok(await inner('notify_done', { sent: { [d1]: today }, gone: [bd] }), '印をつける');
  assert.deepEqual((await due(d1, d2, bd)).map((x) => x.token), [d2]);
  assert.equal((await rows(P.b1)).length, 0, 'もうない宛先が残っている');
  ok(await save(P.a1, d1), 'もう一度開いた');
  assert.deepEqual((await due(d1)), [], 'アプリを開いただけで、同じ日にもう一度送る');
  ok(await admin(`/rest/v1/device_tokens?token=eq.${d1}`, { method: 'PATCH', body: { sent_on: '2020-01-01' } }), '前に送ったのは別の日');
  assert.equal((await due(d1)).length, 1);
  // 解除したら、ふたりとも出ない
  ok(await rpc(P.a1, 'unpair'), '解除');
  assert.deepEqual(await due(d1, d2), [], '解除したのに、前の相手との記念日が出る');
  // 退会したら、宛先の行ごと消える
  await removePerson(P.a2); P.a2.removed = true;
  assert.deepEqual((await admin(`/rest/v1/device_tokens?token=eq.${d2}`)).json, [], '退会した人の宛先が残っている');
});

const fn = (apikey, token) => call('/functions/v1/notify', { method: 'POST', key: apikey, token, body: {} });
test('notify を呼べるのは secret key だけ。毎時の時計がある。Edge Function から Apple に届く（鍵がでたらめなので断られる）', async () => {
  for (const [who, key, token] of [['ログインした人', sb.anon, P.a1.token], ['公開の鍵', sb.publishable, null], ['でたらめな鍵', 'sb_secret_zqx', null]]) {
    const r = await fn(key, token);
    assert.ok(r.status === 401 || r.status === 403, `${who}で呼べる：${show(r)}`);
  }
  const hasPsql = !spawnSync('psql', ['--version']).error;
  if (hasPsql || process.env.CI) {
    const q = spawnSync('psql', [sb.db, '-X', '-At', '-c', `select schedule || ' ' || active || ' ' || command from cron.job where jobname = 'paratrail-notify'`], { encoding: 'utf8' });
    assert.equal(q.stdout.trim(), '0 * * * * true select private.notify_now()', q.stderr);
  }
  const d = device();
  // 送るものがない人（記念日ではない）なら、Apple には話しかけずに終わる
  ok(await admin(`/rest/v1/couples?id=eq.${couples[1]}`, { method: 'PATCH', body: { start_date: null } }), '日付なし');
  ok(await admin(`/rest/v1/entries?couple_id=eq.${couples[1]}`, { method: 'DELETE' }), '記念日なし');
  ok(await save(P.b1, d), 'B1');
  const quiet = await fn(sb.secret);
  assert.equal(quiet.status, 200, `何もない日：${show(quiet)}`);
  assert.equal(quiet.json.sent, 0);
  assert.ok(quiet.json.devices >= 1);
  ok(await as(P.b1, '/rest/v1/entries', { method: 'POST', body: { couple_id: couples[1], section: 'anniversary', title: 'zqx今日', date: localDay(MORNING) } }), '今日の記念日');
  const r = await fn(sb.secret);
  assert.deepEqual([r.status, r.json?.error, r.json?.reason], [502, 'apns_refused', 'InvalidProviderToken'], `Apple の答えがちがう：${show(r)}`);
  assert.equal((await rows(P.b1))[0].sent_on, null, '送れていないのに、送った印がついた');
  assert.equal((await rows(P.b1)).length, 1, '鍵がちがうだけなのに、宛先を消した');
});
