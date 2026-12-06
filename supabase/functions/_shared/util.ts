// Edge Functions の共通の部品。
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.119.0';

// アプリ（capacitor://localhost）やブラウザから呼べるように
export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// 新しい形の secret key（sb_secret_…。昔の service_role の JWT のかわり）。
// 本物の Supabase は SUPABASE_SECRET_KEYS（名前つきの JSON。ふつうは default）、手元の CLI は SUPABASE_SECRET_KEY（1つ）で渡す。
// default を先にする。sb_secret_ で始まらないものは使わない（短い値やまちがった値で通さない）
export function secretKeys(): string[] {
  let named: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) named = parsed;
  } catch {
    // 読めなければ使わない
  }
  const keys = [named.default, ...Object.values(named), Deno.env.get('SUPABASE_SECRET_KEY')];
  return [...new Set(keys.filter((k): k is string => typeof k === 'string' && k.startsWith('sb_secret_')))];
}

// 何でもできる鍵のクライアント（決まりを通らない）。新しい形の鍵がなければ、昔の形（service_role）
export function admin(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const key = secretKeys()[0] ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('SUPABASE_URL か secret key がない');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const bearer = (req: Request) => (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');

// 呼んだ人が secret key を持っているか（apikey の欄だけを見る。ドキュメントのすすめのとおり）。
// 入口の確かめ（verify_jwt）は切っているので、ここで確かめる。昔の形の service_role の JWT は受けつけない
export function hasSecretKey(req: Request): boolean {
  const sent = req.headers.get('apikey') ?? '';
  return sent !== '' && secretKeys().some((k) => same(sent, k));
}

// くらべるのにかかる時間で、鍵の中身が少しずつわからないように（最後までくらべる）
function same(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

// 写真を Storage API で消す（SQL で消すとファイルが残る。設計書 §2.3 の 12）。100 枚ずつ
export async function removePhotos(sb: SupabaseClient, photos: { bucket: string; path: string }[]) {
  for (const bucket of new Set(photos.map((p) => p.bucket))) {
    const paths = photos.filter((p) => p.bucket === bucket).map((p) => p.path);
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await sb.storage.from(bucket).remove(paths.slice(i, i + 100));
      if (error) throw new Error(`写真を消せない（${bucket}）：${error.message}`);
    }
  }
}

export async function call<T>(sb: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(`${fn}：${error.message}`);
  return data as T;
}
