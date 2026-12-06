// 手元の Supabase（CI の中の Docker）の URL と鍵を読む。
// CI が `supabase status -o env` を書き出したファイル（SB_ENV）から、動かすたびに読む。
// 決まった形の手元用の鍵でも、リポジトリには書かない（check-www が形で止める）。
import { readFileSync } from 'node:fs';

const file = process.env.SB_ENV;
if (!file) throw new Error('SB_ENV がない（`supabase status -o env` を書き出したファイルの場所を入れる）');

const vars = Object.fromEntries(readFileSync(file, 'utf8').split(/\r?\n/)
  .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean)
  .map(([, k, v]) => [k, v.replace(/^"(.*)"$/, '$1')]));

const pick = (...names) => {
  const k = names.find((n) => vars[n]);
  if (!k) throw new Error(`${names.join(' か ')} がない（あった名前：${Object.keys(vars).join(' ')}）`);
  return vars[k];
};

export const sb = {
  url: pick('API_URL'),
  // 公開してよい方の鍵（ログインしていない人・ログインした人の両方に使う）。
  // 昔の形（JWT）を先に使う：Authorization にもそのまま入れられるので、新しい形（sb_…）よりあつかいが単純
  anon: pick('ANON_KEY', 'PUBLISHABLE_KEY'),
  // 何でもできる鍵（テストの準備と後かたづけだけに使う）
  service: pick('SERVICE_ROLE_KEY', 'SECRET_KEY'),
  // アプリが使う新しい形の公開の鍵（sb_publishable_…）。アプリと同じ supabase-js で試すテスト（client.test）で使う
  publishable: vars.PUBLISHABLE_KEY || null,
  // 新しい形の secret key（sb_secret_…）。毎日の片づけ（purge）を呼ぶ鍵（closing.test で使う）
  secret: vars.SECRET_KEY || null,
  // データベースに直接つなぐ URL（psql で、時計・Vault を確かめる。closing.test で使う）
  db: vars.DB_URL || null,
};

// fetch の短い形。鍵を付けて JSON を返す（本文がなければ null）。
// token（ログインした人の JWT）がなければ、鍵が JWT のときだけ鍵を Authorization にも入れる（supabase-js と同じ）
export async function call(path, { key = sb.anon, token, method = 'GET', body, headers = {} } = {}) {
  const bearer = token ?? (key.startsWith('eyJ') ? key : undefined);
  const r = await fetch(`${sb.url}${path}`, {
    method,
    headers: {
      apikey: key,
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: r.status, json };
}
