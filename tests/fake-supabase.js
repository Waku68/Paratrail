// テスト用：Supabase のかわりに、ページの中だけで動く小さなデータベース。
// 本物と同じところで止まるようにしてある（アプリのまちがいに、ここで気づくため）：
//  ・記録・ひとこと・気分は、今のふたりの分だけ見える。足すときは今のふたりの couple_id がないと止まる
//  ・写真は <ふたり>/<自分>/… にだけ置ける。読めるのは今のふたりの写真（secret は自分の分）だけ
//  ・相手の更新の知らせは、今のふたりの非公開チャンネル couple:<ふたり> だけに、{ table, op, id } で届く
//  ・データベースの関数と Edge Functions は、www/js/server.js の一覧にないもの・引数がちがうものは止まる。
//    一覧にあって、ここにまだ中身を書いていないものは、呼ぶとエラー（中身は、呼ぶ画面を作るときに書く。ペアの4つは Phase 2 の 12、
//    付き合った日・解除・元に戻す・自分の分を保存・退会は 13）
//  ・解除したふたり（30日のあいだ）の自分のフォルダの写真は、本人が読める（closing.sql の left_recently）
//  ・審査用のコード（review.sql）：テストが db.review に入れたときだけ。入るたびに新しいふたりと相手・サンプル。サンプルの写真 review/… は審査用のふたりだけ読める
//  ・写真は、ふたりで合わせて（secret も）無料なら 100 枚、どちらかが買っていれば 5,000 枚で置けなくなる（photo_quota.sql。数は run.mjs が
//    マイグレーションの photo_limits() から読んで window.__limits に入れる）。記録の写真の列は、置き場の場所の形（と、審査用のサンプルの review/…）だけ
//  ・買ったこと（verify-purchase）：代役の StoreKit（run.mjs の fakeCapacitor）が作る取引を、Apple の署名のかわりに「zqxapple」で確かめる。
//    1つの購入を持てるのは1人だけ。返金された取引で外れる
const { RPC, FUNCTIONS, PRODUCT, checkCall } = await import('/js/server.js').catch(() => ({}));
const U1 = '11111111-1111-4111-8111-111111111111', U2 = '22222222-2222-4222-8222-222222222222';
// Apple でサインインの代役（run.mjs の appleStandIn）が入れる sub → 今いる人
const APPLE_USERS = { 'zqx-apple-ao': U1, 'zqx-apple-haru': U2 };
const PNG = 'https://fake.supabase.co/storage/v1/object/sign/';
const seed = JSON.parse(JSON.stringify(window.__seed));
const db = window.__fake = {
  offline: false,
  session: null,
  tables: { couples: [], couple_members: [], invites: [], announcements: [], ...seed },
  channels: [],
  uploads: [],   // 送れた写真の名前（アプリの代役のテストで見る）
  reports: [],     // 「訳がおかしい」の知らせ（translation_reports.sql）
  devices: {},     // 通知の宛先（notify.sql の device_tokens）
  purchases: [],   // 買ったこと { otid, user_id, revoked, signed }（photo_quota.sql の purchases）
  // 今いるふたり（本物の my_couple() と同じ：抜けていない・解除中でない）
  coupleOf(user) {
    const m = this.tables.couple_members.find((x) => x.user_id === user && !x.left_at
      && this.tables.couples.some((c) => c.id === x.couple_id && !c.closing_at));
    return m?.couple_id ?? null;
  },
  emit(table, row, op = 'insert') {
    const couple = table === 'couples' ? row.id : row.couple_id ?? this.coupleOf(row.id);
    for (const ch of this.channels) {
      if (ch.joined && ch.name === `couple:${couple}`) ch.cbs.forEach((f) => f({ type: 'broadcast', event: 'changed', payload: { table, op, id: row.id } }));
    }
  },
  // 相手が書いた（couple_id がなければ、書いた人の今のふたりに入れる）
  partnerInsert(table, row) {
    const r = { ...row };
    if (!('couple_id' in r)) r.couple_id = this.coupleOf(r.author ?? r.user_id);
    this.tables[table].push(r); this.emit(table, r);
  },
  // テスト用：その人を今のふたりから出して（ふたりは解除中に）、新しい1人だけのふたりに入れる。新しいふたりの ID を返す
  moveToNewCouple(user, id = 'c0c0c0c0-0000-4000-8000-0000000000ff') {
    const old = this.coupleOf(user), at = new Date().toISOString();
    for (const m of this.tables.couple_members) if (m.couple_id === old && !m.left_at) m.left_at = at;
    const oc = this.tables.couples.find((c) => c.id === old);
    if (oc) { oc.closing_at = at; this.emit('couples', oc, 'update'); }
    this.tables.couples.push({ id, start_date: null, start_date_prev: null, start_date_changed_at: null, start_date_changed_by: null, start_date_change: null, count_from_one: false, created_at: at, closing_at: null, purge_after: null });
    this.tables.couple_members.push({ couple_id: id, user_id: user, joined_at: at, left_at: null });
    return id;
  },
};
const fail = () => { if (db.offline) throw new TypeError('Failed to fetch'); };
const me = () => db.session?.user.id;
const mine = () => db.coupleOf(me());
// 写真の上限（photo_quota.sql）：ふたりの写真の枚数（両方の置き場）・買っているか・上限
const LIMITS = window.__limits || { free: 100, paid: 5000 };
const photosUsed = (c) => db.uploads.filter((n) => n.replace(/^secret\//, '').startsWith(`${c}/`)).length;
const hasPurchase = (who) => db.purchases.some((p) => p.user_id === who && !p.revoked);
const couplePaid = (c) => db.tables.couple_members.some((m) => m.couple_id === c && !m.left_at && hasPurchase(m.user_id));
const photoLimit = (c) => (couplePaid(c) ? LIMITS.paid : LIMITS.free);
// 記録の写真の列は、置き場の場所の形だけ（entries_photo_path・entries_more_photos_path）。
// 審査用のふたりのサンプルの写真 review/<名前>.jpg も入れられる（review.sql が photo_path_ok に足した）
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PHOTO_PATH = new RegExp(`^(?:(secret/)?${UUID}/${UUID}/[A-Za-z0-9_-]{1,64}|review/[A-Za-z0-9_-]{1,64})\\.jpg$`);
function badPhotoColumns(row) {
  if ('photo' in row && row.photo !== null && !PHOTO_PATH.test(String(row.photo))) return 'entries_photo_path';
  const more = row.more_photos;
  if (more !== undefined && more !== null && !(Array.isArray(more) && more.length <= 50 && more.every((x) => typeof x === 'string' && PHOTO_PATH.test(x)))) return 'entries_more_photos_path';
  return null;
}
const checkFail = (name) => ({ data: null, error: { code: '23514', message: `new row for relation "entries" violates check constraint "${name}"` }, status: 400 });
const rls = (table) => ({ data: null, error: { message: `new row violates row-level security policy for table "${table}"`, code: '42501' }, status: 403 });

// 本物の決まり（RLS）と同じ見え方
function visible(table, r) {
  const c = mine();
  if (table === 'couples') return r.id === c;
  if (table === 'couple_members' || table === 'invites') return r.couple_id === c;
  if (table === 'profiles') return r.id === me() || db.tables.couple_members.some((m) => m.couple_id === c && !m.left_at && m.user_id === r.id);
  if (table === 'entries') return r.couple_id === c && (r.section !== 'secret' || r.author === me());
  if (table === 'comments') return r.couple_id === c;
  if (table === 'moods') return r.couple_id === c && (r.user_id === me() || r.shared);
  if (table === 'announcements') return !!me() && r.published && Date.parse(r.starts_at) <= Date.now() && (!r.ends_at || Date.parse(r.ends_at) > Date.now());
  return true;
}
// 本物の表の欄（run.mjs がマイグレーションから読んで渡す）。ない欄・空にできない欄を空で送ると、本物と同じように止まる
const SCHEMA = window.__schema || null;
function badColumns(table, row, inserting) {
  const cols = SCHEMA?.[table];
  if (!cols) return null;
  const unknown = Object.keys(row).find((k) => !(k in cols));
  if (unknown) return { data: null, error: { code: 'PGRST204', message: `Could not find the '${unknown}' column of '${table}' in the schema cache` }, status: 400 };
  const empty = Object.entries(cols).find(([k, c]) => c.notNull && (row[k] === null || (inserting && !(k in row) && !c.hasDefault)));
  if (empty) return { data: null, error: { code: '23502', message: `null value in column "${empty[0]}" of relation "${table}" violates not-null constraint` }, status: 400 };
  return null;
}
// 足せるか（本物の insert の決まり）
function insertable(table, row) {
  if (table === 'profiles') return row.id === me();
  const owner = table === 'moods' ? row.user_id : row.author;
  return ['entries', 'comments', 'moods'].includes(table) && !!row.couple_id && row.couple_id === mine() && owner === me();
}

// 相手の記録で変えられるところだけ通す（本物の entries_guard と同じ。変えたらここもそろえる）。変えられなければ null
function guarded(old, patch) {
  if (old.author === me()) return patch;
  const now = { ...old, ...patch };
  const only = (keys) => Object.fromEntries(keys.filter((k) => k in patch).map((k) => [k, patch[k]]));
  if (old.section === 'wish' && now.section === 'place') {
    const place = old.lat == null && !old.place_id ? ['lat', 'lng', 'place_id'] : [];
    return only(['section', 'date', 'body', 'photo', 'more_photos', 'photo_credit', ...place]);
  }
  return old.section === 'value' && now.section === 'value' ? only(['title']) : null;
}

function query(table) {
  const q = { op: 'select', filters: [], row: null, patch: null, returning: false };
  const run = async () => {
    await new Promise((r) => setTimeout(r, 5));
    try { fail(); } catch (e) { return { data: null, error: { message: e.message }, status: 0 }; }
    const rows = db.tables[table];
    const match = (r) => visible(table, r) && q.filters.every(([k, v]) => r[k] === v);
    if (q.op === 'select') return { data: rows.filter(match).map((r) => ({ ...r })), error: null, status: 200 };
    if (q.op === 'insert') {
      const bad = badColumns(table, q.row, true);
      if (bad) return bad;
      if (rows.some((r) => r.id === q.row.id)) return { data: null, error: { message: 'duplicate', code: '23505' }, status: 409 };
      if (!insertable(table, q.row)) return rls(table);
      if (table === 'entries' && badPhotoColumns(q.row)) return checkFail(badPhotoColumns(q.row));
      rows.push({ ...q.row }); db.emit(table, q.row);
      return { data: null, error: null, status: 201 };
    }
    if (q.op === 'upsert') {
      const key = q.conflict || 'id';
      const hit = rows.find((r) => r[key] === q.row[key]);
      const bad = badColumns(table, q.row, !hit);
      if (bad) return bad;
      if (!hit && !insertable(table, q.row)) return rls(table);
      if (hit) Object.assign(hit, q.row); else rows.push({ id: crypto.randomUUID(), ...q.row });
      return { data: null, error: null, status: 200 };
    }
    if (q.op === 'update') {
      const bad = badColumns(table, q.patch, false); if (bad) return bad;
      if (table === 'entries' && badPhotoColumns(q.patch)) return checkFail(badPhotoColumns(q.patch));
    }
    // プロフィールを書きかえられるのは自分の分だけ（本物の profiles update own）
    const hits = rows.filter((r) => match(r) && (table !== 'profiles' || r.id === me()));
    const patches = hits.map((r) => (q.op === 'update' && table === 'entries' ? guarded(r, q.patch) : q.patch));
    if (q.op === 'update' && patches.includes(null)) return { data: null, error: { message: '相手の記録は、行きたいところを「行った！」にするか、お題の名前しかなおせません', code: '42501' }, status: 403 };
    if (q.op === 'update') hits.forEach((r, i) => { Object.assign(r, patches[i]); db.emit(table, r, 'update'); });
    if (q.op === 'delete') { db.tables[table] = rows.filter((r) => !hits.includes(r)); hits.forEach((r) => db.emit(table, r, 'delete')); }
    return { data: hits.map((r) => ({ id: r.id })), error: null, status: 200 };
  };
  const api = {
    select() { if (q.op === 'select') return api; q.returning = true; return api; },
    order() { return api; },
    eq(k, v) { q.filters.push([k, v]); return api; },
    insert(row) { q.op = 'insert'; q.row = row; return api; },
    update(patch) { q.op = 'update'; q.patch = patch; return api; },
    delete() { q.op = 'delete'; return api; },
    upsert(row, opts) { q.op = 'upsert'; q.row = row; q.conflict = opts?.onConflict; return api; },
    then(a, b) { return run().then(a, b); },
  };
  return api;
}

// ペアの関数（supabase/migrations の pairing.sql と同じところで断る）。うまくいかない理由は、
// create_couple・make_invite はキーをメッセージにしたエラー（P0001）、peek_invite・join_couple は { error: キー } のデータ
const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const ok = (data) => ({ data, error: null, status: 200 });
const raise = (key) => ({ data: null, error: { message: key, code: 'P0001' }, status: 400 });
// ログインしていない人には、関数そのものが与えられていない
const signed = (fn) => (args) => (me() ? fn(args, me()) : { data: null, error: { code: '42501', message: 'permission denied for function' }, status: 401 });
const active = (c) => db.tables.couple_members.filter((m) => m.couple_id === c && !m.left_at).length;
// 抜けていないメンバーの行（create_couple・join_couple は、解除中のふたりも数える。my_couple() とはちがう）
const memberOf = (who) => db.tables.couple_members.find((m) => m.user_id === who && !m.left_at)?.couple_id ?? null;
const cleanCode = (s) => String(s ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
const usable = (code) => db.tables.invites.find((i) => i.code === code && !i.used_at && new Date(i.expires_at) > new Date()
  && db.tables.couples.some((c) => c.id === i.couple_id && !c.closing_at));
// まちがえた回数（join_attempts。だれも読めない表なので、tables には入れない）
const tooMany = (who) => (db.attempts || []).filter((a) => a.user_id === who && a.at > Date.now() - 3600e3).length >= 10;
const wrongTry = (who) => { (db.attempts ||= []).push({ user_id: who, at: Date.now() }); return ok({ error: 'invite_invalid' }); };
// 本物の now() は呼ぶたびに進む。テストの時計は止めてあるので、日時を1ミリ秒ずつずらす（「相手がなおした」を、前の知らせと分けるため）
const stamp = () => new Date(Date.now() + (db.tick = (db.tick || 0) + 1)).toISOString();
// 解除したときにいた人（closing.sql の leavers）・30日のあいだか
const closedCouple = (id) => db.tables.couples.find((k) => k.id === id && k.closing_at);
const leavers = (k) => db.tables.couple_members.filter((m) => m.couple_id === k.id && m.left_at === k.closing_at).map((m) => m.user_id);
const inTime = (k) => !!k.purge_after && new Date(k.purge_after) > new Date();
const leftRecently = (who, folder) => { const k = closedCouple(folder); return !!k && inTime(k) && leavers(k).includes(who); };
// ふたりを解除中にする（解除・退会）。いた人はみな抜け、使っていない招待コードは消える
function closeCouple(c, reason) {
  const k = db.tables.couples.find((x) => x.id === c), t = stamp();
  Object.assign(k, { closing_at: t, purge_after: new Date(Date.parse(t) + 30 * 864e5).toISOString(), closing_reason: reason });
  for (const m of db.tables.couple_members) if (m.couple_id === c && !m.left_at) { m.left_at = t; m.wants_back = false; db.emit('couple_members', { id: m.user_id, couple_id: c }, 'update'); }
  db.tables.invites = db.tables.invites.filter((i) => !(i.couple_id === c && !i.used_at));
  db.emit('couples', k, 'update');
}
// ふたりの行を消す（記録・ひとこと・気分・メンバー・招待コードもいっしょに。本物の on delete cascade）
function dropCouple(c) {
  db.tables.couples = db.tables.couples.filter((k) => k.id !== c);
  for (const t of ['couple_members', 'invites', 'entries', 'comments', 'moods']) db.tables[t] = (db.tables[t] || []).filter((r) => r.couple_id !== c);
}
const fnError = (status, error) => ({ data: null, error: { message: 'Edge Function returned a non-2xx status code', context: { status, json: async () => ({ error }) } } });
const hasRecords = (c) => ['entries', 'comments', 'moods'].some((t) => (db.tables[t] || []).some((r) => r.couple_id === c))
  || db.uploads.some((n) => n.replace(/^secret\//, '').startsWith(`${c}/`));

// 審査用のコード（20261227120000_review.sql）。テストが db.review に入れたときだけ動く：
//  { code（12文字）, partner（相手の ID）, enabled, startDaysAgo, entries: [{ by_partner, days_ago, data }], comments: [{ entry（entries の何番目）, by_partner, body }],
//    moods: [{ by_partner, days_ago, level, note, shared }] }。止めた・相手がいない・ちがう長さは、ふつうのまちがい
const reviewOn = (code, who) => { const r = db.review; return !!r && r.enabled !== false && !!r.partner && r.partner !== who && code.length === 12 && code === cleanCode(r.code); };
const inReviewCouple = () => db.tables.couple_members.some((m) => m.couple_id === mine() && m.review_partner && !m.left_at);
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
function joinReview(who) {
  const r = db.review, own = memberOf(who);
  if (own) {
    if (active(own) >= 2) return ok({ error: 'already_in_couple' });
    if (hasRecords(own)) return ok({ error: 'has_records' });
    dropCouple(own);
  }
  const id = `c2c2c2c2-0000-4000-8000-${String(db.made = (db.made || 0) + 1).padStart(12, '0')}`, at = new Date().toISOString();
  db.tables.couples.push({ id, start_date: daysAgo(r.startDaysAgo ?? 400), start_date_prev: null, start_date_changed_at: null, start_date_changed_by: null, start_date_change: null, count_from_one: false, created_at: at, closing_at: null, purge_after: null });
  db.tables.couple_members.push({ couple_id: id, user_id: who, joined_at: at, left_at: null }, { couple_id: id, user_id: r.partner, joined_at: at, left_at: null, review_partner: true });
  const by = (s) => (s.by_partner === false ? who : r.partner);
  const ids = (r.entries || []).map((s, i) => {
    const e = { category: null, title: '', body: '', date: null, lat: null, lng: null, photo: null, ...s.data, id: `e2e2e2e2-0000-4000-8000-${String(db.made * 100 + i).padStart(12, '0')}`,
      couple_id: id, author: by(s), created_at: new Date(Date.now() - (s.days_ago || 0) * 864e5 + i).toISOString() };
    if (s.days_ago != null) e.date = daysAgo(s.days_ago);
    (db.tables.entries ||= []).push(e);
    return e.id;
  });
  for (const [i, c] of (r.comments || []).entries()) (db.tables.comments ||= []).push({ id: `c3c3c3c3-0000-4000-8000-${String(db.made * 100 + i).padStart(12, '0')}`, couple_id: id, entry_id: ids[c.entry], body: c.body, author: by(c), created_at: stamp() });
  for (const [i, m] of (r.moods || []).entries()) (db.tables.moods ||= []).push({ id: `d4d4d4d4-0000-4000-8000-${String(db.made * 100 + i).padStart(12, '0')}`, couple_id: id, user_id: by(m), date: daysAgo(m.days_ago || 0), level: m.level, note: m.note || '', shared: m.shared !== false, created_at: at });
  r.uses = (r.uses || 0) + 1;
  db.emit('couple_members', { id: who, couple_id: id });
  return ok({ couple_id: id });
}

// データベースの関数と Edge Functions の中身（一覧の名前だけ。まだ書いていないものは、呼ぶとエラー）
const RPC_BODIES = {
  create_couple: signed(({ first_date = null }, who) => {
    if (first_date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(first_date)) return { data: null, error: { code: '22007', message: `invalid input syntax for type date: "${first_date}"` }, status: 400 };
    if (memberOf(who)) return raise('already_in_couple');
    const id = `c1c1c1c1-0000-4000-8000-${String(db.made = (db.made || 0) + 1).padStart(12, '0')}`, at = new Date().toISOString();
    db.tables.couples.push({ id, start_date: first_date, start_date_prev: null, start_date_changed_at: null, start_date_changed_by: null, start_date_change: null, count_from_one: false, created_at: at, closing_at: null, purge_after: null });
    db.tables.couple_members.push({ couple_id: id, user_id: who, joined_at: at, left_at: null });
    db.emit('couple_members', { id: who, couple_id: id });
    return ok(id);
  }),
  make_invite: signed((_, who) => {
    const c = mine();
    if (!c) return raise('not_in_couple');
    if (active(c) >= 2) return raise('couple_full');
    db.tables.invites = db.tables.invites.filter((i) => !(i.couple_id === c && !i.used_at));   // 前のコードは使えなくする
    // 本物はランダム。ここでは回数から決める（画面のくらべっこで毎回同じになるように）
    const n = db.inviteSeq = (db.inviteSeq || 0) + 1;
    const code = Array.from({ length: 8 }, (_, i) => ABC[(n * 13 + i * 7) % 32]).join('');
    const expires_at = new Date(Date.now() + 7 * 864e5).toISOString();
    db.tables.invites.push({ code, couple_id: c, created_by: who, expires_at, used_by: null, used_at: null });
    return ok({ code, expires_at });
  }),
  peek_invite: signed(({ invite_code }, who) => {
    if (tooMany(who)) return ok({ error: 'too_many_tries' });
    const inv = usable(cleanCode(invite_code));
    if (!inv && reviewOn(cleanCode(invite_code), who)) return ok({ name: db.tables.profiles.find((p) => p.id === db.review.partner)?.display_name ?? null });
    if (!inv) return wrongTry(who);
    if (inv.couple_id === mine()) return ok({ error: 'own_couple' });
    if (active(inv.couple_id) >= 2) return ok({ error: 'couple_full' });
    return ok({ name: db.tables.profiles.find((p) => p.id === inv.created_by)?.display_name ?? null });
  }),
  join_couple: signed(({ invite_code }, who) => {
    if (tooMany(who)) return ok({ error: 'too_many_tries' });
    const inv = usable(cleanCode(invite_code));
    if (!inv && reviewOn(cleanCode(invite_code), who)) return joinReview(who);
    if (!inv) return wrongTry(who);
    const own = memberOf(who);
    if (own === inv.couple_id) return ok({ error: 'own_couple' });
    if (active(inv.couple_id) >= 2) return ok({ error: 'couple_full' });
    if (own) {
      // 1人だけで中が空なら消して入る（メンバー・招待コードもいっしょに消える）。相手がいる・記録があれば断る
      if (active(own) >= 2) return ok({ error: 'already_in_couple' });
      if (hasRecords(own)) return ok({ error: 'has_records' });
      db.tables.couples = db.tables.couples.filter((c) => c.id !== own);
      db.tables.couple_members = db.tables.couple_members.filter((m) => m.couple_id !== own);
      db.tables.invites = db.tables.invites.filter((i) => i.couple_id !== own);
    }
    const at = new Date().toISOString();
    db.tables.couple_members.push({ couple_id: inv.couple_id, user_id: who, joined_at: at, left_at: null });
    inv.used_by = who; inv.used_at = at;
    db.tables.invites = db.tables.invites.filter((i) => !(i.couple_id === inv.couple_id && !i.used_at));   // ほかのコードは使えなくする
    db.emit('couple_members', { id: who, couple_id: inv.couple_id });
    return ok({ couple_id: inv.couple_id });
  }),
  // 付き合った日をなおす（同じ日なら何も変えない）・30日のあいだ前の日付に戻す（pairing.sql）
  set_start_date: signed(({ new_date }, who) => {
    const c = mine();
    if (!c) return raise('not_in_couple');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(new_date))) return { data: null, error: { code: '22007', message: `invalid input syntax for type date: "${new_date}"` }, status: 400 };
    const k = db.tables.couples.find((x) => x.id === c);
    if (k.start_date !== new_date) {
      Object.assign(k, { start_date_prev: k.start_date, start_date: new_date, start_date_changed_at: stamp(), start_date_changed_by: who, start_date_change: k.start_date === null ? 'set' : 'change' });
      db.emit('couples', k, 'update');
    }
    return ok({ ...k });
  }),
  revert_start_date: signed((_, who) => {
    const c = mine();
    if (!c) return raise('not_in_couple');
    const k = db.tables.couples.find((x) => x.id === c);
    if (!k.start_date_prev || !k.start_date_changed_at || Date.parse(k.start_date_changed_at) <= Date.now() - 30 * 864e5) return raise('revert_unavailable');
    Object.assign(k, { start_date: k.start_date_prev, start_date_prev: null, start_date_changed_at: stamp(), start_date_changed_by: who, start_date_change: 'revert' });
    db.emit('couples', k, 'update');
    return ok({ ...k });
  }),
  // 日数の数え方（count_from_one.sql）。同じなら何も書かない
  set_count_from_one: signed(({ from_one }) => {
    const c = mine();
    if (!c) return raise('not_in_couple');
    const k = db.tables.couples.find((x) => x.id === c);
    if (k.count_from_one !== from_one) { k.count_from_one = from_one; db.emit('couples', k, 'update'); }
    return ok({ ...k });
  }),
  // 解除・解除したふたり・元に戻す・自分の分を保存（closing.sql）
  unpair: signed(() => {
    const c = mine();
    if (!c) return raise('not_in_couple');
    closeCouple(c, 'unpair');
    return ok(c);
  }),
  my_closed_couples: signed((_, who) => ok(db.tables.couple_members
    .map((m) => [m, closedCouple(m.couple_id)])
    .filter(([m, k]) => m.user_id === who && k && m.left_at === k.closing_at && inTime(k))
    .sort(([, a], [, b]) => (a.closing_at < b.closing_at ? 1 : -1))
    .map(([m, k]) => ({ couple_id: k.id, closing_at: k.closing_at, purge_after: k.purge_after, restorable: k.closing_reason === 'unpair', i_want_back: !!m.wants_back,
      partner_wants_back: db.tables.couple_members.some((o) => o.couple_id === k.id && o.user_id !== who && o.left_at === k.closing_at && o.wants_back) })))),
  restore_couple: signed(({ couple }, who) => {
    const k = closedCouple(couple);
    if (!k || k.closing_reason !== 'unpair' || !inTime(k) || !leavers(k).includes(who)) return raise('restore_unavailable');
    if (memberOf(who)) return raise('already_in_couple');
    if (leavers(k).some((u) => u !== who && memberOf(u))) return raise('partner_moved_on');
    db.tables.couple_members.find((m) => m.couple_id === k.id && m.user_id === who).wants_back = true;
    if (db.tables.couple_members.some((m) => m.couple_id === k.id && m.left_at === k.closing_at && !m.wants_back)) return ok({ restored: false });
    for (const m of db.tables.couple_members) if (m.couple_id === k.id && m.left_at === k.closing_at) Object.assign(m, { left_at: null, wants_back: false });
    Object.assign(k, { closing_at: null, purge_after: null, closing_reason: null });
    db.emit('couples', k, 'update');
    return ok({ restored: true });
  }),
  export_mine: signed(({ couple }, who) => {
    const k = closedCouple(couple);
    if (!k || !inTime(k) || !leavers(k).includes(who)) return raise('restore_unavailable');
    const by = (t, col, order) => (db.tables[t] || []).filter((r) => r.couple_id === couple && r[col] === who).map((r) => ({ ...r })).sort((a, b) => (a[order] < b[order] ? -1 : 1));
    return ok({ entries: by('entries', 'author', 'created_at'), comments: by('comments', 'author', 'created_at'), moods: by('moods', 'user_id', 'date'),
      photos: db.uploads.map((n) => (n.startsWith('secret/') ? { bucket: 'secret', path: n.slice(7) } : { bucket: 'photos', path: n }))
        .filter((p) => p.path.startsWith(`${couple}/${who}/`)) });
  }),
  // 記念日の通知の宛先（notify.sql。db.devices：宛先 → { user_id, lang, tz }）
  save_device: signed(({ device, platform, lang, tz }, who) => {
    if (!/^[0-9a-f]{64,200}$/.test(device) || platform !== 'ios') return raise('check');
    try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { return raise('bad_timezone'); }
    db.devices[device] = { user_id: who, lang, tz };
    return ok(null);
  }),
  // 24時間に20件まで。空・長すぎる文は止まる（translation_reports.sql）
  report_translation: signed((a, who) => {
    const wrong = String(a.wrong ?? '').trim(), better = String(a.better ?? '').trim();
    if (db.reports.filter((r) => r.user_id === who).length >= 20) return raise('too_many_reports');
    if (!wrong || [...wrong].length > 500 || [...better].length > 500 || !/^[a-z]{2,3}$/.test(a.lang) || a.version.length > 40 || a.screens.length > 200) return { data: null, error: { code: '23514', message: 'new row for relation "translation_reports" violates check constraint' }, status: 400 };
    db.reports.push({ ...a, wrong, better, user_id: who });
    return ok(null);
  }),
  drop_device: signed(({ device }, who) => { if (db.devices[device]?.user_id === who) delete db.devices[device]; return ok(null); }),
  // 写真の枚数と上限（photo_quota.sql の photo_quota）
  photo_quota: signed((_, who) => {
    const c = mine();
    const me = hasPurchase(who);
    const theirs = !!c && db.tables.couple_members.some((m) => m.couple_id === c && !m.left_at && m.user_id !== who && hasPurchase(m.user_id));
    return ok({ used: c ? photosUsed(c) : 0, limit: me || theirs ? LIMITS.paid : LIMITS.free, free: LIMITS.free, paid_limit: LIMITS.paid,
      paid: me || theirs, buyer: me ? 'me' : theirs ? 'partner' : null });
  }),
};
// 退会（supabase/functions/delete-account と closing.sql の close_for_deletion と同じ順に）。
// Apple の取り消しは、鍵が入る 15 までは本物も 'skipped'。アカウントを消すと、同じ Apple ID でサインインしたら新しい空のアカウントになる
const FUNCTION_BODIES = {
  'delete-account': (args) => {
    const who = me();
    if (!who) return fnError(401, 'not_signed_in');
    const c = memberOf(who);
    const solo = c && active(c) < 2;
    const gone = db.uploads.filter((n) => { const [a, u] = n.replace(/^secret\//, '').split('/'); return u === who || (solo && a === c); });
    db.uploads = db.uploads.filter((n) => !gone.includes(n));
    if (c) { if (solo) dropCouple(c); else closeCouple(c, 'account_deleted'); }
    for (const k of db.tables.couples) if (k.closing_at && db.tables.couple_members.some((m) => m.couple_id === k.id && m.user_id === who)) k.closing_reason = 'account_deleted';
    // アカウントを消す：プロフィール・自分が書いた記録・ひとこと・気分・メンバーの行
    db.tables.profiles = db.tables.profiles.filter((p) => p.id !== who);
    db.tables.couple_members = db.tables.couple_members.filter((m) => m.user_id !== who);
    for (const t of ['entries', 'comments']) db.tables[t] = (db.tables[t] || []).filter((r) => r.author !== who);
    db.tables.moods = (db.tables.moods || []).filter((r) => r.user_id !== who);
    for (const m of [APPLE_USERS, db.appleUsers || {}]) for (const [sub, id] of Object.entries(m)) if (id === who) delete m[sub];
    (db.deleted ||= []).push({ who, code: typeof args?.authorizationCode === 'string' && !!args.authorizationCode });
    db.reports = db.reports.filter((r) => r.user_id !== who);
    db.purchases = db.purchases.filter((p) => p.user_id !== who);   // 本物は on delete cascade（同じ Apple ID で作りなおしたら復元できる）
    return ok({ deleted: true, apple: 'skipped', photos: gone.length });
  },
  // 地図（supabase/functions/maps・maps-token と同じところで断る。1日の上限は数えず、window.__mapsFull で届いたことにする）。
  // 場所はページの中の window.__places（[{ id, name, sub, lat, lng }]）から返す。頼まれた中身は window.__mapsAsked に残す
  'maps-token': () => (me() ? ok({ token: window.__mapToken || 'zqxmaptoken' }) : fnError(401, 'not_signed_in')),
  maps: ({ q, ids, lang, near } = {}) => {
    if (!me()) return fnError(401, 'not_signed_in');
    (window.__mapsAsked ||= []).push({ q, ids, lang, near });
    if (window.__mapsFull) return fnError(429, 'too_many');
    const all = window.__places || [];
    if (ids !== undefined) {
      if (!Array.isArray(ids) || !ids.length || ids.length > 50) return fnError(400, 'bad_request');
      return ok({ places: ids.flatMap((id) => all.filter((p) => p.id === id).map((p) => ({ ...p, asked: id }))) });
    }
    if (typeof q !== 'string' || !q.trim() || q.length > 200) return fnError(400, 'bad_request');
    return ok({ places: all.filter((p) => p.name.includes(q.trim())) });
  },
  // 曲（supabase/functions/music と同じところで断る。1日の上限は数えず、window.__musicFull で届いたことにする）。
  // 曲はページの中の window.__songs から返す。ほかの国にしかない曲は only に国を書く。頼まれた中身は window.__musicAsked に残す
  music: ({ q, ids, sf } = {}) => {
    if (!me()) return fnError(401, 'not_signed_in');
    (window.__musicAsked ||= []).push({ q, ids, sf });
    const all = (window.__songs || []).filter((s) => !s.only || s.only === sf).map(({ only, ...s }) => s);
    if (ids !== undefined) {
      if (!Array.isArray(ids) || !ids.length || ids.length > 50 || !ids.every((x) => /^\d{1,20}$/.test(x))) return fnError(400, 'bad_request');
      return window.__musicFull ? fnError(429, 'too_many') : ok({ songs: all.filter((s) => ids.includes(s.id)) });
    }
    if (typeof q !== 'string' || !q.trim() || q.length > 200) return fnError(400, 'bad_request');
    return window.__musicFull ? fnError(429, 'too_many') : ok({ songs: all.filter((s) => q.toLowerCase().includes(s.name.toLowerCase().split(' ')[0])) });
  },
  // 買ったことを記録する（supabase/functions/verify-purchase と apply_transaction と同じところで断る）。
  // 本物は Apple の署名を確かめる。代役の StoreKit の取引は、署名のところが「zqxapple」
  'verify-purchase': ({ jws }) => {
    const who = me();
    if (!who) return fnError(401, 'not_signed_in');
    let tx;
    try {
      const [, body, sig] = String(jws).split('.');
      if (sig !== 'zqxapple') throw new Error('sig');
      tx = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/')));
    } catch { return fnError(400, 'bad_jws'); }
    if (tx.bundleId !== 'com.waku68.paratrail') return fnError(400, 'wrong_app');
    if (tx.productId !== PRODUCT) return fnError(400, 'wrong_product');
    if (tx.inAppOwnershipType && tx.inAppOwnershipType !== 'PURCHASED') return fnError(400, 'not_purchaser');
    if (!/^(production|sandbox)$/i.test(tx.environment || '')) return fnError(400, 'wrong_environment');
    const otid = String(tx.originalTransactionId);
    let row = db.purchases.find((p) => p.otid === otid);
    if (row && row.user_id !== who) return ok({ status: 'taken' });
    if (!row) db.purchases.push(row = { otid, user_id: who, revoked: !!tx.revocationDate, signed: tx.signedDate });
    else if (tx.signedDate >= row.signed) Object.assign(row, { revoked: !!tx.revocationDate, signed: tx.signedDate });
    (db.verified ||= []).push(otid);
    return ok({ status: row.revoked ? 'revoked' : 'active' });
  },
};
for (const [bodies, list, what] of [[RPC_BODIES, RPC, 'RPC'], [FUNCTION_BODIES, FUNCTIONS, 'FUNCTIONS']]) {
  for (const name of Object.keys(bodies)) if (list && !(name in list)) throw new Error(`fake-supabase：server.js の ${what} にない ${name} の中身がある`);
}
function callListed(list, bodies, name, args) {
  try { checkCall(list, name, args); }
  catch (e) { return { data: null, error: { code: 'PGRST202', message: `Could not find the function public.${name} (${e.message})` }, status: 404 }; }
  if (!bodies[name]) throw new Error(`fake-supabase：${name} の中身をまだ書いていない`);
  return bodies[name](args);
}

export function createClient(url, key, opts) {
  db.opts = opts;   // アプリの代役のテストで、ログインの状態の置き場（auth.storage）を渡しているかを見る
  const authCbs = [];
  return {
    auth: {
      async getSession() { return { data: { session: db.session } }; },
      onAuthStateChange(cb) { authCbs.push(cb); },
      // Apple でサインイン（ID トークン）。本物（supabase/auth の token_oidc.go）と同じところで止める：
      //  nonce は、渡されたものを SHA-256 の16進にして ID トークンの nonce とくらべる。片方にだけあるのもだめ。
      //  はじめての人はアカウントを作り、プロフィールを名前の空のまま作る（handle_new_user と同じ。この流れでは名前はトリガーに届かない）
      async signInWithIdToken({ provider, token, nonce }) {
        try { fail(); } catch (e) { return { data: {}, error: { message: e.message } }; }
        const no = (message) => ({ data: { user: null, session: null }, error: { message } });
        let claims;
        try { claims = JSON.parse(atob(String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return no('Bad ID token'); }
        if (provider !== 'apple' || claims.iss !== 'https://appleid.apple.com') return no('Provider (issuer "https://appleid.apple.com") is not enabled');
        if (claims.aud !== 'com.waku68.paratrail') return no('Unacceptable audience in id_token');
        if (!!claims.nonce !== !!nonce) return no('Passed nonce and nonce in id_token should either both exist or not.');
        if (nonce) {
          const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)))].map((b) => b.toString(16).padStart(2, '0')).join('');
          if (hash !== claims.nonce) return no('Nonces mismatch');
        }
        db.signIns = (db.signIns || 0) + 1;
        let id = APPLE_USERS[claims.sub] || db.appleUsers?.[claims.sub];
        if (!id) {
          db.appleUsers ||= {};
          db.appleSeq = (db.appleSeq || 0) + 1;   // 消した人の ID は使いまわさない
          id = `33333333-3333-4333-8333-${String(db.appleSeq).padStart(12, '0')}`;
          db.appleUsers[claims.sub] = id;
          db.tables.profiles.push({ id, display_name: '' });
        }
        db.session = { user: { id } };
        authCbs.forEach((f) => f('SIGNED_IN', db.session));
        return { data: { session: db.session, user: db.session.user }, error: null };
      },
      async signOut() { db.session = null; authCbs.forEach((f) => f('SIGNED_OUT', null)); return { error: null }; },
    },
    from: (table) => query(table),
    async rpc(name, args = {}) {
      try { fail(); } catch (e) { return { data: null, error: { message: e.message }, status: 0 }; }
      // テスト用：1回だけ、届かなかった（failOnce）・届いて動いたのに返事が届かなかった（loseOnce）。どちらも関数の名前の Set
      const lost = { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 };
      if (db.failOnce?.delete(name)) return lost;
      const res = callListed(RPC, RPC_BODIES, name, args);
      return db.loseOnce?.delete(name) ? lost : res;
    },
    functions: {
      async invoke(name, { body } = {}) {
        try { fail(); } catch (e) { return { data: null, error: { message: e.message } }; }
        if (db.failOnce?.delete(name)) return { data: null, error: { message: 'Failed to send a request to the Edge Function' } };
        return callListed(FUNCTIONS, FUNCTION_BODIES, name, body || {});
      },
    },
    storage: { from: (bucket) => {
      // 本物の決まり：置ける・消せるのは今のふたりの自分のフォルダ。読めるのは今のふたりの写真（secret は自分のフォルダ）と、
      // 解除したふたり（30日のあいだ）の自分のフォルダ。審査用のふたりなら、サンプルの写真（photos の review/…）も
      const own = (name) => name.startsWith(`${mine()}/${me()}/`);
      const readable = (name) => {
        const [folder, user] = name.split('/');
        return (bucket === 'secret' ? own(name) : name.startsWith(`${mine()}/`)) || (user === me() && leftRecently(me(), folder))
          || (bucket === 'photos' && folder === 'review' && inReviewCouple());
      };
      const shown = (name) => `${bucket === 'secret' ? 'secret/' : ''}${name}`;
      return {
        async createSignedUrls(paths) {
          fail();
          return { data: paths.map((path) => (readable(path) ? { path, signedUrl: `${PNG}${bucket}/${path}?token=t` } : { path, signedUrl: null, error: 'Object not found' })), error: null };
        },
        async upload(name) {
          const stop = await db.beforeUpload?.();   // テストで、送るのに時間がかかるようにする。文を返すと、その理由で断る
          if (stop) return { error: { message: stop } };
          try { fail(); } catch (e) { return { error: { message: e.message } }; }
          if (!own(name) || photosUsed(mine()) >= photoLimit(mine())) return { error: { message: 'new row violates row-level security policy' } };
          db.uploads.push(shown(name)); return { error: null };
        },
        async remove(names) {
          try { fail(); } catch (e) { return { error: { message: e.message } }; }
          const gone = names.filter(own);
          db.uploads = db.uploads.filter((n) => !gone.map(shown).includes(n));
          return { data: gone.map((name) => ({ name })), error: null };
        },
      };
    } },
    realtime: { async setAuth() {} },
    channel(name, opts) {
      const ch = { name, opts, cbs: [], joined: false,
        on(type, filter, cb) { if (type === 'broadcast' && filter?.event === 'changed') ch.cbs.push(cb); return ch; },
        subscribe(cb) {
          db.channels.push(ch);
          // 入れるのは今のふたりのチャンネルだけ（本物の realtime.messages の決まり）。非公開でないと入れない
          setTimeout(() => {
            if (!db.channels.includes(ch)) return;
            ch.joined = !!opts?.config?.private && name === `couple:${mine()}`;
            cb(ch.joined ? 'SUBSCRIBED' : 'CHANNEL_ERROR');
          }, 10);
          return ch;
        } };
      return ch;
    },
    async removeChannel(ch) { db.channels = db.channels.filter((c) => c !== ch); return 'ok'; },
  };
}
