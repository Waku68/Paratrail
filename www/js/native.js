// ネイティブの部分の窓口（設計書 §3.5）。アプリの中（Capacitor）ならプラグインを、ブラウザなら Web の代わりを使う。
// 画面のコードはプラグインを直接呼ばずに、ここを通す（check-www.mjs が見る）。
// プラグインは、ネイティブ側が入れる window.Capacitor.Plugins から呼ぶ（ビルドなしの画面には registerPlugin がない。phase0.md #8）。
// 外のリンク（<a href="https://…">）は、Capacitor が Safari か各アプリで開くので、ここには何もない（phase0.md #6）。
const Cap = window.Capacitor;
const isApp = !!Cap?.isNativePlatform?.();
const P = (isApp && Cap.Plugins) || {};

// 返事が来ないまま止まらないように見切る（Phase 0 で、自作のプラグインの返事が来ないことがあった）
const within = (p, ms, what) => Promise.race([p,
  new Promise((_, no) => setTimeout(() => no(new Error(`${what}: no reply in ${ms} ms`)), ms))]);
const msg = (e) => e?.message || String(e);

/* ---------- 小さな設定（色・言語・ボード・NEW!・曲のえらびなおし） ----------
   読むのは localStorage（すぐ読める）。アプリでは書くたびに Preferences にも同じものを書いておき、
   起動のときに localStorage になければ Preferences から戻す（iOS は端末の空きが少ないと、WebView の保存場所を消すことがある）。
   戻すのは、ここを通して書いた paratrail-* だけ。 */
const PREF_PREFIX = 'paratrail-';
const lsGet = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
export const prefs = {
  get: lsGet,
  set(key, value) {
    let ok = true;
    try { localStorage.setItem(key, value); } catch { ok = false; }
    if (isApp) P.Preferences?.set({ key, value }).catch((e) => console.warn(`prefs ${key}: ${msg(e)}`));
    return ok;
  },
  getJSON(key) { try { return JSON.parse(lsGet(key)); } catch { return null; } },
  setJSON(key, value) { return prefs.set(key, JSON.stringify(value)); },
};
async function restorePrefs() {
  const { keys } = await P.Preferences.keys();
  for (const key of keys) {
    if (!key.startsWith(PREF_PREFIX) || lsGet(key) !== null) continue;
    const { value } = await P.Preferences.get({ key });
    if (value != null) try { localStorage.setItem(key, value); } catch { /* 入らなければ、いつもの設定で開く */ }
  }
}
// ほかのモジュールが設定を読む前に戻しておく（設定を読むモジュールは、ここを import している）。
// 戻せなくても、いつもの設定で開く（真っ白にしない）
if (isApp) {
  try { await within(restorePrefs(), 3000, 'restore prefs'); } catch (e) { console.warn(msg(e)); }
}

/* ---------- ファイル ---------- */
// base64 にして、何回かに分けて書く（大きなバックアップを1つの長い文字にしないように）
const CHUNK = 3 * 1024 * 1024;
const toBase64 = (blob) => new Promise((ok, ng) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).slice(String(r.result).indexOf(',') + 1));
  r.onerror = () => ng(r.error);
  r.readAsDataURL(blob);
});
async function writeBlob(path, blob, directory) {
  let uri = '';
  for (let at = 0; at === 0 || at < blob.size; at += CHUNK) {
    const o = { path, data: await toBase64(blob.slice(at, at + CHUNK)), directory, recursive: true };
    if (at === 0) ({ uri } = await P.Filesystem.writeFile(o));
    else await P.Filesystem.appendFile(o);
  }
  return uri;
}
function base64ToBlob(b64, type) {
  const bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/* ---------- 消えては困る書きもの（まだ送っていない書きこみ・最後に取れた内容） ----------
   localStorage に書いたものと同じものを、アプリでは Filesystem の Library にも書く（設計書 §3.5）。
   save(値) は JSON にして書く（null は消す）。書くのは1つずつ順番に。書いている間に何回か書いたら、最後の分だけを書く。
   load() は、localStorage が空だったときに戻すため（なければ null）。ブラウザではどちらも何もしない。 */
export function fileMirror(key) {
  if (!isApp) return { save() {}, load: async () => null };
  const path = `${key}.json`;
  let next, busy = false;   // next：undefined＝書くものなし、null＝消す、文字＝書く
  const pump = async () => {
    busy = true;
    while (next !== undefined) {
      const v = next; next = undefined;
      try {
        if (v === null) await P.Filesystem.deleteFile({ path, directory: 'LIBRARY' }).catch(() => {});
        else await P.Filesystem.writeFile({ path, data: v, directory: 'LIBRARY', encoding: 'utf8' });
      } catch (e) { console.warn(`mirror ${key}: ${msg(e)}`); }
    }
    busy = false;
  };
  return {
    save(value) { next = value === null ? null : JSON.stringify(value); if (!busy) pump(); },
    async load() {
      try { return JSON.parse((await within(P.Filesystem.readFile({ path, directory: 'LIBRARY', encoding: 'utf8' }), 5000, `read ${path}`)).data); }
      catch { return null; }
    },
  };
}

/* ---------- まだ送っていない写真 ----------
   アプリでは Filesystem の Library（<name>/ の下）、ブラウザでは IndexedDB（名前は name）。
   put(k, blob)・get(k)・del(k)。get は、ないときだけ undefined。読めなかったとき（ファイルはあるかもしれない）は投げる
   （まだ送っていない写真を「ない」とみなして捨てないように。送るほうが、あとでもう一度ためす）。 */
const FILE_NOT_FOUND = 'OS-PLUG-FILE-0008';   // Filesystem プラグインの「ファイルがない」（文は端末の言語で変わることがあるので、番号で見る）
export function blobBox(name) {
  if (isApp) {
    const at = (k) => ({ path: `${name}/${k}`, directory: 'LIBRARY' });
    return {
      put: (k, blob) => writeBlob(at(k).path, blob, 'LIBRARY'),
      get: async (k) => {
        let res;
        try { res = await within(P.Filesystem.readFile(at(k)), 15000, 'read photo'); }   // 名前（ふたりと自分の ID）はログに出さない
        catch (e) { if (e?.code === FILE_NOT_FOUND) return undefined; throw e; }
        return base64ToBlob(res.data, 'image/jpeg');
      },
      del: (k) => P.Filesystem.deleteFile(at(k)).catch(() => {}),
    };
  }
  let dbp;
  const open = () => (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('blobs');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction('blobs', mode);
      const req = fn(t.objectStore('blobs'));
      t.oncomplete = () => res(req.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  };
  return {
    put: (k, v) => run('readwrite', (s) => s.put(v, k)),
    get: (k) => run('readonly', (s) => s.get(k)),
    del: (k) => run('readwrite', (s) => s.delete(k)),
  };
}

/* ---------- 見た写真の控え（Service Worker の写真の控えのかわり。設計書 §3.5） ----------
   アプリでは Filesystem の Cache（photos/ の下）に置き、convertFileSrc の URL で画面に出す（ファイルから直接読むので、メモリにためない）。
   Cache は端末の空きが少ないと iOS に消されるが、そのときはまた取ってくる。
   写真は置き場の名前（path）ごとに中身が変わらないので、名前で覚える。
   get(path)：あれば URL、なければ null。put(path, blob)：書いて URL。del(path)・clear()。ブラウザでは null（ブラウザのキャッシュにまかせる） */
const PHOTO_DIR = 'photos';
export const photoCache = isApp && Cap.convertFileSrc ? {
  async get(path) {
    try {
      const st = await within(P.Filesystem.stat({ path: `${PHOTO_DIR}/${path}`, directory: 'CACHE' }), 3000, 'stat photo');
      return st.size > 0 ? Cap.convertFileSrc(st.uri) : null;
    } catch { return null; }
  },
  put: async (path, blob) => Cap.convertFileSrc(await writeBlob(`${PHOTO_DIR}/${path}`, blob, 'CACHE')),
  del: (path) => P.Filesystem.deleteFile({ path: `${PHOTO_DIR}/${path}`, directory: 'CACHE' }).catch(() => {}),
  clear: () => P.Filesystem.rmdir({ path: PHOTO_DIR, directory: 'CACHE', recursive: true }).catch(() => {}),
} : null;

/* ---------- ログインの状態（supabase-js の auth.storage） ----------
   アプリでは Preferences にだけ置く。ブラウザでは null（supabase-js のいつもどおり localStorage） */
export const authStorage = isApp ? {
  getItem: async (key) => (await P.Preferences.get({ key })).value,
  setItem: (key, value) => P.Preferences.set({ key, value }),
  removeItem: (key) => P.Preferences.remove({ key }),
} : null;

/* ---------- Apple でサインイン（設計書 §5.2。phase2.md の 11） ----------
   アプリでは自作のプラグイン（ios/App/App/AppleSignInPlugin.swift）。ネイティブ側が入れる Plugins.AppleSignIn か、なければ nativePromise で呼ぶ（phase0.md #8）。
   ブラウザにはない（null）。画面のテストだけは、代役の window.Capacitor.Plugins.AppleSignIn を入れて使う（isNativePlatform はないので、ほかはブラウザのまま）。
   nonce は Apple にそのまま渡す値（store.js がハッシュにしたもの）。答えは { idToken, authorizationCode?, givenName?, familyName?, fullName? }、やめたときは null。
   シートを開いたまま考えている（パスワードを打っている）こともあるので、すぐには見切らない */
const appleAuth = isApp
  ? (P.AppleSignIn ?? { authorize: (o) => Cap.nativePromise('AppleSignIn', 'authorize', o) })
  : (Cap?.Plugins?.AppleSignIn ?? null);
export const appleSignIn = appleAuth && (async ({ nonce, scopes }) => {
  try { return await within(appleAuth.authorize({ nonce, scopes }), 5 * 60000, 'apple sign-in'); }
  catch (e) { if (e?.code === 'CANCELED') return null; throw e; }
});

/* ---------- ホーム画面のアイコン（設定の APP ICON） ----------
   アプリでは自作のプラグイン（ios/App/App/AppIconPlugin.swift）。呼び方は Apple でサインインと同じ。
   ブラウザでは変えられないので null（設定に出さない）。画面のテストだけは、代役の window.Capacitor.Plugins.AppIcon を使う。
   id は theme.js の PRESETS の id。original がいつものアイコン（プラグインには null）、ほかは Assets.xcassets の AppIcon-<色>
   （名前は project.yml・check.yml・scripts/icon/make.py と同じ）。
   切りかえるたびに iOS が知らせを出すので、ユーザーがえらんだときだけ set を呼ぶ（テーマを変えたときに勝手に変えない） */
export const APP_ICONS = { original: null, peach: 'AppIcon-Peach', lemon: 'AppIcon-Lemon', mint: 'AppIcon-Mint', sky: 'AppIcon-Sky', lavender: 'AppIcon-Lavender' };
const iconPlugin = isApp
  ? (P.AppIcon ?? { get: () => Cap.nativePromise('AppIcon', 'get', {}), set: (o) => Cap.nativePromise('AppIcon', 'set', o) })
  : (Cap?.Plugins?.AppIcon ?? null);
const iconId = (name) => Object.keys(APP_ICONS).find((id) => APP_ICONS[id] === (name || null)) ?? 'original';
export const appIcon = iconPlugin && {
  // 今のアイコンの id。切りかえられない端末・読めなかったときは null
  async get() {
    try { const r = await within(iconPlugin.get(), 3000, 'app icon'); return r?.supported === false ? null : iconId(r?.name); }
    catch (e) { console.warn(msg(e)); return null; }
  },
  // 切りかえる（iOS の知らせを閉じるまで待つことがあるので、長めに待つ）。失敗したら投げる
  async set(id) {
    if (!(id in APP_ICONS)) throw new Error(`app icon ${id}`);
    await within(iconPlugin.set({ name: APP_ICONS[id] }), 30000, 'app icon');
  },
};

/* ---------- アプリ内課金（設計書 D1。docs/purchase.md） ----------
   アプリでは自作のプラグイン（ios/App/App/StorePlugin.swift。StoreKit 2）。呼び方は Apple でサインインと同じ。
   ブラウザでは買えないので null（画面は「iPhone のアプリで」と出す）。画面のテストだけは、代役の window.Capacitor.Plugins.Store を使う。
   取引は { jws, transactionId, productId, revoked }。jws（Apple の署名つきの中身）はサーバー（verify-purchase）に渡すだけで、ログに出さない。
   買うときと復元はシートを開いたまま考えていることがあるので、すぐには見切らない */
const storePlugin = isApp
  ? (P.Store ?? {
    products: (o) => Cap.nativePromise('Store', 'products', o), purchase: (o) => Cap.nativePromise('Store', 'purchase', o),
    entitlements: () => Cap.nativePromise('Store', 'entitlements', {}), restore: () => Cap.nativePromise('Store', 'restore', {}),
    finish: (o) => Cap.nativePromise('Store', 'finish', o),
    // 知らせ（イベント）は nativeCallback で聞く（届かなくても、開いたときに entitlements でもう一度送るので困らない）
    addListener: (eventName, cb) => Cap.nativeCallback?.('Store', 'addListener', { eventName }, cb),
  })
  : (Cap?.Plugins?.Store ?? null);
export const storeKit = storePlugin && {
  // 値段など（{ id, displayPrice, displayName }）。読めなければ null
  async product(id) {
    try { return (await within(storePlugin.products({ ids: [id] }), 15000, 'store products'))?.products?.[0] ?? null; }
    catch (e) { console.warn('store products:', msg(e)); return null; }
  },
  // { status: 'purchased', jws, transactionId, productId } ／ { status: 'cancelled' } ／ { status: 'pending' }。失敗したら投げる
  purchase: (id, appAccountToken) => within(storePlugin.purchase({ id, appAccountToken }), 10 * 60000, 'store purchase'),
  // 今持っている購入（サインインを聞かない）。読めなければ空
  async entitlements() {
    try { return (await within(storePlugin.entitlements(), 15000, 'store entitlements'))?.transactions ?? []; }
    catch (e) { console.warn('store entitlements:', msg(e)); return []; }
  },
  // 購入を復元（App Store と合わせてから、今持っている購入）。やめたら null。失敗したら投げる
  async restore() {
    try { return (await within(storePlugin.restore(), 10 * 60000, 'store restore'))?.transactions ?? []; }
    catch (e) { if (e?.code === 'CANCELED') return null; throw e; }
  },
  finish: (transactionId) => within(storePlugin.finish({ transactionId }), 15000, 'store finish').catch((e) => console.warn('store finish:', msg(e))),
  // アプリの外で決まった取引（保護者の承認・途中で止まった購入）を受けとる
  onTransaction(cb) { storePlugin.addListener?.('transaction', cb); },
};

/* ---------- 曲を流す（設計書 §8.4） ----------
   アプリでは自作の MusicPlugin.swift。契約していて許可した人は全曲、ほかの人は試聴。ブラウザでは流せないので null（画面はボタンを出さない）。
   画面のテストだけは、代役の window.Capacitor.Plugins.Music を使う */
const musicPlugin = isApp
  ? (P.Music ?? {
    ...Object.fromEntries(['status', 'connect', 'play', 'pause', 'resume', 'stop'].map((m) => [m, (o) => Cap.nativePromise('Music', m, o || {})])),
    addListener: (eventName, cb) => Cap.nativeCallback?.('Music', 'addListener', { eventName }, cb),
  })
  : (Cap?.Plugins?.Music ?? null);
export const musicPlayer = musicPlugin && {
  // { auth: 'authorized'・'notDetermined'・'denied', full, region }。許可は聞かない。読めなければ、まだ聞いていないのと同じ
  async status() {
    try { return await within(musicPlugin.status(), 15000, 'music status'); } catch (e) { console.warn('music status:', msg(e)); return { auth: 'notDetermined', full: false, region: '' }; }
  },
  connect: () => within(musicPlugin.connect(), 10 * 60000, 'music connect'),   // iOS の許可の窓を出す
  // { mode: 'full'・'preview' }。次の曲を押して取りやめになったら null。失敗したら投げる
  async play(id, preview) {
    try { return await within(musicPlugin.play({ id, ...(preview ? { preview } : {}) }), 30000, 'music play'); } catch (e) { if (e?.code === 'CANCELED') return null; throw e; }
  },
  pause: () => within(musicPlugin.pause(), 5000, 'music pause'),
  resume: () => within(musicPlugin.resume(), 15000, 'music resume'),
  stop: () => within(musicPlugin.stop(), 5000, 'music stop').catch((e) => console.warn('music stop:', msg(e))),
  onState(cb) { musicPlugin.addListener?.('state', cb); },   // { playing, time, duration, ended, failed? }
};

/* ---------- 振動（設計書 §3.8。効果音はつけない） ----------
   Apple の用意した型だけを使う。haptic(型)：
   select＝えらんだ（気分の5段階）、lift＝ボードの写真の長押し・動かしはじめ、drop＝ボードの写真を置いた、
   done＝できた（保存・送信・ふたりになれた・記念日）、fail＝だめ（操作に失敗して知らせを出した）。
   アプリでは公式の Haptics（@capacitor/haptics）。ブラウザでは何もしない（iPhone の Safari には Vibration API がない）。
   画面のテストだけは、代役の window.Capacitor.Plugins.Haptics を使う。
   この端末の設定（paratrail-haptics）がオフなら出さない。iOS の「システムの触覚」がオフなら、呼んでも iOS が出さない（アプリからは読めない）。
   プラグインの vibrate は型ではなく、iOS の設定も見ないので使わない。振動は飾りなので待たずに呼び、失敗はログにだけ残す */
const HAPTICS_KEY = 'paratrail-haptics';
const hapticsPlugin = isApp ? (P.Haptics ?? null) : (Cap?.Plugins?.Haptics ?? null);
const HAPTIC = {
  select: async (p) => { await p.selectionStart(); await p.selectionChanged(); await p.selectionEnd(); },
  lift: (p) => p.impact({ style: 'MEDIUM' }),
  drop: (p) => p.impact({ style: 'LIGHT' }),
  done: (p) => p.notification({ type: 'SUCCESS' }),
  fail: (p) => p.notification({ type: 'ERROR' }),
};
// 設定の「振動」。振動できないとき（ブラウザ）は null（設定に出さない）。はじめはオン
export const haptics = hapticsPlugin && {
  on: () => prefs.get(HAPTICS_KEY) !== 'off',
  set: (on) => prefs.set(HAPTICS_KEY, on ? 'on' : 'off'),
};
export function haptic(kind) {
  if (!hapticsPlugin || prefs.get(HAPTICS_KEY) === 'off') return;
  if (!HAPTIC[kind]) { console.warn(`haptic: ${kind}?`); return; }
  (async () => HAPTIC[kind](hapticsPlugin))().catch((e) => console.warn(`haptic ${kind}: ${msg(e)}`));
}

/* ---------- 通知（APNs。@capacitor/push-notifications。設計書 §6.1） ----------
   status()：許可（granted・denied・prompt）。ask()：まだ聞いていなければ iOS の窓を出して、答えを返す。
   token()：この端末の宛先（毎回 iOS に聞く。変わることがある）。off()：この端末で受けとるのをやめる（ネットがなくても効く）。
   宛先はログに出さない。ブラウザでは null（設定に出さない） */
const pushPlugin = isApp ? (P.PushNotifications ?? null) : null;
const permission = (r) => (r?.receive === 'granted' || r?.receive === 'denied' ? r.receive : 'prompt');
let tokenWaiters = null;
async function pushToken() {
  if (!tokenWaiters) {
    tokenWaiters = new Set();
    const done = (fn) => (v) => { for (const w of [...tokenWaiters]) w[fn](v); tokenWaiters.clear(); };
    await pushPlugin.addListener('registration', (t) => done('ok')(String(t.value)));
    await pushPlugin.addListener('registrationError', (e) => done('no')(new Error(`push: ${e?.error || 'registration failed'}`)));
  }
  const got = new Promise((ok, no) => tokenWaiters.add({ ok, no }));
  got.catch(() => {});   // register が先に失敗したとき、受け手のないエラーにしない
  await pushPlugin.register();
  return within(got, 15000, 'push token');
}
export const push = pushPlugin && {
  status: async () => permission(await pushPlugin.checkPermissions()),
  ask: async () => permission(await pushPlugin.requestPermissions()),
  token: pushToken,
  off: () => pushPlugin.unregister(),
};

/* ---------- ファイルを外に出す（バックアップ・日数の画像） ----------
   アプリでは Cache に書いて共有シートを出す（「ファイルに保存」「画像を保存」などをえらべる）。前に出したファイルは、次に出すときに消す。
   ブラウザでは、webShare のときは共有シート（iPhone の Safari。タップしてすぐに呼ぶこと）、できなければダウンロード。
   共有シートを閉じた（やめた）ときは、何もせずに終わる。 */
const SHARE_DIR = 'share';
export async function shareFile(blob, name, { webShare = false } = {}) {
  if (isApp) {
    await P.Filesystem.rmdir({ path: SHARE_DIR, directory: 'CACHE', recursive: true }).catch(() => {});
    const uri = await writeBlob(`${SHARE_DIR}/${name}`, blob, 'CACHE');
    try { await P.Share.share({ files: [uri] }); } catch (e) { if (!/cancel/i.test(msg(e))) throw e; }
    return;
  }
  if (webShare) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') throw e; }
      return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
}

/* ---------- 文を外に送る（招待コード） ----------
   アプリでは共有シート（Share）。ブラウザでは Web Share（タップしてすぐに呼ぶこと。間に await があると出せない）、なければコピー。
   'shared'・'copied'・null（やめた・できなかった）を返す */
export async function shareText(text) {
  if (isApp) {
    try { await P.Share.share({ text }); return 'shared'; } catch (e) { if (/cancel/i.test(msg(e))) return null; throw e; }
  }
  if (navigator.share) {
    try { await navigator.share({ text }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return null; /* 出せなかった：コピーにする */ }
  }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { return null; }
}

/* ---------- 受け取り箱（共有シートで届いたもの。InboxPlugin.swift） ----------
   list：新しい順の { id, urls, texts, title, places: [{ name, placeId }], images: [{ path, takenAt, latitude, longitude }] }。
   photo：写真の中身、photoUrl：画面に出す URL。ブラウザには共有シートがないので null */
const inboxPlugin = isApp && P.Inbox;
export const inbox = inboxPlugin ? {
  list: async () => (await within(inboxPlugin.list(), 8000, 'inbox list')).items,
  remove: (id) => within(inboxPlugin.remove({ id }), 8000, 'inbox remove'),
  photoUrl: (im) => Cap.convertFileSrc(im.path),
  photo: async (im) => { const r = await fetch(Cap.convertFileSrc(im.path)); if (!r.ok) throw new Error(`photo ${r.status}`); return r.blob(); },
} : null;

/* ---------- ウィジェット（WidgetsPlugin.swift。中身を作るのは widget.js） ----------
   files：もう置いてある写真の名前。put：写真を置く。save：まとめ（JSON の文字）を置き、keep にない写真を消して、ウィジェットを描きなおす。
   clear：全部消す。ブラウザにはウィジェットがないので null */
const widgetsPlugin = isApp && P.Widgets;
export const widgets = widgetsPlugin ? {
  files: async () => (await within(widgetsPlugin.files(), 8000, 'widget files')).files,
  put: async (file, blob) => within(widgetsPlugin.put({ file, data: await toBase64(blob) }), 15000, 'widget photo'),
  save: (summary, keep) => within(widgetsPlugin.save({ summary, keep }), 8000, 'widget save'),
  turn: () => within(widgetsPlugin.turn(), 8000, 'widget turn'),
  clear: () => within(widgetsPlugin.clear(), 8000, 'widget clear'),
} : null;

/* ---------- アプリの版（ログの画面に出す） ----------
   アプリでは { version, build }（App.getInfo）。ブラウザ・取れなかったときは null */
export async function appInfo() {
  if (!isApp || !P.App?.getInfo) return null;
  try { const { version, build } = await within(P.App.getInfo(), 3000, 'app info'); return { version, build }; } catch { return null; }
}

/* ---------- 前に出た／裏に回った ----------
   アプリでは App の resume／pause（ホーム画面から戻ってきた・ホーム画面に出た）、ブラウザでは visibilitychange。
   cb(true) が前に出たとき、cb(false) が裏に回ったとき */
export function onAppState(cb) {
  if (isApp && P.App) {
    P.App.addListener('resume', () => cb(true));
    P.App.addListener('pause', () => cb(false));
    return;
  }
  document.addEventListener('visibilitychange', () => cb(document.visibilityState === 'visible'));
}
