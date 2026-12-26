// 記念日の朝の通知（Phase 4。設計書 §6.1、docs/phase4.md）：この端末の宛先を、サーバーにあずける・消す。
// 何をいつ送るかはサーバー（supabase/functions/notify）が決める。ここは、だれの・どの端末に・どの言語と時間帯で送るかだけ。
//  ・オンにしたのは、この端末のこの人（paratrail-notify にユーザーの ID）。同じ端末で別の人がサインインしたら、その人はオフから
//  ・アプリを開く・表に戻る・言語を変えるたびに、宛先・言語・時間帯を新しくする（変わっていなければ送らない）
//  ・オフにした・サインアウトしたときは、サーバーの宛先を消し、iPhone でも受けとるのをやめる（ネットがなくて消せなくても、もう鳴らない）
// store.js から使うので、store は import しない（rpc を受けとる）。宛先はログに出さない
import { push, prefs } from './native.js';
import { lang } from './i18n.js';

const KEY = 'paratrail-notify';
let sent = null;       // さいごにサーバーに渡した中身（同じなら、もう一度は送らない）
let token = null;

export const canNotify = !!push;
export const notifyOn = (uid) => !!uid && prefs.get(KEY) === uid;
export const notifyStatus = () => push.status();

async function save(uid, rpc) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Tokyo';
  token = await push.token();
  const now = JSON.stringify([uid, token, lang, tz]);
  if (now === sent) return;
  await rpc('save_device', { device: token, platform: 'ios', lang, tz });
  sent = now;
}

// オンにする。返すのは 'on' か 'denied'（iPhone の設定でオフになっている）。できなければ投げる
export async function notifyStart(uid, rpc) {
  if ((await push.ask()) !== 'granted') return 'denied';
  await save(uid, rpc);
  prefs.set(KEY, uid);
  return 'on';
}

// アプリを開いた・表に戻った・言語を変えた：オンなら、宛先・言語・時間帯を新しくする
export async function notifyRefresh(uid, rpc) {
  if (!push || !notifyOn(uid)) return;
  try {
    if ((await push.status()) === 'granted') await save(uid, rpc);
  } catch (e) { console.warn('notify:', e?.message || e); }   // 次に開いたときにまた
}

// この端末に届かないようにする（オフ・サインアウト・退会）。オフにしたときだけ、覚えも消す（サインアウトは、同じ人が戻ったらまたオン）
export async function notifyStop(uid, rpc, { forget = false } = {}) {
  if (!push || !notifyOn(uid)) return;
  if (forget) prefs.set(KEY, 'off');
  sent = null;
  try {
    const drop = async () => { token ||= await push.token(); await rpc('drop_device', { device: token }); };
    await Promise.race([drop(), new Promise((_, no) => setTimeout(() => no(new Error('no reply')), 5000))]);   // サインアウトを待たせない
  } catch (e) { console.warn('notify: not dropped:', e?.message || e); }   // 残っても、下で受けとりをやめるので鳴らない（Apple が「もうない宛先」と返したらサーバーも消す）
  try { await push.off(); } catch (e) { console.warn('notify: off:', e?.message || e); }
}

// サインインしていない状態で開いた（ほかの端末でサインアウトさせられたなど）：前の人の記念日が鳴らないように、受けとりをやめる
export async function notifySignedOut() {
  if (!push || !prefs.get(KEY) || prefs.get(KEY) === 'off') return;
  try { await push.off(); } catch (e) { console.warn('notify: off:', e?.message || e); }
}
