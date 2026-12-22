// 下のタブ。いちばん左（DAYS）と右はし（MORE）はいつも同じで、あいだの2つを設定の「下のタブ」でえらぶ（ユーザーが決めた、2026-12-22）。
//  ・えらべるのは PLACES・MOOD・LIKES・VALUES。はじめは PLACES と MOOD。この端末だけの設定（相手の画面は変わらない）。
//  ・タブにないものは MORE の一覧に入る。タブにしたものは MORE の一覧から出る（同じものが2か所に出ない）。
//  ・PLACES・MOOD の場所（#/map・#/mood）は、タブでもそうでなくても同じ。LIKES・VALUES はタブのときだけ #/board/◯◯（ボードの画面。pages/more.js）。
import { prefs } from './native.js';
import { sectionNew, moodsNew } from './seen.js';

const KEY = 'paratrail-tabs';
const HOME = { id: 'home', href: '#/', name: 'name.home', isNew: () => sectionNew(['place', 'gift', 'anniversary', 'hero']),
  icon: '<path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' };
const CHOICES = [
  { id: 'map', href: '#/map', name: 'name.places', isNew: () => sectionNew(['place', 'wish']),
    icon: '<path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="9.8" r="2.4" fill="currentColor"/>' },
  { id: 'mood', href: '#/mood', name: 'name.mood', isNew: moodsNew,
    icon: '<path d="M2.5 15c2.5 0 2.5-7 5-7s2.5 9 5 9 2.5-11 5-11 2.5 7 4 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' },
  { id: 'like', href: '#/board/like', name: 'name.likes', isNew: () => sectionNew(['like']),
    icon: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' },
  { id: 'values', href: '#/board/values', name: 'name.values', isNew: () => sectionNew(['value']),
    icon: '<path d="M4 5h16v11h-8l-4.5 4v-4H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' },
];
// MORE の点：タブに出ていないもの全部のうち、どれかに新しいものがあるとき（贈りもの・記念日は、HOME の年表にも出る）
const MORE = { id: 'more', href: '#/more', name: 'name.more',
  isNew: () => sectionNew(['gift', 'dislike', 'anniversary']) || CHOICES.some((c) => !isTab(c.id) && c.isNew()),
  icon: '<circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/>' };
const FIRST = ['map', 'mood'];
const MORE_AT = 3;   // MORE は、いつも右はし

// えらんだ2つ（左から）。読めない・数や名前がおかしいときは、はじめの2つ
function midTabs() {
  const v = prefs.getJSON(KEY);
  const ok = Array.isArray(v) && v.length === 2 && v[0] !== v[1] && v.every((id) => CHOICES.some((c) => c.id === id));
  return ok ? v : FIRST;
}
const isTab = (id) => midTabs().includes(id);
// 先にえらんでいたほう（左）が抜けて、新しくえらんだものが右に入る
function pickTab(id) { if (!isTab(id)) prefs.setJSON(KEY, [midTabs()[1], id]); }
const tabList = () => [HOME, ...midTabs().map((id) => CHOICES.find((c) => c.id === id)), MORE];
// 左から何番目のタブか。タブになければ MORE の中
const tabAt = (id) => { const i = midTabs().indexOf(id); return i < 0 ? MORE_AT : i + 1; };

export { CHOICES, MORE_AT, midTabs, isTab, pickTab, tabList, tabAt };
