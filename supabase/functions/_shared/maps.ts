// maps と maps-token の共通の部品。
import { reply } from './util.ts';

// 地図の鍵（Secrets）。Team ID は、退会の取り消し（delete-account）と同じもの
export const mapsKeys = () => ({
  teamId: Deno.env.get('APPLE_TEAM_ID'), keyId: Deno.env.get('APPLE_MAPS_KEY_ID'), p8: Deno.env.get('APPLE_MAPS_KEY_P8'),
});

// うまくいかなかったときの答え。何をさがしたか・鍵・トークンはログに出さない（理由の種類だけ）
const STATUS: Record<string, number> = { maps_not_configured: 503, maps_busy: 503, maps_unreachable: 502, maps_failed: 502 };
export function mapsError(name: string, e: unknown): Response {
  const { code, status, message } = (e ?? {}) as { code?: string; status?: number; message?: string };
  console.error(name, code ?? (message === 'p8' ? 'bad_p8' : String(message ?? e)), status ?? '');
  return code && code in STATUS ? reply({ error: code }, STATUS[code]) : reply({ error: 'server' }, 500);
}
