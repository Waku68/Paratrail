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

/* ---------- ホーム画面のウィジェット（設計書 §7.4） ----------
   アプリでは自作のプラグイン（ios/App/App/WidgetPlugin.swift）。App Group の widget/ に、まとめ（data.json）と縮めた写真（p/<名前>.jpg）を置き、
   ウィジェットを描きなおさせる。ウィジェットはネットにつながず、ここに置いたものだけを使う。呼び方は Apple でサインインと同じ。
   ブラウザにはない（null）。画面のテストだけは、代役の window.Capacitor.Plugins.Widget を使う。
   files()：今置いてある写真の名前。put(name, blob)：写真を置く。save(json, keep)：まとめを書き、keep にない写真を消して描きなおす。clear()：全部消す */
const widgetPlugin = isApp
  ? (P.Widget ?? Object.fromEntries(['files', 'put', 'save', 'clear'].map((m) => [m, (o = {}) => Cap.nativePromise('Widget', m, o)])))
  : (Cap?.Plugins?.Widget ?? null);
export const widgetShelf = widgetPlugin && {
  async files() { return (await within(widgetPlugin.files(), 5000, 'widget files'))?.files || []; },
  async put(name, blob) { await within(widgetPlugin.put({ name, data: await toBase64(blob) }), 15000, 'widget photo'); },
  async save(json, keep) { await within(widgetPlugin.save({ json: JSON.stringify(json), keep }), 10000, 'widget save'); },
  async clear() { await within(widgetPlugin.clear(), 5000, 'widget clear'); },
};

/* ---------- ウィジェットから開いた（paratrail://…） ----------
   ウィジェットをタップすると、その URL でアプリが開く（Info.plist の CFBundleURLTypes）。cb(url) を呼ぶ。
   アプリが閉じていたときは、開いたときの URL（getLaunchUrl）も1回だけ渡す。ブラウザでは何もしない */
export function onOpenUrl(cb) {
  if (!isApp || !P.App) return;
  P.App.addListener('appUrlOpen', (e) => { if (e?.url) cb(e.url); });
  P.App.getLaunchUrl?.().then((r) => { if (r?.url) cb(r.url); }).catch(() => {});
}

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
