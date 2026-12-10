// Apple の署名つきの中身（JWS）を確かめる部品（supabase/functions/_shared/apple-jws.js）のテスト。
// 本物の Apple の署名は作れないので、自分で作った証明書の鎖（ルート・中間・葉）で確かめる。ルートは引数で渡す。
// 本物のルート（Apple Root CA - G3）の値は、Apple が配る証明書とくらべる（CI では必ず。手元でつながらなければ飛ばす）。
// データベースを使わないので、手元（Windows）でも node --test で流せる。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, createHash } from 'node:crypto';
import { verifyAppleJws, transactionFacts, APPLE_ROOTS, BUNDLE_ID, PRODUCT_ID } from '../functions/_shared/apple-jws.js';

/* ---------- 証明書を作る（DER を手で組む） ---------- */
const cat = (...a) => Buffer.concat(a.map((x) => Buffer.from(x)));
function der(tag, body) {
  const b = Buffer.from(body);
  const len = b.length < 128 ? [b.length] : b.length < 256 ? [0x81, b.length] : [0x82, b.length >> 8, b.length & 0xff];
  return cat([tag, ...len], b);
}
const seq = (...a) => der(0x30, cat(...a));
const set = (...a) => der(0x31, cat(...a));
function oid(s) {
  const n = s.split('.').map(Number);
  const out = [n[0] * 40 + n[1]];
  for (const v of n.slice(2)) {
    const b = [v & 0x7f];
    for (let x = Math.floor(v / 128); x > 0; x = Math.floor(x / 128)) b.unshift((x & 0x7f) | 0x80);
    out.push(...b);
  }
  return der(0x06, out);
}
const int = (n) => der(0x02, [n]);
const utf8 = (s) => der(0x0c, Buffer.from(s));
const octet = (b) => der(0x04, b);
const bits = (b) => der(0x03, cat([0], b));
const bool = (v) => der(0x01, [v ? 0xff : 0]);
const explicit = (n, b) => der(0xa0 + n, b);
const name = (cn) => seq(set(seq(oid('2.5.4.3'), utf8(cn))));
const utc = (ms) => { const d = new Date(ms); const p = (v) => String(v).padStart(2, '0'); return der(0x17, Buffer.from(`${p(d.getUTCFullYear() % 100)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`)); };
const ECDSA_SHA256 = seq(oid('1.2.840.10045.4.3.2'));
const DAY = 864e5, NOW = Date.now();

const keys = () => generateKeyPairSync('ec', { namedCurve: 'P-256' });
// 証明書：subject の名前と鍵を、issuer（名前と秘密鍵）が署名する
function cert({ cn, pub, issuerCn, issuerKey, ca = false, ext = [], from = NOW - 400 * DAY, to = NOW + 365 * DAY }) {
  const exts = [];
  if (ca) exts.push(seq(oid('2.5.29.19'), bool(true), octet(seq(bool(true)))));
  for (const o of ext) exts.push(seq(oid(o), octet(der(0x05, []))));
  const tbs = seq(explicit(0, int(2)), int(1), ECDSA_SHA256, name(issuerCn), seq(utc(from), utc(to)), name(cn),
    pub.export({ type: 'spki', format: 'der' }), ...(exts.length ? [explicit(3, seq(...exts))] : []));
  return seq(tbs, ECDSA_SHA256, bits(sign('sha256', tbs, { key: issuerKey, dsaEncoding: 'der' })));
}
const LEAF = '1.2.840.113635.100.6.11.1', MID = '1.2.840.113635.100.6.2.1';
// ふつうの鎖。opts で一部を壊す
function chain(opts = {}) {
  const r = keys(), m = keys(), l = keys();
  const root = cert({ cn: 'Test Root', pub: r.publicKey, issuerCn: 'Test Root', issuerKey: r.privateKey, ca: true });
  const mid = cert({ cn: 'Test Mid', pub: m.publicKey, issuerCn: 'Test Root', issuerKey: opts.midSignedBy?.privateKey ?? r.privateKey, ca: opts.midCA ?? true, ext: opts.midExt ?? [MID] });
  const leaf = cert({ cn: 'Test Leaf', pub: l.publicKey, issuerCn: opts.leafIssuer ?? 'Test Mid', issuerKey: m.privateKey, ext: opts.leafExt ?? [LEAF], ...(opts.leafDates || {}) });
  return { x5c: [leaf, mid, root].map((c) => c.toString('base64')), leafKey: l.privateKey, rootSha: createHash('sha256').update(root).digest('hex') };
}
const b64u = (b) => Buffer.from(b).toString('base64url');
function jws(c, payload, { alg = 'ES256', key = c.leafKey } = {}) {
  const input = `${b64u(JSON.stringify({ alg, x5c: c.x5c }))}.${b64u(JSON.stringify(payload))}`;
  return `${input}.${b64u(sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' }))}`;
}
const tx = (o = {}) => ({ transactionId: '2000000123', originalTransactionId: '2000000100', bundleId: BUNDLE_ID, productId: PRODUCT_ID,
  purchaseDate: NOW - 1000, signedDate: NOW, type: 'Non-Consumable', inAppOwnershipType: 'PURCHASED', environment: 'Sandbox', ...o });
const bad = (p, why) => assert.rejects(p, (e) => e.code === 'bad_jws' && why.test(e.message), `止まらない・理由がちがう（${why}）`);

test('自分の鎖で署名した取引は、そのルートを渡せば通り、中身が返る', async () => {
  const c = chain();
  const got = await verifyAppleJws(jws(c, tx()), { roots: [c.rootSha] });
  assert.equal(got.productId, PRODUCT_ID);
  assert.equal(got.originalTransactionId, '2000000100');
});

test('ルートが Apple でない（本物の関数の既定のルート）なら止まる', async () => {
  const c = chain();
  await bad(verifyAppleJws(jws(c, tx())), /root/);
});

test('中身を書きかえた・ほかの鍵で署名した・ES256 でないものは止まる', async () => {
  const c = chain();
  const roots = [c.rootSha];
  const [h, , s] = jws(c, tx()).split('.');
  await bad(verifyAppleJws(`${h}.${b64u(JSON.stringify(tx({ productId: 'x' })))}.${s}`, { roots }), /signature/);
  await bad(verifyAppleJws(jws(c, tx(), { key: keys().privateKey }), { roots }), /signature/);
  await bad(verifyAppleJws(jws(c, tx(), { alg: 'none' }), { roots }), /alg/);
  await bad(verifyAppleJws('a.b', { roots }), /parts/);
  await bad(verifyAppleJws(null, { roots }), /string/);
});

test('鎖がつながっていない・中間が CA でない・Apple の印（OID）がないものは止まる', async () => {
  for (const [opts, why] of [
    [{ midSignedBy: keys() }, /chain/],
    [{ leafIssuer: 'Someone Else' }, /chain/],
    [{ midCA: false }, /CA/],
    [{ midExt: [] }, /intermediate oid/],
    [{ leafExt: [] }, /leaf oid/],
  ]) {
    const c = chain(opts);
    await bad(verifyAppleJws(jws(c, tx()), { roots: [c.rootSha] }), why);
  }
});

test('Apple が署名した日時に、証明書が切れていたら止まる', async () => {
  const c = chain({ leafDates: { from: NOW - 30 * DAY, to: NOW - 10 * DAY } });
  await bad(verifyAppleJws(jws(c, tx()), { roots: [c.rootSha] }), /expired/);
  // 署名した日時が、証明書の有効なあいだなら通る（Apple のライブラリと同じく、署名した日時で見る）
  await verifyAppleJws(jws(c, tx({ signedDate: NOW - 20 * DAY })), { roots: [c.rootSha] });
});

test('データベースに書くもの：このアプリの、この製品の、自分で買った、本番かサンドボックスの取引だけ', () => {
  const f = transactionFacts(tx());
  assert.deepEqual(f, { original_transaction_id: '2000000100', transaction_id: '2000000123', product_id: PRODUCT_ID, environment: 'Sandbox',
    purchased_at: tx().purchaseDate, revoked_at: null, signed_at: tx().signedDate });
  assert.equal(transactionFacts(tx({ environment: 'Production' })).environment, 'Production');
  assert.equal(transactionFacts(tx({ revocationDate: NOW })).revoked_at, NOW, '返金された取引は revoked_at が入る');
  for (const [o, code] of [[{ bundleId: 'com.example.other' }, 'wrong_app'], [{ productId: 'other' }, 'wrong_product'],
    [{ inAppOwnershipType: 'FAMILY_SHARED' }, 'not_purchaser'], [{ environment: 'Xcode' }, 'wrong_environment'],
    [{ environment: 'LocalTesting' }, 'wrong_environment'], [{ originalTransactionId: undefined }, 'missing_fields']]) {
    assert.throws(() => transactionFacts(tx(o)), (e) => e.code === code, `${JSON.stringify(o)} が ${code} で止まらない`);
  }
});

test('本物の関数のルートの値が、Apple の配る Apple Root CA - G3 と同じ', { skip: !process.env.CI && 'CI でだけ（Apple から証明書を読む）' }, async () => {
  const r = await fetch('https://www.apple.com/certificateauthority/AppleRootCA-G3.cer');
  assert.equal(r.status, 200, `Apple の証明書を読めない：${r.status}`);
  const sha = createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex');
  assert.deepEqual(APPLE_ROOTS, [sha], `APPLE_ROOTS を ${sha} にする`);
});
