// 退会のときの、Apple でサインインのトークンの取り消し（設計書 §5.4。Apple の技術ノート TN3194。docs/supabase-setup.md の 9）。
// 退会の前にもう一度 Apple でサインインしてもらい、そのとき受けとった authorizationCode を、
//  1. Apple の /auth/token でトークン（refresh_token）に引きかえる
//  2. 引きかえた id_token の sub が、退会する人の Apple の sub と同じかを見る（ちがう人のトークンは取り消さない）
//  3. /auth/revoke で取り消す
// トークンはどこにも保存しない。コード・トークン・鍵はログにも答えにも出さない（Apple の error の種類だけ）。
// 呼ぶための client_secret は、Apple の鍵（.p8。ES256）で署名した JWT を、そのたびに作る（5分だけ有効）。
// 鍵（Team ID・Key ID・.p8）は Edge Functions の Secrets（APPLE_TEAM_ID・APPLE_SIWA_KEY_ID・APPLE_SIWA_KEY_P8）。入っていなければ 'skipped'。
// Deno（Edge Functions）でも Node（テスト）でも動くように、WebCrypto と fetch だけを使う。fetch はテストのために引数で替えられる。

export const APPLE = 'https://appleid.apple.com';
const TIMEOUT = 10_000;
const subtle = globalThis.crypto.subtle;

const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uJson = (o) => b64u(new TextEncoder().encode(JSON.stringify(o)));
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));

// .p8 の中身（PEM）を読む。Secrets の画面で改行が \n の文字になっても、頭と終わりの行がなくても読めるように
export function p8Bytes(p8) {
  const body = String(p8 ?? '')
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+=*$/.test(body)) throw new Error('p8');
  return Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
}

// Apple の API を呼ぶための client_secret（ES256 の JWT）
export async function clientSecret({ teamId, keyId, p8, clientId, now = Date.now() }) {
  const key = await subtle.importKey('pkcs8', p8Bytes(p8), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const iat = Math.floor(now / 1000);
  const input = `${b64uJson({ alg: 'ES256', kid: keyId })}.${b64uJson({ iss: teamId, iat, exp: iat + 300, aud: APPLE, sub: clientId })}`;
  // WebCrypto の ECDSA の署名は r と s をつなげた形（JWS の ES256 と同じ）
  const sig = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(input));
  return `${input}.${b64u(sig)}`;
}

// id_token の中身（署名は見ない。Apple から https で直接受けとったものだけに使う）
function claims(jwt) {
  try { return JSON.parse(new TextDecoder().decode(fromB64u(String(jwt).split('.')[1]))); } catch { return null; }
}

async function post(fetcher, path, form) {
  const res = await fetcher(`${APPLE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString(),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* 読めなければ null */ }
  return { ok: res.ok, status: res.status, json };
}

// 答え：{ result: 'revoked' | 'skipped' | 'failed', why? }。why はログ用の短い理由（中身の値は入れない）
//  keys：{ teamId, keyId, p8 }（どれかがなければ 'skipped'）。clientId：アプリのバンドル ID。
//  code：もう一度のサインインの authorizationCode（なければ 'skipped'）。appleSub：退会する人の Apple の sub（なければ 'skipped'）
export async function revokeAppleToken({ keys, clientId, code, appleSub, fetcher = fetch, now }) {
  if (!keys?.teamId || !keys?.keyId || !keys?.p8) return { result: 'skipped', why: 'no_keys' };
  if (typeof code !== 'string' || !code) return { result: 'skipped', why: 'no_code' };
  if (typeof appleSub !== 'string' || !appleSub) return { result: 'skipped', why: 'no_apple_identity' };
  try {
    const secret = await clientSecret({ ...keys, clientId, now });
    const got = await post(fetcher, '/auth/token', { client_id: clientId, client_secret: secret, code, grant_type: 'authorization_code' });
    if (!got.ok) return { result: 'failed', why: `token ${got.status} ${String(got.json?.error ?? '')}`.trim() };
    const who = claims(got.json?.id_token);
    if (!who || who.sub !== appleSub || who.aud !== clientId) return { result: 'failed', why: 'not_this_user' };
    const token = got.json?.refresh_token ?? got.json?.access_token;
    if (!token) return { result: 'failed', why: 'no_token' };
    const hint = got.json?.refresh_token ? 'refresh_token' : 'access_token';
    const gone = await post(fetcher, '/auth/revoke', { client_id: clientId, client_secret: secret, token, token_type_hint: hint });
    if (!gone.ok) return { result: 'failed', why: `revoke ${gone.status} ${String(gone.json?.error ?? '')}`.trim() };
    return { result: 'revoked' };
  } catch (e) {
    // 鍵が読めない・つながらない・時間切れ。中身の値は出さない
    return { result: 'failed', why: e?.message === 'p8' ? 'bad_p8' : String(e?.name ?? 'error') };
  }
}
