// 場所さがし（Apple Maps Server API。設計書 §8.3。docs/phase3.md）。ログインした人だけ。1日の回数に上限がある（use_maps）
//  ・{ q, lang, near? }：名前でさがす。near は { lat, lng }（地図で見ている場所）
//  ・{ ids, lang }：保存した Place ID から引く（50 個まで）
// 返すもの：{ places: [{ id, name, sub, lat, lng, asked? }] }。
// 規約で、座標や住所は保存できない：ここでもためない・ログに出さない。アプリも、開いているあいだだけ覚える
import { admin, bearer, call, cors, reply } from '../_shared/util.ts';
import { mapsError, mapsKeys } from '../_shared/maps.ts';
import { isPlaceId, mapsServer, MAX_IDS } from '../_shared/apple-maps.js';

const maps = mapsServer({ keys: mapsKeys() });   // Apple の短いトークンを、次に呼ばれたときも使う

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  try {
    const sb = admin();
    const { data, error } = await sb.auth.getUser(bearer(req));
    if (error || !data?.user) return reply({ error: 'not_signed_in' }, 401);
    const body = await req.json().catch(() => ({}));
    const lang = typeof body?.lang === 'string' && /^[A-Za-z0-9-]{2,20}$/.test(body?.lang) ? body.lang : 'en';
    const use = (what: string) => call<boolean>(sb, 'use_maps', { who: data.user.id, what });
    if (body?.ids !== undefined) {
      const ids = body?.ids;
      if (!Array.isArray(ids) || !ids.length || ids.length > MAX_IDS || !ids.every(isPlaceId)) return reply({ error: 'bad_request' }, 400);
      if (!(await use('places'))) return reply({ error: 'too_many' }, 429);
      return reply({ places: await maps.places({ ids, lang }) });
    }
    const q = typeof body?.q === 'string' ? body.q.trim() : '';
    if (!q || q.length > 200) return reply({ error: 'bad_request' }, 400);
    const at = body?.near;
    const near = Number.isFinite(at?.lat) && Number.isFinite(at?.lng) && Math.abs(at.lat) <= 90 && Math.abs(at.lng) <= 180
      ? { lat: at.lat, lng: at.lng } : undefined;
    if (!(await use('search'))) return reply({ error: 'too_many' }, 429);
    return reply({ places: await maps.search({ q, lang, near }) });
  } catch (e) {
    return mapsError('maps', e);
  }
});
