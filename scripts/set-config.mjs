// TestFlight のビルドのときに、本物の Supabase の URL と publishable key を www/js/config.js に入れる（Phase 2 の 14）。
// 値は GitHub の Secrets（SUPABASE_URL・SUPABASE_PUBLISHABLE_KEY）から環境変数で受けとる。リポジトリの config.js は空のまま
// （CI の作業用のコピーだけを書きかえる）。どちらもなければ、何もしない（今までどおりお試しモード）。
// アプリの中身はだれでも取り出せるので、入れてよいのは公開してよい鍵だけ。秘密の鍵（sb_secret_…・service_role の JWT）は止める。
// 値はログに出さない（GitHub も Secrets は伏せるが、念のため。形がちがうときも、どこがちがうかだけを出す）。
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 本物の Supabase のプロジェクトの URL（https://<20 文字の英小文字と数字>.supabase.co）
const URL_FORM = /^https:\/\/[a-z0-9]{20}\.supabase\.co$/;

// 昔の形の鍵（JWT）の role。読めなければ null
function jwtRole(key) {
  const part = key.split('.')[1];
  if (!part) return null;
  try { return JSON.parse(Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))?.role ?? null; } catch { return null; }
}

// 入れてよい鍵か。だめなら理由（値は入れない）
export function keyProblem(key) {
  if (/^sb_secret_/.test(key)) return '秘密の鍵（sb_secret_…）です。アプリに入れてよいのは publishable key（sb_publishable_…）だけです';
  if (/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(key)) return null;
  if (/^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) {
    const role = jwtRole(key);
    if (role === 'anon') return null;
    return role === 'service_role' ? '秘密の鍵（service_role）です。アプリに入れてよいのは publishable key（または anon）だけです' : `JWT の role が anon ではありません（${role ?? '読めない'}）`;
  }
  return 'publishable key（sb_publishable_…）の形ではありません';
}

// config.js の中身に値を入れたものを返す。だめなら投げる（値は入れない）。どちらも空なら null（お試しモードのまま）
export function applyConfig(src, { url = '', key = '' } = {}) {
  url = url.trim().replace(/\/+$/, ''); key = key.trim();
  if (!url && !key) return null;
  if (!url || !key) throw new Error(`Secrets の ${url ? 'SUPABASE_PUBLISHABLE_KEY' : 'SUPABASE_URL'} がありません（片方だけでは入れません）`);
  if (!URL_FORM.test(url)) throw new Error('SUPABASE_URL が https://<プロジェクト>.supabase.co の形ではありません');
  const bad = keyProblem(key);
  if (bad) throw new Error(`SUPABASE_PUBLISHABLE_KEY：${bad}`);
  let out = src;
  for (const [name, value] of [['SUPABASE_URL', url], ['SUPABASE_ANON_KEY', key]]) {
    const empty = `${name}: ''`;
    if (out.split(empty).length !== 2) throw new Error(`config.js に空の ${name} が1つだけある形ではありません（もう入っている？）`);
    out = out.replace(empty, () => `${name}: '${value}'`);   // 形を確かめたので、' や \ は入っていない
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = fileURLToPath(new URL('../www/js/config.js', import.meta.url));
  try {
    const out = applyConfig(readFileSync(file, 'utf8'), { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_PUBLISHABLE_KEY });
    if (out === null) console.log('config.js：Secrets に Supabase の値がないので、お試しモードのまま');
    else { writeFileSync(file, out); console.log('config.js：本物の Supabase につなぐ値を入れた（値は出さない）'); }
  } catch (e) {
    console.log(`::error::${e.message}`);
    process.exitCode = 1;
  }
}
