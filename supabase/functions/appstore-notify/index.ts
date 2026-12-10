// App Store Server Notifications V2 を受けとる（設計書 D1。docs/purchase.md）。返金・返金の取り消しで、買ったことを外す・戻す。
// App Store Connect の「App Store サーバー通知」に、この関数の URL（本番とサンドボックスの両方）をユーザーが貼る。
// Apple が送ってくるので入口の確かめ（verify_jwt）は切り、中で Apple の署名を確かめる（_shared/apple-jws.js。鍵は要らない）。
// 知らせの中の取引が、このアプリの写真の製品なら、もう記録してある購入だけを書きかえる（apply_transaction の who が null）。
// どの知らせでも、今より新しい署名の取引だけで書きかえるので、返金（REFUND）は外し、返金の取り消し（REFUND_REVERSED）は戻す。
// Apple は 200 番台を受けとったと見なし、それ以外はあとで送りなおす（本番だけ）。データベースに書けなかったときは 500 にして送りなおしてもらう。
import { admin, reply } from '../_shared/util.ts';
import { BUNDLE_ID, transactionFacts, verifyAppleJws } from '../_shared/apple-jws.js';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  const body = await req.json().catch(() => null);
  let note;
  try {
    note = await verifyAppleJws(body?.signedPayload);
  } catch {
    return reply({ error: 'bad_jws' }, 400);
  }
  const data = note?.data;
  if (!data?.signedTransactionInfo || data.bundleId !== BUNDLE_ID) return reply({ ignored: 'no_transaction' });
  let facts;
  try {
    facts = transactionFacts(await verifyAppleJws(data.signedTransactionInfo));
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === 'bad_jws') return reply({ error: code }, 400);
    return reply({ ignored: code ?? 'unknown' });   // ほかの製品・家族共有など
  }
  const res = await admin().rpc('apply_transaction', { who: null, t: facts });
  if (res.error) {
    console.error('appstore-notify', res.error.message);
    return reply({ error: 'server' }, 500);
  }
  console.log(`appstore-notify ${note.notificationType ?? ''} ${note.subtype ?? ''} → ${res.data}`);
  return reply({ status: res.data });
});
