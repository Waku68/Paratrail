// 最初の画面（設計書 §4.4。phase2.md の 12）：サインインしたけれど、どのふたりの場所にもいないとき。
//  名前 → 「ふたりの場所を作る」（付き合いはじめた日 → 招待コードを送る → 書き始める）
//       ／「招待コードを入れる」（「◯◯さんとペアになりますか？」→ 入る）
// どの段にいるか・入れたものは、このモジュールが人ごとに覚えておく。相手の更新の取りこみやアプリに戻ったときに
// 描きなおしても、同じ段のまま。ふたりの場所を作ったあとも、START を押すまではこの画面（shell.js の draw が holding を見る。
// 共有シートから戻ったときに、コードが消えないように）。
// 解除したふたり（30日のあいだ）がある人には、作る／入るの段に「元に戻す・自分の分を保存」も出す（pages/pair.js。
// 相手が解除した・アカウントを削除したときに、なぜここに来たかがわかるように）。名前があれば、その段から始める。
// いちばん下に、ログアウト・LOG と、アカウントを削除（どのふたりにもいない人は設定を開けないので、ここにも置く。Apple の決まり）。
// ログには理由のキーだけを出す（招待コード・相手の名前は出さない）。
import { h } from '../dom.js';
import { T } from '../i18n.js';
import { store, data, me } from '../state.js';
import { draw, refresh, start } from '../shell.js';
import { dayStrip } from '../forms.js';
import { btnLabel } from '../ask.js';
import { shareText, haptic } from '../native.js';
import { today, ymd, md } from '../dates.js';
import { reason as why, isReason, closedBlock, deleteParts, showCode as shown, inviteText } from './pair.js';
import { legalLinks } from '../links.js';

const myName = () => data.profiles.find((p) => p.id === me())?.display_name || '';
let st = null;
const fresh = (uid) => ({ uid, step: myName() && (data.closed || []).length ? 'choose' : 'name', name: null, date: null, code: '', peek: null, invite: null, inviteErr: '' });
const state = () => { const uid = store.user()?.id; if (st?.uid !== uid) st = fresh(uid); return st; };
// ふたりの場所を作ったあと、START を押すまで
export const holding = () => !!st && st.uid === store.user()?.id && st.step === 'invite';

const reason = (e) => why(e, 'welcome');

export function welcomePage() {
  const s = state();
  if (s.step === 'done') s.step = 'choose';   // 入った・作ったのに、まだふたりが読めていない（読みなおしに失敗した）
  const err = h('p', { class: 'err', role: 'status' });
  const fail = (e) => { err.textContent = typeof e === 'string' && !isReason(e) ? e : reason(e); };
  // 押しているあいだは、ほかのボタンも押せないようにする
  const busy = async (root, fn) => {
    err.textContent = '';
    const btns = [...root.querySelectorAll('button')];
    btns.forEach((b) => { b.disabled = true; });
    try { await fn(); } finally { btns.forEach((b) => { b.disabled = false; }); }
  };
  const go = (step) => { s.step = step; draw(); window.scrollTo(0, 0); };
  const back = (step) => h('a', { class: 'link', href: '#/', onclick: (ev) => { ev.preventDefault(); go(step); } }, T('welcome.back'));
  const page = (title, lead, backTo, ...body) => h('div', { class: 'welcome' },
    h('div', { class: 'nav' }, backTo ? back(backTo) : h('span'), h('span', { class: 'word' }, 'Paratrail'), h('span')),
    h('div', { class: 'head' }, h('h1', {}, title), lead && h('p', { class: 'jp' }, lead)),
    ...body, err,
    // サインインしなおす・困ったときのログ（どのふたりにもいないあいだも、LOG は開ける）
    h('div', { class: 'login-foot row' },
      h('button', { class: 'btn ghost small', onclick: async () => { await store.signOut(); location.hash = '#/'; start(); } }, T('settings.logOut')),
      h('a', { class: 'link', href: '#/more/settings/log' }, T('shell.loginOpenLog'))),
    // プライバシーポリシー・利用規約・問題を報告（links.js。どのふたりにもいない人は設定を開けないので、ここにも置く）
    legalLinks(),
    h('details', { class: 'sfold small welcome-delete' },
      h('summary', {}, h('span', {}, T('pair.deleteTitle')), h('span', { class: 'chev', 'aria-hidden': 'true' }, '↓')),
      h('div', { class: 'fold-body' }, deleteParts())));

  /* 1. 名前 */
  if (s.step === 'name') {
    const input = h('input', { type: 'text', value: s.name ?? myName(), autocomplete: 'nickname', 'aria-label': T('welcome.nameLabel') });
    const form = h('form', { class: 'welcome-form', onsubmit: (ev) => {
      ev.preventDefault();
      const v = input.value.trim();
      if (!v) { fail(T('welcome.enterAName')); return; }
      busy(form, async () => {
        try {
          if (v !== myName()) await store.saveProfile({ display_name: v });
          s.name = v; s.step = 'choose';
          await refresh();
        } catch (e) { fail(e); }
      });
    } }, h('label', {}, T('welcome.nameLabel'), input), h('button', { class: 'btn', type: 'submit' }, T('welcome.next')));
    return page(T('welcome.nameTitle'), T('welcome.nameLead'), null, form);
  }

  /* 2. 作る／入る */
  if (s.step === 'choose') {
    const closed = closedBlock();
    return page(T('welcome.chooseTitle'), T('welcome.chooseLead'), 'name',
      closed && h('div', { class: 'welcome-closed' }, h('h2', {}, T('pair.closedTitle')), closed),
      h('div', { class: 'welcome-choices' },
        h('button', { class: 'btn', onclick: () => go('create') }, btnLabel(T('welcome.create'), T('welcome.createSub'))),
        h('p', { class: 'muted' }, T('welcome.createNote')),
        h('button', { class: 'btn ghost', onclick: () => go('join') }, btnLabel(T('welcome.enterCode'), T('welcome.enterCodeSub'))),
        h('p', { class: 'muted' }, T('welcome.enterCodeNote'))));
  }

  /* 3. 付き合いはじめた日 → ふたりの場所を作って、招待コードを作る。日は、あとで入れてもよい（ホームと設定の SET） */
  if (s.step === 'create') {
    const create = (date) => busy(box, async () => {
      try { await store.rpc('create_couple', date ? { first_date: date } : {}); } catch (e) {
        // 2回押した・返事が届かなかった：もうできているので、そのままコードを作る
        if (e?.message !== 'already_in_couple') { fail(e); return; }
      }
      s.step = 'invite';
      await makeInvite(s);
      try { await refresh(); } catch (e) { console.warn('welcome: refresh', e?.message || e); draw(); }
    });
    const box = h('div', {},
      dayStrip({ value: s.date, onChange: (d) => { s.date = d; }, max: today() }),
      h('div', { class: 'row welcome-go' }, h('button', { class: 'btn', onclick: () => {
        if (!s.date) { fail(T('welcome.pickADate')); return; }
        create(s.date);
      } }, btnLabel(T('welcome.create'), T('welcome.createSub')))),
      h('div', { class: 'row welcome-later' }, h('button', { class: 'btn ghost', onclick: () => create(null) }, btnLabel(T('welcome.createLater'), T('welcome.createLaterSub')))),
      h('p', { class: 'muted' }, T('welcome.createLaterNote')));
    return page(T('welcome.createTitle'), T('welcome.createLead'), 'choose', box);
  }

  /* 4. 招待コードを送る */
  if (s.step === 'invite') {
    const said = h('p', { class: 'muted', role: 'status' });
    const box = h('div', { class: 'welcome-invite' });
    if (s.invite) {
      const text = inviteText(s.invite.code, s.invite.expires);
      const until = new Date(s.invite.expires);
      box.append(
        h('p', { class: 'invite-code' }, shown(s.invite.code)),
        h('p', { class: 'muted' }, T('welcome.inviteRule', { date: md(ymd(until.getFullYear(), until.getMonth() + 1, until.getDate())) })),
        // 共有シートは、タップしてすぐに呼ぶ（ブラウザでは、間に await があると出せない）
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => {
          said.textContent = '';
          shareText(text).then((r) => { if (r === 'copied') said.textContent = T('welcome.copied'); }).catch((e) => fail(e));
        } }, T('welcome.share'))),
        said);
    } else {
      box.append(h('p', { class: 'err' }, s.inviteErr || T('welcome.errSomething')),
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => busy(box, async () => { await makeInvite(s); draw(); }) }, T('welcome.retry'))));
    }
    box.append(h('div', { class: 'row welcome-go' }, h('button', { class: 'btn ghost', onclick: () => busy(box, async () => {
      s.step = 'done';
      try { await refresh(); } catch (e) {
        // ふたりの場所は作ったときに読めている。読みなおせなくても（つながらないなど）、そのまま書き始める
        console.warn('welcome: refresh', e?.message || e);
        if (data.couple) draw(); else { s.step = 'invite'; fail(e); }
      }
    }) }, T('welcome.start'))), h('p', { class: 'muted' }, T('welcome.startNote')));
    return page(T('welcome.inviteTitle'), T('welcome.inviteLead'), null, box);
  }

  /* 5. 招待コードを入れる → 「◯◯さんとペアになりますか？」 */
  if (s.step === 'join') {
    const input = h('input', { type: 'text', value: s.code, placeholder: 'XXXX-XXXX', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
      'aria-label': T('welcome.codeLabel') });
    const form = h('form', { class: 'welcome-form', onsubmit: (ev) => {
      ev.preventDefault();
      s.code = input.value;
      if (!s.code.replace(/[^0-9A-Za-z]/g, '')) { fail(T('welcome.enterTheCode')); return; }
      busy(form, async () => {
        try {
          const r = await store.rpc('peek_invite', { invite_code: s.code });
          if (r?.error) { fail(r.error); return; }
          s.peek = { name: r?.name || '' }; go('confirm');
        } catch (e) { fail(e); }
      });
    } }, h('label', {}, T('welcome.codeLabel'), input), h('button', { class: 'btn', type: 'submit' }, T('welcome.next')));
    return page(T('welcome.joinTitle'), T('welcome.joinLead'), 'choose', form);
  }
  if (s.step === 'confirm') {
    const box = h('div', { class: 'welcome-choices' },
      h('p', { class: 'welcome-q' }, s.peek?.name ? T('welcome.pairWith', { name: s.peek.name }) : T('welcome.pairWithPartner')),
      h('p', { class: 'muted' }, T('welcome.pairNote')),
      h('button', { class: 'btn', onclick: () => busy(box, async () => {
        let why = null;
        try {
          const r = await store.rpc('join_couple', { invite_code: s.code });
          if (r?.error) why = r.error;
        } catch (e) { why = e; }
        // 入れたのに返事が届かなかった（2回目は、使ったコードなので断られる）：もう入っているかを確かめてから、理由を出す
        if (why && !(await store.couple().catch(() => null))) { fail(why); return; }
        s.step = 'done';
        try { await refresh(); haptic('done'); } catch (e) { s.step = 'confirm'; fail(e); }
      }) }, btnLabel(T('welcome.join'), T('welcome.joinSub'))));
    return page(T('welcome.joinTitle'), null, 'join', box);
  }
  s.step = 'name';
  return welcomePage();
}

// 招待コードを作る（作りなおすと前のは使えない。7日で切れる。1回きり）。うまくいかなくても、この段のまま RETRY できる
async function makeInvite(s) {
  try {
    const r = await store.rpc('make_invite');
    s.invite = { code: r.code, expires: r.expires_at }; s.inviteErr = '';
  } catch (e) { s.invite = null; s.inviteErr = reason(e); }
}
