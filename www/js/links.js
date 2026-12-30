// サポート・プライバシーポリシー・利用規約のページ（docs/site を GitHub Pages で出す。設計書 D3・docs/legal.md）。
// 場所はここの1か所（.github/workflows/pages.yml と同じ）。ページは ja・en・ko がある。アプリの言語に合わせて開く（ないときは英語）。
// 外のリンクは <a href> のまま（アプリでは Safari で開く）。連絡先のメールはページにだけ書く（アプリはサポートのページを開く）
import { h } from './dom.js';
import { lang, T } from './i18n.js';

export const SITE = 'https://waku68.github.io/Paratrail/';
const PAGE_LANGS = ['ja', 'en', 'ko'];

export const siteUrl = (page, hash = '') => `${SITE}${PAGE_LANGS.includes(lang) ? lang : 'en'}/${page}.html${hash}`;

// プライバシーポリシー・利用規約・問題を報告（審査 1.2・5.1.1）。設定・最初の画面・ログインの画面のいちばん下に出す
export const legalLinks = () => h('div', { class: 'legal-links' },
  h('a', { class: 'link', href: siteUrl('privacy'), target: '_blank', rel: 'noopener' }, T('legal.privacy')),
  h('a', { class: 'link', href: siteUrl('terms'), target: '_blank', rel: 'noopener' }, T('legal.terms')),
  h('a', { class: 'link', href: siteUrl('support', '#report'), target: '_blank', rel: 'noopener' }, T('legal.report')));

// 特定商取引法に基づく表示（買い切りを売るので、買う前に見られるようにする。docs/legal.md の 5）。ページは日本語だけなので、どの言語でも ja を開く
export const salesLink = () => h('a', { class: 'link sales-link', href: `${SITE}ja/tokushoho.html`, target: '_blank', rel: 'noopener' }, T('legal.sales'));
