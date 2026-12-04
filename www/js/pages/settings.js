// SETTINGS：SHARED（名前）／DEVICE（言語、色のテーマ、ボード）／ACCOUNT（パスワード、バックアップ、ログアウト）。いちばん下に LOG の画面へのリンク。
import { CONFIG } from '../config.js';
import { h } from '../dom.js';
import { lang, setLang, T, Tn } from '../i18n.js';
import { today } from '../dates.js';
import { store, data, me, nameOf, partner } from '../state.js';
import { ask, notice, btnLabel } from '../ask.js';
import { localKey } from '../store.js';
import { morePhotos } from '../photos.js';
import * as theme from '../theme.js';
import { boardLook, setBoardLook } from '../cork.js';
import { act, refresh, draw, pageNav, pageHead, start } from '../shell.js';
import { scopeTag } from '../scope.js';
import { shareFile } from '../native.js';

// アプリでは共有シート（「ファイルに保存」など）、ブラウザではダウンロード（native.js の shareFile）
async function backup() {
  const stamp = today();
  // ほかの写真は photos/<id>-1.jpg, -2.jpg … に入れる
  const moreName = (e, i) => `photos/${e.id}-${i + 1}.jpg`;
  const entries = data.entries.map((e) => ({ ...e, photo: e.photo ? `photos/${e.id}.jpg` : null,
    ...(morePhotos(e).length ? { more_photos: morePhotos(e).map((_, i) => moreName(e, i)) } : {}) }));
  const json = JSON.stringify({ exported_at: new Date().toISOString(), start_date: CONFIG.START_DATE,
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
  } catch {
    notice(T('settings.couldntReadTheBackup'), { text: T('settings.chooseAFileSavedWith') });
    return;
  }
  const has = (list) => new Set(list.map((x) => x.id));
  const hadE = has(data.entries), hadM = has(data.moods), hadC = has(data.comments);
  const lostE = b.entries.filter((e) => e?.id && !hadE.has(e.id));
  const lostM = (b.moods || []).filter((m) => m?.id && !hadM.has(m.id) && m.user_id === me());
  const myE = lostE.filter((e) => e.author === me());
  const alive = new Set([...hadE, ...myE.map((e) => e.id)]);
  const lostC = (b.comments || []).filter((c) => c?.id && !hadC.has(c.id));
  const myC = lostC.filter((c) => c.author === me() && alive.has(c.entry_id));
  const others = lostE.length - myE.length + lostC.filter((c) => c.author !== me()).length;
  const othersNote = others ? T('settings.othersRestore', { n: others }) : '';
  if (!myE.length && !lostM.length && !myC.length) {
    notice(T('settings.nothingToRestore'), { text: othersNote || T('settings.everythingInThisBackupIs') });
    return;
  }
  const count = T('settings.restoreCounts', { entries: myE.length, moods: lostM.length, comments: myC.length });
  if (!(await ask(T('settings.restoreAsk'), { text: `${T('settings.restoreWill', { counts: count })}${othersNote ? ` ${othersNote}` : ''}`, ok: btnLabel(T('settings.restoreConfirm'), T('settings.restoreConfirmSub')) }))) return;
  await act(async () => {
    for (const e of myE) {
      const blob = e.photo ? await photoOf(e.id) : null;
      // ほかの写真（zip の中の名前で入っている）。戻せたものだけ並べる。なければ欄ごと送らない
      const more = [];
      for (const name of morePhotos(e)) { const b2 = await photoOf(name); if (b2) more.push(await store.uploadPhoto(b2)); }
      await store.restore('entries', { ...only(e, ENTRY_COLS), photo: blob ? await store.uploadPhoto(blob, { secret: e.section === 'secret' }) : null,
        ...(more.length ? { more_photos: more } : {}) });
    }
    for (const m of lostM) await store.restore('moods', only(m, MOOD_COLS));
    for (const c of myC) await store.restore('comments', only(c, COMMENT_COLS));
  });
}
/* 画面の組み立て：見える範囲ごとに3つに分ける（SHARED ふたりで共有／DEVICE この端末だけ／ACCOUNT）。
   たまにしか使わないもの（パスワード・バックアップ・色のこまかい調整）はたたんでおく */
const folds = new Set();   // 開いているたたみ（相手の更新などで描きなおしても、開いたまま）
const group = (en, sub, ...kids) => h('section', { class: 'sgroup' }, h('div', { class: 'sg-head' }, h('h2', {}, en), sub), kids);
const item = (label, ...kids) => h('div', { class: 'sitem' }, label && h('h3', {}, label), kids);
function fold(key, summary, cls, ...kids) {
  const d = h('details', { class: cls, open: folds.has(key) },
    h('summary', {}, h('span', {}, summary), h('span', { class: 'chev', 'aria-hidden': 'true' }, '↓')), h('div', { class: 'fold-body' }, kids));
  d.addEventListener('toggle', () => { if (d.open) folds.add(key); else folds.delete(key); });
  return d;
}
function settingsPage() {
  const my = data.profiles.find((p) => p.id === me()) || {};
  const name = h('input', { type: 'text', value: my.display_name || '', 'aria-label': T('settings.name') });
  const backupBtn = h('button', { class: 'btn ghost', onclick: async () => { backupBtn.disabled = true; try { await backup(); } finally { backupBtn.disabled = false; } } }, T('settings.saveBackup'));
  const restoreBtn = h('button', { class: 'btn ghost', onclick: async () => { restoreBtn.disabled = true; try { await restore(); } finally { restoreBtn.disabled = false; } } }, T('settings.restore'));
  return h('div', {}, pageNav(true), pageHead(T('name.settings')),
    group(T('settings.groupShared'), h('span', { class: 'sg-sub' }, T('settings.seenByBothOfYou')),
      h('p', { class: 'sg-lead' }, Tn('settings.sharedLead', { tag: scopeTag('me') })),
      item(T('settings.name'),
        h('div', { class: 'row', style: 'flex-wrap: nowrap' }, name,
          h('button', { class: 'btn', onclick: () => act(() => store.saveProfile({ display_name: name.value.trim() })) }, T('settings.saveName'))))),
    group(T('settings.groupDevice'), scopeTag('device'),
      h('p', { class: 'sg-lead' }, T('settings.changesHereDontAffectYour')),
      langItem(),
      themeItem(),
      boardItem()),
    group(T('settings.groupAccount'), h('span', { class: 'sg-sub' }, T('settings.loginBackup')),
      store.mode === 'supabase' && fold('password', T('settings.changePassword'), 'sitem sfold', passwordForm()),
      fold('backup', T('settings.backupRestore'), 'sitem sfold',
        h('p', { class: 'muted' }, T('settings.savesEverythingYouWroteAnd')),
        h('div', { class: 'row' }, backupBtn, restoreBtn)),
      store.mode === 'demo'
        ? item(T('settings.demoMode'),
          h('p', { class: 'muted' }, T('settings.youreViewingAs', { name: nameOf(me()) })),
          h('div', { class: 'row' },
            h('button', { class: 'btn ghost', onclick: () => { store.switchUser(); refresh(); } }, T('settings.switchTo', { name: partner() ? nameOf(partner().id) : T('settings.partnerFallback') })),
            h('button', { class: 'link', onclick: async () => { if (await ask(T('settings.deleteEverythingWrittenInDemo'), { ok: btnLabel(T('settings.deleteAllConfirm'), T('settings.deleteAllConfirmSub')), danger: true })) { localStorage.removeItem(localKey('paratrail-demo')); location.reload(); } } }, T('settings.clearDemo'))))
        : item(null, h('button', { class: 'btn ghost', onclick: async () => { await store.signOut(); location.hash = '#/'; start(); } }, T('settings.logOut')))),
    // 困ったときに見る画面（エラーと記録）。ふだんは使わないので、いちばん下に小さく
    h('div', { class: 'sfoot' }, h('a', { class: 'link', href: '#/more/settings/log' }, T('settings.openLog'))));
}
function passwordForm() {
  const login = (store.user()?.email || '').split('@')[0];
  const input = (ac) => h('input', { type: 'password', autocomplete: ac, required: true });
  const cur = input('current-password'), next = input('new-password'), again = input('new-password');
  const msg = h('p', { class: 'muted', role: 'status' });
  const btn = h('button', { class: 'btn', type: 'submit' }, T('settings.changePasswordButton'));
  const form = h('form', { class: 'pwform', onsubmit: async (ev) => {
    ev.preventDefault(); msg.classList.remove('err'); msg.textContent = '';
    const fail = (t) => { msg.classList.add('err'); msg.textContent = t; };
    if (!cur.value || !next.value) return fail(T('settings.enterYourCurrentAndNew'));
    if (next.value.length < 8) return fail(T('settings.useAtLeast8Characters'));
    if (next.value !== again.value) return fail(T('settings.theTwoNewPasswordsDont'));
    btn.disabled = true;
    try {
      await store.changePassword(cur.value, next.value);
      cur.value = next.value = again.value = '';
      msg.textContent = T('settings.passwordChangedUseTheNew');
    } catch (e) { fail(e.message || String(e)); } finally { btn.disabled = false; }
  } },
  // パスワード管理アプリが「どのアカウントのパスワードか」わかるように、ログイン名も入れておく（見えない）
  h('input', { type: 'text', autocomplete: 'username', value: login, hidden: true, readonly: true, 'aria-hidden': 'true', tabindex: '-1' }),
  h('label', {}, T('settings.currentPassword'), cur),
  h('label', {}, T('settings.newPassword8Characters'), next),
  h('label', {}, T('settings.newPasswordAgain'), again),
  msg, h('div', { class: 'row' }, btn));
  return form;
}
function themeItem() {
  let cur = theme.load();
  const swatch = (t) => { const c = theme.colors(t); return h('span', { class: 'sw', style: `background:${c.pink};box-shadow:inset 0 0 0 6px ${c.paper}, 0 0 0 1.5px ${c.navy}` }); };
  const chips = h('div', { class: 'chips theme-chips' });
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
  };
  slider.addEventListener('input', () => set({ hue: +slider.value, ink: cur.ink }, false));
  slider.addEventListener('change', () => set({ hue: +slider.value, ink: cur.ink }, true));
  ink.addEventListener('change', () => set({ hue: cur.hue, ink: ink.checked }, true));
  set(cur, false);
  return item(T('settings.colorTheme'),
    chips,
    fold('hue', T('settings.fineTune'), 'sfold small',
      h('label', { class: 'hue-row' }, T('settings.hue'), slider),
      h('label', { class: 'check' }, ink, T('settings.shiftTheNavyTextColor')),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'link', onclick: () => set({ hue: theme.PRESETS[0].hue, ink: false }, true) }, T('settings.resetTheme')))),
    h('p', { class: 'muted' }, T('settings.photosFlowersAndBoardsKeep')));
}
// ボード（LIKES などのコルクボード）の見た目。ぜんぶのボード共通・この端末だけ。大きさは MORE の各ボードの SIZE で
function boardItem() {
  const card = item(T('settings.boards'));
  const render = () => {
    const look = boardLook();
    const opt = (v, label) => h('button', { type: 'button', class: `chip${look === v ? ' on' : ''}`, 'aria-pressed': String(look === v), onclick: () => { setBoardLook(v); render(); } }, label);
    card.replaceChildren(h('h3', {}, T('settings.boards')),
      h('div', { class: 'chips' }, opt('cork', T('settings.corkPins')), opt('white', T('settings.whiteboardMagnets'))),
      h('p', { class: 'muted' }, T('settings.changeEachBoardsSizeWith')));
  };
  render();
  return card;
}
function langItem() {
  const opt = (v, label) => h('button', { type: 'button', class: `chip${lang === v ? ' on' : ''}`, 'aria-pressed': String(lang === v), onclick: () => { setLang(v); draw(); } }, label);
  return item(T('settings.language'),
    h('div', { class: 'chips' }, opt('ja', T('settings.langJpEn')), opt('en', T('settings.langEnglish'))),
    h('p', { class: 'muted' }, T('settings.jpEnJapaneseTextEnglish')));
}

export { settingsPage };
