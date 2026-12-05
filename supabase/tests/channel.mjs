// Realtime のチャンネルを WebSocket で聞く（テスト用）。本物の Realtime（vsn 1.0.0 の JSON）にそのままつなぐ。
import { sb } from './env.mjs';

export const ears = [];   // 開いたもの（after で closeAll）
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// チャンネルを聞く（p が null ならログインしていない人）。join は 'ok' か、入れなかった理由
export function listen(p, topic) {
  const ws = new WebSocket(`${sb.url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(sb.anon)}&vsn=1.0.0`);
  const ear = { events: [], system: [], ws };
  let ref = 0;
  const send = (m) => ws.send(JSON.stringify({ ...m, ref: String(++ref) }));
  ear.join = new Promise((resolve) => {
    const giveUp = setTimeout(() => resolve('timeout'), 10000);
    ws.addEventListener('open', () => {
      send({
        topic: `realtime:${topic}`, event: 'phx_join', join_ref: '1',
        payload: { config: { broadcast: { ack: false, self: false }, presence: { key: '', enabled: false }, private: true }, access_token: p?.token ?? sb.anon },
      });
      ear.beat = setInterval(() => send({ topic: 'phoenix', event: 'heartbeat', payload: {} }), 20000);
    });
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (m.event === 'phx_reply' && m.ref === '1') {
        clearTimeout(giveUp);
        resolve(m.payload?.status === 'ok' ? 'ok' : JSON.stringify(m.payload?.response ?? m.payload));
      } else if (m.event === 'broadcast') {
        ear.events.push(m.payload?.payload);
      } else if (m.event === 'system' || m.event === 'phx_error' || m.event === 'phx_close') {
        ear.system.push(m);
      }
    });
    ws.addEventListener('error', () => { clearTimeout(giveUp); resolve('socket error'); });
  });
  ear.close = () => { clearInterval(ear.beat); try { ws.close(); } catch { /* もう閉じている */ } };
  ears.push(ear);
  return ear;
}

// 届くまで待つ（cond が true になるまで。最大 timeout）
export async function until(cond, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (cond()) return true;
    await wait(100);
  }
  return false;
}

export const closeAll = () => { for (const e of ears.splice(0)) e.close(); };
// その表・操作・id の知らせが届いているか
export const has = (ear, table, op, id) => ear.events.some((e) => e?.table === table && e?.op === op && (id === undefined || e?.id === id));
