// データ層。Supabase が設定されていればそちら、なければこの端末だけに保存するお試しモード。
import { CONFIG } from './config.js';
import { T } from './i18n.js';
import { fileMirror, blobBox, authStorage, onAppState, photoCache } from './native.js';

// この端末に覚えておくデータの名前。SITE_ID があるときだけうしろに付けて、同じドメインの別のサイトと混ざらないようにする
export const localKey = (name) => (CONFIG.SITE_ID ? `${name}@${CONFIG.SITE_ID}` : name);

const uuid = () => crypto.randomUUID();
// 自分だけの写真（Secret）は、ふたりの photos とは別の置き場 secret に入れる。記録には頭に secret/ をつけて覚えておく
const SECRET = 'secret/';
const where = (path) => (path.startsWith(SECRET) ? ['secret', path.slice(SECRET.length)] : ['photos', path]);
const nowIso = () => new Date().toISOString();

export async function createStore() {
  if (CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY) return supaStore();
  return demoStore();
}

/* ---------- お試しモード（localStorage） ---------- */
function demoStore() {
  const KEY = localKey('paratrail-demo');
  const fresh = () => ({
    me: 'a',
    profiles: [
      { id: 'a', display_name: 'あお', notify: false },
      { id: 'b', display_name: 'はる', notify: false },
    ],
    entries: [], moods: [], comments: [],
  });
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch { db = fresh(); }
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch { throw new Error(T('store.thisDeviceIsOutOf')); }
  };
  const blobToDataUrl = (blob) => new Promise((ok, ng) => {
    const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ng; r.readAsDataURL(blob);
  });
  return {
    mode: 'demo',
    user: () => ({ id: db.me }),
    async signIn() {}, async signOut() {},
    switchUser() { db.me = db.me === 'a' ? 'b' : 'a'; save(); },
    async profiles() { return db.profiles; },
    async saveProfile(patch) { Object.assign(db.profiles.find(p => p.id === db.me), patch); save(); },
    async entries() { return db.entries.filter((e) => e.section !== 'secret' || e.author === db.me); },
    async saveEntry(e) {
      if (e.id) Object.assign(db.entries.find(x => x.id === e.id), e);
      else db.entries.push({ id: uuid(), author: db.me, created_at: nowIso(), ...e });
      save();
    },
    async removeEntry(id) {
      db.entries = db.entries.filter(x => x.id !== id);
      db.comments = db.comments.filter(c => c.entry_id !== id); save();
    },
    async moods() { return db.moods.filter(m => m.user_id === db.me || m.shared); },
    async saveMood(m) {
      if (m.id) Object.assign(db.moods.find(x => x.id === m.id), m);
      else db.moods.push({ id: uuid(), user_id: db.me, created_at: nowIso(), ...m });
      save();
    },
    async removeMood(id) { db.moods = db.moods.filter(x => x.id !== id); save(); },
    // バックアップから戻す：もとの id と日時のまま入れる
    async restore(table, row) { if (!db[table].some(x => x.id === row.id)) db[table].push(row); save(); },
    async comments() { return db.comments; },
    async addComment(entry_id, body) {
      db.comments.push({ id: uuid(), entry_id, body, author: db.me, created_at: nowIso() }); save();
    },
    async removeComment(id) { db.comments = db.comments.filter(c => c.id !== id); save(); },
    async uploadPhoto(blob) { return blobToDataUrl(blob); },
    async photoUrl(path) { return path; },
    async removePhoto() {},
  };
}

/* ---------- 端末の中に写真をあずかる場所 ----------
   ブラウザでは IndexedDB、アプリでは Filesystem の Library（native.js の blobBox） */
const box = blobBox(localKey('paratrail'));

// つながっているのに返事が来ない（電波が弱い）ときに、いつまでも待たないようにする
function timedFetch(input, init = {}) {
  const url = String(input?.url || input);
  const slow = /\/storage\/v1\/object\//.test(url) && (init.method || 'GET') !== 'GET';
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), slow ? 90000 : 12000);
  init.signal?.addEventListener('abort', () => c.abort());
  return fetch(input, { ...init, signal: c.signal }).finally(() => clearTimeout(t));
}

/* ---------- 本番（Supabase） ---------- */
// ネットがなくても書けるように、書きこみはいったん端末の「送る予定リスト」に入れてから送る。
// 読みこみは最後に取れた内容を端末に覚えておき、つながらないときはそれに「まだ送っていない分」を重ねて出す。
async function supaStore() {
  const { createClient } = await import('../vendor/supabase.js');
  // ログインの状態は、アプリでは Preferences に置く（native.js の authStorage。ブラウザではいつもどおり localStorage）
  const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { global: { fetch: timedFetch }, ...(authStorage && { auth: { storage: authStorage } }) });
  let session = (await sb.auth.getSession()).data.session;
  sb.auth.onAuthStateChange((_e, s) => { session = s; });
  const uid = () => session?.user.id;
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  const readLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

  /* 写真のURL */
  const urls = new Map();
  const URL_KEY = localKey('paratrail-photo-urls'), URL_LIFE = 60 * 60 * 6;
  let urlCache = readLS(URL_KEY, {});
  // 期限切れのURLも、オフラインのときは端末に残った写真を出すのに使うので、しばらく取っておく
  for (const [k, v] of Object.entries(urlCache)) if (!(v.exp > Date.now() - 30 * 864e5)) delete urlCache[k];
  let urlQueue = [], urlTimer = 0;
  const flushUrls = async () => {
    const items = urlQueue; urlQueue = [];
    if (!items.length) return;
    const buckets = new Map();
    for (const it of items) { const [b, name] = where(it.path); if (!buckets.has(b)) buckets.set(b, []); buckets.get(b).push({ ...it, name }); }
    await Promise.all([...buckets].map(([b, list]) => signUrls(b, list)));
  };
  const signUrls = async (bucket, items) => {
    try {
      const list = ok(await sb.storage.from(bucket).createSignedUrls(items.map((i) => i.name), URL_LIFE));
      const exp = Date.now() + URL_LIFE * 1000;
      const byPath = new Map(list.map((x) => [x.path, x]));
      for (const it of items) {
        const r = byPath.get(it.name);
        urls.delete(it.path);
        if (r?.signedUrl) { urlCache[it.path] = { url: r.signedUrl, exp }; it.res(r.signedUrl); } else it.rej(new Error(r?.error || T('store.couldntLoadThePhoto')));
      }
      writeLS(URL_KEY, urlCache);
    } catch (e) {
      for (const it of items) {
        urls.delete(it.path);
        if (urlCache[it.path]) it.res(urlCache[it.path].url); else it.rej(e);
      }
    }
  };

  // 写真のURLはまとめて1回で発行し、期限まで端末に覚えておく（開き直しても同じURL＝ブラウザのキャッシュが効く）
  const signedUrl = (path) => {
    const hit = urlCache[path];
    if (hit && (hit.exp > Date.now() + 30 * 60e3 || !navigator.onLine)) return Promise.resolve(hit.url);
    if (!urls.has(path)) {
      urls.set(path, new Promise((res, rej) => { urlQueue.push({ path, res, rej }); }));
      clearTimeout(urlTimer); urlTimer = setTimeout(flushUrls, 0);
    }
    return urls.get(path);
  };
  // アプリ：控え（native.js の photoCache）にあればそれ。なければ署名つきの URL で取ってきて控えに書く。
  // 取れなければ署名つきの URL をそのまま返す（そのときは覚えておかず、次にまた控えを作りにいく）
  // 取ってきて書くのは、いちどに KEEP_AT_ONCE 枚まで（一覧に写真がたくさんあっても、メモリと書きこみが重ならないように）
  const KEEP_AT_ONCE = 4, waiting = [];
  let keeping = 0;
  const inTurn = async (fn) => {
    if (keeping < KEEP_AT_ONCE) keeping++; else await new Promise((ok) => waiting.push(ok));
    try { return await fn(); } finally { const next = waiting.shift(); if (next) next(); else keeping--; }
  };
  const cached = new Map();
  const cachedPhoto = (path) => {
    if (!cached.has(path)) {
      cached.set(path, (async () => {
        const hit = await photoCache.get(path);
        if (hit) return hit;
        const url = await signedUrl(path);   // URL はまとめて発行するので、順番待ちの前に
        const kept = await inTurn(async () => {
          try {
            const r = await fetch(url);
            if (r.ok) return await photoCache.put(path, await r.blob());
          } catch { /* 下へ */ }
          return null;
        });
        if (kept) return kept;
        cached.delete(path);
        return url;
      })().catch((e) => { cached.delete(path); throw e; }));
    }
    return cached.get(path);
  };

  /* 最後に取れた内容と、まだ送っていない分 */
  // どちらも、アプリでは Filesystem にも同じものを書いておき、localStorage が消されていたらそこから戻す（native.js の fileMirror）
  const CACHE_KEY = localKey('paratrail-cache'), OUTBOX_KEY = localKey('paratrail-outbox');
  const snapFile = fileMirror(CACHE_KEY), outboxFile = fileMirror(OUTBOX_KEY);
  const restoreLS = async (k, file, d) => {
    let v = null;
    try { v = localStorage.getItem(k); } catch { /* 読めなければ控えから */ }
    if (v === null) return (await file.load()) ?? d;
    try { return JSON.parse(v) ?? d; } catch { return d; }
  };
  let snap = await restoreLS(CACHE_KEY, snapFile, {});
  let outbox = await restoreLS(OUTBOX_KEY, outboxFile, []);
  for (const o of outbox) o.sending = false;
  const saveOutbox = () => {
    outboxFile.save(outbox);
    if (!writeLS(OUTBOX_KEY, outbox)) throw new Error(T('store.thisDeviceIsOutOf2'));
  };
  const pendingPhotos = new Set(outbox.filter((o) => o.kind === 'upload').map((o) => o.path));
  const localUrls = new Map();
  const localPhoto = (path) => {
    if (!localUrls.has(path)) {
      localUrls.set(path, box.get(path).then((b) => (b ? URL.createObjectURL(b) : Promise.reject(new Error(T('store.photoNotFound'))))));
    }
    return localUrls.get(path);
  };

  async function pull(table, query) {
    let rows;
    try {
      rows = ok(await query);
      if (snap.uid !== uid()) snap = { uid: uid() };
      snap[table] = rows;
      writeLS(CACHE_KEY, snap); snapFile.save(snap);
    } catch (e) {
      if (snap.uid === uid() && snap[table]) rows = snap[table];
      else if (retryable(e)) rows = [];
      else throw e;
    }
    return overlay(table, rows);
  }
  function overlay(table, rows) {
    let out = rows.map((r) => ({ ...r }));
    for (const o of outbox) {
      if (o.uid !== uid()) continue;
      if (o.table === table) {
        if (o.kind === 'insert') { if (!out.some((r) => r.id === o.id)) out.push({ ...o.row }); }
        else if (o.kind === 'update') { const r = out.find((x) => x.id === o.id); if (r) Object.assign(r, o.patch); }
        else if (o.kind === 'delete') out = out.filter((x) => x.id !== o.id);
      } else if (table === 'comments' && o.table === 'entries' && o.kind === 'delete') {
        out = out.filter((c) => c.entry_id !== o.id);
      }
    }
    return out;
  }

  // 同じ行への書きこみは、まだ送っていなければひとつにまとめる
  function enqueue(op) {
    Object.assign(op, { qid: crypto.randomUUID(), uid: uid(), sending: false });
    const same = (o) => !o.sending && o.uid === op.uid && o.table === op.table && o.id && o.id === op.id;
    const ins = outbox.find((o) => o.kind === 'insert' && same(o));
    if (op.kind === 'update' && ins) { Object.assign(ins.row, op.patch); saveOutbox(); return ins.qid; }
    if (op.kind === 'update') {
      const up = outbox.find((o) => o.kind === 'update' && same(o));
      if (up) { Object.assign(up.patch, op.patch); saveOutbox(); return up.qid; }
    }
    if (op.kind === 'delete' && ins) {
      outbox = outbox.filter((o) => !same(o) && !(op.table === 'entries' && o.table === 'comments' && !o.sending && o.row?.entry_id === op.id));
      saveOutbox(); return null;
    }
    if (op.kind === 'delete') outbox = outbox.filter((o) => !(o.kind === 'update' && same(o)));
    outbox.push(op); saveOutbox(); return op.qid;
  }

  // つながっていないだけ（あとで送れば通る）か、送っても通らない内容か
  const retryable = (e) => !navigator.onLine || e?.status === 0 || e?.status >= 500 || e?.name === 'AuthRetryableFetchError'
    || /fetch|load failed|network|abort|timed? ?out|jwt/i.test(String(e?.message || e));

  async function send(op) {
    if (op.kind === 'upload') {
      const blob = await box.get(op.path).catch(() => null);
      if (blob) {
        const [bucket, name] = where(op.path);
        const { error } = await sb.storage.from(bucket).upload(name, blob, { contentType: 'image/jpeg' });
        if (error && !/exist|duplicate/i.test(error.message)) throw error;
        photoCache?.put(op.path, blob).catch(() => {});   // 送った写真は、そのまま控えにも（取りなおさなくていいように）
      }
      pendingPhotos.delete(op.path);
      box.del(op.path).catch(() => {});
      return;
    }
    if (op.kind === 'removePhoto') {
      const [bucket, name] = where(op.path);
      const { error } = await sb.storage.from(bucket).remove([name]);
      if (error) throw error;
      return;
    }
    const t = sb.from(op.table);
    const res = await (op.kind === 'insert' ? t.insert(op.row)
      : op.kind === 'update' ? t.update(op.patch).eq('id', op.id).select('id')
      : t.delete().eq('id', op.id).select('id'));
    // 前に送ったときに届いていた（返事だけ受け取れなかった）なら、それで送れたことにする
    if (res.error && !(op.kind === 'insert' && res.error.code === '23505')) {
      const e = new Error(res.error.message); e.status = res.status; throw e;
    }
    // 1件も変わらなかったのに、その行がまだあるなら、変える権利がない（なおす・消すのは書いた本人だけ）
    if (op.kind !== 'insert' && Array.isArray(res.data) && !res.data.length) {
      const still = await sb.from(op.table).select('id').eq('id', op.id);
      if (!still.error && still.data?.length) {
        const e = new Error(T('store.couldntChangeThisEntryOnly'));
        e.status = 403; throw e;
      }
    }
  }

  let running = null;
  async function drain(background) {
    const failed = []; let sent = 0;
    for (;;) {
      const op = uid() && outbox.find((o) => o.uid === uid());
      if (!op) break;
      op.sending = true;
      try { await send(op); sent++; }
      catch (e) {
        op.sending = false;
        if (retryable(e)) break;
        console.warn(`send ${op.kind}:`, e?.message || e);
        failed.push({ op, error: e });
      }
      outbox = outbox.filter((o) => o !== op);
      saveOutbox();
      api.onChange?.();
    }
    if (background && (sent || failed.length)) api.onSync?.({ sent, failed });
    return { sent, failed };
  }
  // 同時に二重で送らないように、送っている最中ならその終わりを待つ
  function flush(background = false) {
    running ??= drain(background).finally(() => { running = null; api.onChange?.(); });
    return running;
  }
  async function write(op) {
    const qid = enqueue(op);
    api.onChange?.();
    if (!qid) return;
    const { failed } = await flush();
    const f = failed.find((x) => x.op.qid === qid);
    if (f) throw f.error;
  }
  const needNet = () => {
    if (!navigator.onLine) throw new Error(T('store.cantChangeThisWhileOffline'));
  };

  const api = {
    mode: 'supabase',
    onChange: null, onSync: null,
    // 曲さがし（Apple Music）を Supabase の関数 songs に代わりに呼んでもらう。iPhone から直接呼ぶと読めないため
    async songSearch(term) {
      const { data: d, error } = await sb.functions.invoke('songs', { body: { term } });
      if (error) throw error;
      return d?.results || [];
    },
    pending: () => outbox.filter((o) => o.uid === uid()).length,
    flush: () => flush(true),
    // 相手が書いたら知らせてもらう（Supabase の Realtime）。つながらなくても、ほかの取りなおしでカバーする
    watch(cb) {
      let ch = null;
      const start = () => {
        if (ch || !session) return;
        ch = sb.channel('paratrail-changes');
        for (const table of ['entries', 'comments', 'moods', 'profiles']) ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => cb(table));
        ch.subscribe((status) => { if (status === 'SUBSCRIBED') cb('reconnect'); });
      };
      const stop = () => { if (ch) { sb.removeChannel(ch); ch = null; } };
      // 裏に回ると iPhone は接続を切るので、表に戻ったらつなぎ直す
      onAppState((front) => { if (front) { stop(); start(); } });
      start();
    },
    user: () => (session ? { id: session.user.id, email: session.user.email } : null),
    async signIn(email, password) {
      session = ok(await sb.auth.signInWithPassword({ email, password })).session;
    },
    // パスワードを変える。いまのパスワードで入り直せることを確かめてから変える
    async changePassword(current, next) {
      needNet();
      const email = session?.user?.email;
      if (!email) throw new Error(T('store.pleaseLogInAgainAnd'));
      const check = await sb.auth.signInWithPassword({ email, password: current });
      if (check.error) throw new Error(T('store.yourCurrentPasswordIsWrong'));
      session = check.data.session;
      const { error } = await sb.auth.updateUser({ password: next });
      if (error) {
        const m = error.message || '';
        if (/at least|characters|short/i.test(m)) throw new Error(T('store.thatPasswordIsTooShort'));
        if (/different|same/i.test(m)) throw new Error(T('store.theNewPasswordMustBe'));
        if (/weak|pwned|guess/i.test(m)) throw new Error(T('store.thatPasswordIsTooEasy'));
        throw new Error(m);
      }
    },
    async signOut() {
      await sb.auth.signOut(); session = null;
      urlCache = {}; snap = {};
      try { localStorage.removeItem(URL_KEY); localStorage.removeItem(CACHE_KEY); } catch { /* なくてもいい */ }
      snapFile.save(null);
      photoCache?.clear(); cached.clear();   // 見た写真の控えも、この端末から消す
    },
    async profiles() { return pull('profiles', sb.from('profiles').select('*')); },
    async saveProfile(patch) {
      needNet();
      ok(await sb.from('profiles').upsert({ id: session.user.id, ...patch }));
    },
    async entries() { return pull('entries', sb.from('entries').select('*').order('created_at')); },
    async saveEntry(e) {
      if (e.id) { const { id, author, created_at, ...patch } = e; await write({ kind: 'update', table: 'entries', id, patch }); }
      else { const row = { id: uuid(), author: uid(), created_at: nowIso(), ...e }; await write({ kind: 'insert', table: 'entries', id: row.id, row }); }
    },
    async removeEntry(id) { await write({ kind: 'delete', table: 'entries', id }); },
    async moods() { return pull('moods', sb.from('moods').select('*').order('date')); },
    async saveMood(m) {
      if (m.id) { const { id, user_id, created_at, ...patch } = m; await write({ kind: 'update', table: 'moods', id, patch }); }
      else { const row = { id: uuid(), user_id: uid(), created_at: nowIso(), ...m }; await write({ kind: 'insert', table: 'moods', id: row.id, row }); }
    },
    async removeMood(id) { await write({ kind: 'delete', table: 'moods', id }); },
    async comments() { return pull('comments', sb.from('comments').select('*').order('created_at')); },
    async addComment(entry_id, body) {
      const row = { id: uuid(), entry_id, body, author: uid(), created_at: nowIso() };
      await write({ kind: 'insert', table: 'comments', id: row.id, row });
    },
    async removeComment(id) { await write({ kind: 'delete', table: 'comments', id }); },
    // バックアップから戻す：もとの id と日時のまま入れる（すでにあれば何もしない）
    async restore(table, row) { await write({ kind: 'insert', table, id: row.id, row }); },
    // 写真はまず端末にあずけて、つながったら送る。secret なら自分だけの置き場へ
    async uploadPhoto(blob, { secret = false } = {}) {
      const path = `${secret ? SECRET : ''}${uid()}/${uuid()}.jpg`;
      try { await box.put(path, blob); }
      catch {
        const [bucket, name] = where(path);
        ok(await sb.storage.from(bucket).upload(name, blob, { contentType: 'image/jpeg' }));
        return path;
      }
      pendingPhotos.add(path);
      await write({ kind: 'upload', path });
      return path;
    },
    // まだ送っていない写真は端末から。アプリでは見た写真を控えておく（cachedPhoto）。ブラウザは署名つきの URL（signedUrl）
    photoUrl(path) {
      if (!path) return Promise.resolve('');
      if (pendingPhotos.has(path) || localUrls.has(path)) return localPhoto(path);
      return photoCache ? cachedPhoto(path) : signedUrl(path);
    },
    async removePhoto(path) {
      if (!path) return;
      photoCache?.del(path); cached.delete(path);
      const up = outbox.find((o) => o.kind === 'upload' && o.path === path && !o.sending);
      if (up) {
        outbox = outbox.filter((o) => o !== up); saveOutbox();
        pendingPhotos.delete(path); box.del(path).catch(() => {});
        api.onChange?.();
        return;
      }
      await write({ kind: 'removePhoto', path });
    },
  };
  return api;
}
