// Apple の署名つきの中身（JWS）を確かめる（設計書 D1。docs/purchase.md）。鍵は要らない。
// StoreKit 2 の取引（Transaction.jwsRepresentation）と、App Store Server Notifications V2 の signedPayload は、どちらも
// ES256 の JWS で、頭（header）の x5c に証明書が3枚（葉・中間・ルート）入っている。確かめること（Apple の app-store-server-library と同じ）：
//  ・ルートが Apple Root CA - G3 そのもの（中身の SHA-256 をくらべる。CI の apple-jws.test が Apple の配る証明書とくらべて、値を確かめる）
//  ・葉は中間が、中間はルートが署名した（発行者の名前も合う）。中間は CA。葉には 1.2.840.113635.100.6.11.1、中間には 1.2.840.113635.100.6.2.1 がある
//  ・3枚とも、Apple が署名した日時（signedDate。なければ今）に有効
//  ・JWS の署名が、葉の鍵で合う
// Deno（Edge Functions）でも Node（テスト）でも動くように、WebCrypto だけを使い、ほかのファイルを import しない。
// テストは自分で作った証明書の鎖で確かめるので、ルートは引数でも渡せる（本物の関数は APPLE_ROOTS だけを使う。環境変数では変えない）。

export const BUNDLE_ID = 'com.waku68.paratrail';
export const PRODUCT_ID = 'com.waku68.paratrail.photos';   // www/js/server.js の PRODUCT と同じ（check-www.mjs がくらべる）
// Apple Root CA - G3（https://www.apple.com/certificateauthority/AppleRootCA-G3.cer）の SHA-256
export const APPLE_ROOTS = ['63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179'];

const OID_LEAF = '1.2.840.113635.100.6.11.1';
const OID_INTERMEDIATE = '1.2.840.113635.100.6.2.1';
const OID_BASIC_CONSTRAINTS = '2.5.29.19';
const CURVES = { '1.2.840.10045.3.1.7': ['P-256', 32], '1.3.132.0.34': ['P-384', 48], '1.3.132.0.35': ['P-521', 66] };
const HASHES = { '1.2.840.10045.4.3.2': 'SHA-256', '1.2.840.10045.4.3.3': 'SHA-384', '1.2.840.10045.4.3.4': 'SHA-512' };
const SKEW = 60_000;

const fail = (why) => { throw Object.assign(new Error(`jws: ${why}`), { code: 'bad_jws' }); };
const subtle = globalThis.crypto.subtle;

const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const fromB64u = (s) => fromB64(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
const json = (bytes) => JSON.parse(new TextDecoder().decode(bytes));
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/* ---------- DER（証明書の中身）を読む。使うところだけ ---------- */
function tlv(buf, pos) {
  if (pos + 2 > buf.length) fail('der');
  const tag = buf[pos];
  let len = buf[pos + 1], head = 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n < 1 || n > 4) fail('der length');
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[pos + 2 + i];
    head += n;
  }
  const end = pos + head + len;
  if (end > buf.length) fail('der overflow');
  return { tag, pos, body: pos + head, end, bytes: () => buf.subarray(pos, end), value: () => buf.subarray(pos + head, end) };
}
function kids(buf, node) {
  const out = [];
  for (let p = node.body; p < node.end;) { const k = tlv(buf, p); out.push(k); p = k.end; }
  return out;
}
function oid(bytes) {
  const out = [Math.floor(bytes[0] / 40), bytes[0] % 40];
  let v = 0;
  for (const b of bytes.subarray(1)) { v = v * 128 + (b & 0x7f); if (!(b & 0x80)) { out.push(v); v = 0; } }
  return out.join('.');
}
function time(node) {
  const s = new TextDecoder().decode(node.value());
  const m = node.tag === 0x17 ? /^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/.exec(s) : /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/.exec(s);
  if (!m) fail('time');
  let y = Number(m[1]);
  if (node.tag === 0x17) y += y < 50 ? 2000 : 1900;
  return Date.UTC(y, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
}

// 証明書1枚：{ der, tbs, sigHash, sig, issuer, subject, notBefore, notAfter, spki, curve, exts: { oid: 値 } }
function parseCert(der) {
  const top = tlv(der, 0);
  if (top.tag !== 0x30 || top.end !== der.length) fail('cert');
  const [tbsNode, algNode, sigNode] = kids(der, top);
  if (!tbsNode || !algNode || sigNode?.tag !== 0x03) fail('cert parts');
  const sigHash = HASHES[oid(kids(der, algNode)[0].value())];
  if (!sigHash) fail('signature algorithm');
  const f = kids(der, tbsNode);
  let i = f[0]?.tag === 0xa0 ? 1 : 0;   // 版（なくてもよい）
  i++;                                   // 番号
  i++;                                   // 署名のしかた（外のものと同じ）
  const issuer = f[i++], validity = f[i++], subject = f[i++], spki = f[i++];
  if (!spki) fail('tbs');
  const [nb, na] = kids(der, validity);
  const spkiAlg = kids(der, kids(der, spki)[0]);
  const curve = CURVES[spkiAlg[1] ? oid(spkiAlg[1].value()) : ''];
  if (!curve || oid(spkiAlg[0].value()) !== '1.2.840.10045.2.1') fail('key type');
  const exts = {};
  const extNode = f.slice(i).find((n) => n.tag === 0xa3);
  if (extNode) {
    for (const e of kids(der, kids(der, extNode)[0])) {
      const parts = kids(der, e);
      exts[oid(parts[0].value())] = parts[parts.length - 1].value();
    }
  }
  return {
    der, tbs: tbsNode.bytes(), sigHash, sig: sigNode.value().subarray(1),
    issuer: issuer.bytes(), subject: subject.bytes(), notBefore: time(nb), notAfter: time(na),
    spki: spki.bytes(), curve, exts,
  };
}
function isCA(cert) {
  const v = cert.exts[OID_BASIC_CONSTRAINTS];
  if (!v) return false;
  const seq = tlv(v, 0), first = kids(v, seq)[0];
  return !!first && first.tag === 0x01 && first.value()[0] !== 0;
}
// 証明書の署名（DER の r・s）を、WebCrypto の形（r と s をつなげたもの）にする
function rawSig(der, size) {
  const seq = tlv(der, 0);
  const [r, s] = kids(der, seq).map((n) => { let v = n.value(); while (v.length > size && v[0] === 0) v = v.subarray(1); if (v.length > size) fail('sig'); return v; });
  const out = new Uint8Array(size * 2);
  out.set(r, size - r.length); out.set(s, size * 2 - s.length);
  return out;
}
const keyOf = (cert) => subtle.importKey('spki', cert.spki, { name: 'ECDSA', namedCurve: cert.curve[0] }, false, ['verify']);
async function signedBy(child, parent) {
  if (!same(child.issuer, parent.subject)) return false;
  return subtle.verify({ name: 'ECDSA', hash: child.sigHash }, await keyOf(parent), rawSig(child.sig, parent.curve[1]), child.tbs);
}

/* ---------- JWS を確かめて、中身を返す ---------- */
export async function verifyAppleJws(jws, { roots = APPLE_ROOTS } = {}) {
  if (typeof jws !== 'string' || jws.length > 20000) fail('not a string');
  const parts = jws.split('.');
  if (parts.length !== 3) fail('parts');
  let header, payload;
  try { header = json(fromB64u(parts[0])); payload = json(fromB64u(parts[1])); } catch { fail('decode'); }
  if (header?.alg !== 'ES256') fail('alg');
  if (!Array.isArray(header.x5c) || header.x5c.length !== 3) fail('x5c');
  let certs;
  try { certs = header.x5c.map((c) => parseCert(fromB64(c))); } catch (e) { fail(`cert: ${e.message}`); }
  const [leaf, mid, root] = certs;
  if (!roots.includes(hex(await subtle.digest('SHA-256', root.der)))) fail('root');
  if (!isCA(mid)) fail('intermediate is not a CA');
  if (!(OID_INTERMEDIATE in mid.exts)) fail('intermediate oid');
  if (!(OID_LEAF in leaf.exts)) fail('leaf oid');
  if (!(await signedBy(mid, root)) || !(await signedBy(leaf, mid))) fail('chain');
  const at = Number.isFinite(payload?.signedDate) ? payload.signedDate : Date.now();
  for (const c of certs) if (at < c.notBefore - SKEW || at > c.notAfter + SKEW) fail('expired');
  if (leaf.curve[0] !== 'P-256') fail('leaf curve');
  const ok = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await keyOf(leaf), fromB64u(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!ok) fail('signature');
  return payload;
}

/* ---------- 確かめた取引から、データベースに書くもの（apply_transaction の t）を作る ----------
   このアプリの、この製品の、自分で買った（家族共有でない）、本番かサンドボックスの取引だけ。ちがえば code つきで投げる */
const reject = (code) => { throw Object.assign(new Error(code), { code }); };
export function transactionFacts(tx, { bundleId = BUNDLE_ID, productId = PRODUCT_ID } = {}) {
  if (tx?.bundleId !== bundleId) reject('wrong_app');
  if (tx.productId !== productId) reject('wrong_product');
  if (tx.inAppOwnershipType && tx.inAppOwnershipType !== 'PURCHASED') reject('not_purchaser');
  const env = { production: 'Production', sandbox: 'Sandbox' }[String(tx.environment || '').toLowerCase()];
  if (!env) reject('wrong_environment');
  const ms = (v) => (Number.isFinite(v) ? v : null);
  if (!tx.originalTransactionId || !tx.transactionId || ms(tx.purchaseDate) === null || ms(tx.signedDate) === null) reject('missing_fields');
  return {
    original_transaction_id: String(tx.originalTransactionId),
    transaction_id: String(tx.transactionId),
    product_id: tx.productId,
    environment: env,
    purchased_at: tx.purchaseDate,
    revoked_at: ms(tx.revocationDate),
    signed_at: tx.signedDate,
  };
}
