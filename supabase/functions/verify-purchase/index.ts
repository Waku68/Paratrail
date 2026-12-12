// 買ったことを記録する（設計書 D1。docs/purchase.md）。ログインした本人が、StoreKit 2 の取引（JWS）を送る。
//  1. Apple の署名を確かめる（_shared/apple-jws.js。鍵は要らない）
//  2. このアプリの、写真の上限を外す製品の、自分で買った、本番かサンドボックスの取引か
//  3. その人の購入として書く（apply_transaction）。1つの購入を持てるのは1人だけ
// 返すもの：{ status: 'active' | 'revoked' | 'taken' }（taken＝この購入は、もうほかのアカウントが使っている）。
// 何回送っても同じ（買えたのに返事が届かなかったときは、アプリが開いたときにもう一度送る）。取引の中身はログに出さない。
import { admin, bearer, cors, reply } from '../_shared/util.ts';
import { transactionFacts, verifyAppleJws } from '../_shared/apple-jws.js';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  try {
    const sb = admin();
    const { data, error } = await sb.auth.getUser(bearer(req));
    if (error || !data?.user) return reply({ error: 'not_signed_in' }, 401);
    const body = await req.json().catch(() => ({}));
    let facts;
    try {
      facts = transactionFacts(await verifyAppleJws(body?.jws));
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code) return reply({ error: code }, 400);
      throw e;
    }
    const res = await sb.rpc('apply_transaction', { who: data.user.id, t: facts });
    if (res.error) throw new Error(`apply_transaction：${res.error.message}`);
    return reply({ status: res.data });
  } catch (e) {
    console.error('verify-purchase', String((e as Error)?.message ?? e));
    return reply({ error: 'server' }, 500);
  }
});
