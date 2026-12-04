// LOG（設定の奥、#/more/settings/log）：この端末のエラーと記録（log.js）。COPY・SHARE で問い合わせに添えられる。
// いちばん下から、確かめ用の画面（check.html）にも行ける。
import { h } from '../dom.js';
import { lang, T } from '../i18n.js';
import { today } from '../dates.js';
import { ask, btnLabel } from '../ask.js';
import { logText, onLog, clearLog } from '../log.js';
import { shareFile, appInfo } from '../native.js';
import { pageNav, pageHead } from '../shell.js';

// アプリの版は1回だけ聞いておく（ボタンを押してから待つと、iPhone ではコピーや共有が通らないことがある）
let info = null;
const infoReady = appInfo().then((i) => { info = i; });
const version = () => (info ? `${info.version} (${info.build})` : '');
// 渡すときの頭の1行：版・端末（User-Agent）・言語・今の時刻
const withHead = () => `Paratrail ${version() || 'web'} · ${navigator.userAgent} · ${lang} · ${new Date().toISOString()}\n${logText()}`;

// 画面は相手の更新などで描きなおされるので、書き足しを見る口と、コピーしたなどのお知らせは、ここに1つだけ持つ
let view = null, status = '', statusTimer = 0;
const paint = () => {
  if (!view?.box.isConnected) return;
  const text = logText();
  view.box.replaceChildren(text
    ? h('pre', { class: 'logview' }, text)
    : h('p', { class: 'empty' }, T('log.empty')));
  view.box.scrollTop = view.box.scrollHeight;
};
onLog(paint);
const say = (t) => {
  status = t; if (view?.status.isConnected) view.status.textContent = t;
  clearTimeout(statusTimer); if (t) statusTimer = setTimeout(() => say(''), 5000);
};

function copy() {
  const text = withHead();
  if (!navigator.clipboard?.writeText) { say(T('log.copyFailed')); return; }
  navigator.clipboard.writeText(text).then(() => say(T('log.copied')), () => say(T('log.copyFailed')));
}
function share(btn) {
  btn.disabled = true; say('');
  shareFile(new Blob([withHead()], { type: 'text/plain' }), `paratrail-log-${today()}.txt`, { webShare: true })
    .catch((e) => say(e.message || String(e)))
    .finally(() => { btn.disabled = false; });
}
async function clear() {
  if (!(await ask(T('log.clearAsk'), { ok: btnLabel(T('log.clearConfirm'), T('log.clearConfirmSub')), danger: true }))) return;
  clearLog(); say('');
}

function logPage() {
  // アプリの版（ブラウザでは出さない）
  const ver = h('p', { class: 'muted log-ver', hidden: !version() }, version() && `Paratrail ${version()}`);
  if (!info) infoReady.then(() => { if (info) { ver.textContent = `Paratrail ${version()}`; ver.hidden = false; } });
  const shareBtn = h('button', { class: 'btn ghost', onclick: () => share(shareBtn) }, T('log.share'));
  view = { box: h('div', { class: 'logbox' }), status: h('p', { class: 'muted log-status', role: 'status' }, status) };
  const page = h('div', {}, pageNav({ href: '#/more/settings', label: T('shell.backToSettings') }), pageHead(T('name.log')),
    h('p', { class: 'sg-lead' }, T('log.lead')),
    ver,
    h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: copy }, T('log.copy')),
      shareBtn,
      h('button', { class: 'link', onclick: clear }, T('log.clear'))),
    view.status,
    view.box,
    h('div', { class: 'log-foot' },
      h('a', { class: 'link', href: 'check.html' }, T('log.checkPage')),
      h('p', { class: 'muted' }, T('log.checkPageNote'))));
  queueMicrotask(paint);   // 画面に入ってから（いちばん下まで送るため）
  return page;
}

export { logPage };
