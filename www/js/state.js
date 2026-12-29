// いまの保存先（store）と、読みこんだデータ（data）。ほかのファイルはここから読む。
// 入れかえるのは setStore / setData だけ（import した側には、入れかえたあとの中身がそのまま見える）。
import { T } from './i18n.js';
import { dayNumber } from './calendar.js';

let store = null;
// couple：今いるふたり（{ id, start_date, … }）。どこにも入っていなければ null、読めていなければ undefined
let data = { entries: [], moods: [], comments: [], profiles: [], couple: undefined };
const setStore = (s) => { store = s; };
const setData = (d) => { data = d; };

const me = () => store.user().id;
const nameOf = (id) => (data.profiles.find((p) => p.id === id)?.display_name) || T('state.noName');
const partner = () => data.profiles.find((p) => p.id !== me());
const byCreated = (a, b) => (a.created_at < b.created_at ? -1 : 1);
// 付き合った日（ふたりの設定。まだ決めていなければ null）
const startDate = () => data.couple?.start_date || null;
// 付き合いはじめた日を 1 日めと数えるか（ふたり共通の設定）と、その数え方での日数（まだ日付がなければ 0）
const fromOne = () => !!data.couple?.count_from_one;
const dayCount = (t) => (startDate() ? dayNumber(startDate(), t, fromOne()) : 0);

export { store, data, setStore, setData, me, nameOf, partner, byCreated, startDate, fromOne, dayCount };
