// Phase 0 の確かめ。アプリの中（Capacitor）で、設計書の「未確認」を1つずつ試す。
// ブラウザ（Windows の Chrome）でも開けるが、ネイティブの部分は「ない」と出る。
import { logText, onLog, clearLog } from './log.js';

const Cap = window.Capacitor;
const native = !!Cap?.isNativePlatform?.();
const P = Cap?.Plugins || {};

const $ = (sel, root = document) => root.querySelector(sel);
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}
function report(id, status, text) {
  $(`#${id} .results`)?.append(h('li', { class: status }, text));
  console.log(`[${id}] ${status === 'ok' ? 'OK' : status === 'ng' ? 'NG' : '--'} ${text}`);
}
const ok = (id, t) => report(id, 'ok', t);
const ng = (id, t) => report(id, 'ng', t);
const info = (id, t) => report(id, 'info', t);
const errText = (e) => (e && (e.message || e.error || e.status)) || String(e);

function loadScript(src, { crossOrigin = false } = {}) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    if (crossOrigin) s.crossOrigin = 'anonymous';
    s.onload = res;
    s.onerror = () => rej(new Error(`読みこめませんでした：${src}`));
    document.head.append(s);
  });
}
async function waitFor(test, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (test()) return true; await new Promise((r) => setTimeout(r, 100)); }
  return false;
}

// ビルドのときだけ入る設定（MapKit・MusicKit の短い期限のトークン）。リポジトリには入っていない
let cfg = {};
try { cfg = (await import('./phase0-config.js')).default || {}; } catch { cfg = {}; }

/* ---------- ビルドの情報 ---------- */
(async () => {
  const parts = [native ? `アプリ（${Cap.getPlatform()}）` : 'ブラウザ'];
  try { if (P.App) { const i = await P.App.getInfo(); parts.push(`版 ${i.version}（${i.build}）`); } } catch { /* なくてもいい */ }
  parts.push(cfg.builtAt ? `トークン：${cfg.builtAt} に作成` : 'トークン：なし');
  $('#build').textContent = parts.join('・');
})();

/* ---------- 1. 環境 ---------- */
async function env() {
  const id = 'env';
  info(id, `isNativePlatform：${native}`);
  (window.isSecureContext ? ok : ng)(id, `安全な文脈（isSecureContext）：${window.isSecureContext}`);
  try { const u = crypto.randomUUID(); ok(id, `crypto.randomUUID：${u.slice(0, 8)}…`); } catch (e) { ng(id, `crypto.randomUUID：${errText(e)}`); }
  try { localStorage.setItem('paratrail-check', '1'); (localStorage.getItem('paratrail-check') === '1' ? ok : ng)(id, 'localStorage'); } catch (e) { ng(id, `localStorage：${errText(e)}`); }
  try {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('paratrail-check', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    await new Promise((res, rej) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(new Blob(['x']), 'b'); t.oncomplete = res; t.onerror = () => rej(t.error); });
    const got = await new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get('b'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    (got instanceof Blob ? ok : ng)(id, 'IndexedDB（Blob を入れて出す）');
  } catch (e) { ng(id, `IndexedDB：${errText(e)}`); }
  ('caches' in window ? ok : ng)(id, 'Cache API（caches）');
  (CSS.supports('overflow', 'clip') ? ok : ng)(id, 'CSS overflow: clip');
  (typeof structuredClone === 'function' ? ok : ng)(id, 'structuredClone');
  (typeof HTMLDialogElement === 'function' ? ok : ng)(id, '<dialog>');
  try {
    const c = document.createElement('canvas'); c.width = 4; c.height = 3;
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg'));
    const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    ok(id, `createImageBitmap（向きの指定つき）：${bmp.width}×${bmp.height}`);
  } catch (e) { ng(id, `createImageBitmap：${errText(e)}`); }
  try {
    const r = await fetch('https://ja.wikipedia.org/w/api.php?action=query&format=json&origin=*&meta=siteinfo');
    (r.ok ? ok : ng)(id, `Wikipedia に端末から聞ける（CORS）：${r.status}`);
  } catch (e) { ng(id, `Wikipedia に端末から聞ける：${errText(e)}`); }
}

/* ---------- 2. 消えない保存場所 ---------- */
async function store() {
  const id = 'store';
  if (!P.Preferences || !P.Filesystem) { ng(id, 'プラグインがありません（ブラウザでは使えません）'); return; }
  try {
    const v = `t${Date.now()}`;
    await P.Preferences.set({ key: 'paratrail-check', value: v });
    const { value } = await P.Preferences.get({ key: 'paratrail-check' });
    (value === v ? ok : ng)(id, 'Preferences（小さな設定）');
  } catch (e) { ng(id, `Preferences：${errText(e)}`); }
  try {
    const text = JSON.stringify({ at: new Date().toISOString() });
    await P.Filesystem.writeFile({ path: 'paratrail-check.json', data: text, directory: 'LIBRARY', encoding: 'utf8' });
    const r = await P.Filesystem.readFile({ path: 'paratrail-check.json', directory: 'LIBRARY', encoding: 'utf8' });
    (r.data === text ? ok : ng)(id, 'Filesystem（Library に書いて読む）');
  } catch (e) { ng(id, `Filesystem：${errText(e)}`); }
}

/* ---------- 3. 共有（画像を保存） ---------- */
async function share() {
  const id = 'share';
  const c = document.createElement('canvas'); c.width = 600; c.height = 600;
  const g = c.getContext('2d');
  g.fillStyle = '#F2C4CE'; g.fillRect(0, 0, 600, 600);
  g.strokeStyle = '#1F2A44'; g.lineWidth = 14; g.lineCap = 'round';
  g.beginPath(); g.moveTo(90, 470); g.bezierCurveTo(200, 300, 380, 300, 510, 130); g.stroke();
  g.beginPath(); g.moveTo(130, 500); g.bezierCurveTo(240, 330, 420, 330, 540, 160); g.stroke();
  g.fillStyle = '#1F2A44'; g.font = 'bold 48px sans-serif'; g.fillText('PARATRAIL', 160, 560);
  const dataUrl = c.toDataURL('image/png');
  try {
    if (P.Filesystem && P.Share) {
      const { uri } = await P.Filesystem.writeFile({ path: 'paratrail-phase0.png', data: dataUrl.split(',')[1], directory: 'CACHE' });
      await P.Share.share({ title: 'Paratrail', files: [uri] });
      ok(id, '共有シートを出せた（保存できたかは目で確かめる）');
    } else if (navigator.share) {
      const blob = await (await fetch(dataUrl)).blob();
      await navigator.share({ files: [new File([blob], 'paratrail-phase0.png', { type: 'image/png' })] });
      ok(id, '共有シート（ブラウザ）');
    } else ng(id, '共有できません（このブラウザ）');
  } catch (e) { ng(id, `共有：${errText(e)}`); }
}

/* ---------- 5. 通知 ---------- */
let pushToken = '';
async function push() {
  const id = 'push';
  const PN = P.PushNotifications;
  if (!PN) { ng(id, '通知のプラグインがありません（ブラウザでは使えません）'); return; }
  try {
    await PN.removeAllListeners();
    await PN.addListener('registration', (t) => { pushToken = t.value; ok(id, `宛先をもらえた（${t.value.length} 文字）。COPY TOKEN で写せます`); });
    await PN.addListener('registrationError', (e) => ng(id, `宛先をもらえませんでした：${errText(e)}`));
    await PN.addListener('pushNotificationReceived', (n) => ok(id, `アプリを開いているときに受け取った：${n.title || ''} ${n.body || ''}`));
    const perm = await PN.requestPermissions();
    info(id, `許可：${perm.receive}`);
    if (perm.receive === 'granted') await PN.register();
  } catch (e) { ng(id, `通知：${errText(e)}`); }
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 下の方法で */ }
  const ta = h('textarea', {}, text); document.body.append(ta); ta.select();
  const done = document.execCommand('copy'); ta.remove(); return done;
}
async function copyToken() {
  if (!pushToken) { ng('push', '先に ALLOW & GET TOKEN を押してください'); return; }
  (await copyText(pushToken) ? ok : ng)('push', '宛先をコピー');
}

/* ---------- 6. 共有シートの受け取り ---------- */
// 自作のプラグイン。Capacitor.registerPlugin は @capacitor/core の JS が入れる関数で、ビルドなしのこの画面には無い。
// そのため、ネイティブ側が入れる Capacitor.Plugins.Inbox を使い、なければ nativePromise で直接呼ぶ。
const Inbox = !native ? null : (Cap.Plugins?.Inbox ?? {
  list: (o = {}) => Cap.nativePromise('Inbox', 'list', o),
  remove: (o = {}) => Cap.nativePromise('Inbox', 'remove', o),
});
// ログにはリンクのホスト名だけ出す（どのアプリのものかわかれば十分）
const hostOf = (u) => { try { return new URL(u).host || '?'; } catch { return '?'; } };
async function inbox() {
  const box = $('#inbox .inbox-list');
  if (!Inbox) { box.replaceChildren(h('p', { class: 'muted' }, '受け取り箱はアプリの中だけで使えます')); return; }
  console.log('[inbox] -- 読みにいきます');
  try {
    // 返事が来ないまま止まることがあるので、5 秒で見切る（そのときはログに NG を残す）
    const { items, appGroup, trace = '' } = await Promise.race([
      Inbox.list(),
      new Promise((_, no) => setTimeout(() => no(new Error('5 秒待っても返事がありません（アプリの中の部品が動いていないかも）')), 5000)),
    ]);
    console.log(`[inbox] OK ${items.length} 件`);
    if (appGroup === false) console.error('[inbox] NG 共有シートの部品と共有するフォルダ（App Group）が使えません');
    else if (appGroup) console.log('[inbox] OK 共有シートの部品と共有するフォルダ（App Group）が使える');
    // 共有シートの部品がどこまで進んだか（最後の 20 行）。何もなければ、部品は一度も記録を書けていない
    const steps = trace.trim().split('\n').filter(Boolean).slice(-20);
    console.log(`[share-ext] -- 共有シートの部品の記録：${steps.length ? `${steps.length} 行` : 'なし'}`);
    for (const s of steps) console.log(`[share-ext] ${s}`);
    if (!items.length) { box.replaceChildren(h('p', { class: 'muted' }, 'まだ何もありません。ほかのアプリから「共有 → Paratrail」をしてみてください。')); return; }
    box.replaceChildren(...items.map((it) => h('div', { class: 'inbox-item' },
      h('b', {}, it.createdAt),
      h('div', { class: 'muted' }, `種類：${[...new Set(it.types)].join(', ')}`),
      (it.places || []).map((p) => h('div', {}, `場所：${p.name || '(名前なし)'}・${p.latitude.toFixed(5)}, ${p.longitude.toFixed(5)}${p.address ? `・${p.address}` : ''}${p.url ? `・${p.url}` : ''}`)),
      it.urls.map((u) => h('div', {}, `URL：${u}`)),
      it.texts.map((t) => h('div', {}, `文字：${t}`)),
      it.vcards.map((v) => h('pre', { class: 'log-view' }, v.slice(0, 1200))),
      it.images.map((im) => h('div', {},
        h('img', { src: Cap.convertFileSrc(im.path), alt: '' }),
        h('div', { class: 'muted' }, `${im.width}×${im.height}・撮った日時：${im.takenAt || 'なし'}・場所：${im.latitude != null ? `${im.latitude.toFixed(5)}, ${im.longitude.toFixed(5)}` : 'なし'}`))),
      h('button', { class: 'ghost', onclick: async () => { await Inbox.remove({ id: it.id }); inbox(); } }, 'REMOVE'))));
    // どのアプリが何を渡したかを、ログにも残す（あとで設計に書き戻すため）
    for (const it of items) console.log(`[inbox] types=${[...new Set(it.types)].join(',')} hosts=${it.urls.map(hostOf).join(',') || '-'} places=${(it.places || []).length} urls=${it.urls.length} texts=${it.texts.length} vcards=${it.vcards.length} images=${it.images.length}`);
  } catch (e) { box.replaceChildren(h('p', {}, `読めませんでした：${errText(e)}`)); console.error(`[inbox] NG 読めませんでした：${errText(e)}`); }
}

/* ---------- 7. 地図（MapKit JS） ---------- */
let mapLoaded = false;
async function map() {
  const id = 'map';
  if (mapLoaded) return;
  if (!cfg.mapkitToken) { ng(id, 'トークンがありません（TestFlight 用のビルドでだけ入ります）'); return; }
  try {
    await loadScript('https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.js', { crossOrigin: true });
    ok(id, 'MapKit JS を読みこめた');
  } catch (e) { ng(id, errText(e)); return; }
  mapLoaded = true;
  const mk = window.mapkit;
  mk.addEventListener('configuration-change', (e) => info(id, `設定：${e.status}`));
  mk.addEventListener('error', (e) => ng(id, `エラー：${e.status}`));
  mk.init({ authorizationCallback: (done) => done(cfg.mapkitToken), language: 'ja' });
  const box = $('#map .map-box');
  box.classList.add('on');
  const center = new mk.Coordinate(35.6812, 139.7671);
  const m = new mk.Map(box, { region: new mk.CoordinateRegion(center, new mk.CoordinateSpan(0.25, 0.25)) });
  m.addAnnotation(new mk.MarkerAnnotation(new mk.Coordinate(35.6586, 139.7454), { title: '東京タワー', color: '#1F2A44' }));
  m.addAnnotation(new mk.Annotation(new mk.Coordinate(35.7101, 139.8107), () => h('div', { class: 'pin-test' }, '♥'), { title: '自分で作ったピン' }));
  info(id, '地図とピン2つが見えれば OK（ピンの1つは自分で作った見た目）');
  try {
    const s = new mk.Search({ language: 'ja' });
    s.search('江ノ島水族館', (err, data) => {
      if (err) ng(id, `場所さがし：${errText(err)}`);
      else {
        ok(id, `場所さがし：${data.places.length} 件（${data.places[0]?.name || ''}）`);
        placeAgain(mk, id, data.places[0]);
      }
    });
  } catch (e) { ng(id, `場所さがし：${errText(e)}`); }
}

// Place ID（docs/phase3.md の 2）：さがした場所の ID だけから、もう一度同じ場所を引けるか。
// Apple の規約で、さがした場所の座標は長く保存できない（ID は保存してよい）ので、本番は ID を保存して、見るときに引く
function placeAgain(mk, id, first) {
  if (!first?.id) { ng(id, 'Place ID：さがした場所に ID がない'); return; }
  if (!mk.PlaceLookup) { ng(id, 'Place ID：PlaceLookup がない（MapKit JS の版が古い）'); return; }
  const t0 = performance.now();
  new mk.PlaceLookup({ language: 'ja' }).getPlace(first.id, (err, place) => {
    if (err || !place) { ng(id, `Place ID から引けない：${errText(err)}`); return; }
    const near = Math.abs(place.coordinate.latitude - first.coordinate.latitude) < 0.001 && Math.abs(place.coordinate.longitude - first.coordinate.longitude) < 0.001;
    (near ? ok : ng)(id, `Place ID から引けた：${place.name}（${near ? '同じ場所' : 'ちがう場所'}・${Math.round(performance.now() - t0)} ミリ秒）`);
  });
}

/* ---------- 8. 曲（Apple Music） ---------- */
// Apple Music にログイン（docs/phase3.md の 2）：契約している人が、アプリの中で全部聴けるようになるか。
// 規約で、再生を付けるなら契約者には全曲を流せるようにする決まり。トークンはログに出さない
async function musicLogin() {
  const id = 'music';
  if (!musicReady) { ng(id, '先に SEARCH を押してください'); return; }
  try {
    const mk = await musicReady;
    if (mk.isAuthorized) { info(id, `もうログインしている（試聴だけ：${mk.previewOnly}）`); return; }
    info(id, 'ログインの画面を待っています（出なければ、そのことを教えてください）');
    await mk.authorize();
    (mk.isAuthorized ? ok : ng)(id, `Apple Music のログイン：${mk.isAuthorized ? 'できた' : 'できていない'}（試聴だけ：${mk.previewOnly}）。曲を ▶ で流して、30秒をこえて続くかを見る`);
  } catch (e) { ng(id, `Apple Music のログイン：${errText(e)}`); }
}
let musicReady = null;
async function music() {
  const id = 'music';
  const list = $('#music .music-list');
  const q = $('#music-q').value.trim();
  if (!q) return;
  if (!cfg.musicToken) { ng(id, 'トークンがありません（TestFlight 用のビルドでだけ入ります）'); return; }
  const sf = 'jp';
  // 1) アプリの中から Apple Music API を直接呼べるか（CORS）。本番は Supabase の関数を通す予定なので、だめでもよい
  try {
    const r = await fetch(`https://api.music.apple.com/v1/catalog/${sf}/search?types=songs&limit=3&term=${encodeURIComponent(q)}`,
      { headers: { Authorization: `Bearer ${cfg.musicToken}` } });
    (r.ok ? ok : ng)(id, `API を端末から直接：${r.status}`);
  } catch (e) { info(id, `API を端末から直接は呼べない（${errText(e)}）`); }
  // 2) MusicKit JS
  try {
    musicReady ??= (async () => {
      await loadScript('https://js-cdn.music.apple.com/musickit/v3/musickit.js');
      if (!(await waitFor(() => window.MusicKit?.configure, 10000))) throw new Error('MusicKit が用意できませんでした');
      await window.MusicKit.configure({ developerToken: cfg.musicToken, app: { name: 'Paratrail', build: '0.0.1' } });
      return window.MusicKit.getInstance();
    })();
    const mk = await musicReady;
    ok(id, `MusicKit JS を使える（ログイン：${mk.isAuthorized}・試聴だけ：${mk.previewOnly}）`);
    const res = await mk.api.music(`/v1/catalog/${sf}/search`, { term: q, types: 'songs', limit: 5 });
    const songs = res?.data?.results?.songs?.data || [];
    ok(id, `さがせた：${songs.length} 曲`);
    list.replaceChildren(...songs.map((s) => {
      const a = s.attributes || {};
      const art = a.artwork?.url?.replace('{w}', '128').replace('{h}', '128');
      return h('div', { class: 'song' },
        h('img', { src: art || '', alt: '' }),
        h('div', {},
          h('b', {}, a.name || ''), h('div', { class: 'muted' }, `${a.artistName || ''}・ID ${s.id}・試聴の URL：${a.previews?.length ? 'あり' : 'なし'}`),
          h('div', { class: 'row' },
            h('button', { onclick: async () => {
              try {
                await mk.setQueue({ song: s.id, startPlaying: true });
                ok(id, `再生を始めた：${a.name}（音が出たか、何秒で止まるかを見る）`);
              } catch (e) { ng(id, `再生できない：${errText(e)}`); }
            } }, '▶'),
            h('button', { class: 'ghost', onclick: () => { try { mk.stop(); } catch { /* 止まっている */ } } }, '■'),
            a.url && h('a', { href: a.url, target: '_blank', rel: 'noopener' }, 'Apple Music で開く'))));
    }));
  } catch (e) { ng(id, `MusicKit JS：${errText(e)}`); console.error(e); }
}

/* ---------- 9. 振動（設計書 §3.8） ----------
   アプリと同じ道（native.js の haptic）で、型ごとに1回ふるわせる。手でふるえたかを確かめる。
   native.js は押したときに読む（アプリのファイルがこわれていても、この画面のほかのところは動くように）。
   呼んだあとの失敗は、native.js がログ（10.）に出す。iOS の「システムの触覚」がオフかどうかは、アプリからは読めない */
const FEEL = { select: 'えらぶ（気分の5段階）', lift: '持ち上げる（ボードの長押し・動かしはじめ）', drop: '置く（ボードの写真を離した）',
  done: 'できた（保存・送信・ふたりになれた・記念日）', fail: 'だめ（操作に失敗した）' };
const nativeJs = () => import('./native.js');
async function hapticsState() {
  const id = 'haptics';
  if (native) (Cap.isPluginAvailable?.('Haptics') ? ok : ng)(id, `振動のプラグイン（Haptics）：${Cap.isPluginAvailable?.('Haptics') ? 'あり' : 'なし'}`);
  try {
    const n = await nativeJs();
    if (!n.haptics) { ng(id, '振動を使えません（ブラウザか、プラグインが入っていない）'); return; }
    info(id, `アプリの設定の「振動」：${n.haptics.on() ? 'ON' : 'OFF'}`);
  } catch (e) { ng(id, `native.js を読めない：${errText(e)}`); }
}
async function feel(b) {
  const id = 'haptics', kind = b?.dataset.kind;
  let n;
  try { n = await nativeJs(); } catch (e) { ng(id, `native.js を読めない：${errText(e)}`); return; }
  if (!n.haptics) { ng(id, '振動を使えません（ブラウザか、プラグインが入っていない）'); return; }
  if (!n.haptics.on()) { ng(id, 'アプリの設定の「振動」が OFF です（設定 → 振動 → ON）'); return; }
  n.haptic(kind);
  info(id, `${kind}：${FEEL[kind] || '?'}。ふるえたかを手で確かめる`);
}

/* ---------- 10. ログ ---------- */
const logView = $('#log .log-view');
const paintLog = () => { logView.textContent = logText(); logView.scrollTop = logView.scrollHeight; };
onLog(paintLog);
paintLog();
async function copyLog() { (await copyText(logText()) ? ok : ng)('env', 'ログをコピー'); }
async function shareLog() {
  try { if (P.Share) await P.Share.share({ title: 'Paratrail log', text: logText() }); else if (navigator.share) await navigator.share({ text: logText() }); } catch (e) { console.warn(errText(e)); }
}

/* ---------- ボタン ---------- */
const RUN = { store, share, push, copyToken, inbox, map, music, musicLogin, feel, copyLog, shareLog, clearLog };
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('button[data-run]');
  if (!b) return;
  b.disabled = true;
  try { await RUN[b.dataset.run]?.(b); } catch (e) { console.error(e); } finally { b.disabled = false; }
});
// 共有シートから戻ってきたら、受け取り箱を読みなおす
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Inbox) inbox(); });
console.log(`[phase0] start native=${native}`);
// 自作のプラグイン（受け取り箱）がネイティブ側に登録されているか
if (native) console.log(`[inbox] -- 受け取り箱のプラグイン：${Cap.isPluginAvailable?.('Inbox') ? 'あり' : 'なし'}`);
env();
hapticsState();
