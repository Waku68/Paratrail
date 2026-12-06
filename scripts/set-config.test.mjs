// set-config.mjs の確かめ（node --test。Check の www で流す）。
// 本物らしい値をこのファイルに書くと check-www.mjs が止める（それ自体が漏れになりうる）ので、値はその場で組み立てる
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyConfig, keyProblem } from './set-config.mjs';

const src = readFileSync(new URL('../www/js/config.js', import.meta.url), 'utf8');
const url = `https://${'q'.repeat(20)}.supabase.co`;
const pub = `sb_${'publishable'}_${'Z'.repeat(24)}`;
const jwt = (payload) => ['{"alg":"HS256"}', JSON.stringify(payload)].map((s) => Buffer.from(s).toString('base64url')).join('.') + `.${'s'.repeat(20)}`;

test('Secrets がなければ、お試しモードのまま（何も変えない）', () => {
  assert.equal(applyConfig(src, {}), null);
  assert.equal(applyConfig(src, { url: ' ', key: '' }), null);
});

test('URL と publishable key を入れる。ほかは変えない', async () => {
  const out = applyConfig(src, { url: `${url}/`, key: ` ${pub} ` });
  assert.ok(out.includes(`SUPABASE_URL: '${url}'`) && out.includes(`SUPABASE_ANON_KEY: '${pub}'`));
  assert.equal(out.replace(`'${url}'`, "''").replace(`'${pub}'`, "''"), src);
  // モジュールとして読める
  const { CONFIG } = await import(`data:text/javascript,${encodeURIComponent(out)}`);
  assert.deepEqual([CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, CONFIG.SITE_ID], [url, pub, '']);
});

test('昔の形の anon の鍵は入れてよい', () => {
  assert.equal(keyProblem(jwt({ role: 'anon' })), null);
});

test('秘密の鍵は止める（アプリの中身はだれでも取り出せる）', () => {
  assert.match(keyProblem(`sb_${'secret'}_${'Z'.repeat(24)}`), /秘密の鍵/);
  assert.match(keyProblem(jwt({ role: 'service_role' })), /秘密の鍵/);
  assert.match(keyProblem(jwt({ role: 'authenticated' })), /anon ではありません/);
  assert.throws(() => applyConfig(src, { url, key: `sb_${'secret'}_${'Z'.repeat(24)}` }), /秘密の鍵/);
});

test('片方だけ・形がちがう・もう入っているときは止める。メッセージに値を入れない', () => {
  const cases = [
    [{ url }, /SUPABASE_PUBLISHABLE_KEY がありません/],
    [{ key: pub }, /SUPABASE_URL がありません/],
    [{ url: 'http://example.com', key: pub }, /SUPABASE_URL が/],
    [{ url: `https://${'q'.repeat(20)}.supabase.co.evil.example`, key: pub }, /SUPABASE_URL が/],
    [{ url, key: 'abc' }, /publishable key（sb_publishable_…）の形ではありません/],
  ];
  for (const [env, msg] of cases) {
    assert.throws(() => applyConfig(src, env), (e) => msg.test(e.message) && !e.message.includes(pub) && !e.message.includes('q'.repeat(20)));
  }
  const done = applyConfig(src, { url, key: pub });
  assert.throws(() => applyConfig(done, { url, key: pub }), /もう入っている/);
});
