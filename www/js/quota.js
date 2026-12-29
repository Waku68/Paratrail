// 写真の上限と、上限を外す買い切り（設計書 D1。docs/purchase.md）。
// 枚数と上限はサーバー（photo_quota。数は SQL の1か所）から読み、まだ送っていない写真（端末にあずけている分）を足して、残りを出す。
// 本当に止めるのはデータベース（写真の置き場の決まり）。ここは、写真をえらぶ前・保存の前に先に知らせるため。
// 買うときは StoreKit の取引（Apple の署名つき）を Edge Function の verify-purchase に送り、サーバーが答えてから取引を終える。
// 値段は StoreKit から読む（文言に書かない）。お試しモード・ブラウザでは買えない（上限はサーバーのある live のときだけ）。
import { store } from './state.js';
import { storeKit, prefs, onAppState, haptic } from './native.js';
import { PRODUCT } from './server.js';
import { T } from './i18n.js';
import { ask, notice } from './ask.js';
import { salesLink } from './links.js';

export const fmt = (n) => new Intl.NumberFormat(document.documentElement.lang || undefined).format(n);
let last = null;   // 前に読めた枚数と上限（同じ人の分だけ）

// { used, limit, free, paid_limit, paid, buyer, pending, left }。数えないモード・読めず前の値もないときは null
export async function readQuota() {
  if (store.mode !== 'supabase' || !store.user()) return null;
  try { last = { uid: store.user().id, ...(await store.rpc('photo_quota')) }; }
  catch (e) { console.warn('photo quota:', e?.message || e); }
  if (!last || last.uid !== store.user().id) return null;
  const pending = store.pendingPhotos?.() || 0;
  return { ...last, pending, left: Math.max(0, last.limit - last.used - pending) };
}

// 写真を n 枚足せるか。足せなければ知らせて（上限を外せるなら、そのボタンも）false
export async function roomFor(n = 1) {
  const q = await readQuota();
  if (!q || q.left >= n) return true;
  await tellFull(q);
  return false;
}

async function tellFull(q) {
  const title = q.left > 0 ? T('quota.onlyLeft', { left: fmt(q.left) }) : T('quota.fullTitle');
  const text = T('quota.fullText', { limit: fmt(q.limit) });
  if (q.paid) return notice(title, { text: `${text} ${T('quota.fullPaidText')}` });
  if (!storeKit) return notice(title, { text: `${text} ${T('quota.appOnly')}` });
  const product = await storeKit.product(PRODUCT);
  const ok = product ? T('quota.unlockWithPrice', { price: product.displayPrice }) : T('quota.unlock');
  if (await ask(title, { text: [`${text} ${T('quota.unlockText', { paid: fmt(q.paid_limit) })}`, salesLink()], ok })) await buy();
}

/* ---------- 買う・復元・送りなおし ---------- */
const TAKEN_KEY = 'paratrail-store-taken';   // 「別のアカウントで使われている」と答えがあった取引（開いたときに送りなおさない）
const takenList = () => prefs.getJSON(TAKEN_KEY) || [];

// サーバーに取引を送る。答えがあれば取引を終える（どの答えでも、もう送りなおさない）。届かなければ終えない（次に開いたときにもう一度）。
// 'active'（上限が外れた）・'taken'（別のアカウントで使われている）・'revoked'（返金された）・'failed'（届かなかった）
async function register(t) {
  let res;
  try { res = await store.fn('verify-purchase', { jws: t.jws }); }
  catch (e) { console.warn('verify purchase:', e?.message || e); return 'failed'; }
  await storeKit.finish(t.transactionId);
  if (res?.status === 'taken') prefs.setJSON(TAKEN_KEY, [...new Set([...takenList(), t.transactionId])].slice(-20));
  return ['active', 'taken', 'revoked'].includes(res?.status) ? res.status : 'failed';
}
async function tellResult(status) {
  if (status === 'active') {
    haptic('done');
    await notice(T('quota.thanks'), { text: T('quota.thanksText', { paid: fmt(last?.paid_limit ?? 5000) }) });
  } else if (status === 'taken') await notice(T('quota.taken'), { text: T('quota.takenText') });
  else if (status === 'revoked') await notice(T('quota.revoked'), { text: T('quota.revokedText') });
  else { haptic('fail'); await notice(T('quota.checkFailed'), { text: T('quota.checkFailedText') }); }
  return status === 'active';
}

// 上限を外す（買う）。外れたら true
export async function buy() {
  if (!storeKit) { await notice(T('quota.appOnly')); return false; }
  let r;
  try { r = await storeKit.purchase(PRODUCT, store.user()?.id); }
  catch (e) {
    console.warn('purchase:', e?.code || '', e?.message || e);
    haptic('fail');
    await notice(T('quota.buyFailed'), { text: T('quota.tryAgainLater') });
    return false;
  }
  if (r?.status === 'pending') { await notice(T('quota.pending'), { text: T('quota.pendingText') }); return false; }
  if (r?.status !== 'purchased') return false;   // やめた
  return tellResult(await register(r));
}

// 購入を復元（Apple の決まりで要る）。外れたら true
export async function restorePurchase() {
  if (!storeKit) { await notice(T('quota.appOnly')); return false; }
  let list;
  try { list = await storeKit.restore(); }
  catch (e) {
    console.warn('restore purchase:', e?.code || '', e?.message || e);
    haptic('fail');
    await notice(T('quota.restoreFailed'), { text: T('quota.tryAgainLater') });
    return false;
  }
  if (list === null) return false;   // やめた
  const mine = list.filter((t) => t.productId === PRODUCT);
  if (!mine.length) { await notice(T('quota.notFound'), { text: T('quota.notFoundText') }); return false; }
  const got = [];
  for (const t of mine) got.push(await register(t));
  return tellResult(['active', 'taken', 'revoked', 'failed'].find((s) => got.includes(s)));
}

// 開いたとき・前に出たとき：自分が買ったと記録されていないのに、端末に購入があれば送る（買えたのに返事が届かなかったとき）。
// サインインは聞かない。別のアカウントで使われていると答えがあった取引は送らない
// （読むのは枚数と端末の購入だけ。もう自分が買ったと記録されていれば、端末の購入は読まない）
let catching = null;
async function catchUp() {
  if (catching) return;
  catching = (async () => {
    const q = await readQuota();
    if (!q || q.buyer === 'me') return;
    const skip = takenList();
    for (const t of await storeKit.entitlements()) {
      if (t.productId === PRODUCT && !t.revoked && !skip.includes(t.transactionId)) await register(t);
    }
  })().catch((e) => console.warn('store catch up:', e?.message || e)).finally(() => { catching = null; });
}

// ログインしたあとに1回（shell.js の start）。アプリの外で決まった取引（保護者の承認など）も受けとる
let ready = false;
export function setupStore() {
  if (ready || !storeKit || store.mode !== 'supabase') return;
  ready = true;
  storeKit.onTransaction(async (t) => { if (t?.productId === PRODUCT && !t.revoked) await tellResult(await register(t)); });
  onAppState((front) => { if (front) catchUp(); });
  catchUp();
}
