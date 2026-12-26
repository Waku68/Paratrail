// 受け取り箱の中身を覚えておくところ：共有シートで届いたもの（端末の中。native.js の inbox）と、アプリの中で貼ったもの（開いているあいだだけ）。
// 画面は pages/inbox.js、読み分けは sort-item.js。ログには数と種類だけを出す（中身・リンク・名前は出さない）。
import { inbox } from './native.js';
import { sortItem } from './sort-item.js';

let received = [], pasted = [], seq = 0;
const inboxItems = () => [...pasted, ...received];   // どちらも新しい順

// 読みなおす。増えた・減ったら true
async function loadInbox() {
  if (!inbox) return false;
  let list;
  try { list = await inbox.list(); } catch (e) { console.warn('inbox:', e?.message || e); return false; }
  const before = received.map((it) => it.id).join();
  received = list.map((it) => received.find((x) => x.id === it.id) || { ...it, sorted: sortItem(it) });
  const changed = received.map((it) => it.id).join() !== before;
  if (changed && received.length) console.log(`inbox: ${received.length} (${received.map((it) => it.sorted.kind).join(', ')})`);
  return changed;
}
function pasteItem(text) {
  const it = { id: `paste-${++seq}`, pasted: true, urls: [], texts: [text], images: [], places: [] };
  it.sorted = sortItem(it);
  pasted = [it, ...pasted];
}
// 1件をなくす。端末から消せなかったら投げる（まだ残っているので、一覧にも残す）
async function dropItem(it) {
  if (!it.pasted) await inbox.remove(it.id);
  pasted = pasted.filter((x) => x !== it);
  received = received.filter((x) => x !== it);
}

export { inboxItems, loadInbox, pasteItem, dropItem };
