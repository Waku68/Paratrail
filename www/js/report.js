// 「訳がおかしいところを知らせる」（設定のいちばん下。設計書 §3.7）。シートの中身を作る。
// 送り先は表 translation_reports（関数 report_translation）。表示の言語・アプリの版・さっき開いていた画面の名前をいっしょに送る。
// 書いた文はログに出さない。お試しモードでは送れないので、サポートのページ（メール）へのリンクを出す
import { h } from './dom.js';
import { lang, T } from './i18n.js';
import { why, said } from './errors.js';
import { store } from './state.js';
import { notice } from './ask.js';
import { appInfo } from './native.js';
import { recentScreens } from './shell.js';
import { closeSheet } from './sheet.js';
import { siteUrl } from './links.js';

const MAX = 500;   // データベースの決まり（translation_reports.sql）と同じ
export function reportBody() {
  if (store.mode === 'demo') return [h('p', { class: 'muted' }, T('report.demo')),
    h('a', { class: 'btn ghost', href: siteUrl('support', '#report'), target: '_blank', rel: 'noopener' }, T('legal.report'))];
  const wrong = h('textarea', { maxlength: String(MAX), rows: '3' }), better = h('textarea', { maxlength: String(MAX), rows: '3' });
  const err = h('p', { class: 'err', role: 'alert' });
  const btn = h('button', { class: 'btn', type: 'submit' }, T('report.send'));
  const send = async (ev) => {
    ev.preventDefault();
    if (btn.disabled) return;
    err.textContent = '';
    if (!wrong.value.trim()) { err.textContent = T('forms.pleaseFillIn', { label: T('report.wrong') }); wrong.focus(); return; }
    btn.disabled = true;
    try {
      const info = await appInfo();
      await store.rpc('report_translation', { lang, version: info ? `${info.version} (${info.build})` : 'web', screens: recentScreens(), wrong: wrong.value.trim(), better: better.value.trim() });
      wrong.value = ''; better.value = '';
      closeSheet(); notice(T('report.thanks'));
    } catch (e) {
      console.warn('translation report:', e?.message || e);
      err.textContent = why(e?.message === 'too_many_reports' ? said(T('report.tooMany')) : e);
    } finally { btn.disabled = false; }
  };
  return [h('p', { class: 'muted' }, T('report.lead')),
    h('form', { class: 'report-form', onsubmit: send },
      h('label', { class: 'field' }, h('span', { class: 'flabel' }, T('report.wrong'), h('span', { class: 'req' }, T('forms.required'))), wrong),
      h('label', { class: 'field' }, h('span', { class: 'flabel' }, T('report.better')), better),
      h('p', { class: 'muted' }, T('report.also')),
      err, h('div', { class: 'row' }, btn))];
}
