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

// 何でもできる鍵のクライアント（決まりを通らない）
export function admin(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY');
  if (!url || !key) throw new Error('SUPABASE_URL か SUPABASE_SERVICE_ROLE_KEY がない');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const bearer = (req: Request) => (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');

// JWT の中の role（署名は Edge Functions の入口が確かめている：verify_jwt）
export function roleOf(token: string): string | null {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4))).role ?? null;
  } catch {
    return null;
  }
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
