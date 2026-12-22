// SETTINGS：SHARED（名前。ログインありなら、相手・招待コード・付き合いはじめた日・ペアを解除）／DEVICE（言語、色のテーマ、アイコン、ボード、振動）／GUIDE（ツアーをもう一度）／
// ACCOUNT（解除したふたり、バックアップ、ログアウト、アカウントを削除）。いちばん下に LOG の画面へのリンク。ペアのまわりは pages/pair.js
import { h } from '../dom.js';
import { lang, setLang, T, Tn } from '../i18n.js';
import { today } from '../dates.js';
import { store, data, me, nameOf, partner, startDate } from '../state.js';
import { ask, notice, btnLabel } from '../ask.js';
import { localKey } from '../store.js';
import { morePhotos } from '../photos.js';
import * as theme from '../theme.js';
import { boardLook, setBoardLook } from '../cork.js';
import { act, refresh, draw, pageNav, pageHead, start } from '../shell.js';
import { scopeTag } from '../scope.js';
import { shareFile, appIcon, haptics, haptic, storeKit } from '../native.js';
import { partnerItem, startItem, unpairParts, closedBlock, deleteParts } from './pair.js';
import { readQuota, buy, restorePurchase, fmt } from '../quota.js';
import { PRODUCT } from '../server.js';
import { startTour } from '../tour.js';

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
  } catch (e) { console.warn('backup:', e?.message || e); notice(T('shell.somethingWentWrong'), { text: e.message || String(e) }); return; }
  notice(T('settings.couldntBundleThePhotosSo'));
}
// バックアップのファイル（.zip か .json）から、なくなった記録を戻す。いまある記録は変えない。
// 戻せるのは自分が書いた分だけ（相手の分は、相手の端末から戻す）。
const ENTRY_COLS = ['id', 'section', 'category', 'title', 'body', 'date', 'lat', 'lng', 'song', 'author', 'created_at'];
const MOOD_COLS = ['id', 'user_id', 'date', 'level', 'note', 'shared', 'created_at'];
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
    if (!Array.isArray(b?.entries)) throw new Error('entries');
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
  await act(async () => {
    for (const e of myE) {
      const blob = e.photo ? await photoOf(e.was ?? e.id) : null;   // zip の中は前の ID の名前
      const photo = await upload(blob, { secret: e.section === 'secret' });
      // ほかの写真（zip の中の名前で入っている）。戻せたものだけ並べる。なければ欄ごと送らない
      const more = [];
      for (const name of morePhotos(e)) { const p = await upload(await photoOf(name)); if (p) more.push(p); }
      await store.restore('entries', { ...only(e, ENTRY_COLS), photo, ...(more.length ? { more_photos: more } : {}) });
    }
    for (const m of lostM) await store.restore('moods', only(m, MOOD_COLS));
    for (const c of myC) await store.restore('comments', only(c, COMMENT_COLS));
  });
}
/* 画面の組み立て：見える範囲ごとに分けて（SHARED ふたりで共有／DEVICE この端末だけ／GUIDE／ACCOUNT）、1つずつカードにする。
   どの項目も「題と今の値」の1行で、押すと中身（選択肢・説明）が開く。開かなくても今の設定が見わたせるように */
const folds = new Set();   // 開いているたたみ（相手の更新などで描きなおしても、開いたまま）
const group = (en, sub, lead, ...kids) => h('section', { class: 'sgroup' }, h('div', { class: 'sg-head' }, h('h2', {}, en), sub),
  lead && h('p', { class: 'sg-lead' }, lead), h('div', { class: 'sg-card' }, kids));
const item = (label, ...kids) => h('div', { class: 'sitem' }, label && h('h3', {}, label), kids);
const sval = (...kids) => h('span', { class: 'sval' }, kids);   // 行の右に出す、今の値
const row = (key, label, value, ...kids) => fold(key, [label, value], 'sitem sfold', ...kids);
function fold(key, summary, cls, ...kids) {
  const [label, value] = [summary].flat();
  const d = h('details', { class: cls, open: folds.has(key) },
    h('summary', {}, h('span', { class: 'slabel' }, label), value, h('span', { class: 'chev', 'aria-hidden': 'true' }, '↓')), h('div', { class: 'fold-body' }, kids));
  d.addEventListener('toggle', () => { if (d.open) folds.add(key); else folds.delete(key); });
  return d;
}
function settingsPage() {
  const my = data.profiles.find((p) => p.id === me()) || {};
  const name = h('input', { type: 'text', value: my.display_name || '', 'aria-label': T('settings.name') });
  const backupButton = () => { const b = h('button', { class: 'btn ghost', onclick: async () => { b.disabled = true; try { await backup(); } finally { b.disabled = false; } } }, T('settings.saveBackup')); return b; };
  const backupBtn = backupButton();
  // ふたりのまわり（ログインありで、今のふたりがいるとき）と、解除したふたり（30日のあいだ）
  const live = store.mode === 'supabase' && !!data.couple;
  const closed = store.mode === 'supabase' ? closedBlock() : null;
  const restoreBtn = h('button', { class: 'btn ghost', onclick: async () => { restoreBtn.disabled = true; try { await restore(); } finally { restoreBtn.disabled = false; } } }, T('settings.restore'));
  return h('div', {}, pageNav(true), pageHead(T('name.settings')),
    group(T('settings.groupShared'), h('span', { class: 'sg-sub' }, T('settings.seenByBothOfYou')),
      Tn('settings.sharedLead', { tag: scopeTag('me') }),
      row('name', T('settings.name'), sval(my.display_name || ''),
        h('div', { class: 'row', style: 'flex-wrap: nowrap' }, name,
          h('button', { class: 'btn', onclick: () => act(() => store.saveProfile({ display_name: name.value.trim() })) }, T('settings.saveName')))),
      live && partnerItem(),
      live && startItem(),
      live && quotaItem(),
      live && fold('unpair', partner() ? T('pair.unpairTitle') : T('pair.closeTitle'), 'sitem sfold danger', ...unpairParts(backupButton()))),
    group(T('settings.groupDevice'), scopeTag('device'),
      T('settings.changesHereDontAffectYour'),
      langItem(),
      themeItem(),
      appIcon && appIconItem(),
      boardItem(),
      haptics && hapticsItem()),
    // 初めに出たツアー（tour.js）を、もう一度
    group(T('settings.groupGuide'), null, null,
      h('div', { class: 'sitem sline' }, h('p', { class: 'muted' }, T('settings.guideLead')),
        h('button', { class: 'btn ghost small', onclick: startTour }, T('settings.takeTour')))),
    group(T('settings.groupAccount'), h('span', { class: 'sg-sub' }, T('settings.loginBackup')), null,
      closed && item(T('pair.closedTitle'), closed),
      fold('backup', T('settings.backupRestore'), 'sitem sfold',
        h('p', { class: 'muted' }, T('settings.savesEverythingYouWroteAnd')),
        h('div', { class: 'row' }, backupBtn, restoreBtn)),
      store.mode === 'demo'
        ? item(T('settings.demoMode'),
          h('p', { class: 'muted' }, T('settings.youreViewingAs', { name: nameOf(me()) })),
          h('div', { class: 'row' },
            h('button', { class: 'btn ghost', onclick: () => { store.switchUser(); refresh(); } }, T('settings.switchTo', { name: partner() ? nameOf(partner().id) : T('settings.partnerFallback') })),
            h('button', { class: 'link', onclick: async () => { if (await ask(T('settings.deleteEverythingWrittenInDemo'), { ok: btnLabel(T('settings.deleteAllConfirm'), T('settings.deleteAllConfirmSub')), danger: true })) { localStorage.removeItem(localKey('paratrail-demo')); location.reload(); } } }, T('settings.clearDemo'))))
        : item(null, h('button', { class: 'btn ghost', onclick: async () => { await store.signOut(); location.hash = '#/'; start(); } }, T('settings.logOut'))),
      store.mode === 'supabase' && fold('delete', T('pair.deleteTitle'), 'sitem sfold danger', ...deleteParts())),
    // 困ったときに見る画面（エラーと記録）。ふだんは使わないので、いちばん下に小さく
    h('div', { class: 'sfoot' }, h('a', { class: 'link', href: '#/more/settings/log' }, T('settings.openLog'))));
}
// 写真の枚数と上限（設計書 D1）：「37 / 100」とバー、上限を外す（値段は StoreKit から）・購入を復元。
// 読みこむまでは「読みこみ中」。買えたら・復元できたら、描きなおす
function quotaItem() {
  const count = h('span', { class: 'sval quota-count' }, T('quota.loading'));
  const body = h('div', { class: 'quota-body' });
  const paint = async () => {
    const q = await readQuota();
    if (!q) { count.textContent = '—'; body.replaceChildren(h('p', { class: 'muted' }, T('quota.couldntLoad'))); return; }
    const used = q.used + q.pending;
    const product = !q.paid && storeKit ? await storeKit.product(PRODUCT) : null;
    const run = (fn) => async (ev) => { const b = ev.currentTarget; b.disabled = true; try { if (await fn()) await paint(); } finally { b.disabled = false; } };
    const lead = !q.paid ? T('quota.leadFree', { free: fmt(q.free), paid: fmt(q.paid_limit) })
      : q.buyer === 'me' ? T('quota.leadPaidMe', { paid: fmt(q.paid_limit) }) : T('quota.leadPaidPartner', { paid: fmt(q.paid_limit) });
    count.textContent = T('quota.count', { used: fmt(used), limit: fmt(q.limit) });
    body.replaceChildren(...[
      h('div', { class: `quota-bar${used >= q.limit ? ' full' : ''}`, role: 'progressbar', 'aria-label': T('quota.barLabel'),
        'aria-valuemin': '0', 'aria-valuemax': String(q.limit), 'aria-valuenow': String(Math.min(used, q.limit)) },
      h('span', { style: `width: ${Math.min(100, Math.round((used / q.limit) * 100))}%` })),
      h('p', { class: 'muted' }, lead),
      !q.paid && (storeKit
        ? h('div', { class: 'row quota-btns' },
          h('button', { class: 'btn', onclick: run(buy) }, product ? T('quota.unlockWithPrice', { price: product.displayPrice }) : T('quota.unlock')),
          h('button', { class: 'link', onclick: run(restorePurchase) }, T('quota.restore')))
        : h('p', { class: 'muted' }, T('quota.appOnly'))),
    ].filter(Boolean));
  };
  paint().catch((e) => console.warn('quota item:', e?.message || e));
  return row('quota', T('quota.title'), count, body);
}
function themeItem() {
  let cur = theme.load();
  const swatch = (t) => { const c = theme.colors(t); return h('span', { class: 'sw', style: `background:${c.pink};box-shadow:inset 0 0 0 6px ${c.paper}, 0 0 0 1.5px ${c.navy}` }); };
  const chips = h('div', { class: 'chips theme-chips' });
  const now = sval();
  const slider = h('input', { type: 'range', min: '0', max: '359', step: '1', class: 'hue', 'aria-label': T('settings.hue') });
  const ink = h('input', { type: 'checkbox' });
  const set = (t, save) => {
    cur = { hue: Math.round(t.hue) % 360, ink: !!t.ink };
    theme.apply(cur, save);
    slider.value = String(cur.hue); ink.checked = cur.ink;
    chips.replaceChildren(...theme.PRESETS.map((p) => {
      const on = p.hue === cur.hue;
      return h('button', { type: 'button', class: `chip${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: () => set({ hue: p.hue, ink: cur.ink }, true) },
        swatch({ hue: p.hue, ink: cur.ink }), T(p.label));
    }));
    const preset = theme.PRESETS.find((p) => p.hue === cur.hue);   // こまかく調整した色なら FINE-TUNE
    now.replaceChildren(swatch(cur), preset ? T(preset.label) : T('settings.fineTune'));
  };
  slider.addEventListener('input', () => set({ hue: +slider.value, ink: cur.ink }, false));
  slider.addEventListener('change', () => set({ hue: +slider.value, ink: cur.ink }, true));
  ink.addEventListener('change', () => set({ hue: cur.hue, ink: ink.checked }, true));
  set(cur, false);
  return row('theme', T('settings.colorTheme'), now,
    chips,
    fold('hue', T('settings.fineTune'), 'sfold small',
      h('label', { class: 'hue-row' }, T('settings.hue'), slider),
      h('label', { class: 'check' }, ink, T('settings.shiftTheNavyTextColor')),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'link', onclick: () => set({ hue: theme.PRESETS[0].hue, ink: false }, true) }, T('settings.resetTheme')))),
    h('p', { class: 'muted' }, T('settings.photosFlowersAndBoardsKeep')));
}
// ホーム画面のアイコン（アプリの中だけ。ブラウザでは appIcon が null で出さない）。色はテーマと同じ6つ（絵は scripts/icon/make.py）。
// テーマとは別にえらぶ：切りかえるたびに iOS が知らせを出すので、ここでタップしたときだけ変える。今のアイコンは iOS に聞く（この端末の設定には書かない）
function appIconItem() {
  let cur = null, busy = false;
  const chips = h('div', { class: 'chips icon-chips' });
  const now = sval();
  const face = (p) => [h('img', { src: `assets/app-icon/${p.id}.png`, alt: '', class: 'app-icon' }), T(p.label)];
  const render = () => {
    chips.replaceChildren(...theme.PRESETS.map((p) => {
      const on = p.id === cur;
      return h('button', { type: 'button', class: `chip${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: () => pick(p.id) }, face(p));
    }));
    const p = theme.PRESETS.find((x) => x.id === cur);
    now.replaceChildren(...(p ? face(p) : []));
  };
  const pick = async (id) => {
    if (busy || id === cur) return;
    busy = true;
    try { await appIcon.set(id); cur = id; render(); }
    catch (e) { console.warn('app icon:', e?.message || e); notice(T('settings.couldntChangeTheAppIcon')); }
    finally { busy = false; }
  };
  render();
  const card = row('icon', T('settings.appIcon'), now, chips, h('p', { class: 'muted' }, T('settings.appIconLead')));
  appIcon.get().then((id) => { if (id === null) card.remove(); else { cur = id; render(); } });
  return card;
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
  return row('board', T('settings.boards'), now, chips, h('p', { class: 'muted' }, T('settings.changeEachBoardsSizeWith')));
}
// 振動（アプリの中だけ。ブラウザでは haptics が null で出さない。設計書 §3.8）。この端末だけ。はじめはオン。
// オンにしたときは、どんな振動か分かるように1回ふるわせる。iOS の「システムの触覚」がオフなら、ここがオンでも出ない
function hapticsItem() {
  const now = sval(), chips = h('div', { class: 'chips haptics-chips' });
  const render = () => {
    const on = haptics.on();
    const opt = (v, label) => h('button', { type: 'button', class: `chip${on === v ? ' on' : ''}`, 'aria-pressed': String(on === v),
      onclick: () => { haptics.set(v); if (v) haptic('select'); render(); } }, label);
    chips.replaceChildren(opt(true, T('settings.hapticsOn')), opt(false, T('settings.hapticsOff')));
    now.textContent = on ? T('settings.hapticsOn') : T('settings.hapticsOff');
  };
  render();
  return row('haptics', T('settings.haptics'), now, chips, h('p', { class: 'muted' }, T('settings.hapticsLead')));
}
function langItem() {
  const opt = (v, label) => h('button', { type: 'button', class: `chip${lang === v ? ' on' : ''}`, 'aria-pressed': String(lang === v), onclick: () => { setLang(v); draw(); } }, label);
  return row('lang', T('settings.language'), sval(lang === 'en' ? T('settings.langEnglish') : T('settings.langJpEn')),
    h('div', { class: 'chips' }, opt('ja', T('settings.langJpEn')), opt('en', T('settings.langEnglish'))),
    h('p', { class: 'muted' }, T('settings.jpEnJapaneseTextEnglish')));
}

export { settingsPage };
