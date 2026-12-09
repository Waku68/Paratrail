// 入口。色のテーマを当て、ページを登録して、起動する。
import './log.js';   // いちばん初め：ほかのモジュールが動く前から、console とエラーを覚える（設定の LOG の画面）
import * as theme from './theme.js';
import { setPages, start } from './shell.js';
import { home } from './pages/home.js';
import { mapPage } from './pages/map.js';
import { moodPage } from './pages/mood.js';
import { morePage, sectionPage } from './pages/more.js';
import { valuesPage } from './pages/values.js';
import { annivPage } from './pages/anniv.js';
import { settingsPage } from './pages/settings.js';
import { logPage } from './pages/log.js';
import { welcomePage, holding } from './pages/welcome.js';
import { tellStartDate } from './pages/pair.js';
import { onOpenUrl } from './native.js';
import { data } from './state.js';
import { openDetail } from './entries.js';

// 2本指で縮めたとき、画面より小さくはならないようにする（iPhone で縮めすぎて外が見えてから戻る動きを止める）。
// 拡大と、拡大したところから元の大きさまで戻すのはそのまま。地図・気分・写真などの中のピンチは、それぞれが自分で受けとる。
const atFull = () => (window.visualViewport?.scale ?? 1) <= 1.01;
let pinchGap = 0;
const gapOf = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
document.addEventListener('touchstart', (ev) => { pinchGap = ev.touches.length === 2 ? gapOf(ev.touches) : 0; }, { passive: true });
document.addEventListener('touchmove', (ev) => {
  if (ev.touches.length !== 2 || !pinchGap) return;
  const gap = gapOf(ev.touches);
  if (gap < pinchGap && atFull() && ev.cancelable) ev.preventDefault();
  pinchGap = gap;
}, { passive: false });
document.addEventListener('gesturechange', (ev) => { if (ev.scale < 1 && atFull()) ev.preventDefault(); }, { passive: false }); // Safari

theme.apply();
setPages({
  home, map: mapPage, mood: moodPage, more: morePage,
  // MORE の下のページ（#/more/◯◯）
  sub: { like: () => sectionPage('like'), gift: () => sectionPage('gift'), dislike: () => sectionPage('dislike'), secret: () => sectionPage('secret'),
    values: valuesPage, anniv: annivPage, settings: settingsPage },
  // その下（#/more/◯◯/◯◯）
  deep: { 'settings/log': logPage },
  // どのふたりの場所にもいないときの最初の画面（名前 → 作る／招待コードで入る）
  welcome: { page: welcomePage, holding },
  // 相手が付き合いはじめた日をなおしたときのお知らせ（読みなおすたびに見る）
  pair: { tell: tellStartDate },
});
start();

// ホーム画面のウィジェットから開いたとき（paratrail://values・paratrail://entry/<記録の id>）。
// 開いたばかりで記録をまだ読めていなければ、読めるまで少し待ってから詳細を出す（来なければ、ホームのまま）
onOpenUrl((url) => {
  const m = /^paratrail:\/\/([a-z]+)(?:\/([\w-]+))?/i.exec(url);
  if (!m) return;
  if (m[1] === 'values') { location.hash = '#/more/values'; return; }
  if (m[1] === 'entry' && m[2]) {
    if (location.hash !== '#/' && location.hash !== '') location.hash = '#/';
    let tries = 0;
    const show = () => {
      if (data.entries.some((e) => e.id === m[2])) openDetail(m[2]);
      else if (++tries < 20) setTimeout(show, 300);
    };
    setTimeout(show, 300);
  }
});
