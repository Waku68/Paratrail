// 手元の Supabase が立っていて、テストから届くかの確かめ（2組テストの土台。Phase 2 の 2）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sb, call } from './env.mjs';

test('URL は手元（127.0.0.1 か localhost）', () => {
  assert.match(sb.url, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
});

test('ログイン（auth）が動いている', async () => {
  const r = await call('/auth/v1/health');
  assert.equal(r.status, 200, JSON.stringify(r.json));
});

test('表の読み書き（REST）が動いている', async () => {
  const r = await call('/rest/v1/', { key: sb.service });
  assert.equal(r.status, 200, JSON.stringify(r.json));
});

test('写真の置き場（Storage）が動いている', async () => {
  const r = await call('/storage/v1/bucket', { key: sb.service });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.ok(Array.isArray(r.json));
});

test('テスト用の人を作って、ログインして、消せる', async () => {
  const email = `stack-${Date.now()}@example.test`;
  const password = `pw-${Math.random().toString(36).slice(2)}-${Date.now()}`;
  const made = await call('/auth/v1/admin/users', {
    key: sb.service, method: 'POST',
    body: { email, password, email_confirm: true },
  });
  assert.equal(made.status, 200, JSON.stringify(made.json));
  const id = made.json.id;
  try {
    const login = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
    assert.equal(login.status, 200, JSON.stringify(login.json));
    assert.equal(login.json.user.id, id);
  } finally {
    const gone = await call(`/auth/v1/admin/users/${id}`, { key: sb.service, method: 'DELETE' });
    assert.equal(gone.status, 200, JSON.stringify(gone.json));
  }
});
