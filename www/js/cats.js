// Likes の種類（食べ物・曲 など）。
import { T } from './i18n.js';
import { data } from './state.js';

const LIKE_CATS = ['食べ物', '飲み物', '仕草', '場所', '曲', 'その他'];
// 表示の名前のキー（LIKE_CATS と同じ順）
const LIKE_CAT_KEYS = ['cats.food', 'cats.drinks', 'cats.habits', 'cats.places', 'cats.songs', 'cats.other'];
const OTHER_CAT = 'その他';
// 決まった種類は日本語で保存して、表示だけその言語にする（ふたりの言語設定がちがっても同じ種類になる）。自分で足した種類はそのまま
const catLabel = (c) => { const i = LIKE_CATS.indexOf(c); return i >= 0 ? T(LIKE_CAT_KEYS[i]) : c; };

// 「その他」は自分で足した種類よりも後ろ、いちばん最後に並べる
const likeCats = () => [...new Set([...LIKE_CATS, ...data.entries.filter((e) => e.section === 'like' && e.category).map((e) => e.category)])]
  .filter((c) => c !== OTHER_CAT).concat(OTHER_CAT);

const SONG_CAT = '曲', PLACE_CAT = '場所';
const isSong = (e) => e?.section === 'like' && e.category === SONG_CAT;

export { catLabel, likeCats, SONG_CAT, PLACE_CAT, isSong };
