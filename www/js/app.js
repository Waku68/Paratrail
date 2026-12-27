// 入口。色のテーマを当て、ページを登録して、起動する。
import './log.js';   // いちばん初め：ほかのモジュールが動く前から、console とエラーを覚える（設定の LOG の画面）
import * as theme from './theme.js';
import { setPages, start } from './shell.js';
import { home } from './pages/home.js';
import { mapPage } from './pages/map.js';
import { moodPage } from './pages/mood.js';
import { morePage, boardPage, sectionPage } from './pages/more.js';
import { valuesPage } from './pages/values.js';
import { annivPage } from './pages/anniv.js';
import { settingsPage } from './pages/settings.js';
import { logPage } from './pages/log.js';
import { inboxPage, inboxBar } from './pages/inbox.js';
import { licensesPage } from './pages/licenses.js';
import { welcomePage, holding } from './pages/welcome.js';
import { tellStartDate } from './pages/pair.js';
import { maybeStartTour } from './tour.js';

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
  board: boardPage,   // タブにした LIKES・VALUES（#/board/◯◯）
  // MORE の下のページ（#/more/◯◯）
  sub: { like: () => sectionPage('like'), gift: () => sectionPage('gift'), dislike: () => sectionPage('dislike'), secret: () => sectionPage('secret'),
    values: valuesPage, anniv: annivPage, settings: settingsPage, inbox: inboxPage },
  // タブの上の帯「受け取ったもの ◯件」（なければ null）
  inboxBar,
  // その下（#/more/◯◯/◯◯）
  deep: { 'settings/log': logPage, 'settings/licenses': licensesPage },
  // どのふたりの場所にもいないときの最初の画面（名前 → 作る／招待コードで入る）
  welcome: { page: welcomePage, holding },
  // 相手が付き合いはじめた日をなおしたときのお知らせ（読みなおすたびに見る）
  pair: { tell: tellStartDate },
  // 初めての人へのツアー（ふだんの画面を描くたびに見る。見たことがあれば何もしない）
  tour: { maybe: maybeStartTour },
});
start();
