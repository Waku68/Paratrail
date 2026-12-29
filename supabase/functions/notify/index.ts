// 記念日の朝の通知（Phase 4。設計書 §6.1）。データベースの時計が1時間ごとに呼ぶ（20261226120000_notify.sql）。
// 呼べるのは purge と同じく、新しい形の secret key だけ（apikey の欄）。
// 端末の時間が朝の端末（notify_due）について、今日が記念日なら、その端末の言語で1通送る。
// 送れたら印をつけ、もうない宛先は消す。送れなかった分は、次の回（10 時台まで）でもう一度。
// 答えとログに出すのは数と、Apple が断った理由の種類だけ（宛先・文・だれの分かは出さない）
import { admin, call, cors, hasSecretKey, reply, secretKeys } from '../_shared/util.ts';
import { messagesFor } from '../_shared/anniv.js';
import { apnsSender } from '../_shared/apns.js';

type Due = { token: string; platform: string; lang: string; today: string; start: string | null; from_one?: boolean; days: { title: string; date: string }[] };
const PAGE = 500;       // 1回に読む端末
const AT_ONCE = 20;     // いっしょに送る数

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!secretKeys().length) {
    console.error('notify：secret key が渡されていない（SUPABASE_SECRET_KEYS・SUPABASE_SECRET_KEY）');
    return reply({ error: 'not_configured' }, 500);
  }
  if (!hasSecretKey(req)) return reply({ error: 'forbidden' }, 403);
  const n = { devices: 0, sent: 0, gone: 0, again: 0 };
  try {
    // 鍵がなければ、送るものがない時間でもここで分かるように、先に作る
    const send = apnsSender({
      keys: { teamId: Deno.env.get('APPLE_TEAM_ID'), keyId: Deno.env.get('APPLE_APNS_KEY_ID'), p8: Deno.env.get('APPLE_APNS_KEY_P8') },
    });
    const sb = admin();
    let after = '';
    while (true) {
      const due = await call<Due[]>(sb, 'notify_due', { after_token: after, most: PAGE });
      n.devices += due.length;
      const mail = due.filter((d) => d.platform === 'ios')
        .map((d) => ({ d, lines: messagesFor({ start: d.start, fromOne: d.from_one, days: d.days, today: d.today, lang: d.lang }) }))
        .filter((x) => x.lines.length);
      for (let i = 0; i < mail.length; i += AT_ONCE) {
        const part = mail.slice(i, i + AT_ONCE);
        const res = await Promise.allSettled(part.map(({ d, lines }) =>
          send({ device: d.token, title: 'Paratrail', body: lines.join('\n'), collapse: `anniv-${d.today}` })));
        const sent: Record<string, string> = {};
        const gone: string[] = [];
        res.forEach((r, k) => {
          if (r.status !== 'fulfilled') return;
          if (r.value === 'sent') sent[part[k].d.token] = part[k].d.today;
          else if (r.value === 'gone') gone.push(part[k].d.token);
          else { n.again++; console.warn('notify again', (r.value as { again: string }).again); }
        });
        n.sent += Object.keys(sent).length;
        n.gone += gone.length;
        if (Object.keys(sent).length || gone.length) await call(sb, 'notify_done', { sent, gone });
        const bad = res.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
        if (bad) throw bad.reason;   // 鍵の設定がちがう：続けても全部断られるので止める（送れた分の印は、もうつけた）
      }
      if (due.length < PAGE) break;
      after = due[due.length - 1].token;
    }
    console.log('notify', JSON.stringify(n));
    return reply(n);
  } catch (e) {
    const { code, reason, message } = (e ?? {}) as { code?: string; reason?: string; message?: string };
    console.error('notify', code ?? message ?? String(e), reason ?? '');
    if (code === 'apns_not_configured') return reply({ error: code }, 503);
    if (code === 'apns_refused') return reply({ ...n, error: code, reason }, 502);
    return reply({ ...n, error: 'server' }, 500);
  }
});
