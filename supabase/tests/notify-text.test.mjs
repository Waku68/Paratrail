// 記念日の通知の、文と送り方（supabase/functions/_shared の anniv.js・apns.js）。データベースも Apple も使わないので、手元でも node --test で流せる。
// 数え方は、アプリの画面（www/js/calendar.js）と同じ答えになることを、日を並べてくらべる
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { daysSince, messagesFor, monthsOn } from '../functions/_shared/anniv.js';
import { apnsSender } from '../functions/_shared/apns.js';
import { dayNumber, daysBetween, nextMonthly, nextYearly, ymd } from '../../www/js/calendar.js';

const next = (s, n = 1) => { const d = new Date(Date.parse(`${s}T00:00:00Z`) + n * 864e5); return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };

test('数え方が画面と同じ：月末・うるう年もふくめて、3年ちょっとの毎日', () => {
  for (const start of ['2024-01-31', '2024-02-29', '2023-12-15', '2024-03-01', '2025-08-30']) {
    let t = start;
    for (let i = 0; i < 1200; i++, t = next(t)) {
      const nm = nextMonthly(start, t), ny = nextYearly(start, t), m = monthsOn(start, t);
      assert.equal(m, nm.date === t && nm.months > 0 ? nm.months : null, `${start} → ${t}（月）`);
      assert.equal(!!m && m % 12 === 0, ny.date === t && ny.years > 0, `${start} → ${t}（年）`);
      assert.equal(daysSince(start, t), daysBetween(start, t));
    }
  }
});

test('付き合いはじめた日：月ごと・◯周年・100日ごと。何もない日・はじめの日・日付がないときは送らない', () => {
  const say = (start, today, lang = 'ja') => messagesFor({ start, today, lang });
  assert.deepEqual(say('2024-01-15', '2024-07-15'), ['今日は 6ヶ月 の記念日！']);
  assert.deepEqual(say('2024-01-15', '2025-04-15'), ['今日は 1年3ヶ月 の記念日！']);
  assert.deepEqual(say('2024-01-15', '2026-01-15'), ['今日は 2周年 の記念日！']);
  assert.deepEqual(say('2024-01-15', '2026-01-15', 'en'), ['Today is our 2 years anniversary!']);
  assert.deepEqual(say('2024-01-15', next('2024-01-15', 500)), ['付き合って、今日で500日！']);
  assert.deepEqual(say('2024-01-15', next('2024-01-15', 100), 'en'), ['100 days together today!']);
  assert.deepEqual(say('2024-01-31', '2024-02-29'), ['今日は 1ヶ月 の記念日！']);
  assert.deepEqual(say('2024-01-15', '2025-04-15', 'ko'), ['오늘은 1년 3개월 기념일!']);
  assert.deepEqual(say('2024-01-15', next('2024-01-15', 100), 'ko'), ['사귄 지 오늘로 100일!']);
  for (const [s, t] of [['2024-01-15', '2024-07-16'], ['2024-01-15', '2024-01-15'], ['2024-05-15', '2024-04-15'], [null, '2024-07-15']]) assert.deepEqual(say(s, t), [], `${s} → ${t}`);
  // アプリにない言語は英語
  assert.deepEqual(say('2024-01-15', next('2024-01-15', 100), 'fr'), ['100 days together today!']);
});

test('はじめの日を 1 日めと数えるふたり：100日ごとだけ1日早い（画面と同じ）。月ごと・足した記念日は変わらない', () => {
  const start = '2024-01-15', say = (today, fromOne) => messagesFor({ start, fromOne, today, lang: 'ko' });
  assert.deepEqual(say(next(start, 99), true), ['사귄 지 오늘로 100일!']);
  assert.deepEqual(say(next(start, 100), true), []);
  assert.deepEqual(say(next(start, 99), false), []);
  assert.deepEqual(say('2025-04-15', true), ['오늘은 1년 3개월 기념일!']);
  for (const t of [next(start, -1), start]) assert.deepEqual(say(t, true), [], t);
  assert.deepEqual(messagesFor({ start: null, fromOne: true, days: [{ title: 'zqx', date: start }], today: next(start, 100), lang: 'ja' }), ['「zqx」から、今日で100日！']);
  for (let i = 0, t = start; i < 1200; i++, t = next(t)) {
    const n = dayNumber(start, t, true);
    assert.equal(n, i + 1);
    assert.equal(say(t, true).some((s) => s.includes('사귄 지')), n % 100 === 0, t);
  }
  assert.equal(dayNumber(start, next(start, -3), true), -3, 'はじめの日より前まで、ずらした');
});

test('足した記念日：その日・◯年・100日ごと。同じ日にいくつもあれば、1通にまとめる（4行まで）。題の中の { } や $ はそのまま', () => {
  const d = (title, date) => ({ title, date });
  const say = (days, today, lang = 'ja', start = null) => messagesFor({ start, days, today, lang });
  assert.deepEqual(say([d('zqx旅行', '2024-05-05')], '2024-05-05'), ['今日は「zqx旅行」！']);
  assert.deepEqual(say([d('zqx旅行', '2024-05-05')], '2025-05-05'), ['「zqx旅行」から、今日でちょうど1年！']);
  assert.deepEqual(say([d('zqx旅行', '2024-05-05')], next('2024-05-05', 300)), ['「zqx旅行」から、今日で300日！']);
  assert.deepEqual(say([d('zqx旅行', '2024-05-05')], '2024-06-05'), [], '足した記念日は、月ごとには送らない（画面と同じ）');
  assert.deepEqual(say([d('zqx trip', '2024-05-05')], '2025-05-05', 'en'), ['“zqx trip”: exactly 1 year ago today!']);
  assert.deepEqual(say([d('{years} $& zqx', '2024-05-05')], '2025-05-05'), ['「{years} $& zqx」から、今日でちょうど1年！']);
  const many = [1, 2, 3, 4, 5].map((i) => d(`zqx${i}`, '2024-05-05'));
  const out = say(many, '2025-05-05', 'ja', '2025-04-05');
  assert.equal(out.length, 4);
  assert.equal(out[0], '今日は 1ヶ月 の記念日！');
  const long = say([d('あ'.repeat(200), '2024-05-05')], '2024-05-05')[0];
  assert.ok([...long].length < 50 && long.includes('…'), long);
  assert.deepEqual(say([d('日付なし', null)], '2025-05-05'), []);
});

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const keys = { teamId: 'ZQXTEAM001', keyId: 'ZQXKEY0001', p8: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
const part = (jwt, i) => JSON.parse(Buffer.from(jwt.split('.')[i], 'base64url').toString());
const answer = (status, reason) => new Response(reason ? JSON.stringify({ reason }) : null, { status });
const device = 'ab'.repeat(32);

test('送り方：宛先・トピック・署名・期限・まとめる印。JWT は1回の仕事で1つだけ', async () => {
  const calls = [];
  const now = Date.parse('2026-12-26T00:00:00Z');
  const send = apnsSender({ keys, now: () => now, fetcher: async (url, init) => { calls.push({ url, ...init }); return answer(200); } });
  assert.equal(await send({ device, title: 'Paratrail', body: 'zqx', collapse: 'anniv-2026-12-26' }), 'sent');
  assert.equal(await send({ device, title: 'Paratrail', body: 'zqx' }), 'sent');
  const [a, b] = calls;
  assert.equal(a.url, `https://api.push.apple.com/3/device/${device}`);
  assert.equal(a.headers['apns-topic'], 'com.waku68.paratrail');
  assert.equal(a.headers['apns-push-type'], 'alert');
  assert.equal(a.headers['apns-collapse-id'], 'anniv-2026-12-26');
  assert.equal(a.headers['apns-expiration'], String(now / 1000 + 12 * 3600));
  assert.deepEqual(JSON.parse(a.body), { aps: { alert: { title: 'Paratrail', body: 'zqx' }, sound: 'default' } });
  assert.ok(!('apns-collapse-id' in b.headers));
  assert.equal(a.headers.authorization, b.headers.authorization, 'JWT を作りなおした');
  const jwt = a.headers.authorization.replace('bearer ', '');
  assert.deepEqual(part(jwt, 0), { alg: 'ES256', kid: keys.keyId });
  assert.deepEqual(part(jwt, 1), { iss: keys.teamId, iat: now / 1000 });
  const [h, p, s] = jwt.split('.');
  assert.ok(verify('sha256', Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')), '署名がちがう');
});

test('Apple の答え：もうない宛先は gone、こんでいる・つながらないは again、鍵の設定ちがいは投げて止める', async () => {
  const with_ = (f) => apnsSender({ keys, fetcher: f })({ device, title: 't', body: 'b' });
  assert.equal(await with_(async () => answer(410, 'Unregistered')), 'gone');
  assert.equal(await with_(async () => answer(400, 'BadDeviceToken')), 'gone');
  assert.deepEqual(await with_(async () => answer(429, 'TooManyRequests')), { again: 'TooManyRequests' });
  assert.deepEqual(await with_(async () => answer(503, 'ServiceUnavailable')), { again: 'ServiceUnavailable' });
  assert.deepEqual(await with_(async () => { throw new TypeError('fetch failed'); }), { again: 'unreachable' });
  for (const [st, reason] of [[403, 'InvalidProviderToken'], [400, 'DeviceTokenNotForTopic'], [403, 'BadEnvironmentKeyInToken']]) {
    await assert.rejects(with_(async () => answer(st, reason)), (e) => e.code === 'apns_refused' && e.reason === reason);
  }
  await assert.rejects(apnsSender({ keys: { ...keys, p8: 'でたらめ' }, fetcher: async () => answer(200) })({ device }), (e) => e.code === 'apns_refused' && e.reason === 'bad_p8');
  assert.throws(() => apnsSender({ keys: { ...keys, p8: '' } }), (e) => e.code === 'apns_not_configured');
});
