// 下から出るシート（設定の行を押したとき）。うしろの一覧はずれない。
//  ・閉じる：×・外側をタップ・上の持ち手を下へ引く・Esc。ほかの画面へ動いたときも閉じる
//  ・get() は中身 { title, tag, body } を返す。データを読みなおしたら（shell.js の refresh が dlg.refresh を呼ぶ）、新しい中身に入れかえる。中身がなくなっていたら閉じる
import { h } from './dom.js';
import { T } from './i18n.js';
import { showDialog, closeDialog } from './forms.js';

export function openSheet(key, get) {
  const dlg = h('dialog', { class: 'lowsheet', 'data-sheet': key });
  dlg.refresh = () => {
    const p = get();
    if (!p) { closeDialog(dlg, true); return; }
    dlg.setAttribute('aria-label', p.title);
    dlg.replaceChildren(h('div', { class: 'low-card' },
      pull(dlg, h('div', { class: 'low-head' }, h('h2', {}, p.title), p.tag,
        h('button', { type: 'button', class: 'x', 'aria-label': T('ui.close'), onclick: () => closeDialog(dlg) }, '×'))),
      h('div', { class: 'low-body' }, p.body)));
  };
  dlg.refresh();
  // キーボードが出ても画面（WebView）の高さは変わらないので、見えているところの下にそろえる
  const vv = window.visualViewport;
  const lift = () => { dlg.style.marginBottom = vv.scale === 1 ? `${Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))}px` : ''; };
  const leave = () => closeDialog(dlg, true);
  vv?.addEventListener('resize', lift); vv?.addEventListener('scroll', lift);
  window.addEventListener('hashchange', leave);
  dlg.addEventListener('close', () => {
    vv?.removeEventListener('resize', lift); vv?.removeEventListener('scroll', lift);
    window.removeEventListener('hashchange', leave);
  });
  showDialog(dlg);
}
export const closeSheet = () => document.querySelectorAll('dialog.lowsheet[open]').forEach((d) => closeDialog(d, true));

// 上の持ち手（題の行）を下へ引いて閉じる
function pull(dlg, head) {
  let from = null, dy = 0;
  head.addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('button')) return;
    from = ev.clientY; dy = 0; head.setPointerCapture(ev.pointerId);
  });
  head.addEventListener('pointermove', (ev) => {
    if (from === null) return;
    dy = Math.max(0, ev.clientY - from);
    dlg.style.transform = `translateY(${dy}px)`;
  });
  const end = (ev) => {
    if (from === null) return;
    from = null;
    if (ev.type === 'pointerup' && dy > 70) closeDialog(dlg); else dlg.style.transform = '';
  };
  head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
  return head;
}
