// 毎日の片づけ（Phase 2 の 7。設計書 §4.5）：解除から30日すぎたふたりを、写真ごと消す。
// 古いまちがいの記録・使えなくなった招待コードも消す。
// 呼べるのは新しい形の secret key だけ（apikey の欄。毎日呼ぶのはデータベースの時計：20261206130000_purge_daily.sql）。
// 何回呼んでも同じ（途中で止まっても、次に続きをする）。
import { admin, call, cors, hasSecretKey, removePhotos, reply, secretKeys } from '../_shared/util.ts';

type Due = { couple_id: string; photos: { bucket: string; path: string }[] };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!secretKeys().length) {
    console.error('purge：secret key が渡されていない（SUPABASE_SECRET_KEYS・SUPABASE_SECRET_KEY）');
    return reply({ error: 'not_configured' }, 500);
  }
  if (!hasSecretKey(req)) return reply({ error: 'forbidden' }, 403);
  try {
    const sb = admin();
    const due = await call<Due[]>(sb, 'purge_due');
    for (const d of due) {
      await removePhotos(sb, d.photos);          // 先に写真（行を先に消すと、写真の場所がわからなくなる）
      await call(sb, 'purge_couple', { couple: d.couple_id });
    }
    await call(sb, 'purge_small');
    return reply({ purged: due.map((d) => d.couple_id), photos: due.reduce((n, d) => n + d.photos.length, 0) });
  } catch (e) {
    console.error('purge', e);
    return reply({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
