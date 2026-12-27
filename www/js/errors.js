// 画面に出すエラーの文。サーバーやブラウザが返す英語の原文は、画面に出さない（ログには残す。呼ぶ側の console.warn）。
//  ・said(文)：画面にそのまま出してよい、自分で書いたエラー（投げるときは new Error(T(…)) ではなくこれ）
//  ・why(e)：画面に出す文。said で作ったものはその文、ほかは「確かめて、もう一度」（fallback で変えられる）
import { T } from './i18n.js';

export const said = (text, extra = {}) => Object.assign(new Error(text), { shown: true }, extra);
export const why = (e, fallback = T('shell.tryAgain')) => (e?.shown ? e.message : fallback);
