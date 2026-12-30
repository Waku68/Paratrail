// SETTINGS：ふたりのカード（名前。ログインありなら、付き合いはじめた日・写真の枚数）／相手がいないときの招待コード・解除したふたり／
// この端末だけの設定（下のタブ・色のテーマ・アイコン・ボード・言語・振動）／バックアップ・ツアーをもう一度・ログアウト。
// いちばん下にペアを解除・アカウントを削除と、LOG の画面へのリンク。ペアのまわりは pages/pair.js
import { h } from '../dom.js';
import { lang, setLang, T, Tn } from '../i18n.js';
import { why } from '../errors.js';
import { today } from '../dates.js';
import { store, data, me, nameOf, partner, startDate, fromOne, dayCount } from '../state.js';
import { ask, notice, btnLabel } from '../ask.js';
import { localKey } from '../store.js';
import { morePhotos } from '../photos.js';
import { cleanBackup } from '../backup-rows.js';
import * as theme from '../theme.js';
import { boardLook, setBoardLook } from '../cork.js';
import { act, refresh, draw, drawTabs, tabIcon, pageNav, pageHead, start } from '../shell.js';
import { CHOICES, isTab, midTabs, pickTab } from '../tabs.js';
import { scopeTag } from '../scope.js';
import { openSheet, closeSheet } from '../sheet.js';
import { shareFile, appIcon, haptics, haptic, storeKit } from '../native.js';
import { inviteItem, startCell, startUndo, unpairParts, closedBlock, deleteParts } from './pair.js';
import { legalLinks, salesLink } from '../links.js';
import { announcementList } from '../announce.js';
import { reportBody } from '../report.js';
import { readQuota, buy, restorePurchase, fmt } from '../quota.js';
import { PRODUCT } from '../server.js';
import { startTour } from '../tour.js';
import { canWidget } from '../widget.js';
import { canNotify, notifyOn, notifyStatus, notifyStart, notifyStop, notifyRefresh } from '../push.js';

// アプリでは共有シート（「ファイルに保存」など）、ブラウザではダウンロード（native.js の shareFile）
async function backup() {
  const stamp = today();
  // ほかの写真は photos/<id>-1.jpg, -2.jpg … に入れる
  const moreName = (e, i) => `photos/${e.id}-${i + 1}.jpg`;
  const entries = data.entries.map((e) => ({ ...e, photo: e.photo ? `photos/${e.id}.jpg` : null,
    ...(morePhotos(e).length ? { more_photos: morePhotos(e).map((_, i) => moreName(e, i)) } : {}) }));
  const json = JSON.stringify({ exported_at: new Date().toISOString(), start_date: startDate(),
    profiles: data.profiles.map((p) => ({ id: p.id, display_name: p.display_name })), entries, moods: data.moods, comments: data.comments }, null, 2);
  let zipped = null;
  try {
    const JSZip = (await import('../../vendor/jszip.js')).default;
    const zip = new JSZip();
    zip.file('paratrail.json', json);   // 戻すときは、Our Odyssey のバックアップ（中は our-odyssey.json）も読める
    for (const e of data.entries.filter((x) => x.photo)) {
      const blob = await (await fetch(await store.photoUrl(e.photo))).blob();
      zip.file(`photos/${e.id}.jpg`, blob);
    }
    for (const e of data.entries) {
      for (const [i, p] of morePhotos(e).entries()) zip.file(moreName(e, i), await (await fetch(await store.photoUrl(p))).blob());
    }
    zipped = await zip.generateAsync({ type: 'blob' });
  } catch (e) { console.warn('backup zip:', e?.message || e); /* まとめられなければ、文章だけを出す */ }
  try {
    if (zipped) { await shareFile(zipped, `paratrail-${stamp}.zip`); return; }
    await shareFile(new Blob([json], { type: 'application/json' }), `paratrail-${stamp}.json`);
  } catch (e) { console.warn('backup:', e?.message || e); notice(T('shell.somethingWentWrong'), { text: why(e) }); return; }
  notice(T('settings.couldntBundleThePhotosSo'));
}
// バックアップのファイル（.zip か .json）から、なくなった記録を戻す。いまある記録は変えない。
// 戻せるのは自分が書いた分だけ（相手の分は、相手の端末から戻す）。
const ENTRY_COLS = ['id', 'section', 'category', 'title', 'body', 'date', 'lat', 'lng', 'place_id', 'song', 'photo_credit', 'author', 'created_at'];
const MOOD_COLS = ['id', 'user_id', 'date', 'level', 'note', 'created_at'];
const COMMENT_COLS = ['id', 'entry_id', 'body', 'author', 'created_at'];
const only = (row, cols) => Object.fromEntries(cols.filter((c) => row[c] !== undefined).map((c) => [c, row[c]]));
// 前のふたりの記録（SAVE MY ENTRIES・解除する前のバックアップ）を今のふたりに戻すときの ID。
// とじてから30日のあいだは、同じ ID の記録が前のふたりに残っていて入れられない（入れたつもりで消える）ので、作りなおす。
// 前の ID と今のふたりから決まる ID にするので、同じファイルを2回戻しても増えない
async function movedId(id, couple) {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`paratrail-moved:${id}:${couple}`))).slice(0, 16);
  b[6] = (b[6] & 0x0f) | 0x80; b[8] = (b[8] & 0x3f) | 0x80;   // UUID の形（RFC 9562 の version 8）
  const x = [...b].map((v) => v.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}
async function moveRows(b, here) {
  const moved = (x) => !!here && !!x.couple_id && x.couple_id !== here;
  const map = (list, fn) => Promise.all((list || []).filter((x) => x?.id).map(async (x) => (moved(x) ? { ...x, ...(await fn(x)), was: x.id } : x)));
  return {
    entries: await map(b.entries, async (x) => ({ id: await movedId(x.id, here) })),
    moods: await map(b.moods, async (x) => ({ id: await movedId(x.id, here) })),
    comments: await map(b.comments, async (x) => ({ id: await movedId(x.id, here), entry_id: await movedId(x.entry_id, here) })),
  };
}
function pickBackup() {
  return new Promise((res) => {
    const i = h('input', { type: 'file', accept: '.zip,.json,application/zip,application/json' });
    i.onchange = () => res(i.files[0] || null);
    i.click();
  });
}
async function restore() {
  const file = await pickBackup(); if (!file) return;
  let b, photoOf = async () => null;
  try {
    if (/\.json$/i.test(file.name)) b = JSON.parse(await file.text());
    else {
      const JSZip = (await import('../../vendor/jszip.js')).default;
      const zip = await JSZip.loadAsync(file);
      b = JSON.parse(await (zip.file('paratrail.json') || zip.file('our-odyssey.json')).async('string'));
      photoOf = async (id) => { const f = zip.file(`photos/${id}.jpg`) || zip.file(id); return f ? new Blob([await f.async('arraybuffer')], { type: 'image/jpeg' }) : null; };
    }
    b = cleanBackup(b);   // ファイルはだれでも作れるので、形を確かめてから使う
    if (b.dropped) console.warn(`restore: ${b.dropped} rows dropped`);
    b = await moveRows(b, data.couple?.id);
  } catch {
    notice(T('settings.couldntReadTheBackup'), { text: T('settings.chooseAFileSavedWith') });
    return;
  }
  const has = (list) => new Set(list.map((x) => x.id));
  const hadE = has(data.entries), hadM = has(data.moods), hadC = has(data.comments);
  const lostE = b.entries.filter((e) => !hadE.has(e.id));
  const lostM = b.moods.filter((m) => !hadM.has(m.id) && m.user_id === me());
  const myE = lostE.filter((e) => e.author === me());
  const alive = new Set([...hadE, ...myE.map((e) => e.id)]);
  const lostC = b.comments.filter((c) => !hadC.has(c.id));
  const myC = lostC.filter((c) => c.author === me() && alive.has(c.entry_id));
  const others = lostE.length - myE.length + lostC.filter((c) => c.author !== me()).length;
  const othersNote = others ? T('settings.othersRestore', { n: others }) : '';
  if (!myE.length && !lostM.length && !myC.length) {
    notice(T('settings.nothingToRestore'), { text: othersNote || T('settings.everythingInThisBackupIs') });
    return;
  }
  const count = T('settings.restoreCounts', { entries: myE.length, moods: lostM.length, comments: myC.length });
  // 写真の上限（設計書 D1）：入りきらない分は、先に知らせて、その記録は写真なしで戻す（文字は全部戻す）
  const photos = myE.reduce((n, e) => n + (e.photo ? 1 : 0) + morePhotos(e).length, 0);
  const q = photos ? await readQuota() : null;
  let room = q ? q.left : Infinity;
  const limitNote = photos > room ? ` ${T('settings.restorePhotoLimit', { n: fmt(photos), left: fmt(room) })}` : '';
  if (!(await ask(T('settings.restoreAsk'), { text: `${T('settings.restoreWill', { counts: count })}${othersNote ? ` ${othersNote}` : ''}${limitNote}`, ok: btnLabel(T('settings.restoreConfirm'), T('settings.restoreConfirmSub')) }))) return;
  const upload = async (blob, opts) => { if (!blob || room <= 0) return null; room--; return store.uploadPhoto(blob, opts); };
  const ok = await act(async () => {
    for (const e of myE) {
      const blob = e.photo ? await photoOf(e.was ?? e.id) : null;   // zip の中は前の ID の名前
      const photo = await upload(blob, { secret: e.section === 'secret' });
      // ほかの写真（zip の中の名前で入っている）。戻せたものだけ並べる。なければ欄ごと送らない
      const more = [];
      for (const name of morePhotos(e)) { const p = await upload(await photoOf(name)); if (p) more.push(p); }
      await store.restore('entries', { ...only(e, ENTRY_COLS), photo, ...(photo || !e.photo_credit ? {} : { photo_credit: null }), ...(more.length ? { more_photos: more } : {}) });
    }
    // 気分は自分にしか見えない（画面にも規約にもそう書いてある）。昔のバックアップの「共有」の印は引きつがない
    for (const m of lostM) await store.restore('moods', { ...only(m, MOOD_COLS), shared: false });
    for (const c of myC) await store.restore('comments', only(c, COMMENT_COLS));
  });
  if (ok) closeSheet();   // 戻し終えたら閉じる（開いているあいだは、相手の更新を取りこまない）
}
/* 画面の組み立て：上にふたりのカード（名前・付き合いはじめた日・写真の枚数）、その下に「題と今の値」の行のカード。
   行を押すと、中身（選択肢・説明）が下からシートで出る（sheet.js）。一覧はずれない。開かなくても今の設定が見わたせるように */
const sheets = new Map();   // 行のシートの中身。画面を描くたびに作りなおす（開いているシートは、読みなおしたあと新しい中身に入れかわる）
const define = (key, title, tag, ...body) => { sheets.set(key, { title, tag, body }); return () => openSheet(key, () => sheets.get(key)); };
const card = (label, ...kids) => h('section', { class: 'sg-card', 'aria-label': label }, kids);
const item = (label, ...kids) => h('div', { class: 'sitem' }, label && h('h3', {}, label), kids);
const sval = (...kids) => h('span', { class: 'sval' }, kids);   // 行の右に出す、今の値
const chev = () => { const c = h('span', { class: 'schev', 'aria-hidden': 'true' }); c.innerHTML = '<svg viewBox="0 0 9 15"><path d="M1.5 1.5l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'; return c; };
const row = (key, label, value, tag, ...body) => h('button', { type: 'button', class: 'sitem srow', 'data-row': key, onclick: define(key, label, tag, ...body) },
  h('span', { class: 'slabel' }, label), value, chev());
const deviceRow = (key, label, value, ...body) => row(key, label, value, scopeTag('device'), ...body);
// 押したらすぐ動く行（ツアー・ログアウト）
const doRow = (label, onclick) => h('button', { type: 'button', class: 'sitem srow', onclick }, h('span', { class: 'slabel' }, label));
const dangerLink = (key, label, ...body) => h('button', { type: 'button', class: 'sdanger', 'data-row': key, onclick: define(key, label, null, ...body) }, label);

function settingsPage() {
  sheets.clear();
  const busy = (label, fn) => { const b = h('button', { class: 'btn ghost', onclick: async () => { b.disabled = true; try { await fn(); } finally { b.disabled = false; } } }, label); return b; };
  const backupButton = () => busy(T('settings.saveBackup'), backup);
  // ふたりのまわり（ログインありで、今のふたりがいるとき）と、解除したふたり（30日のあいだ）
  const live = store.mode === 'supabase' && !!data.couple;
  const closed = store.mode === 'supabase' ? closedBlock() : null;
  const news = announcementList();   // 運営者からのお知らせ（出ているときだけ）
  const invite = live && inviteItem();   // 相手がまだいないとき。見落とさないように、シートに入れずに出しておく
  return h('div', { class: 'settings' }, pageNav(true), pageHead(T('name.settings')),
    coupleCard(live),
    invite && card(T('pair.partner'), invite),
    news && card(T('announce.list'), row('announce', T('announce.list'), null, null, news)),
    closed && card(T('pair.closedTitle'), item(T('pair.closedTitle'), closed)),
    card(T('scope.thisDevice'),
      tabsItem(),
      themeItem(),
      appIcon && appIconItem(),
      boardItem(),
      langItem(),
      live && canNotify && notifyItem(),
      haptics && hapticsItem(),
      canWidget && deviceRow('widget', T('widget.title'), null, 
        h('p', { class: 'muted' }, T('widget.howHome')), h('p', { class: 'muted' }, T('widget.howLock')),
        h('p', { class: 'muted' }, T('widget.howEdit')), h('p', { class: 'muted' }, T('widget.howPhoto')))),
    card(T('settings.loginBackup'),
      row('backup', T('settings.backupRestore'), null, null,
        h('p', { class: 'muted' }, T('settings.savesEverythingYouWroteAnd')),
        h('div', { class: 'row' }, backupButton(), busy(T('settings.restore'), restore))),
      doRow(T('settings.takeTour'), startTour),   // 初めに出たツアー（tour.js）を、もう一度
      store.mode !== 'demo' && doRow(T('settings.logOut'), async () => { await store.signOut(); location.hash = '#/'; start(); }),
      store.mode === 'demo' && item(T('settings.demoMode'),
        h('p', { class: 'muted' }, T('settings.youreViewingAs', { name: nameOf(me()) })),
        h('div', { class: 'row' },
          h('button', { class: 'btn ghost', onclick: () => { store.switchUser(); refresh(); } }, T('settings.switchTo', { name: partner() ? nameOf(partner().id) : T('settings.partnerFallback') })),
          h('button', { class: 'link', onclick: async () => { if (await ask(T('settings.deleteEverythingWrittenInDemo'), { ok: btnLabel(T('settings.deleteAllConfirm'), T('settings.deleteAllConfirmSub')), danger: true })) { localStorage.removeItem(localKey('paratrail-demo')); location.reload(); } } }, T('settings.clearDemo'))))),
    // いちばん下：解除・削除（赤い字）、プライバシーポリシー・利用規約・問題を報告（links.js。審査 1.2）、訳がおかしいところを知らせる（report.js）、ライセンス、困ったときに見る画面（エラーと記録）
    h('div', { class: 'sfoot' },
      live && dangerLink('unpair', partner() ? T('pair.unpairTitle') : T('pair.closeTitle'), ...unpairParts(backupButton())),
      store.mode === 'supabase' && dangerLink('delete', T('pair.deleteTitle'), ...deleteParts()),
      legalLinks(),
      h('button', { type: 'button', class: 'link', 'data-row': 'report', onclick: define('report', T('report.title'), null, ...reportBody()) }, T('report.title')),
      h('a', { class: 'link', href: '#/more/settings/licenses' }, T('settings.openLicenses')),
      h('a', { class: 'link', href: '#/more/settings/log' }, T('settings.openLog'))));
}
// ふたりのカード：自分の名前（押すとなおす）と相手の名前、付き合いはじめた日・写真の枚数（ログインありのとき）
function coupleCard(live) {
  const my = data.profiles.find((p) => p.id === me()) || {}, p = partner();
  const input = h('input', { type: 'text', value: my.display_name || '', 'aria-label': T('settings.name') });
  const openName = define('name', T('settings.name'), null,
    h('form', { class: 'row name-form', onsubmit: async (ev) => { ev.preventDefault(); if (await act(() => store.saveProfile({ display_name: input.value.trim() }))) closeSheet(); } },
      input, h('button', { class: 'btn', type: 'submit' }, T('settings.saveName'))),
    h('p', { class: 'muted' }, Tn('settings.sharedLead', { tag: scopeTag('me') })));
  return h('section', { class: 'set-couple', 'aria-label': T('settings.seenByBothOfYou') },
    h('div', { class: 'set-names' },
      h('button', { type: 'button', class: 'set-me', 'data-row': 'name', 'aria-label': `${T('settings.name')}: ${nameOf(me())}`, onclick: openName }, nameOf(me())),
      h('span', { class: 'set-plane', 'aria-hidden': 'true' }),
      p ? h('span', { class: 'pair-name' }, nameOf(p.id)) : h('span', { class: 'set-nobody', 'aria-hidden': 'true' }, '?')),
    live && h('div', { class: 'set-cells' }, startCell(chev()), quotaCell()),
    live && startUndo(),
    live && startDate() && countItem());
}
// 日数の数え方（ふたり共通。設計書 D9）：次の日が 1 日めか、はじめの日が 1 日めか（韓国のふつうの数え方）。
// 押すとすぐ変わり、相手の画面も変わる（いつでも戻せるので、確かめは出さない）
function countItem() {
  const one = fromOne();
  const chips = [[false, T('pair.countNextDay')], [true, T('pair.countFirstDay')]].map(([v, label]) => h('button', { type: 'button', class: `chip${one === v ? ' on' : ''}`, 'aria-pressed': String(one === v), onclick: async () => {
    if (one === v) return;
    chips.forEach((b) => { b.disabled = true; });
    if (await act(() => store.rpc('set_count_from_one', { from_one: v }))) haptic('select');   // 読みなおすと、シートも新しい中身に入れかわる
    else chips.forEach((b) => { b.disabled = false; });
  } }, label));
  return row('count', T('pair.count'), sval(one ? T('pair.countFirstDay') : T('pair.countNextDay')), null,
    h('div', { class: 'chips' }, chips),
    h('p', { class: 'count-now', role: 'status' }, T('pair.countNow', { n: dayCount(today()) })),
    h('p', { class: 'muted' }, T('pair.countLead')));
}
// 写真の枚数と上限（設計書 D1）：「37 / 100」とバー、上限を外す（値段は StoreKit から）・購入を復元。
// 読みこむまでは「読みこみ中」。買えたら・復元できたら、描きなおす
function quotaCell() {
  const count = h('span', { class: 'quota-count' }, T('quota.loading'));
  const body = h('div', { class: 'quota-body' });
  const paint = async () => {
    const q = await readQuota();
    if (!q) { count.textContent = '—'; body.replaceChildren(h('p', { class: 'muted' }, T('quota.couldntLoad'))); return; }
    const used = q.used + q.pending;
    const product = !q.paid && storeKit ? await storeKit.product(PRODUCT) : null;
    const run = (fn) => async (ev) => { const b = ev.currentTarget; b.disabled = true; try { if (await fn()) await paint(); } finally { b.disabled = false; } };
    const lead = !q.paid ? T('quota.leadFree', { free: fmt(q.free), paid: fmt(q.paid_limit) })
      : q.buyer === 'me' ? T('quota.leadPaidMe', { paid: fmt(q.paid_limit) }) : T('quota.leadPaidPartner', { paid: fmt(q.paid_limit) });
    count.textContent = `${fmt(used)} / ${fmt(q.limit)}`;
    body.replaceChildren(...[
      h('p', { class: 'quota-now' }, T('quota.count', { used: fmt(used), limit: fmt(q.limit) })),
      h('div', { class: `quota-bar${used >= q.limit ? ' full' : ''}`, role: 'progressbar', 'aria-label': T('quota.barLabel'),
        'aria-valuemin': '0', 'aria-valuemax': String(q.limit), 'aria-valuenow': String(Math.min(used, q.limit)) },
      h('span', { style: `width: ${Math.min(100, Math.round((used / q.limit) * 100))}%` })),
      h('p', { class: 'muted' }, lead),
      !q.paid && (storeKit
        ? h('div', { class: 'row quota-btns' },
          h('button', { class: 'btn', onclick: run(buy) }, product ? T('quota.unlockWithPrice', { price: product.displayPrice }) : T('quota.unlock')),
          h('button', { class: 'link', onclick: run(restorePurchase) }, T('quota.restore')))
        : h('p', { class: 'muted' }, T('quota.appOnly'))),
      !q.paid && storeKit && salesLink(),
    ].filter(Boolean));
  };
  paint().catch((e) => console.warn('quota item:', e?.message || e));
  return h('button', { type: 'button', class: 'set-cell', 'data-row': 'quota', onclick: define('quota', T('quota.title'), null, body) },
    h('span', { class: 'set-label' }, T('quota.title')), h('span', { class: 'set-value' }, count, chev()));
}
// 下のタブのまんなかの2つ（tabs.js）。押すと、下のタブがその場で変わる
function tabsItem() {
  const now = sval();
  const chips = CHOICES.map((c) => h('button', { type: 'button', class: 'chip', onclick: () => { pickTab(c.id); paint(); drawTabs(); } }, tabIcon(c.icon), T(c.name).toUpperCase()));
  const paint = () => {
    chips.forEach((b, i) => { const on = isTab(CHOICES[i].id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    now.textContent = midTabs().map((id) => T(CHOICES.find((c) => c.id === id).name).toUpperCase()).join('・');
  };
  paint();
  return deviceRow('tabs', T('settings.tabs'), now, h('div', { class: 'chips tab-chips' }, chips), h('p', { class: 'muted' }, T('settings.tabsLead')));
}
// 色のテーマ：6色のボタンと、色相のスライダー。どちらでえらんでも、画面の色がその場で変わる
function themeItem() {
  let cur = theme.load();
  const now = sval(), name = h('p', { class: 'pick-name', role: 'status' });
  const swatches = h('div', { class: 'picks theme-picks' });
  const slider = h('input', { type: 'range', min: '0', max: '359', step: '1', class: 'hue', 'aria-label': T('settings.hue') });
  const ink = h('input', { type: 'checkbox' });
  const buttons = theme.PRESETS.map((p) => h('button', { type: 'button', class: 'pick', 'data-pick': p.id, 'aria-label': T(p.label), onclick: () => set({ hue: p.hue, ink: cur.ink }, true) }));
  swatches.append(...buttons);
  const set = (t, save) => {
    cur = { hue: Math.round(t.hue) % 360, ink: !!t.ink };
    const c = theme.apply(cur, save);
    slider.value = String(cur.hue); ink.checked = cur.ink;
    theme.PRESETS.forEach((p, i) => {
      buttons[i].setAttribute('aria-pressed', String(p.hue === cur.hue));
      buttons[i].style.background = theme.colors({ hue: p.hue, ink: cur.ink }).pink;
    });
    const preset = theme.PRESETS.find((p) => p.hue === cur.hue);   // スライダーでえらんだ、6色のどれでもない色なら CUSTOM
    name.textContent = preset ? T(preset.label) : T('settings.customColor');
    now.replaceChildren(h('span', { class: 'sw', style: `background:${c.pink}` }), name.textContent);
  };
  slider.addEventListener('input', () => set({ hue: +slider.value, ink: cur.ink }, false));
  slider.addEventListener('change', () => set({ hue: +slider.value, ink: cur.ink }, true));
  ink.addEventListener('change', () => set({ hue: cur.hue, ink: ink.checked }, true));
  set(cur, false);
  return deviceRow('theme', T('settings.colorTheme'), now,
    swatches, name,
    h('label', { class: 'hue-row' }, T('settings.hue'), slider),
    h('div', { class: 'ink-row' }, h('label', { class: 'check' }, ink, T('settings.shiftTheNavyTextColor')),
      h('button', { type: 'button', class: 'link', onclick: () => set({ hue: theme.PRESETS[0].hue, ink: false }, true) }, T('settings.resetTheme'))),
    h('p', { class: 'muted' }, T('settings.photosFlowersAndBoardsKeep')));
}
// ホーム画面のアイコン（アプリの中だけ。ブラウザでは appIcon が null で出さない）。色はテーマと同じ6つ（絵は scripts/icon/make.py）。
// テーマとは別にえらぶ：切りかえるたびに iOS が知らせを出すので、ここでタップしたときだけ変える。今のアイコンは iOS に聞く（この端末の設定には書かない）
function appIconItem() {
  let cur = null, busy = false;
  const now = sval(), name = h('p', { class: 'pick-name', role: 'status' });
  const face = (p) => h('img', { src: `assets/app-icon/${p.id}.png`, alt: '', class: 'app-icon' });
  const buttons = theme.PRESETS.map((p) => h('button', { type: 'button', class: 'pick', 'data-pick': p.id, 'aria-label': T(p.label), onclick: () => pick(p.id) }, face(p)));
  const render = () => {
    theme.PRESETS.forEach((p, i) => buttons[i].setAttribute('aria-pressed', String(p.id === cur)));
    const p = theme.PRESETS.find((x) => x.id === cur);
    name.textContent = p ? T(p.label) : '';
    now.replaceChildren(...(p ? [face(p), T(p.label)] : []));
  };
  const pick = async (id) => {
    if (busy || id === cur) return;
    busy = true;
    try { await appIcon.set(id); cur = id; render(); }
    catch (e) { console.warn('app icon:', e?.message || e); notice(T('settings.couldntChangeTheAppIcon')); }
    finally { busy = false; }
  };
  render();
  const r = deviceRow('icon', T('settings.appIcon'), now, h('div', { class: 'picks icon-picks' }, buttons), name, h('p', { class: 'muted' }, T('settings.appIconLead')));
  appIcon.get().then((id) => { if (id === null) r.remove(); else { cur = id; render(); } });
  return r;
}
// ボード（LIKES などのコルクボード）の見た目。ぜんぶのボード共通・この端末だけ。大きさは MORE の各ボードの SIZE で
function boardItem() {
  const now = sval(), chips = h('div', { class: 'chips' });
  const render = () => {
    const look = boardLook();
    const opt = (v, label) => h('button', { type: 'button', class: `chip${look === v ? ' on' : ''}`, 'aria-pressed': String(look === v), onclick: () => { setBoardLook(v); render(); } }, label);
    chips.replaceChildren(opt('cork', T('settings.corkPins')), opt('white', T('settings.whiteboardMagnets')));
    now.textContent = look === 'white' ? T('settings.whiteboardMagnets') : T('settings.corkPins');
  };
  render();
  return deviceRow('board', T('settings.boards'), now, chips, h('p', { class: 'muted' }, T('settings.changeEachBoardsSizeWith')));
}
// 振動（アプリの中だけ。ブラウザでは haptics が null で出さない。設計書 §3.8）。この端末だけ。はじめはオン。
// オンにしたときは、どんな振動か分かるように1回ふるわせる。iOS の「システムの触覚」がオフなら、ここがオンでも出ない
function hapticsItem() {
  const sw = h('button', { type: 'button', class: 'srow haptics-switch', role: 'switch', onclick: () => {
    const v = !haptics.on(); haptics.set(v); if (v) haptic('select'); render();
  } }, h('span', { class: 'slabel' }, T('settings.haptics')), h('span', { class: 'switch', 'aria-hidden': 'true' }));
  const render = () => sw.setAttribute('aria-checked', String(haptics.on()));
  render();
  return h('div', { class: 'sitem srow-note' }, sw, h('p', { class: 'muted' }, T('settings.hapticsLead')));
}
// 記念日の朝の通知（アプリの中で、ふたりがいるときだけ。push.js）。この端末だけ。はじめはオフで、オンにしたときに iPhone の許可の窓が出る。
// iPhone の設定で許可されていないときは、説明のかわりに、どこでオンにするかを出す
function notifyItem() {
  const uid = store.user().id;
  const lead = h('p', { class: 'muted' }, T('settings.notifyLead'));
  const sw = h('button', { type: 'button', class: 'srow notify-switch', role: 'switch', onclick: async () => {
    sw.disabled = true;
    try {
      if (notifyOn(uid)) await notifyStop(uid, store.rpc, { forget: true });
      else if ((await notifyStart(uid, store.rpc)) === 'on') haptic('select');
    } catch (e) {
      console.warn('notify:', e?.message || e);
      notice(T('settings.notifyFailed'), { text: why(e) });
    }
    sw.disabled = false;
    render();
  } }, h('span', { class: 'slabel' }, T('settings.notify')), h('span', { class: 'switch', 'aria-hidden': 'true' }));
  const render = async () => {
    sw.setAttribute('aria-checked', String(notifyOn(uid)));
    const denied = (await notifyStatus().catch(() => 'prompt')) === 'denied';
    lead.textContent = denied ? T('settings.notifyDenied') : T('settings.notifyLead');
  };
  render();
  return h('div', { class: 'sitem srow-note' }, sw, lead);
}
// 言語を変えると画面を描きなおすので、開いているシートも新しい言語の中身に入れかえる
function langItem() {
  const opt = (v, label) => h('button', { type: 'button', class: `chip${lang === v ? ' on' : ''}`, 'aria-pressed': String(lang === v), onclick: () => { setLang(v); if (store.mode === 'supabase') notifyRefresh(store.user()?.id, store.rpc); draw(); document.querySelector('dialog.lowsheet[open]')?.refresh(); } }, label);
  return deviceRow('lang', T('settings.language'), sval({ ja: T('settings.langJpEn'), ko: T('settings.langKrEn') }[lang] || T('settings.langEnglish')),
    h('div', { class: 'chips' }, opt('ja', T('settings.langJpEn')), opt('ko', T('settings.langKrEn')), opt('en', T('settings.langEnglish'))),
    h('p', { class: 'muted' }, T('settings.jpEnJapaneseTextEnglish')));
}

export { settingsPage };
