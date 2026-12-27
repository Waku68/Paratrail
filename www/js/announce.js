// 運営者からのお知らせ（サービスの終了・大きな不具合など。設計書 §4.10）。書くのは Supabase の画面（表は announcements.sql）。
//  ・開いたときと、表に戻ったとき（10 分に1回まで）に読む。まだ見ていないものを、古い順に1つずつ出す。閉じたら、この端末に見た印（paratrail-announced）
//  ・ほかの窓・ツアー・書きかけがあるあいだは待つ（邪魔をしない）。読めなければ何もしない（次の機会に）
//  ・出ているあいだは、設定の「お知らせ」からもう一度読める（announcementList）
import { h, linkText } from './dom.js';
import { lang, T } from './i18n.js';
import { store } from './state.js';
import { prefs } from './native.js';
import { notice } from './ask.js';
import { md, ymd } from './dates.js';

const KEY = 'paratrail-announced', EVERY = 10 * 60e3, KEEP = 50;
let list = [], readAt = 0, timer = 0, showing = false;

const seen = () => { const s = prefs.getJSON(KEY); return Array.isArray(s) ? s : []; };
const textOf = (a, part) => a[`${part}_${lang}`] || a[`${part}_en`] || a[`${part}_ja`] || '';
const dayOf = (iso) => { const d = new Date(iso); return md(ymd(d.getFullYear(), d.getMonth() + 1, d.getDate())); };
const nextOne = () => { const s = seen(); return [...list].reverse().find((a) => !s.includes(a.id)); };

// busy：書きかけがあるか（shell.js の isEditing）
export async function checkAnnouncements(busy) {
  if (store?.mode !== 'supabase' || !store.user()) return;
  if (Date.now() - readAt >= EVERY || Date.now() < readAt) {
    try { list = await store.announcements(); readAt = Date.now(); }
    catch (e) { console.warn('announcements:', e?.message || e); return; }
  }
  tryShow(busy);
}
async function tryShow(busy) {
  clearTimeout(timer);
  const a = !showing && store.user() && nextOne();
  if (!a || document.visibilityState !== 'visible') return;   // 裏にいるときは、表に戻ったときにまた見る
  // ツアーがまだの人には、ツアーが先（ふだんの画面のとき。最初の画面では、先にお知らせ）
  const tour = document.querySelector('.tour') || (document.querySelector('#app .tabbar') && prefs.get('paratrail-tour') !== 'done');
  if (tour || document.getElementById('splash') || busy()) { timer = setTimeout(() => tryShow(busy), 2000); return; }
  showing = true;
  await notice(textOf(a, 'title'), { kicker: T('announce.one'), text: linkText(textOf(a, 'body')) });
  prefs.setJSON(KEY, [...seen(), a.id].slice(-KEEP));
  showing = false;
  tryShow(busy);
}
// サインアウトした：次に入った人のときに読みなおす（見た印は端末に残す。中身はだれにも同じお知らせなので）
export function forgetAnnouncements() { clearTimeout(timer); list = []; readAt = 0; }

// 設定の「お知らせ」の中身（新しい順）。出ているものがなければ null
export const announcementList = () => (list.length ? list.map((a) => h('article', { class: 'announce-item' },
  h('p', { class: 'announce-date' }, dayOf(a.starts_at)), h('h3', {}, textOf(a, 'title')), h('p', { class: 'announce-text' }, linkText(textOf(a, 'body'))))) : null);
