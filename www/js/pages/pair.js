// ペアのまわり（phase2.md の 13。設計書 §4.4・§4.5・§5.4・B5）。設定（settings.js）と最初の画面（welcome.js）が使う。
//  ・相手と招待コード（相手がいないとき：コードを見る・作り直す・送る、相手のコードで入る）
//  ・付き合いはじめた日をなおす（「前 → 新しい」とホームの日数の変わり方を見せて確かめる）・30日のあいだ前の日付に戻す
//  ・ペアを解除（1人だけのときは「ふたりの場所をとじる」）。前にバックアップをすすめる
//  ・解除したふたり（30日のあいだ）：元に戻す（ふたりとも押したら）・自分が書いた分を保存
//  ・アカウントを削除（もう一度 Apple → delete-account）
//  ・相手が付き合いはじめた日をなおしたら、アプリを開いたとき（読みなおしたとき）に知らせる（通知は Phase 4）
// ログには理由のキーだけを出す（招待コード・名前・Apple のコードは出さない）。
import { h } from '../dom.js';
import { T } from '../i18n.js';
import { store, data, me, partner } from '../state.js';
import { ask, notice, btnLabel } from '../ask.js';
import { refresh, start } from '../shell.js';
import { showDialog, closeDialog, dayStrip } from '../forms.js';
import { shareText, shareFile, prefs } from '../native.js';
import { today, dots, md, ymd, daysBetween } from '../dates.js';
import { morePhotos } from '../photos.js';

/* ---------- 共通 ---------- */
// サーバーが返す理由のキー（supabase/migrations の pairing.sql・closing.sql）→ 画面の字。知らないものは、うまくいかなかったとだけ出す
const REASONS = {
  invite_invalid: () => T('welcome.errInviteInvalid'),
  too_many_tries: () => T('welcome.errTooManyTries'),
  couple_full: () => T('welcome.errCoupleFull'),
  own_couple: () => T('welcome.errOwnCouple'),
  has_records: () => T('welcome.errHasRecords'),
  already_in_couple: () => T('welcome.errAlreadyInCouple'),
  partner_moved_on: () => T('pair.errPartnerMovedOn'),
  restore_unavailable: () => T('pair.errRestoreUnavailable'),
  revert_unavailable: () => T('pair.errRevertUnavailable'),
};
export const isReason = (key) => key in REASONS;
// 画面に出す文。自分で作った文（shown）はそのまま。ログには、キー（なければ文）だけ
export function reason(e, where = 'pair') {
  if (e?.shown) return e.message;
  const key = typeof e === 'string' ? e : e?.message;
  console.warn(`${where}:`, key in REASONS ? key : (e?.message || e));
  return (REASONS[key] || (() => T('welcome.errSomething')))();
}
const said = (text) => Object.assign(new Error(text), { shown: true });
// 押しているあいだはボタンを止める。うまくいかなければ、理由を出す
async function run(btn, fn) {
  if (btn) btn.disabled = true;
  try { await fn(); } catch (e) {
    await refresh().catch(() => {});   // 途中まで変わっていても、画面を今の状態にそろえてから知らせる
    notice(T('shell.somethingWentWrong'), { text: reason(e) });
  } finally { if (btn) btn.disabled = false; }
}
// 招待コードの見せ方（XXXX-XXXX）と、日時（ISO）をその端末の日付で
export const showCode = (code) => String(code).replace(/^(.{4})(.{4})$/, '$1-$2');
// 相手に送る文：どこから入れるか・コード・あと何日使えるか（作ってから7日。pairing.sql の make_invite）
export function inviteText(code, expires) {
  const days = Math.max(1, Math.round((Date.parse(expires) - Date.now()) / 86400000));
  return T('welcome.inviteMessage', { code: showCode(code), days: T('unit.days', { n: days }) });
}
const dayOf = (iso) => { const d = new Date(iso); return md(ymd(d.getFullYear(), d.getMonth() + 1, d.getDate())); };
const item = (label, ...kids) => h('div', { class: 'sitem' }, label && h('h3', {}, label), kids);
// ふたりが変わる前に、まだ送っていない書きこみを送る。送れなければ変えない（新しいふたりには入れられないので）
async function sendFirst() {
  if (!store.pending()) return;
  await store.flush();
  if (store.pending()) throw said(T('pair.sendFirst'));
}

/* ---------- 相手と招待コード ---------- */
function inviteBox() {
  const status = h('p', { class: 'muted', role: 'status' });
  const inv = data.invite;
  const make = h('button', { class: 'btn ghost', onclick: () => run(make, async () => { await store.rpc('make_invite'); await refresh(); }) },
    inv ? T('pair.newCode') : T('pair.makeCode'));
  if (!inv) return h('div', { class: 'pair-invite' }, h('p', { class: 'muted' }, T('pair.noCode')), h('div', { class: 'row' }, make));
  const text = inviteText(inv.code, inv.expires_at);
  return h('div', { class: 'pair-invite' },
    h('p', { class: 'invite-code small' }, showCode(inv.code)),
    h('p', { class: 'muted' }, T('welcome.inviteRule', { date: dayOf(inv.expires_at) })),
    // 共有シートは、タップしてすぐに呼ぶ（ブラウザでは、間に await があると出せない）
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => {
      status.textContent = '';
      shareText(text).then((r) => { if (r === 'copied') status.textContent = T('welcome.copied'); }).catch((e) => { status.textContent = reason(e); });
    } }, T('welcome.share')), make),
    h('p', { class: 'muted' }, T('pair.newCodeNote')),
    status);
}
// 相手がまだいないときの欄（招待コード・相手のコードで入る）。相手がいれば null
export function inviteItem() {
  if (partner()) return null;
  return item(T('pair.partner'),
    h('p', { class: 'muted' }, T('pair.noPartnerYet')),
    inviteBox(),
    h('div', { class: 'pair-join' },
      h('p', { class: 'muted' }, T('pair.joinNote')),
      h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: joinDialog }, btnLabel(T('welcome.enterCode'), T('welcome.enterCodeSub'))))));
}

// 入力の小さなダイアログ（日付・招待コード）。設定は、ダイアログを開いているあいだは描きなおされない
function sheet(title, lead, body, submitLabel, onSubmit) {
  const err = h('p', { class: 'err', role: 'status' });
  const dlg = h('dialog', { class: 'modal pair-sheet', 'aria-label': title });
  const submit = h('button', { class: 'btn', type: 'submit' }, submitLabel);
  dlg.append(h('form', { class: 'sheet', novalidate: true, onsubmit: async (ev) => {
    ev.preventDefault();
    err.textContent = '';
    submit.disabled = true;
    try { await onSubmit({ close: () => closeDialog(dlg, true), fail: (t) => { err.textContent = t; } }); }
    catch (e) { err.textContent = reason(e); } finally { submit.disabled = false; }
  } },
  h('div', { class: 'mhead' },
    h('div', {}, h('h2', {}, title), lead && h('p', { class: 'lead' }, lead)),
    h('button', { type: 'button', class: 'x', 'aria-label': T('ui.close'), onclick: () => closeDialog(dlg) }, '×')),
  h('div', { class: 'mbody' }, body),
  h('div', { class: 'mfoot' }, err, h('div', { class: 'row' }, submit,
    h('button', { class: 'btn ghost', type: 'button', onclick: () => closeDialog(dlg) }, T('forms.cancel'))))));
  showDialog(dlg);
}

// 1人で書き始めた人が、相手のコードで入る（今の1人だけのふたりは、記録がなければ消えて入る。記録があれば断られる）
function joinDialog() {
  const input = h('input', { type: 'text', placeholder: 'XXXX-XXXX', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': T('welcome.codeLabel') });
  sheet(T('welcome.joinTitle'), T('welcome.joinLead'), h('label', {}, T('welcome.codeLabel'), input), T('welcome.next'), async ({ close, fail }) => {
    const code = input.value;
    if (!code.replace(/[^0-9A-Za-z]/g, '')) { fail(T('welcome.enterTheCode')); return; }
    const r = await store.rpc('peek_invite', { invite_code: code });
    if (r?.error) { fail(reason(r.error)); return; }
    const yes = await ask(r?.name ? T('welcome.pairWith', { name: r.name }) : T('welcome.pairWithPartner'),
      { text: T('pair.joinAskText'), ok: btnLabel(T('welcome.join'), T('welcome.joinSub')) });
    if (!yes) return;
    await sendFirst();
    const before = data.couple?.id ?? null;
    let why = null;
    try { const j = await store.rpc('join_couple', { invite_code: code }); if (j?.error) why = j.error; } catch (e) { why = e; }
    // 入れたのに返事が届かなかった（2回目は、使ったコードなので断られる）：今のふたりが変わっていれば入れている
    if (why) {
      const now = await store.couple().catch(() => undefined);
      if (!now || now.id === before) { fail(reason(why)); return; }
    }
    close();
    await refresh();
  });
}

/* ---------- 付き合いはじめた日 ---------- */
// 「前 → 新しい」と、ホームの日数の変わり方
function changeText(from, to) {
  const t = today();
  return from
    ? T('pair.changeFromTo', { from: dots(from), to: dots(to), a: daysBetween(from, t), b: daysBetween(to, t) })
    : T('pair.changeTo', { to: dots(to), b: daysBetween(to, t) });
}
const undoUntil = (c) => (c?.start_date_prev && c.start_date_changed_at ? Date.parse(c.start_date_changed_at) + 30 * 864e5 : 0);
// 付き合いはじめた日をえらぶ（設定のふたりのカードと、まだ入っていないときのホームの SET）。空から入れるときは「入れる」の言い方
export function startDateDialog() {
  const c = data.couple;
  if (!c) return;
  const first = !c.start_date;
  let picked = c.start_date || null;
  sheet(T('pair.startDate'), first ? T('pair.setLead') : T('pair.changeLead'), dayStrip({ value: picked, onChange: (d) => { picked = d; }, max: today() }), T('welcome.next'), async ({ close, fail }) => {
    if (!picked) { fail(T('welcome.pickADate')); return; }
    if (picked === c.start_date) { close(); return; }
    if (!(await ask(first ? T('pair.setAsk') : T('pair.changeAsk'), { text: changeText(c.start_date, picked),
      ok: first ? btnLabel(T('pair.set'), T('pair.setSub')) : btnLabel(T('pair.changeConfirm'), T('pair.changeConfirmSub')) }))) return;
    await store.rpc('set_start_date', { new_date: picked });
    close();
    await refresh();
  });
}
// 設定のふたりのカードの欄（押すとなおす）と、その下の「前の日付に戻す」（なおしてから30日のあいだ）
export function startCell(mark) {
  const c = data.couple;
  return h('button', { type: 'button', class: 'set-cell pair-date', onclick: startDateDialog },
    h('span', { class: 'set-label' }, T('pair.startDate')),
    c.start_date ? h('span', { class: 'set-value' }, h('span', { class: 'pair-day' }, dots(c.start_date)), mark)
      : [h('span', { class: 'pair-day none' }, T('pair.noStartDate')), h('span', { class: 'set-go' }, T('pair.set'))]);
}
export function startUndo() {
  const c = data.couple, until = undoUntil(c);
  if (until <= Date.now()) return null;
  return h('div', { class: 'pair-prev' },
    h('p', { class: 'muted' }, T('pair.prevDate', { date: dots(c.start_date_prev), until: dayOf(new Date(until).toISOString()) })),
    h('button', { class: 'btn small', onclick: async (ev) => {
      const btn = ev.currentTarget;
      if (!(await ask(T('pair.undoAsk'), { text: changeText(c.start_date, c.start_date_prev), ok: btnLabel(T('pair.undoConfirm'), T('pair.undoConfirmSub')) }))) return;
      await run(btn, async () => { await store.rpc('revert_start_date'); await refresh(); });
    } }, T('pair.undo')));
}

/* ---------- ペアを解除・ふたりの場所をとじる ---------- */
// backupBtn：設定のバックアップのボタンをもう1つ（先に保存をすすめる）
export function unpairParts(backupBtn) {
  const solo = !partner();
  return [
    h('p', { class: 'muted' }, solo ? T('pair.closeText') : T('pair.unpairText')),
    h('div', { class: 'row' }, backupBtn,
      h('button', { class: 'btn danger', onclick: async (ev) => {
        const btn = ev.currentTarget;
        const yes = await ask(solo ? T('pair.closeAsk') : T('pair.unpairAsk'), { text: solo ? T('pair.closeAskText') : T('pair.unpairAskText'),
          ok: solo ? btnLabel(T('pair.close'), T('pair.closeSub')) : btnLabel(T('pair.unpair'), T('pair.unpairSub')), danger: true });
        if (!yes) return;
        await run(btn, async () => {
          await sendFirst();
          try { await store.rpc('unpair'); } catch (e) {
            // 解除できたのに返事が届かなかった：今のふたりがいなくなっていれば、解除できている
            if (await store.couple().catch(() => undefined) !== null) throw e;
          }
          location.hash = '#/'; await refresh();
        });
      } }, solo ? btnLabel(T('pair.close'), T('pair.closeSub')) : btnLabel(T('pair.unpair'), T('pair.unpairSub'))))];
}

/* ---------- 解除したふたり（30日のあいだ） ---------- */
export function closedBlock() {
  const list = data.closed || [];
  if (!list.length) return null;
  return h('div', { class: 'closed-list' }, list.map((k) => {
    const state = k.i_want_back ? T('pair.waitingForPartner') : k.partner_wants_back ? T('pair.partnerWantsBack') : '';
    return h('div', { class: 'closed-one' },
      h('p', {}, k.restorable ? T('pair.closedOn', { date: dayOf(k.closing_at), until: dayOf(k.purge_after) })
        : T('pair.closedDeleted', { date: dayOf(k.closing_at), until: dayOf(k.purge_after) })),
      state && h('p', { class: 'muted' }, state),
      h('div', { class: 'row' },
        k.restorable && !k.i_want_back && h('button', { class: 'btn', onclick: (ev) => restore(ev.currentTarget, k) }, btnLabel(T('pair.restore'), T('pair.restoreSub'))),
        h('button', { class: 'btn ghost', onclick: (ev) => run(ev.currentTarget, () => saveMine(k)) }, T('pair.saveMine'))));
  }));
}
async function restore(btn, k) {
  if (!(await ask(T('pair.restoreAsk'), { text: T('pair.restoreAskText'), ok: btnLabel(T('pair.restore'), T('pair.restoreSub')) }))) return;
  await run(btn, async () => {
    const r = await store.rpc('restore_couple', { couple: k.couple_id });
    await refresh();
    if (!r?.restored) notice(T('pair.restoreWaiting'), { text: T('pair.waitingForPartner') });
  });
}
// 自分が書いた分を保存：バックアップと同じ形（paratrail.json と photos/）。新しいふたりで「バックアップから戻す」で読める。
// 読めない写真（相手のフォルダの写真など）は飛ばして、あとで知らせる
async function saveMine(k) {
  const r = await store.rpc('export_mine', { couple: k.couple_id });
  const JSZip = (await import('../../vendor/jszip.js')).default;
  const zip = new JSZip();
  let skipped = 0;
  const put = async (path, name) => {
    try {
      const u = await store.photoUrl(path);
      const res = u && await fetch(u);
      if (!res?.ok) throw new Error('photo');
      zip.file(name, await res.blob());
      return name;
    } catch { skipped++; return null; }
  };
  const entries = [];
  for (const e of r?.entries || []) {
    const row = { ...e, photo: e.photo ? await put(e.photo, `photos/${e.id}.jpg`) : null };
    delete row.more_photos;
    const more = [];
    for (const [i, p] of morePhotos(e).entries()) { const n = await put(p, `photos/${e.id}-${i + 1}.jpg`); if (n) more.push(n); }
    if (more.length) row.more_photos = more;
    entries.push(row);
  }
  zip.file('paratrail.json', JSON.stringify({ exported_at: new Date().toISOString(),
    profiles: data.profiles.filter((p) => p.id === me()).map((p) => ({ id: p.id, display_name: p.display_name })),
    entries, moods: r?.moods || [], comments: r?.comments || [] }, null, 2));
  await shareFile(await zip.generateAsync({ type: 'blob' }), `paratrail-mine-${today()}.zip`);
  if (skipped) notice(T('pair.someSkipped'), { text: T('pair.someSkippedText', { n: skipped }) });
}

/* ---------- アカウントを削除 ---------- */
export function deleteParts() {
  return [h('p', { class: 'muted' }, T('pair.deleteText')),
    h('div', { class: 'row' }, h('button', { class: 'btn danger', onclick: (ev) => deleteAccount(ev.currentTarget) }, btnLabel(T('pair.deleteAccount'), T('pair.deleteAccountSub'))))];
}
async function deleteAccount(btn) {
  if (!(await ask(T('pair.deleteAsk'), { text: T('pair.deleteAskText'), ok: btnLabel(T('pair.deleteAccount'), T('pair.deleteAccountSub')), danger: true }))) return;
  // もう一度 Apple（取り消しのため）。やめた・できなかったときも、たずねてから最後まで消す（設計書 §5.4）
  let code = null;
  try { code = await store.appleCode(); } catch (e) { console.warn('delete: apple', e?.code || 'failed'); }
  if (!code && !(await ask(T('pair.appleNotConfirmed'), { text: T('pair.appleNotConfirmedText'),
    ok: btnLabel(T('pair.deleteAnyway'), T('pair.deleteAnywaySub')), danger: true }))) return;
  btn.disabled = true;
  let r;
  try { r = await store.fn('delete-account', code ? { authorizationCode: code } : {}); } catch (e) {
    btn.disabled = false;
    console.warn('delete:', e?.message || e);
    notice(T('pair.deleteFailed'), { text: T('welcome.errSomething') });
    return;
  }
  store.forgetPending();
  try { await store.signOut(); } catch (e) { console.warn('delete: sign out', e?.message || e); }
  location.hash = '#/'; start();
  notice(T('pair.deleted'), { text: r?.apple === 'revoked' ? T('pair.deletedText') : T('pair.deletedRemoveApple') });
}

/* ---------- 相手が付き合いはじめた日をなおしたとき ---------- */
// サーバーの「だれが・いつ」で見る（この端末で知らせたものは、その日時を覚えておく。新しい端末でも一度は知らせる）
let telling = false;
export async function tellStartDate() {
  const c = data.couple, by = c?.start_date_changed_by;
  if (store.mode !== 'supabase' || telling || !c || !by || by === me() || !c.start_date_changed_at) return;
  const key = `paratrail-start-told:${me()}:${c.id}`;
  if (prefs.get(key) === c.start_date_changed_at) return;
  telling = true;
  try {
    const to = c.start_date ? dots(c.start_date) : T('pair.noStartDate');
    const name = data.profiles.find((p) => p.id === by)?.display_name;   // 名前が空なら「相手が」（「ななしさんが」にしない）
    // 空から入れた（set）・なおした（change）・前の日付に戻した（revert）。どれも start_date_changed_* で知らせる
    if (c.start_date_change === 'set') {
      await notice(name ? T('pair.partnerSetDate', { name }) : T('pair.partnerSetDateNoName'), { text: T('pair.partnerSetTo', { to }) });
    } else {
      await notice(name ? T('pair.partnerChangedDate', { name }) : T('pair.partnerChangedDateNoName'),
        { text: c.start_date_prev ? T('pair.partnerFromTo', { from: dots(c.start_date_prev), to }) : T('pair.partnerTo', { to }) });
    }
    prefs.set(key, c.start_date_changed_at);
  } finally { telling = false; }
}
