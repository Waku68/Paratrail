// 見える範囲のしるし。しるしのないものは、ふたりで共有（相手にも見えて、どの端末からも同じ）。
//  me：自分だけ（相手には見えない）… MOOD の気分、SECRET の写真
//  device：この端末だけ（相手の画面やほかの端末は変わらない）… 言語・色・ボードの見た目と大きさ・カードの並び・通知
import { h } from './dom.js?v=95';
import { tr } from './i18n.js?v=95';

// 狭いところ（MORE の行）は CSS で文字を隠して、アイコンだけにする（読み上げには残る）
const ICON = {
  me: '<svg viewBox="0 0 16 16"><path fill="currentColor" fill-rule="evenodd" d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2h.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zm1.6 0h3.8V5a1.9 1.9 0 0 0-3.8 0z"/></svg>',
  device: '<svg viewBox="0 0 16 16"><path fill="currentColor" fill-rule="evenodd" d="M5 1h6a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 11 15H5a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 5 1zm.1 1.6v10.8h5.8V2.6zM7 11.6h2v1H7z"/></svg>',
};
const LABEL = { me: () => tr('自分だけ', 'ONLY YOU'), device: () => tr('この端末だけ', 'THIS DEVICE') };

function scopeTag(kind) {
  const i = h('span', { 'aria-hidden': 'true' }); i.innerHTML = ICON[kind];
  return h('span', { class: `scope ${kind}` }, i, h('span', { class: 'lbl' }, LABEL[kind]()));
}

export { scopeTag };
