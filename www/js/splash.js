// ロード画面（index.html の #splash）を消す。最初の画面（ログイン・最初の画面・ふだんの画面・読めなかったときの字）を描いたあと、
// shell.js の start が呼ぶ。何回呼んでもよい（2回目からは同じ Promise）。消し終わると解決する（ツアーは消えてから出す）。
// 飛行機のところ（まんなか）から円がひらいて、下の画面が見えてくる。はじめはゆっくり、おわりは速く（ユーザーが決めた。2026-12-10）。
// 動きを減らす設定・マスクを使えないときは、すぐ消す。
// 見た目は iOS の起動の画面（LaunchScreen.storyboard）と同じ紺の地・同じ飛行機（scripts/icon/make.py splash）。
import { reduceMotion } from './dom.js';

const OPEN_MS = 650;
let gone = null;

export function hideSplash() {
  if (gone) return gone;
  const el = document.getElementById('splash');
  const masks = window.CSS?.supports?.('mask-image', 'none') || window.CSS?.supports?.('-webkit-mask-image', 'none');
  if (!el || reduceMotion() || !masks) { el?.remove(); gone = Promise.resolve(); return gone; }
  gone = new Promise((done) => {
    // 円のまんなかは飛行機のまんなか（CSS で画面のまんなかに置いている）。半径は、いちばん遠い角まで
    const cx = el.clientWidth / 2, cy = el.clientHeight / 2, R = Math.hypot(cx, cy) + 2;
    let t0 = 0;
    const end = () => { el.remove(); done(); };
    const frame = (now) => {
      if (!el.isConnected) return;
      t0 ||= now;
      const p = Math.min(1, (now - t0) / OPEN_MS);
      const r = R * p ** 3;   // はじめはゆっくり、おわりは速く
      const m = `radial-gradient(circle at ${cx}px ${cy}px, transparent ${r.toFixed(1)}px, #000 ${(r + 0.75).toFixed(1)}px)`;
      el.style.webkitMaskImage = m; el.style.maskImage = m;
      if (p < 1) requestAnimationFrame(frame); else end();
    };
    requestAnimationFrame(frame);
    setTimeout(() => { if (el.isConnected) end(); }, OPEN_MS + 1500);   // 描かれないまま（裏に回っているなど）でも、残さない
  });
  return gone;
}
