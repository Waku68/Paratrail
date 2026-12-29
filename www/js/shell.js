// アプリの骨組み：読みこみ、画面の切りかえ（タブ）、相手の更新の取りこみ、オフラインの送信待ち、ログイン、起動。
import { createStore } from './store.js';
import { notice } from './ask.js';
import { h, reduceMotion } from './dom.js';
import { T } from './i18n.js';
import { why } from './errors.js';
import { store, data, setStore, setData } from './state.js';
import { selfEdited, commitSeen, dropSeenObserver } from './seen.js';
import { MORE_AT, isTab, tabAt, tabList, CHOICES } from './tabs.js';
import { onAppState, appleSignIn, haptic } from './native.js';
import { legalLinks } from './links.js';
import { setupStore } from './quota.js';
import { notifyRefresh, notifySignedOut } from './push.js';
import { loadInbox } from './inbox.js';
import { widgetSoon, widgetClear } from './widget.js';
import { checkAnnouncements, forgetAnnouncements } from './announce.js';
import { hideSplash } from './splash.js';

const app = document.getElementById('app');

// できたら true。失敗したら知らせて（振動も）、false
// after：できたあとの取りなおし方
async function act(fn, after = refresh) {
  try { await fn(); await after(); return true; } catch (e) {
    console.warn('act:', e?.message || e);
    haptic('fail');
    notice(T('shell.somethingWentWrong'), { text: why(e) });
    return false;
  }
}

/* ---------- 読みこみと画面の切りかえ ---------- */
// 先に今のふたりを確かめてから、その中の記録を読む（解除した・別のふたりに入ったら、前のふたりの控えを先に消すため）
async function fetchAll() {
  const couple = await store.couple();
  // invite・closed：今の招待コードと、30日のあいだの解除したふたり（ログインありのときだけ。pages/pair.js）
  const [entries, moods, comments, profiles, extra] = await Promise.all(
    [store.entries(), store.moods(), store.comments(), store.profiles(), store.pairExtra?.()]);
  return { entries, moods, comments, profiles, couple, invite: extra?.invite ?? null, closed: extra?.closed ?? [] };
}
async function refresh() {
  setData(await fetchAll()); draw();
  document.querySelectorAll('dialog[open]').forEach((d) => d.refresh?.());
  pages.pair?.tell();   // 相手が付き合いはじめた日をなおしていたら知らせる
}
// 端末にあずけたばかりの記録を、サーバーを待たずにすぐ画面に出す
function showLocal() {
  setData({ ...data, entries: store.localEntries(data.entries) }); draw();
}
/* 相手の更新を取りこむ：アプリに戻ったとき・相手が書いたとき・開いている間はときどき取りなおし、
   変わっていたときだけ描き直す（すぐ届く Realtime の保険として、開いている間は5分ごとにも）。書いている途中なら描き直さず、あとでもう一度ためす */
let liveBusy = false, liveAgain = false, liveTimer = 0;
const liveSig = (d) => JSON.stringify([d.entries, d.moods, d.comments, d.profiles, d.couple, d.invite, d.closed]);
function isEditing() {
  if (document.querySelector('dialog[open]')) return true;
  const a = document.activeElement;
  if (a && app.contains(a) && a.matches('input, textarea, select, [contenteditable]')) return true;
  if ([...app.querySelectorAll('form')].some((f) => f.isDirty?.())) return true;
  // 見えない欄・書きかえられない欄は数えない
  return [...app.querySelectorAll('form input[type=text], form textarea')].some((el) => !el.hidden && !el.readOnly && el.value.trim());
}
async function liveRefresh() {
  if (!store?.user() || document.visibilityState !== 'visible') return;
  if (liveBusy) { liveAgain = true; return; }
  liveBusy = true;
  try {
    const next = await fetchAll();
    if (liveSig(next) !== liveSig(data)) {
      if (isEditing()) { liveAgain = true; setTimeout(liveRefresh, 5000); }
      else { const y = window.scrollY; setData(next); draw(); window.scrollTo(0, y); pages.pair?.tell(); }
    }
  } catch { /* つながらないときは次の機会に */ } finally {
    liveBusy = false;
    if (liveAgain) { liveAgain = false; setTimeout(liveRefresh, 800); }
  }
}

function liveSoon() { clearTimeout(liveTimer); liveTimer = setTimeout(liveRefresh, 400); }
let liveReady = false;
function setupLive() {
  if (liveReady || store.mode !== 'supabase') return;
  liveReady = true;
  onAppState((front) => { if (front) liveSoon(); else commitSeen(); });
  window.addEventListener('focus', liveSoon);
  window.addEventListener('pageshow', liveSoon);
  window.addEventListener('online', liveSoon);
  setInterval(() => { if (document.visibilityState === 'visible') liveRefresh(); }, 300000);
  store.watch?.(liveSoon);
  const save = store.saveEntry.bind(store);
  store.saveEntry = async (e) => { const r = await save(e); if (e.id) selfEdited.add(e.id); return r; };
}

/* ---------- タブと画面の切りかえ（どれをタブにするかは tabs.js） ---------- */
const tabIcon = (paths) => { const i = h('span', { class: 'ticon', 'aria-hidden': 'true' }); i.innerHTML = `<svg viewBox="0 0 24 24">${paths}</svg>`; return i; };
// 前の画面の場所から、新しい場所へ転送する
const LEGACY = {
  '#/s/place': '#/map', '#/s/wish': '#/map', '#/timeline': '#/',
  '#/s/like': '#/more/like', '#/s/gift': '#/more/gift', '#/s/dislike': '#/more/dislike',
  '#/values': '#/more/values', '#/anniv': '#/more/anniv', '#/settings': '#/more/settings',
};
// 各ページを描く関数は app.js が登録する（ページ側がこのファイルを使うので、こちらからは import しない）
let pages = {};
const setPages = (p) => { pages = p; };
const onBoard = () => location.hash.startsWith('#/board/') && tabList().some((t) => t.href === location.hash);   // タブにした LIKES・VALUES のボード
// tab：左から何番目のタブの中か。depth：タブの画面が 0、その下のページが 1・2（左右どちらから入ってくるか、戻るリンクを出すか）
function route() {
  const [, a = '', b, c] = location.hash.split('/');
  // PLACES・MOOD は、タブになければ MORE の下のページ
  if (a === 'map' || a === 'mood') return { tab: tabAt(a), depth: isTab(a) ? 0 : 1, page: pages[a] };
  if (onBoard()) return { tab: tabAt(b), depth: 0, page: () => pages.board(b) };
  if (a === 'more' && c && pages.deep?.[`${b}/${c}`]) return { tab: MORE_AT, depth: 2, page: pages.deep[`${b}/${c}`] };   // #/more/◯◯/◯◯
  if (a === 'more') return pages.sub[b] ? { tab: tabAt(b), depth: 1, page: pages.sub[b] } : { tab: MORE_AT, depth: 0, page: pages.more };
  return { tab: 0, depth: 0, page: pages.home };
}
let shown = null;
// さっき開いていた画面の名前（古い順に5つまで。「訳がおかしい」の知らせにつける。report.js）。設定そのものは入れない
let trail = [];
const recentScreens = () => trail.join(' > ');
function leaveTrail() {
  const name = location.hash.split('/').slice(1, 4).filter((x) => /^[a-z]{1,20}$/.test(x)).join('/') || 'home';
  if (name !== 'more/settings' && name !== trail.at(-1)) trail = [...trail, name].slice(-5);
}
function draw() {
  widgetSoon();   // ウィジェットに渡すものも新しくする（widget.js。変わっていなければ何もしない）
  if (LEGACY[location.hash]) history.replaceState(null, '', LEGACY[location.hash]);
  // タブから外した LIKES・VALUES のボードの場所を開いた：MORE の下のページへ
  if (location.hash.startsWith('#/board/') && !onBoard()) history.replaceState(null, '', location.hash.replace('board', 'more'));
  // どのふたりの場所にもいない（読めていないだけの undefined はのぞく）・作ったばかりでコードを送っている途中：最初の画面（pages/welcome.js）。
  // LOG の場所なら LOG（戻ると最初の画面）
  if (store.mode === 'supabase' && (data.couple === null || pages.welcome?.holding())) {
    shown = null;
    app.replaceChildren(location.hash === LOG_HASH && pages.deep?.['settings/log']
      ? pages.deep['settings/log']({ href: '#/', label: T('welcome.back') })
      : pages.welcome.page());
    return;
  }
  const r = route();
  leaveTrail();
  let dir = 0;
  if (shown && (shown.tab !== r.tab || shown.depth !== r.depth)) dir = r.tab !== shown.tab ? Math.sign(r.tab - shown.tab) : Math.sign(r.depth - shown.depth);
  shown = r;
  commitSeen();
  dropSeenObserver();
  const view = h('main', { class: 'view' }, r.page());
  app.replaceChildren(...[view, pages.inboxBar?.(), tabBar(r.tab)].filter(Boolean));
  if (dir && !reduceMotion()) view.classList.add(dir > 0 ? 'in-r' : 'in-l');
  pages.tour?.maybe();   // 初めてふだんの画面を描いたら、ツアー（tour.js。見たことがあれば何もしない）
}
window.addEventListener('hashchange', () => {
  if (store?.user()) draw(); else if (store) loggedOut(); else return;
  window.scrollTo(0, 0);
});

const tabBar = (active) => h('nav', { class: 'tabbar', 'aria-label': T('shell.tabs') }, tabList().map((t, i) =>
  h('a', { href: t.href, class: [i === active && 'on', t.isNew() && 'has-new'].filter(Boolean).join(' '), 'aria-current': i === active ? 'page' : null,
    onclick: (ev) => { if (i === active && shown?.depth === 0) { ev.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); } } },
  tabIcon(t.icon), h('span', { class: 'en' }, T(t.name)))));
// 設定でタブを変えたとき：下のタブだけを描きなおす（設定の画面はそのまま。書きかけの名前などを消さない）
function drawTabs() { app.querySelector('.tabbar')?.replaceWith(tabBar(shown.tab)); }
// #/more/◯◯・PLACES・MOOD の画面から戻る先。そのものがタブなら、LIKES・VALUES はボードの画面へ、PLACES・MOOD はなし（いちばん上の画面なので）
function backFrom(id) {
  if (!isTab(id)) return true;
  if (id === 'map' || id === 'mood') return null;
  const t = CHOICES.find((c) => c.id === id);
  return { href: t.href, label: T('shell.backToTab', { tab: T(t.name).toUpperCase() }) };
}

// back：true なら MORE へ、{ href, label } ならそこへ戻るリンク
const pageNav = (back) => h('div', { class: 'nav' },
  back ? h('a', { class: 'link', href: back.href || '#/more' }, back.label || T('shell.backToMore')) : h('span'),
  h('span', { class: 'word' }, 'Paratrail'), h('span', { class: 'nav-spacer' }));
// 大きな英語の見出し（日本語の副題は出さない）
const pageHead = (en, ...extra) => h('div', { class: 'head' }, h('h1', {}, en), extra);

// 画面に入ってきたものから、ふわっと出す
function fadeIn(root) {
  const els = root.querySelectorAll('.fade');
  if (!('IntersectionObserver' in window) || reduceMotion()) { els.forEach((e) => e.classList.add('in')); return; }
  const io = new IntersectionObserver((list) => list.forEach((x) => {
    if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); }
  }), { rootMargin: '0px 0px -6% 0px' });
  els.forEach((e) => io.observe(e));
}

/* ---------- ログイン ---------- */
// Apple でサインインだけ（設計書 §5.1）。ボタンは Apple の決まり（HIG）の形：黒・白い字・システムの字・高さ 44。
// Apple のロゴは Apple が配る画像しか使えないので、まだ入れていない（phase2.md の（11））
function loginPage() {
  const err = h('p', { class: 'err', role: 'status' });
  const btn = h('button', { class: 'apple-btn', type: 'button', disabled: !appleSignIn, onclick: async () => {
    err.textContent = ''; btn.disabled = true;
    try {
      if (await store.signIn()) { await start(); return; }
      console.log('login: canceled');
    } catch (e) {
      console.warn('login:', e?.code || '', e?.message || e);   // 理由だけ（トークン・名前は出さない）
      err.textContent = T('shell.couldntSignIn');
    }
    btn.disabled = false;
  } }, T('shell.signInWithApple'));
  return h('div', {}, h('div', { class: 'nav' }, h('span'), h('span', { class: 'word' }, 'Paratrail'), h('span')),
    h('div', { class: 'head' }, h('h1', {}, T('shell.loginTitle')), h('p', { class: 'jp' }, T('shell.justForTheTwoOf'))),
    h('div', { class: 'login-box' }, btn,
      !appleSignIn && h('p', { class: 'muted' }, T('shell.appleSignInOnlyInApp')), err),
    // サインインの前に読めるように、プライバシーポリシーと利用規約（links.js）。
    // ログインできないときも、この端末のログを見て問い合わせに添えられるように
    h('div', { class: 'login-foot' }, legalLinks(), h('a', { class: 'link', href: LOG_HASH }, T('shell.loginOpenLog'))));
}
// ログインしていないとき：ふだんはログインの画面。LOG の場所（#/more/settings/log）なら、ログの画面（戻るとログインの画面）
const LOG_HASH = '#/more/settings/log';
function loggedOut() {
  shown = null; trail = [];
  widgetClear();
  forgetAnnouncements();
  app.replaceChildren(location.hash === LOG_HASH && pages.deep?.['settings/log']
    ? pages.deep['settings/log']({ href: '#/', label: T('shell.backToLogin') })
    : loginPage());
}

/* ---------- ネットがないときも書けるように ---------- */
// 書いたものはいったん端末にあずけ、つながったら送る（store.js）。ここでは今の状態を小さく出す。
const syncPill = h('div', { class: 'sync', role: 'status', 'aria-live': 'polite', hidden: true });
function showSync() {
  const n = store.pending?.() || 0;
  const off = !navigator.onLine;
  syncPill.hidden = !(off || n);
  syncPill.textContent = off
    ? (n ? T('shell.offlineToSendLater', { n }) : T('shell.offlineNewEntriesWillBe'))
    : T('shell.sending', { n });
}
let syncReady = false;
function setupSync() {
  if (syncReady || store.mode !== 'supabase' || !store.flush) return;
  syncReady = true;
  document.body.append(syncPill);
  store.onChange = showSync;
  store.onSync = ({ sent, failed }) => {
    if (failed.length) notice(T('shell.someEntriesCouldntBeSent'), { text: why(failed[0].error, T('shell.changesNotSaved')) });
    // あずけていた分が送れたら、相手の更新もいっしょに取りなおす（書いている途中なら邪魔しない）
    if (sent && !document.querySelector('dialog[open]')) refresh().catch(() => {});
  };
  const kick = () => { showSync(); store.flush(); };
  window.addEventListener('online', kick);
  window.addEventListener('offline', showSync);
  onAppState((front) => { if (front) kick(); });
  setInterval(() => { if (navigator.onLine && store.pending()) store.flush(); }, 30000);
  kick();
}
// 記念日の通知（push.js）：開いたとき・表に戻ったときに、この端末の宛先・言語・時間帯を新しくする
let notifyReady = false;
function setupNotify() {
  if (store.mode !== 'supabase') return;
  const fresh = () => { if (store.user()) notifyRefresh(store.user().id, store.rpc); };
  fresh();
  if (notifyReady) return;
  notifyReady = true;
  onAppState((front) => { if (front) fresh(); });
}
// 共有シートで届いたもの（inbox.js）：開いたとき・表に戻ったときに見る
let inboxReady = false;
function setupInbox() {
  const look = async () => {
    if (!store.user() || !(await loadInbox()) || !shown) return;
    if (location.hash === '#/more/inbox') { if (!isEditing()) draw(); return; }   // 貼っている途中・フォームをひらいているときは、次に描くときに出る
    app.querySelector('.inbox-bar')?.remove();
    const bar = pages.inboxBar?.();
    if (bar) app.querySelector('.tabbar')?.before(bar);
  };
  look();
  if (inboxReady) return;
  inboxReady = true;
  onAppState((front) => { if (front) look(); });
}
// ウィジェット（widget.js）：日付が変わっても開いたままのことがあるので、表に戻ったときにも見る
let widgetReady = false;
function setupWidget() {
  if (widgetReady) return;
  widgetReady = true;
  onAppState((front) => { if (front) widgetSoon(true); });
}
// 運営者からのお知らせ（announce.js）：開いたとき・表に戻ったときに見る
let announceReady = false;
function setupAnnounce() {
  if (store.mode !== 'supabase') return;
  const look = () => checkAnnouncements(isEditing);
  look();
  if (announceReady) return;
  announceReady = true;
  onAppState((front) => { if (front) look(); });
}
async function start() {
  try {
    if (!store) setStore(await createStore());
    if (!store.user()) { loggedOut(); notifySignedOut(); return; }
    await refresh();
    setupSync();
    setupLive();
    setupStore();   // 写真の上限を外す買い切り：買えたのに届かなかった取引を送る・アプリの外で決まった取引を受けとる（quota.js）
    setupNotify();
    setupInbox();
    setupWidget();
    setupAnnounce();
  } catch (e) {
    console.warn('start:', e?.message || e);
    // ここでは設定の LOG に行けないので、確かめ用の画面（ログも見られる）へのリンクを置く
    app.replaceChildren(h('p', { class: 'empty' }, T('shell.loadFailed')),
      h('p', {}, h('a', { class: 'link', href: 'check.html' }, T('log.checkPage'))));
  } finally {
    hideSplash();   // 最初の画面（どれでも）を描いたら、ロード画面を消す（index.html の #splash。2回目からは何もしない）
  }
}

export { act, showLocal, liveRefresh, refresh, draw, drawTabs, recentScreens, tabIcon, setPages, backFrom, pageNav, pageHead, fadeIn, start };
