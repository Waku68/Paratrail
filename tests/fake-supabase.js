// テスト用：Supabase のかわりに、ページの中だけで動く小さなデータベース。
// 本物と同じところで止まるようにしてある（アプリのまちがいに、ここで気づくため）：
//  ・記録・ひとこと・気分は、今のふたりの分だけ見える。足すときは今のふたりの couple_id がないと止まる
//  ・写真は <ふたり>/<自分>/… にだけ置ける。読めるのは今のふたりの写真（secret は自分の分）だけ
//  ・相手の更新の知らせは、今のふたりの非公開チャンネル couple:<ふたり> だけに、{ table, op, id } で届く
//  ・データベースの関数と Edge Functions は、www/js/server.js の一覧にないもの・引数がちがうものは止まる。
//    一覧にあって、ここにまだ中身を書いていないものは、呼ぶとエラー（中身は、呼ぶ画面を作るとき＝Phase 2 の 12・13 に書く）
const { RPC, FUNCTIONS, checkCall } = await import('/js/server.js').catch(() => ({}));
const U1 = '11111111-1111-4111-8111-111111111111', U2 = '22222222-2222-4222-8222-222222222222';
// Apple でサインインの代役（run.mjs の appleStandIn）が入れる sub → 今いる人
const APPLE_USERS = { 'zqx-apple-ao': U1, 'zqx-apple-haru': U2 };
const PNG = 'https://fake.supabase.co/storage/v1/object/sign/';
const seed = JSON.parse(JSON.stringify(window.__seed));
const db = window.__fake = {
  offline: false,
  session: null,
  tables: { couples: [], couple_members: [], ...seed },
  channels: [],
  uploads: [],   // 送れた写真の名前（アプリの代役のテストで見る）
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
    this.tables.couples.push({ id, start_date: null, start_date_prev: null, start_date_changed_at: null, start_date_changed_by: null, created_at: at, closing_at: null, purge_after: null });
    this.tables.couple_members.push({ couple_id: id, user_id: user, joined_at: at, left_at: null });
    return id;
  },
};
const fail = () => { if (db.offline) throw new TypeError('Failed to fetch'); };
const me = () => db.session?.user.id;
const mine = () => db.coupleOf(me());
const rls = (table) => ({ data: null, error: { message: `new row violates row-level security policy for table "${table}"`, code: '42501' }, status: 403 });

// 本物の決まり（RLS）と同じ見え方
function visible(table, r) {
  const c = mine();
  if (table === 'couples') return r.id === c;
  if (table === 'couple_members') return r.couple_id === c;
  if (table === 'profiles') return r.id === me() || db.tables.couple_members.some((m) => m.couple_id === c && !m.left_at && m.user_id === r.id);
  if (table === 'entries') return r.couple_id === c && (r.section !== 'secret' || r.author === me());
  if (table === 'comments') return r.couple_id === c;
  if (table === 'moods') return r.couple_id === c && (r.user_id === me() || r.shared);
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
    if (q.op === 'update') { const bad = badColumns(table, q.patch, false); if (bad) return bad; }
    // プロフィールを書きかえられるのは自分の分だけ（本物の profiles update own）
    const hits = rows.filter((r) => match(r) && (table !== 'profiles' || r.id === me()));
    if (q.op === 'update') hits.forEach((r) => { Object.assign(r, q.patch); db.emit(table, r, 'update'); });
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

// データベースの関数と Edge Functions の中身（一覧の名前だけ。まだ書いていないものは、呼ぶとエラー）
const RPC_BODIES = {};
const FUNCTION_BODIES = {};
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
          id = `33333333-3333-4333-8333-${String(Object.keys(db.appleUsers ||= {}).length + 1).padStart(12, '0')}`;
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
      return callListed(RPC, RPC_BODIES, name, args);
    },
    functions: {
      async invoke(name, { body } = {}) {
        try { fail(); } catch (e) { return { data: null, error: { message: e.message } }; }
        return callListed(FUNCTIONS, FUNCTION_BODIES, name, body || {});
      },
    },
    storage: { from: (bucket) => {
      // 本物の決まり：置ける・消せるのは今のふたりの自分のフォルダ。読めるのは今のふたりの写真（secret は自分のフォルダ）
      const own = (name) => name.startsWith(`${mine()}/${me()}/`);
      const readable = (name) => (bucket === 'secret' ? own(name) : name.startsWith(`${mine()}/`));
      const shown = (name) => `${bucket === 'secret' ? 'secret/' : ''}${name}`;
      return {
        async createSignedUrls(paths) {
          fail();
          return { data: paths.map((path) => (readable(path) ? { path, signedUrl: `${PNG}${bucket}/${path}?token=t` } : { path, signedUrl: null, error: 'Object not found' })), error: null };
        },
        async upload(name) {
          try { fail(); } catch (e) { return { error: { message: e.message } }; }
          if (!own(name)) return { error: { message: 'new row violates row-level security policy' } };
          db.uploads.push(shown(name)); return { error: null };
        },
        async remove(names) {
          try { fail(); } catch (e) { return { error: { message: e.message } }; }
          return { data: names.filter(own).map((name) => ({ name })), error: null };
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
