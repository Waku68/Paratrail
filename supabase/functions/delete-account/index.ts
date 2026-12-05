// 退会（Phase 2 の 7。設計書 §4.5・§5.4。Apple の必須）。ログインした本人が呼ぶ。
//  1. Apple のトークンの取り消し（もう一度サインインしたときの authorizationCode があれば。失敗しても削除は続ける）
//  2. 自分の写真を Storage API で消す（どのふたりの中でも自分のフォルダ。1人だけのふたりはその中の全部）
//  3. ふたりを片づける：相手がいれば「解除中」（相手は30日のあいだ自分の分を保存できる）、1人だけならすぐ消す
//  4. アカウントを消す（プロフィール・自分が書いた記録・ひとこと・気分・メンバーの行もいっしょに消える）
// 何回呼んでも同じ（途中で止まっても、もう一度呼べば続きをする）。
import { admin, bearer, call, cors, removePhotos, reply } from '../_shared/util.ts';

type Photo = { bucket: string; path: string };

// Apple のトークンの取り消し（§5.4）。鍵（Team ID・Key ID・.p8・Bundle ID）が Secrets に入るのは 15。
// それまでは呼ぶところだけで、取り消しはしない（'skipped' を返す）。本物は鍵が入ってから作って、TestFlight で確かめる
// deno-lint-ignore require-await
async function revokeApple(_code: string | undefined): Promise<'revoked' | 'skipped' | 'failed'> {
  return 'skipped';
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

    const apple = await revokeApple(typeof body?.authorizationCode === 'string' ? body.authorizationCode : undefined);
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
