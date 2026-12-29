// データ層。Supabase が設定されていればそちら、なければこの端末だけに保存するお試しモード。
import { CONFIG } from './config.js';
import { T } from './i18n.js';
import { said } from './errors.js';
import { fileMirror, blobBox, authStorage, onAppState, photoCache, appleSignIn } from './native.js';
import { notifyStop } from './push.js';
import { callRpc, callFunction, readCouple, readAnnouncements, photoPath, bucketOf, inMyFolder, coupleChannel } from './server.js';

// この端末に覚えておくデータの名前。SITE_ID があるときだけうしろに付けて、同じドメインの別のサイトと混ざらないようにする
export const localKey = (name) => (CONFIG.SITE_ID ? `${name}@${CONFIG.SITE_ID}` : name);

const uuid = () => crypto.randomUUID();
// 自分だけの写真（Secret）は、ふたりの photos とは別の置き場 secret に入れる（置き場所の形は server.js）
const where = bucketOf;
const nowIso = () => new Date().toISOString();
// Apple でサインインでもらうもの。メールはもらわない（設計書 §5.2）。メールなしのトークンを Supabase が受けつけるかは、本物で確かめる（phase2.md の 15）
const APPLE_SCOPES = ['fullName'];
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256Hex = async (s) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));

export async function createStore() {
  if (CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY) return supaStore();
  return demoStore();
}

/* ---------- お試しモード（localStorage） ---------- */
// お試しモードのふたり（付き合った日は見本の日付）
const DEMO_COUPLE = { id: 'demo', start_date: '2024-06-28' };
function demoStore() {
  const KEY = localKey('paratrail-demo');
  const fresh = () => ({
    me: 'a',
    profiles: [
      { id: 'a', display_name: T('store.demoMe'), notify: false },
      { id: 'b', display_name: T('store.demoPartner'), notify: false },
    ],
    entries: [], moods: [], comments: [],
  });
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch { db = fresh(); }
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch { throw said(T('store.thisDeviceIsOutOf')); }
  };
  const blobToDataUrl = (blob) => new Promise((ok, ng) => {
    const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ng; r.readAsDataURL(blob);
  });
  return {
    mode: 'demo',
    user: () => ({ id: db.me }),
    async signIn() {}, async signOut() {},
    switchUser() { db.me = db.me === 'a' ? 'b' : 'a'; save(); },
    async couple() { return DEMO_COUPLE; },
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
    async savePhotoEntry(blob, e, placed) {
      const photo = await blobToDataUrl(blob);
      await this.saveEntry({ ...e, photo });
      placed?.();
      return photo;
    },
    localEntries() { return db.entries.filter((e) => e.section !== 'secret' || e.author === db.me); },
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
        if (r?.signedUrl) { urlCache[it.path] = { url: r.signedUrl, exp }; it.res(r.signedUrl); } else it.rej(said(T('store.couldntLoadThePhoto'), { cause: r?.error }));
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
  const saveSnap = () => { writeLS(CACHE_KEY, snap); snapFile.save(snap); };

  /* 今いるふたり */
  // undefined：まだわからない（読めていない・覚えてもいない）　null：どこにも入っていない　{ id, start_date, … }：今のふたり。
  // 変えるのはサーバーが答えたときだけ（読めなかったら、覚えている分のまま）。書くものには、書いたときのふたりを付けておく
  let couple = snap.uid === uid() ? snap.couple : undefined;
  const coupleId = () => couple?.id ?? null;
  // ペアのまわり（pairExtra）で前に読めた値。同じ人の分だけ使う
  let extra = { uid: null, invite: null, closed: [] };
  const needCouple = () => {
    if (!coupleId()) throw said(T(couple === null ? 'store.noCoupleYet' : 'store.coupleNotLoaded'));
    return coupleId();
  };
  // サーバーに聞く。答えが来たら true（ふたりが変わっていたら、前のふたりの控えを端末から消す）、読めなければ false
  async function refreshCouple() {
    if (!uid()) return false;
    let c;
    try { c = await readCouple(sb); } catch (e) { console.warn('couple:', e?.message || e); return false; }
    const before = snap.uid === uid() && snap.couple !== undefined ? (snap.couple?.id ?? null) : undefined;
    couple = c;
    if (before !== undefined && before !== coupleId()) {
      // 解除した・別のふたりに入った：前のふたりの記録・写真の URL・見た写真の控えを残さない
      snap = { uid: uid() };
      urlCache = {}; writeLS(URL_KEY, urlCache); urls.clear();
      photoCache?.clear(); cached.clear();
    }
    if (snap.uid !== uid()) snap = { uid: uid() };
    snap.couple = c; saveSnap();
    if (chFor !== coupleId()) { stopCh(); startCh(); }
    return true;
  }
  const saveOutbox = () => {
    outboxFile.save(outbox);
    if (!writeLS(OUTBOX_KEY, outbox)) throw said(T('store.thisDeviceIsOutOf2'));
  };
  const pendingPhotos = new Set(outbox.filter((o) => o.kind === 'upload').map((o) => o.path));
  const forgetPhoto = (path) => { pendingPhotos.delete(path); box.del(path).catch(() => {}); };
  const localUrls = new Map();
  const localPhoto = (path) => {
    if (!localUrls.has(path)) {
      const p = box.get(path).then((b) => (b ? URL.createObjectURL(b) : Promise.reject(said(T('store.photoNotFound')))));
      p.catch(() => { if (localUrls.get(path) === p) localUrls.delete(path); });   // 読めなかったら覚えておかない（次に描くときに、もう一度読む）
      localUrls.set(path, p);
    }
    return localUrls.get(path);
  };

  async function pull(table, query) {
    let rows;
    try {
      rows = ok(await query);
      if (snap.uid !== uid()) snap = { uid: uid() };
      snap[table] = rows;
      saveSnap();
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
      if (o.uid !== uid() || o.couple !== coupleId()) continue;   // 前のふたりで書いた分は重ねない
      out = lay(table, out, o);
    }
    return out;
  }
  // 書きこみ1つを、行の一覧に重ねる（渡した一覧をそのまま変える）
  function lay(table, out, o) {
    if (o.table === table) {
      if (o.kind === 'insert') { if (!out.some((r) => r.id === o.id)) out.push({ ...o.row }); }
      else if (o.kind === 'update') { const r = out.find((x) => x.id === o.id); if (r) Object.assign(r, o.patch); }
      else if (o.kind === 'delete') return out.filter((x) => x.id !== o.id);
    } else if (table === 'comments' && o.table === 'entries' && o.kind === 'delete') return out.filter((c) => c.entry_id !== o.id);
    return out;
  }
  // 送れた分は、最後に取れた内容にも重ねておく（すぐあとの取りなおしが届かなかったときに、書く前の内容に戻って見えないように）
  function keepSent(op) {
    if (!op.table || snap.uid !== uid()) return;
    for (const table of ['entries', 'moods', 'comments']) if (snap[table]) snap[table] = lay(table, snap[table], op);
  }

  // 同じ行への書きこみは、まだ送っていなければひとつにまとめる。書いたときのふたりを付けておく（送るときに今のふたりと比べる）。
  // needs（写真の場所）つきの書きこみは、その写真が送れたときだけ送る。写真より先に送らないように、前の書きこみとまとめない
  function enqueue(op) {
    Object.assign(op, { qid: crypto.randomUUID(), uid: uid(), couple: op.couple ?? needCouple(), sending: false });
    const same = (o) => !o.sending && o.uid === op.uid && o.couple === op.couple && o.table === op.table && o.id && o.id === op.id;
    const ins = outbox.find((o) => o.kind === 'insert' && same(o));
    if (op.kind === 'update' && ins && !op.needs) { Object.assign(ins.row, op.patch); saveOutbox(); return ins.qid; }
    if (op.kind === 'update' && !op.needs) {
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

  // 置き場の決まりで断られた写真は、ふたりの写真の上限に届いていたことが多い（設計書 D1。前のふたりの分は、送る前に捨てている）。
  // 送りなおしても通らないので、わかる言葉にして知らせる（記録は写真なしで残る）
  // swap：HOME の写真の入れかえ（savePhotoEntry）。記録は変えずに、前の写真のまま
  const overLimit = (e, swap = false) => (/row-level security/i.test(e?.message || '') ? said(swap ? T('store.photoNotChanged') : T('store.photoOverLimit'), { status: 403 }) : e);
  // まだ送っていない写真を端末から読めなかったとき、何回まで「あとでもう一度」にするか（送るのは書いたとき・前に出たとき・つながったとき・30 秒ごと）
  const READ_TRIES = 5;
  async function send(op) {
    if (op.kind === 'upload') {
      let blob;
      try { blob = await box.get(op.path); }
      catch (e) {
        // 読めなかった（ファイルはあるかもしれない）：消さずに、あとでもう一度。続いたら見切る（うしろの書きこみが止まったままにならないように）
        op.tries = (op.tries || 0) + 1;
        console.warn(`read photo ${op.tries}/${READ_TRIES}:`, e?.code || '', e?.message || e);
        const err = said(T('store.photoUnreadable'));
        if (op.tries < READ_TRIES) {
          try { saveOutbox(); } catch { /* 数えた回数が残らなくても、次にまた数える */ }
          throw Object.assign(err, { later: true });
        }
        forgetPhoto(op.path);
        throw Object.assign(err, { gaveUp: true });   // 写真はもう消した。送りなおしにせず、知らせて外す
      }
      if (blob) {
        const [bucket, name] = where(op.path);
        const { error } = await sb.storage.from(bucket).upload(name, blob, { contentType: 'image/jpeg' });
        if (error && !/exist|duplicate/i.test(error.message)) throw overLimit(error, outbox.some((o) => o.needs === op.path));
        photoCache?.put(op.path, blob).catch(() => {});   // 送った写真は、そのまま控えにも（取りなおさなくていいように）
      } else console.warn('send upload: photo not found');   // 端末にない（送れるものがない。前に送って消したあとのこともある）
      forgetPhoto(op.path);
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
        throw said(T('store.couldntChangeThisEntryOnly'), { status: 403 });
      }
    }
  }

  // 前のふたりで書いて、まだ送れていなかった分（解除した・別のふたりに入った）。送っても決まりで止まる。
  // なおす・消すは「0 件」で返ってくるので、送る前に比べて、送らずに捨てる（写真も端末から消す）
  const leftBehind = () => said(T('store.notSentAfterUnpair'), { status: 409 });
  function dropOld(op) {
    if (op.kind === 'upload') forgetPhoto(op.path);
    outbox = outbox.filter((o) => o !== op);
    saveOutbox();
  }

  let running = null;
  async function drain(background) {
    const failed = []; let sent = 0;
    // 送る前に、今のふたりをサーバーに確かめる（読めなければ、今回は送らない）
    if (uid() && outbox.some((o) => o.uid === uid()) && !(await refreshCouple())) return { sent, failed };
    for (;;) {
      const op = uid() && outbox.find((o) => o.uid === uid());
      if (!op) break;
      if (op.couple !== coupleId()) {
        dropOld(op);
        if (op.kind !== 'removePhoto') failed.push({ op, error: leftBehind() });   // 写真を消す分は、ふたりの片づけで消える
        api.onChange?.();
        continue;
      }
      op.sending = true;
      try { await send(op); sent++; keepSent(op); }
      catch (e) {
        op.sending = false;
        if (e?.later || (!e?.gaveUp && retryable(e))) break;   // あとで送れば通る（今は止めて、うしろもそのまま待つ）
        console.warn(`send ${op.kind}:`, e?.message || e);
        failed.push({ op, error: e });
        if (op.kind === 'upload') outbox = outbox.filter((o) => o.needs !== op.path);   // 写真が送れなかったら、その写真が要る書きこみもやめる
      }
      outbox = outbox.filter((o) => o !== op);
      saveOutbox();
      api.onChange?.();
    }
    if (sent) saveSnap();
    if (background && (sent || failed.length)) { failed.forEach((x) => { x.told = true; }); api.onSync?.({ sent, failed }); }
    return { sent, failed };
  }
  // 同時に二重で送らないように、送っている最中ならその終わりを待つ
  function flush(background = false) {
    running ??= drain(background).finally(() => { running = null; api.onChange?.(); });
    return running;
  }
  async function write(...ops) {
    const qids = ops.map(enqueue).filter(Boolean);
    api.onChange?.();
    if (!qids.length) return;
    const { failed } = await flush();
    const f = failed.find((x) => qids.includes(x.op.qid));
    // いっしょに送った、前からの分が送れなかったとき（前のふたりの分を捨てたときなど）も、だまって消さずに知らせる
    const others = failed.filter((x) => x !== f && !x.told);
    if (others.length) { others.forEach((x) => { x.told = true; }); api.onSync?.({ sent: 0, failed: others }); }
    if (f) throw f.error;
  }
  const needNet = () => {
    if (!navigator.onLine) throw said(T('store.cantChangeThisWhileOffline'));
  };

  /* 相手が書いたら知らせてもらう（データベースから送る Broadcast。チャンネルは今のふたりだけ。server.js の coupleChannel）。
     つながらなくても、ほかの取りなおしでカバーする。入れなかったチャンネルは、つなぎ直しをくり返させずに外す
     （次にふたりを読みなおしたとき・表に戻ったときに、もう一度入る） */
  let watcher = null, ch = null, chFor = null;
  function startCh() {
    if (!watcher || !session || !coupleId() || ch) return;
    chFor = coupleId();
    const mine = ch = coupleChannel(sb, chFor, (p) => watcher(p.table || 'changed'), (status) => {
      if (ch !== mine) return;
      if (status === 'SUBSCRIBED') watcher('reconnect');
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') stopCh();
    });
  }
  function stopCh() { const c = ch; ch = null; chFor = null; if (c) sb.removeChannel(c); }

  const api = {
    mode: 'supabase',
    onChange: null, onSync: null,
    pending: () => outbox.filter((o) => o.uid === uid()).length,
    // まだ送っていない、今のふたりの写真の数（写真の上限の残りから引く。quota.js）
    pendingPhotos: () => outbox.filter((o) => o.uid === uid() && o.kind === 'upload' && o.couple === coupleId()).length,
    flush: () => flush(true),
    watch(cb) {
      watcher = cb;
      // 裏に回ると iPhone は接続を切るので、表に戻ったらつなぎ直す
      onAppState((front) => { if (front) { stopCh(); startCh(); } });
      startCh();
    },
    // 今いるふたり（{ id, start_date, … }・null・読めないうえに覚えてもいなければ undefined）
    async couple() { await refreshCouple(); return couple; },
    // 運営者からのお知らせ（今出ているもの。新しい順。announce.js）
    announcements: () => readAnnouncements(sb),
    // データベースの関数（名前と引数は server.js の一覧のものだけ）
    rpc: (name, args) => callRpc(sb, name, args),
    // Edge Functions（名前と本文の欄は server.js の一覧のものだけ）
    fn: (name, body) => callFunction(sb, name, body),
    // ペアのまわり（設定と最初の画面。phase2.md の 13）：今のふたりの使える招待コード（いちばん新しいもの1つ）と、
    // 30日のあいだの解除したふたり。読めなかったら、前に読めた値（同じ人の分だけ）。コードはログに出さない
    async pairExtra() {
      const next = extra.uid === uid() ? { ...extra } : { uid: uid(), invite: null, closed: [] };
      try { next.closed = (await callRpc(sb, 'my_closed_couples')) || []; } catch (e) { console.warn('closed couples:', e?.message || e); }
      if (!coupleId()) next.invite = null;
      else {
        try {
          const now = Date.now();
          next.invite = ok(await sb.from('invites').select('*')).filter((i) => !i.used_at && Date.parse(i.expires_at) > now)
            .sort((a, b) => (a.expires_at < b.expires_at ? 1 : -1))[0] || null;
        } catch (e) { console.warn('invite:', e?.message || e); }
      }
      extra = next;
      return { invite: next.invite, closed: next.closed };
    },
    // 退会の前の、もう一度の Apple：トークンの取り消しに使う authorizationCode だけをもらう（設計書 §5.4）。
    // サインインはしなおさない（シートで別の Apple ID をえらんでも、消すのは今のアカウント）。やめたら null。コードはログに出さない
    async appleCode() {
      if (!appleSignIn) return null;
      const cred = await appleSignIn({ nonce: await sha256Hex(randomHex(32)), scopes: [] });
      return cred?.authorizationCode || null;
    },
    // 退会したあと：この人のまだ送っていない書きこみと写真を、端末から消す（もう送れない）
    forgetPending() {
      for (const o of outbox) if (o.uid === uid() && o.kind === 'upload') forgetPhoto(o.path);
      outbox = outbox.filter((o) => o.uid !== uid());
      try { saveOutbox(); } catch (e) { console.warn('outbox:', e?.message || e); }
      api.onChange?.();
    },
    user: () => (session ? { id: session.user.id } : null),
    // Apple でサインイン（設計書 §5.2）。やめたときは false。
    // nonce は毎回作る。Apple にはそのハッシュ（SHA-256 の16進）、Supabase にはそのままの値を渡す
    // （Supabase がハッシュにして、ID トークンの中の nonce とくらべる。phase2.md の（11））
    async signIn() {
      if (!appleSignIn) throw new Error('Sign in with Apple: not available here');
      const nonce = randomHex(32);
      const cred = await appleSignIn({ nonce: await sha256Hex(nonce), scopes: APPLE_SCOPES });
      if (!cred) return false;
      session = ok(await sb.auth.signInWithIdToken({ provider: 'apple', token: cred.idToken, nonce })).session;
      couple = snap.uid === uid() ? snap.couple : undefined;
      // Apple は名前を最初の1回だけ渡す。プロフィールの名前がまだ空のときだけ入れる（あとで自分でなおした名前は変えない）。
      // データベースのトリガー（handle_new_user）は、この流れでは名前を受けとれない。入れられなくてもサインインは止めない。名前はログに出さない
      const name = (cred.fullName || [cred.givenName, cred.familyName].filter(Boolean).join(' ')).trim();
      if (name) {
        const { error } = await sb.from('profiles').update({ display_name: name }).eq('id', uid()).eq('display_name', '');
        if (error) console.warn('sign-in: name not saved:', error.message);
      }
      return true;
    },
    async signOut() {
      stopCh();
      await notifyStop(uid(), (name, args) => callRpc(sb, name, args));   // 記念日の通知の宛先を消す（ログインしているうちに）
      await sb.auth.signOut(); session = null;
      urlCache = {}; snap = {}; couple = undefined;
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
    // 足すときは、必ず今のふたりを書く（データベースは自動では入れない）。なおすときは、ふたり・書いた人・作った日時を送らない
    async saveEntry(e) {
      if (e.id) { const { id, author, created_at, couple_id, updated_at, ...patch } = e; await write({ kind: 'update', table: 'entries', id, patch }); }
      else { const row = { id: uuid(), author: uid(), created_at: nowIso(), ...e, couple_id: needCouple() }; await write({ kind: 'insert', table: 'entries', id: row.id, row }); }
    },
    async removeEntry(id, { needs } = {}) { await write({ kind: 'delete', table: 'entries', id, needs }); },
    // 今の一覧に、まだ送っていない分を重ねたもの（サーバーに聞かずに、すぐ画面に出すため）
    localEntries: (rows) => overlay('entries', rows),
    async moods() { return pull('moods', sb.from('moods').select('*').order('date')); },
    async saveMood(m) {
      if (m.id) { const { id, user_id, created_at, couple_id, ...patch } = m; await write({ kind: 'update', table: 'moods', id, patch }); }
      else { const row = { id: uuid(), user_id: uid(), created_at: nowIso(), ...m, couple_id: needCouple() }; await write({ kind: 'insert', table: 'moods', id: row.id, row }); }
    },
    async removeMood(id) { await write({ kind: 'delete', table: 'moods', id }); },
    async comments() { return pull('comments', sb.from('comments').select('*').order('created_at')); },
    async addComment(entry_id, body) {
      const row = { id: uuid(), entry_id, body, author: uid(), created_at: nowIso(), couple_id: needCouple() };
      await write({ kind: 'insert', table: 'comments', id: row.id, row });
    },
    async removeComment(id) { await write({ kind: 'delete', table: 'comments', id }); },
    // バックアップから戻す：もとの id と日時のまま、今のふたりに入れる（バックアップの中のふたりは使わない。すでにあれば何もしない）
    async restore(table, row) { await write({ kind: 'insert', table, id: row.id, row: { ...row, couple_id: needCouple() } }); },
    // 写真はまず端末にあずけて、つながったら送る。置き場所は <ふたり>/<自分>/…。secret なら自分だけの置き場へ
    async uploadPhoto(blob, { secret = false } = {}) {
      const path = photoPath(needCouple(), uid(), { secret });
      try { await box.put(path, blob); }
      catch {
        const [bucket, name] = where(path);
        try { ok(await sb.storage.from(bucket).upload(name, blob, { contentType: 'image/jpeg' })); }
        catch (e) { throw overLimit(e); }
        return path;
      }
      pendingPhotos.add(path);
      await write({ kind: 'upload', path });
      return path;
    },
    // 写真と、その写真を使う記録を、いっしょに端末にあずけてから送る（HOME の写真の入れかえ）。
    // 送っている途中でアプリを閉じても、次に開いたときに続きから送る。写真が送れなければ、記録は変えない。
    // placed：端末にあずけたとき（送る前）に呼ぶ。送れたら（つながらなければ、あずけたままで）写真の場所を返す
    async savePhotoEntry(blob, e, placed) {
      const path = photoPath(needCouple(), uid());
      try { await box.put(path, blob); }
      catch {
        const [bucket, name] = where(path);
        try { ok(await sb.storage.from(bucket).upload(name, blob, { contentType: 'image/jpeg' })); }
        catch (err) { throw overLimit(err, true); }
        await api.saveEntry({ ...e, photo: path });
        placed?.();
        return path;
      }
      pendingPhotos.add(path);
      localUrls.set(path, Promise.resolve(URL.createObjectURL(blob)));   // すぐ出せるように（端末から読みなおさない）
      const { id, ...patch } = { ...e, photo: path };
      const row = id ? null : { id: uuid(), author: uid(), created_at: nowIso(), ...patch, couple_id: needCouple() };
      const sent = write({ kind: 'upload', path }, id ? { kind: 'update', table: 'entries', id, patch, needs: path } : { kind: 'insert', table: 'entries', id: row.id, row, needs: path });
      placed?.();   // write は、端末にあずけるところまでは待たずに進む
      await sent;
      return path;
    },
    // まだ送っていない写真は端末から。アプリでは見た写真を控えておく（cachedPhoto）。ブラウザは署名つきの URL（signedUrl）
    photoUrl(path) {
      if (!path) return Promise.resolve('');
      if (pendingPhotos.has(path) || localUrls.has(path)) return localPhoto(path);
      return photoCache ? cachedPhoto(path) : signedUrl(path);
    },
    // 消すのは自分のフォルダの写真だけ（相手の写真は消せない。「行った！」で相手の写真を差しかえたときは、相手の写真を残す）
    async removePhoto(path, { needs } = {}) {
      if (!path || !inMyFolder(path, uid())) return;
      photoCache?.del(path); cached.delete(path);
      const up = outbox.find((o) => o.kind === 'upload' && o.path === path && !o.sending);
      if (up) {
        outbox = outbox.filter((o) => o !== up); saveOutbox();
        forgetPhoto(path);
        api.onChange?.();
        return;
      }
      await write({ kind: 'removePhoto', path, needs });
    },
  };
  return api;
}
