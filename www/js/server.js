// サーバー（Supabase）との約束ごと：アプリが呼べる関数の名前と引数、今のふたりの読み方、写真の置き場所、相手の更新の知らせ。
// アプリ（store.js）と、本物を立てたテスト（supabase/tests）と、代役（tests/fake-supabase.js）が、どれもこのファイルを使う。
// ほかのファイルを import しない（Node のテストからも読むため）。

// アプリが呼べるデータベースの関数（RPC）。引数の名前と型。並びはマイグレーションの関数と同じ。
// check-www.mjs が、マイグレーションの「ログインした人に与えた関数」と、名前・引数・型がそろっているかを見る。
// 本物でも、CI の db のテストがこの名前と引数で呼んで、あるかを見る。代役は、ここにないものを呼ぶと止まる
export const RPC = {
  create_couple: { first_date: 'date' },     // 付き合った日はなくてもよい（あとで set_start_date）
  make_invite: {},
  peek_invite: { invite_code: 'text' },
  join_couple: { invite_code: 'text' },
  set_start_date: { new_date: 'date' },
  revert_start_date: {},
  set_count_from_one: { from_one: 'boolean' },   // 付き合いはじめた日を 1 日めと数えるか（ふたり共通）
  unpair: {},
  my_closed_couples: {},
  restore_couple: { couple: 'uuid' },
  export_mine: { couple: 'uuid' },
  save_device: { device: 'text', platform: 'text', lang: 'text', tz: 'text' },   // 記念日の通知の宛先（push.js）。アプリを開くたびに
  drop_device: { device: 'text' },   // オフにした・サインアウトした
  report_translation: { lang: 'text', version: 'text', screens: 'text', wrong: 'text', better: 'text' },   // 「訳がおかしい」の知らせ（report.js）
  photo_quota: {},   // 写真の枚数と上限（{ used, limit, free, paid_limit, paid, buyer }。数は SQL の photo_limits() の1か所）
};
// ログインした人に与えているが、決まり（RLS）の中で使うだけのもの。アプリからは呼ばない
export const INTERNAL_RPC = { my_couple: {}, left_recently: { folder: 'text' },
  photo_room: { folder: 'text' }, photo_path_ok: { p: 'text' }, photo_paths_ok: { list: 'jsonb' } };
// アプリが呼べる Edge Functions と、本文の欄
export const FUNCTIONS = { 'delete-account': { authorizationCode: 'text' }, 'verify-purchase': { jws: 'text' },
  'maps-token': {},   // 画面の地図（MapKit JS）のトークン
  maps: { q: 'text', lang: 'text', near: 'json', ids: 'json' },   // 場所さがし（q・near）か、Place ID から引く（ids）
  music: { q: 'text', ids: 'json', sf: 'text' } };   // 曲をさがす（q）か、ID から引く（ids）。sf は国

// 写真の上限を外す買い切り（設計書 D1。App Store Connect の非消耗型の製品 ID）。
// Edge Functions（verify-purchase・appstore-notify）は _shared/apple-jws.js に同じ値を書く（check-www.mjs がくらべる）
export const PRODUCT = 'com.waku68.paratrail.photos';

// 名前と引数が一覧どおりか（ちがえば止める。サーバーに送る前に気づくように）
export function checkCall(list, name, args = {}) {
  const want = list[name];
  if (!want) throw new Error(`一覧にない関数：${name}`);
  const extra = Object.keys(args).filter((k) => !(k in want));
  if (extra.length) throw new Error(`${name} の一覧にない引数：${extra.join(', ')}`);
}

// データベースの関数を呼ぶ（一覧を通してから）
export async function callRpc(sb, name, args = {}) {
  checkCall(RPC, name, args);
  const res = await sb.rpc(name, args);
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code, status: res.status });
  return res.data;
}

// Edge Functions を呼ぶ（一覧を通してから）。うまくいかなければ、関数が返した { error }（なければ supabase-js の文）で投げる
export async function callFunction(sb, name, body = {}) {
  checkCall(FUNCTIONS, name, body);
  const { data, error } = await sb.functions.invoke(name, { body });
  if (error) {
    let why = error.message;
    try { why = (await error.context?.json?.())?.error || why; } catch { /* 文のまま */ }
    throw Object.assign(new Error(why), { status: error.context?.status });
  }
  return data;
}

// 今いるふたり（なければ null）。決まりで、今いるふたりの行だけが返ってくる（解除したふたりは返らない）。
// 読めなかったら投げる（「ふたりがない」と「読めなかった」を混ぜない）
export async function readCouple(sb) {
  const res = await sb.from('couples').select('*');
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code, status: res.status });
  return res.data?.[0] ?? null;
}

// 運営者からのお知らせ（announcements.sql）。決まりで、公開していて今が出す期間のものだけが返ってくる。新しい順
export async function readAnnouncements(sb) {
  const res = await sb.from('announcements').select('*');
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code, status: res.status });
  return (res.data || []).sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
}

// 写真の置き場所：<ふたり>/<ユーザー>/<ランダム>.jpg。自分だけの写真（secret）は、記録に頭の secret/ をつけて覚える。
// 審査用のふたり（設計書 §5.3）のサンプルの写真だけは photos の review/…（読むだけ。だれのフォルダでもないので、消しにいかない）
export const SECRET = 'secret/';
export const photoPath = (couple, user, { secret = false } = {}) => `${secret ? SECRET : ''}${couple}/${user}/${crypto.randomUUID()}.jpg`;
export const bucketOf = (path) => (path.startsWith(SECRET) ? ['secret', path.slice(SECRET.length)] : ['photos', path]);
// 自分のフォルダの写真か（相手の写真は消しにいかない。「行った！」で相手が写真を差しかえたときなど）
export const inMyFolder = (path, user) => bucketOf(path)[1].split('/')[1] === user;

// 相手の更新の知らせ：ふたりごとの非公開チャンネル couple:<ふたり>。中身は { table, op, id } だけ。
// onStatus には supabase-js の状態（SUBSCRIBED・CHANNEL_ERROR・TIMED_OUT・CLOSED）が来る
export function coupleChannel(sb, couple, onChange, onStatus) {
  const ch = sb.channel(`couple:${couple}`, { config: { private: true } });
  ch.on('broadcast', { event: 'changed' }, (msg) => onChange(msg?.payload || {}));
  ch.subscribe((status, err) => onStatus?.(status, err));
  return ch;
}
