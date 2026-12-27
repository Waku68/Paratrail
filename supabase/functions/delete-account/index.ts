// 退会（Phase 2 の 7。設計書 §4.5・§5.4。Apple の必須）。ログインした本人が呼ぶ。
//  1. Apple のトークンの取り消し（もう一度サインインしたときの authorizationCode と、Secrets の鍵があれば。失敗しても削除は続ける）
//  2. 自分の写真を Storage API で消す（どのふたりの中でも自分のフォルダ。1人だけのふたりはその中の全部）
//  3. ふたりを片づける：相手がいれば「解除中」（相手は30日のあいだ自分の分を保存できる）、1人だけならすぐ消す
//  4. アカウントを消す（プロフィール・自分が書いた記録・ひとこと・気分・メンバーの行もいっしょに消える）
// 何回呼んでも同じ（途中で止まっても、もう一度呼べば続きをする）。
import type { User } from 'npm:@supabase/supabase-js@2.119.0';
import { admin, bearer, call, cors, removePhotos, reply } from '../_shared/util.ts';
import { revokeAppleToken } from '../_shared/apple-revoke.js';
import { BUNDLE_ID } from '../_shared/apple-jws.js';

type Photo = { bucket: string; path: string };

// Apple のトークンの取り消し（§5.4。中身は _shared/apple-revoke.js）。鍵は Edge Functions の Secrets（docs/supabase-setup.md の 9）。
// 鍵・コードがなければ 'skipped'。うまくいかなくても削除は続ける（理由だけログに出す。コード・トークン・鍵は出さない）
async function revokeApple(code: string | undefined, user: User): Promise<'revoked' | 'skipped' | 'failed'> {
  const apple = (user.identities ?? []).find((i) => i.provider === 'apple');
  const appleSub = (apple?.identity_data?.sub as string | undefined) ?? (apple as { provider_id?: string } | undefined)?.provider_id;
  const keys = { teamId: Deno.env.get('APPLE_TEAM_ID'), keyId: Deno.env.get('APPLE_SIWA_KEY_ID'), p8: Deno.env.get('APPLE_SIWA_KEY_P8') };
  const r = await revokeAppleToken({ keys, clientId: BUNDLE_ID, code, appleSub });
  if (r.result !== 'revoked') console.warn('delete-account apple', r.result, r.why ?? '');
  return r.result;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  try {
    const sb = admin();
    const { data, error } = await sb.auth.getUser(bearer(req));
    if (error || !data?.user) return reply({ error: 'not_signed_in' }, 401);
    const who = data.user.id;
    const body = await req.json().catch(() => ({}));

    const apple = await revokeApple(typeof body?.authorizationCode === 'string' ? body.authorizationCode : undefined, data.user);
    const photos = [...await call<Photo[]>(sb, 'photos_of', { who }), ...await call<Photo[]>(sb, 'solo_photos_of', { who })];
    const unique = [...new Map(photos.map((p) => [`${p.bucket}/${p.path}`, p])).values()];
    await removePhotos(sb, unique);
    await call(sb, 'close_for_deletion', { who });
    const gone = await sb.auth.admin.deleteUser(who);
    if (gone.error) throw new Error(`アカウントを消せない：${gone.error.message}`);
    return reply({ deleted: true, apple, photos: unique.length });
  } catch (e) {
    console.error('delete-account', e);
    return reply({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
