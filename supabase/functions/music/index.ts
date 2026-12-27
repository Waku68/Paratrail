// 曲（Apple Music のカタログ。設計書 §8.4。docs/phase3.md の 9）。ログインした人だけ。1日の回数に上限がある（use_maps。地図と同じ表で数える）
//  ・{ q, sf }：曲名・アーティスト名でさがす。sf は国（jp・us など2文字）
//  ・{ ids, sf }：保存した曲の ID から引く（50 曲まで）
// 返すもの：{ songs: [{ id, name, artist, url, preview, art }] }。
// ジャケットと試聴の URL は保存できない：ここでもためない・ログに出さない。アプリも、開いているあいだだけ覚える
import { admin, bearer, call, cors, reply } from '../_shared/util.ts';
import { FALLBACK, isSongId, isStorefront, MAX_SONGS, musicServer } from '../_shared/apple-music.js';

const music = musicServer({
  keys: { teamId: Deno.env.get('APPLE_TEAM_ID'), keyId: Deno.env.get('APPLE_MUSIC_KEY_ID'), p8: Deno.env.get('APPLE_MUSIC_KEY_P8') },
});
// 何をさがしたか・鍵・トークンはログに出さない（理由の種類だけ）
const STATUS: Record<string, number> = { music_not_configured: 503, music_busy: 503, music_unreachable: 502, music_failed: 502 };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  try {
    const sb = admin();
    const { data, error } = await sb.auth.getUser(bearer(req));
    if (error || !data?.user) return reply({ error: 'not_signed_in' }, 401);
    const body = await req.json().catch(() => ({}));
    const sf = isStorefront(body?.sf) ? body.sf : FALLBACK;
    const use = (what: string) => call<boolean>(sb, 'use_maps', { who: data.user.id, what });
    if (body?.ids !== undefined) {
      const ids = body?.ids;
      if (!Array.isArray(ids) || !ids.length || ids.length > MAX_SONGS || !ids.every(isSongId)) return reply({ error: 'bad_request' }, 400);
      if (!(await use('songs'))) return reply({ error: 'too_many' }, 429);
      return reply({ songs: await music.songs({ ids, sf }) });
    }
    const q = typeof body?.q === 'string' ? body.q.trim() : '';
    if (!q || q.length > 200) return reply({ error: 'bad_request' }, 400);
    if (!(await use('song_search'))) return reply({ error: 'too_many' }, 429);
    return reply({ songs: await music.search({ q, sf }) });
  } catch (e) {
    const { code, status, message } = (e ?? {}) as { code?: string; status?: number; message?: string };
    console.error('music', code ?? (message === 'p8' ? 'bad_p8' : String(message ?? e)), status ?? '');
    return code && code in STATUS ? reply({ error: code }, STATUS[code]) : reply({ error: 'server' }, 500);
  }
});
