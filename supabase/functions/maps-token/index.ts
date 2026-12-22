// 画面の地図（MapKit JS）のトークンを渡す（設計書 §8.2。docs/phase3.md）。ログインした人だけ。30分で切れる。
// 返すもの：{ token }。トークンはログに出さない。1日の回数に上限がある（use_maps）
import { admin, bearer, call, cors, reply } from '../_shared/util.ts';
import { mapsKeys, mapsError } from '../_shared/maps.ts';
import { mapkitToken } from '../_shared/apple-maps.js';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  try {
    const sb = admin();
    const { data, error } = await sb.auth.getUser(bearer(req));
    if (error || !data?.user) return reply({ error: 'not_signed_in' }, 401);
    const token = await mapkitToken({ keys: mapsKeys() });
    if (!(await call<boolean>(sb, 'use_maps', { who: data.user.id, what: 'token' }))) return reply({ error: 'too_many' }, 429);
    return reply({ token });
  } catch (e) {
    return mapsError('maps-token', e);
  }
});
