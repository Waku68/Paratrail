// Apple の鍵（.p8。ES256）で JWT を作る。サインインの取り消し（apple-revoke.js）と地図（apple-maps.js）で使う。
// 鍵とトークンはログに出さない。Deno（Edge Functions）でも Node（テスト）でも動くように、WebCrypto だけを使う。
const subtle = globalThis.crypto.subtle;

const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uJson = (o) => b64u(new TextEncoder().encode(JSON.stringify(o)));

// .p8 の中身（PEM）を読む。Secrets の画面で改行が \n の文字になっても、頭と終わりの行がなくても読めるように
export function p8Bytes(p8) {
  const body = String(p8 ?? '')
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+=*$/.test(body)) throw new Error('p8');
  return Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
}

export async function signJwt({ teamId, keyId, p8, ttlSec, claims = {}, header = {}, now = Date.now() }) {
  const key = await subtle.importKey('pkcs8', p8Bytes(p8), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const iat = Math.floor(now / 1000);
  const input = `${b64uJson({ alg: 'ES256', kid: keyId, ...header })}.${b64uJson({ iss: teamId, iat, exp: iat + ttlSec, ...claims })}`;
  // WebCrypto の ECDSA の署名は r と s をつなげた形（JWS の ES256 と同じ）
  const sig = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(input));
  return `${input}.${b64u(sig)}`;
}
