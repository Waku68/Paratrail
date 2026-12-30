// 使い方: node run.mjs <サイトのフォルダ> <出力フォルダ>
// 全画面を順に開いて操作し、そのときの画面の中身（DOM）をファイルに書き出す。リファクタ前後で diff を取る。
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
// playwright は tests/ に入れたもの（npm install）を使う。なければ、作業環境に入っているものを使う
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/npm-tools/node_modules/')('playwright')); }
const CHROME = process.env.CHROME || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);

const [root, out] = process.argv.slice(2).map((p) => path.resolve(p));
const here = path.dirname(fileURLToPath(import.meta.url));
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT || 8123), BASE = `http://localhost:${PORT}/`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.woff2': 'font/woff2', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(fs.readFileSync(f));
}).listen(PORT);

const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVQIW2P8z8Dwn4GBgYGJAQoAHxcCAr7cHFIAAAAASUVORK5CYII=', 'base64');
const DATA_PX = `data:image/png;base64,${PX.toString('base64')}`;
const A = 'a', B = 'b';
const U1 = '11111111-1111-4111-8111-111111111111', U2 = '22222222-2222-4222-8222-222222222222';
// ログインありの代役のふたり（付き合った日は、お試しモードと同じ見本の日付）
const C1 = 'c0c0c0c0-0000-4000-8000-000000000001';
const COUPLE = { id: C1, start_date: '2024-06-28', start_date_prev: null, start_date_changed_at: null, start_date_changed_by: null, start_date_change: null, count_from_one: false, created_at: '2026-01-01T00:00:00.000Z', closing_at: null, purge_after: null };
// 代役の記録・ひとこと・気分には、どれもふたり（C1）を付ける（本物のデータベースと同じ）
const inCouple = (d) => Object.fromEntries(Object.entries(d).map(([k, rows]) => [k, rows.map((r) => ({ ...r, couple_id: C1 }))]));
// 本物の表の欄（supabase/migrations の create table と add column から読む）。代役は、ない欄と、空にできない欄を空で送ると止める
// 欄 → { notNull, hasDefault }
function schemaFromMigrations() {
  const dir = path.join(here, '../supabase/migrations');
  const sql = fs.readdirSync(dir).filter((n) => n.endsWith('.sql')).sort().map((n) => fs.readFileSync(path.join(dir, n), 'utf8').replace(/--[^\n]*/g, '')).join('\n');
  const col = (line) => ({ notNull: /\bnot null\b|\bprimary key\b/i.test(line), hasDefault: /\bdefault\b/i.test(line) });
  const tables = {};
  for (const [, name, body] of sql.matchAll(/create table public\.(\w+)\s*\(([\s\S]*?)\n\);/g)) {
    tables[name] = {};
    for (const line of body.split('\n').map((l) => l.trim().replace(/,$/, '')).filter(Boolean)) {
      if (/^(primary key|unique|check|constraint|foreign key)\b/i.test(line)) continue;
      tables[name][line.split(/\s+/)[0]] = col(line);
    }
  }
  for (const [, name, c, rest] of sql.matchAll(/alter table public\.(\w+)\s+add column\s+(\w+)\s+([^;]+);/g)) tables[name][c] = col(rest);
  return tables;
}
const SCHEMA = schemaFromMigrations();
// 写真の上限（photo_quota.sql の photo_limits()）。代役（fake-supabase.js）は、ここから読んだ数で止める
function limitsFromMigrations() {
  const dir = path.join(here, '../supabase/migrations');
  const sql = fs.readdirSync(dir).filter((n) => n.endsWith('.sql')).sort().map((n) => fs.readFileSync(path.join(dir, n), 'utf8')).join('\n');
  const m = /function public\.photo_limits\(\)[\s\S]*?jsonb_build_object\('free', (\d+), 'paid', (\d+)\)/.exec(sql);
  if (!m) throw new Error('マイグレーションに photo_limits() がない');
  return { free: Number(m[1]), paid: Number(m[2]) };
}
const LIMITS = limitsFromMigrations();
function seed(a, b, photo) {
  let n = 0; const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  const E = (section, author, o) => ({ id: id(), section, author, created_at: `2026-10-${String(10 + n).padStart(2, '0')}T03:00:00.000Z`, category: null, title: '', body: '', date: null, lat: null, lng: null, photo: null, ...o });
  const entries = [
    E('place', a, { title: '江ノ島の水族館', body: 'クラゲがきれいだった', date: '2024-08-11', lat: 35.3094, lng: 139.4801, photo }),
    E('place', b, { title: '金沢21世紀美術館', date: '2025-03-02', lat: 36.5609, lng: 136.6582 }),
    E('place', a, { title: 'いつもの公園', body: '散歩' }),
    E('wish', b, { title: '富士急ハイランド', body: 'ええじゃないかに乗りたい', lat: 35.4872, lng: 138.7804 }),
    E('wish', a, { title: '北海道', photo }),
    E('like', a, { category: '食べ物', title: '抹茶ラテ', body: '甘さひかえめ', photo }),
    E('like', a, { category: '曲', title: 'Wonderwall Oasis' }),
    E('like', b, { category: '仕草', title: '笑うときに目を細める' }),
    E('like', b, { category: 'アニメ', title: 'ぼっち・ざ・ろっく！', photo }),
    E('gift', a, { title: '手編みのマフラー', date: '2024-12-24', photo }),
    E('gift', b, { title: '腕時計', date: '2026-06-28', body: '2周年' }),
    E('dislike', a, { title: '満員電車' }),
    E('dislike', b, { title: 'パクチー', body: 'においがだめ' }),
    E('value', a, { title: '理想の休日', body: '家でゆっくり' }),
    E('value', b, { title: '理想の休日', body: '外に出かけたい' }),
    E('value', b, { title: 'お金の使い方', body: '体験に使う' }),
    E('value', a, { title: '連絡の頻度', body: '毎日すこし' }),
    E('anniversary', a, { title: 'はじめて旅行した日', date: '2024-11-28' }),
    E('anniversary', b, { title: 'クリスマス', date: '2026-12-24' }),
    E('hero', a, { category: 'a', photo }),
    E('hero', b, { category: 'b', photo }),
  ];
  const M = (user_id, date, level, note = '', shared = false) => ({ id: id(), user_id, date, level, note, shared, created_at: `${date}T12:00:00.000Z` });
  const moods = [M(a, '2026-09-30', 2, 'テスト前'), M(a, '2026-10-20', 4), M(a, '2026-11-01', 5, '旅行'), M(a, '2026-11-15', 3), M(a, '2026-11-15', 1, '二重'), M(a, '2026-11-27', 4, 'あしたは記念日'),
    M(b, '2026-11-20', 2, 'ないしょ'), M(b, '2026-11-21', 4, '見せる', true)];
  const C = (entry_id, author, body) => ({ id: id(), entry_id, author, body, created_at: `2026-11-0${n % 9 + 1}T03:00:00.000Z` });
  const comments = [C(entries[0].id, b, 'また行こう'), C(entries[0].id, a, 'うん'), C(entries[5].id, b, '覚えててくれた')];
  return { entries, moods, comments };
}
// 代役の Apple Music の曲（fake-supabase.js の music が返す）
const SONGS = [
  { id: '1', name: 'Wonderwall', artist: 'Oasis', url: 'https://music.apple.com/jp/song/1', preview: 'https://audio.example/1.m4a', art: 'https://img.example/a/600x600bb.jpg' },
  { id: '2', name: 'Wonderwall (Live)', artist: 'Oasis', url: 'https://music.apple.com/jp/song/2', preview: 'https://audio.example/2.m4a', art: 'https://img.example/b/600x600bb.jpg' },
  { id: '3', name: 'Wonderwall (No preview)', artist: 'Oasis', url: 'https://music.apple.com/jp/song/3', preview: null, art: 'https://img.example/c/600x600bb.jpg' },
  { id: '4', name: 'Elsewhere', artist: 'Zqx', url: 'https://music.apple.com/us/song/4', preview: 'https://audio.example/4.m4a', art: 'https://img.example/d/600x600bb.jpg', only: 'us' }];

const errors = [];
// 流れが途中で落ちると、その先で待っていたもの（ダウンロード待ちなど）があとで時間切れになる。ここで落ちると結果が出ないので、エラーとして残して続ける
process.on('unhandledRejection', (e) => { errors.push(`UNHANDLED: ${String(e?.message ?? e).split('\n')[0]}`); });
// 設定の行を押して、下から出るシートを開く（前のシートが開いていたら閉じてから）
const closeSet = async (page) => { if (await page.locator('.lowsheet[open]').count()) { await page.locator('.lowsheet .x').click(); await page.waitForTimeout(300); } };
const openSet = async (page, key) => { await closeSet(page); await page.locator(`[data-row=${key}]`).click(); await page.waitForTimeout(350); };

// Apple でサインインの代役（ios/App/App/AppleSignInPlugin.swift のかわり。ページの中で動く）。
// window.Capacitor.Plugins.AppleSignIn に入れる（isNativePlatform は入れないので、ほかはブラウザのまま。アプリの代役 fakeCapacitor は、これを引きつぐ）。
// 本物の Apple と同じく、渡された nonce をそのまま ID トークンの nonce に入れる（ハッシュにするのはアプリの側）。
// window.__apple の who（だれ）・mode（ok・cancel・fail・swap＝nonce をすりかえたトークン）・name（最初の1回だけ来る名前）で答えを変える。
// トークン・コード・名前には zqx を入れておき、ログに出ていないかを探す
function appleStandIn() {
  const A = window.__apple = { who: 'ao', mode: 'ok', name: null, calls: [], issued: [] };
  const b64u = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const AppleSignIn = {
    async authorize({ nonce, scopes } = {}) {
      A.calls.push({ nonce, scopes });
      await new Promise((ok) => setTimeout(ok, 5));
      if (A.mode === 'cancel') throw Object.assign(new Error('com.apple.AuthenticationServices.AuthorizationError 1001'), { code: 'CANCELED' });
      if (A.mode === 'fail') throw Object.assign(new Error('com.apple.AuthenticationServices.AuthorizationError 1000'), { code: 'FAILED' });
      const claims = { iss: 'https://appleid.apple.com', aud: 'com.waku68.paratrail', sub: `zqx-apple-${A.who}`, nonce: A.mode === 'swap' ? 'f'.repeat(64) : nonce };
      const out = { idToken: `${b64u({ alg: 'RS256', kid: 'zqxkid' })}.${b64u(claims)}.zqxsignature`, authorizationCode: `zqxcode-${A.calls.length}` };
      if (A.name) Object.assign(out, A.name);
      A.issued.push(out);
      return out;
    },
  };
  window.Capacitor = { ...window.Capacitor, Plugins: { ...window.Capacitor?.Plugins, AppleSignIn } };
}
// ログインの画面で Apple でサインインを押す（代役の答えを決めてから）
async function signIn(page, who = 'ao', mode = 'ok', name = null) {
  await page.evaluate(([who, mode, name]) => Object.assign(window.__apple, { who, mode, name }), [who, mode, name]);
  await page.locator('.apple-btn').click();
}
const APPLE_NAME = { givenName: 'Zqxgiven', familyName: 'Zqxfamily', fullName: 'Zqxgiven Zqxfamily' };
const loginErr = (page) => page.locator('.login-box .err').textContent().catch(() => '');

// tour：初めての人へのツアー（www/js/tour.js）を出す。ふだんは見たことにしておく（ほかの流れの邪魔をしない。ツアーは tourFlow で見る）
// locale・zone：端末の言語と時間帯（ふだんは日本）
async function newPage(browser, mode, lang, { apple = true, tour = false, locale = 'ja-JP', zone = 'Asia/Tokyo' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, timezoneId: zone, locale, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-11-28T10:00:00+09:00'));
  const demo = { me: A, profiles: [{ id: A, display_name: 'あお', notify: false }, { id: B, display_name: 'はる', notify: false }], ...seed(A, B, DATA_PX) };
  const live = { profiles: [{ id: U1, display_name: 'ao', notify: false }, { id: U2, display_name: 'haru', notify: false }],
    couples: [COUPLE], couple_members: [U1, U2].map((user_id) => ({ couple_id: C1, user_id, joined_at: COUPLE.created_at, left_at: null })),
    ...inCouple(seed(U1, U2, `${C1}/${U1}/p.jpg`)) };
  await page.addInitScript(({ mode, lang, demo, live, schema, limits, tour, songs }) => {
    window.__schema = schema; window.__limits = limits; window.__songs = songs;
    let n = 0; crypto.randomUUID = () => `99999999-0000-4000-8000-${String(++n).padStart(12, '0')}`;
    let s = 42; Math.random = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      if (lang !== 'ja') localStorage.setItem('paratrail-lang', lang);
      if (mode === 'demo') localStorage.setItem('paratrail-demo', JSON.stringify(demo));
      if (!tour) localStorage.setItem('paratrail-tour', 'done');
    }
    window.__seed = live;
  }, { mode, lang, demo, live, schema: SCHEMA, limits: LIMITS, tour, songs: SONGS });
  if (mode === 'live' && apple) await page.addInitScript(appleStandIn);
  page.on('pageerror', (e) => errors.push(`[${mode}/${lang}] pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(`[${mode}/${lang}] console: ${m.text()}`); });
  await ctx.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
    if (url.origin === BASE.slice(0, -1)) {
      if (url.pathname === '/js/config.js') {
        // リポジトリの config.js は Supabase が空（お試しモード）。live のときだけ、代役（fake-supabase.js）につなぐ値を入れる
        const src = fs.readFileSync(path.join(root, 'js/config.js'), 'utf8')
          .replace(/SUPABASE_URL: '[^']*'/, mode === 'live' ? "SUPABASE_URL: 'https://fake.supabase.co'" : "SUPABASE_URL: ''")
          .replace(/SUPABASE_ANON_KEY: '[^']*'/, mode === 'live' ? "SUPABASE_ANON_KEY: 'sb_fake'" : "SUPABASE_ANON_KEY: ''");
        return route.fulfill({ status: 200, contentType: 'text/javascript', body: src });
      }
      // アプリに入れた supabase-js（www/vendor/）も、代役に差しかえる
      if (url.pathname === '/vendor/supabase.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(here, 'fake-supabase.js'), 'utf8') });
      // NOFONTS=1：フォントを読まない。フォントをアプリに入れる前の版（Google Fonts はテストでは読めなかった）とくらべるときに使う。
      // フォントがあると文字の幅が変わり、写真の位置などがずれるため
      if (process.env.NOFONTS && url.pathname.startsWith('/vendor/fonts/')) return route.abort();
      return route.continue();
    }
    // ここから下の esm.sh・unpkg は、前の版（ライブラリを CDN から読んでいたころ）をくらべる元として流すときのため
    if (url.hostname === 'esm.sh' && url.pathname.includes('supabase')) return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(here, 'fake-supabase.js'), 'utf8') });
    if (process.env.EXTRA && url.hostname === 'esm.sh' && url.pathname.includes('jszip')) return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(here, 'node_modules/jszip/dist/jszip.min.js'), 'utf8') + '\nexport default window.JSZip;' });
    // Apple の地図（MapKit JS）は、代役（fake-mapkit.js）。MAPKIT_TOKEN があるときだけ本物（realMapFlow。scripts/mapkit-check.mjs から）
    if (process.env.MAPKIT_TOKEN && /\.(apple-mapkit|apple)\.com$/.test(url.hostname)) return route.continue();
    if (url.href === 'https://cdn.apple-mapkit.com/mk/6/mapkit.core.js') return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(here, 'fake-mapkit.js'), 'utf8') });
    if (url.hostname === 'fake.supabase.co' || url.hostname === 'img.example') return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PX });
    if (/wikipedia\.org|wikimedia\.org/.test(url.hostname)) return json({});
    return route.abort();
  });
  return { ctx, page };
}

const norm = (html) => html.replace(/blob:http:\/\/localhost:\d+\/[0-9a-f-]+/g, 'blob:X').replace(/ style=""/g, '').replace(/></g, '>\n<');
function snapper(page, prefix) {
  let i = 0;
  return async (name, wait = 450) => {
    await page.waitForTimeout(wait);
    // ロード画面（#splash）は、消えるまで待つ（円がひらく途中の形は毎回ちがう）。開けずに止まったときは残るので、待ちすぎない
    await page.waitForFunction(() => !document.getElementById('splash'), null, { timeout: 3000 }).catch(() => {});
    const html = await page.evaluate(() => {
      const c = document.body.cloneNode(true);
      c.querySelector('#splash')?.removeAttribute('style');
      return `<!-- hash=${location.hash} htmlclass=${document.documentElement.className} htmlstyle=${document.documentElement.getAttribute('style') || ''} lang=${document.documentElement.lang} -->\n${c.innerHTML}`;
    });
    fs.writeFileSync(path.join(out, `${prefix}-${String(++i).padStart(2, '0')}-${name}.html`), norm(html));
    if (process.env.SHOTS) await page.screenshot({ path: path.join(out, `${prefix}-${String(i).padStart(2, '0')}-${name}.png`) });
  };
}
const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); };
const btn = (page, text, scope = 'body') => page.locator(`${scope} >> role=button[name="${text}"]`).first();
async function fillForm(page, { title, body, chip }) {
  const dlg = page.locator('dialog.modal[open]').last();
  if (chip) await dlg.locator('.chips .chip', { hasText: chip }).first().click();
  if (title != null) await dlg.locator('.field input[type=text]:not([readonly]):not(.song-q)').last().fill(title);
  if (body != null) await dlg.locator('textarea').first().fill(body);
}
// HOME の写真（もう入っているほう）をひらいて、CHANGE で写真選びにする
const changeHero = async (page) => { await page.locator('.slot.a').click(); await page.waitForTimeout(300); await page.locator('dialog.viewer[open] button', { hasText: 'CHANGE' }).click(); };
// 一覧のカードを押して、詳細をひらく（直す・消す・写真を足すは詳細の中）
const openCard = async (page, title) => { await page.locator('.card', { hasText: title }).locator('.card-open').first().click(); await page.waitForTimeout(400); return page.locator('dialog.detail[open]'); };
const closeCard = async (page) => { await page.locator('dialog.detail[open] .x').click(); await page.waitForTimeout(350); };
const submit = (page) => page.locator('dialog.modal[open] button[type=submit]').last().click();
// PLACES の一覧の行をひらく（5件にしぼられて隠れていたら、先に MORE で全部ひらく）
async function openRow(page, title) {
  const r = page.locator('.lrow', { hasText: title });
  if (!(await r.count())) await page.locator('.list-more', { hasText: 'MORE' }).click();
  await r.click();
}

async function routesTour(page, snap) {
  for (const [name, hash] of [['home', '#/'], ['map', '#/map'], ['mood', '#/mood'], ['more', '#/more'], ['like', '#/more/like'], ['gift', '#/more/gift'],
    ['dislike', '#/more/dislike'], ['values', '#/more/values'], ['anniv', '#/more/anniv'], ['settings', '#/more/settings'], ['legacy', '#/s/like'], ['unknown', '#/more/nope']]) {
    await go(page, hash); await snap(name, name === 'map' ? 1200 : 450);
  }
}

async function demoFlow(browser, lang) {
  const { ctx, page } = await newPage(browser, 'demo', lang);
  const snap = snapper(page, `demo-${lang}`);
  await page.goto(BASE); await snap('start', 900);
  if (process.env.STRESS) {   // 年表の「ふわっと出す」のタイミングだけを何度もためす
    const counts = [];
    for (let k = 0; k < 14; k++) {
      await go(page, '#/more/nope'); await page.waitForTimeout(300); await go(page, '#/'); await page.waitForTimeout(300);
      await page.evaluate(() => window.scrollTo(0, 99999)); await page.waitForTimeout(700);
      await page.locator('.home-tl button.it').first().click(); await page.waitForTimeout(450);
      counts.push(await page.evaluate(() => document.querySelectorAll('.fade.in').length));
      await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
    }
    console.log('fade.in counts:', counts.join(' ')); await ctx.close(); return;
  }
  await routesTour(page, snap);
  // ホームを下までスクロール（年表）
  await go(page, '#/'); await page.waitForTimeout(300);
  await page.evaluate(() => window.scrollTo(0, 99999)); await snap('home-scrolled', 700);
  await page.locator('.home-tl button.it').first().click(); await snap('timeline-detail');
  await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
  // MORE：ぜんぶ開く → 詳細 → ひとこと
  await go(page, '#/more'); await page.waitForTimeout(300);
  for (const b of await page.locator('button.acc-head').all()) await b.click();
  await snap('more-open', 900);
  // コルクボードのカードは長押しで詳細（タップはえらぶだけ）
  await page.locator('.cork-board .pol', { hasText: '抹茶ラテ' }).click({ delay: 600 }); await snap('detail-like');
  await page.locator('dialog[open] .talk input').fill('テストのひとこと'); await page.locator('dialog[open] .talk button[type=submit]').click(); await snap('detail-commented');
  await page.locator('dialog[open] .talk .c button').last().click(); await page.locator('dialog.ask[open] .btn').first().click(); await snap('detail-comment-deleted');
  await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
  await page.locator('.cork-board .pol', { hasText: 'Wonderwall' }).click({ delay: 600 }); await snap('detail-song', 900);
  await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
  // MORE の + ADD（Values / Days）
  await page.locator('li', { hasText: 'Values' }).locator('button', { hasText: '+ ADD' }).click(); await snap('value-form');
  await fillForm(page, { title: '将来住みたい場所', body: '海の近く' }); await submit(page); await snap('value-added');
  await page.locator('li', { hasText: 'Days' }).first().locator('button', { hasText: '+ ADD' }).click(); await snap('anniv-form');
  await fillForm(page, { title: '花火を見た日' });
  await page.locator('dialog[open] .strip .day').nth(4).click(); await snap('anniv-form-picked');
  await submit(page); await snap('anniv-added');
  // LIKES：しぼりこみ → 追加（必須エラー → 保存）→ 編集 → 削除
  await go(page, '#/more/like'); await page.waitForTimeout(300);
  await page.locator('.chips .chip').nth(5).click(); await snap('like-filter');
  await page.locator('.head .btn').click(); await snap('like-form');
  await submit(page); await snap('like-form-error', 200);
  await fillForm(page, { title: 'ラーメン', body: 'しょうゆ', chip: { ja: '食べ物', en: 'Food', ko: '음식' }[lang] }); await snap('like-form-filled', 1300);
  await submit(page); await snap('like-added');
  await page.locator('.chips .chip').first().click(); await page.waitForTimeout(200);
  await (await openCard(page, 'ラーメン')).locator('button', { hasText: 'EDIT' }).click(); await snap('like-edit-form');
  await fillForm(page, { title: 'みそラーメン' });
  await page.locator('dialog[open] .x').last().click(); await snap('like-edit-guard', 300);
  await page.locator('dialog.ask[open] .btn.ghost').click(); await page.waitForTimeout(250);
  await submit(page); await snap('like-edited');
  await page.locator('dialog.detail[open] button', { hasText: 'DELETE' }).click(); await snap('like-delete-ask', 300);
  await page.locator('dialog.ask[open] .btn').first().click(); await snap('like-deleted');
  // 写真を足す（編集画面を通す）
  await go(page, '#/more/dislike'); await page.waitForTimeout(300);
  await go(page, '#/more/gift'); await page.waitForTimeout(300);
  // GIFTS：「もらったもの」をえらんで足す（相手から、と出る）
  await page.locator('.head .btn').click(); await page.waitForTimeout(300);
  await fillForm(page, { title: 'ペアのマグカップ', chip: { ja: 'もらったもの', en: 'Received', ko: '받은 선물' }[lang] }); await snap('gift-received-form');
  await submit(page); await snap('gift-received-added');
  const card = page.locator('.card', { hasText: '腕時計' });
  await page.evaluate(() => document.querySelector('.view')?.scrollIntoView());
  // VALUES：書く
  await go(page, '#/more/values'); await page.waitForTimeout(300);
  await page.locator('.card', { hasText: 'お金の使い方' }).locator('button', { hasText: 'WRITE' }).click(); await snap('value-write-form');
  await fillForm(page, { body: '貯金もしたい' }); await submit(page); await snap('value-written');
  void card;
  // PLACES：ピン → 吹き出し → 詳細 → 行った！ → その場の追加フォーム
  await go(page, '#/map'); await page.waitForTimeout(1200);
  await page.locator('.chips .chip.wish').click(); await snap('map-wish', 900);
  await page.locator('.chips .chip.all').click(); await page.waitForTimeout(900);
  await page.locator('.big-map .pin-box').first().click({ force: true }); await snap('map-bubble');
  await page.locator('.mpop-more').click(); await snap('map-detail');
  await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
  await openRow(page, '富士急ハイランド'); await snap('wish-detail');
  await page.locator('dialog[open] button', { hasText: 'BEEN THERE' }).click(); await snap('went-form');
  await fillForm(page, { body: '行ってきた' }); await submit(page); await snap('went-done', 1200);
  await page.locator('dialog[open] .x').click().catch(() => {}); await page.waitForTimeout(300);
  await page.locator('.addbox .seg button').nth(1).click(); await snap('map-add-wish');
  await page.locator('.addbox .field input[type=text]').first().fill('東京タワー');
  await page.locator('.addbox button', { hasText: 'PICK ON MAP' }).click(); await snap('map-add-geo', 900);
  await page.locator('.addbox .map.pick').click({ position: { x: 120, y: 90 } }); await snap('map-add-geo2', 600);
  await page.locator('.addbox button[type=submit]').click(); await snap('map-added', 1300);
  // MOOD：点 → 吹き出し → 編集 → 保存 → 拡大 → 削除
  await go(page, '#/mood'); await page.waitForTimeout(500);
  await page.locator('.mchart .pt').nth(1).locator('circle').nth(1).click({ force: true }); await snap('mood-pop');
  await page.locator('.mpop-edit').click(); await snap('mood-edit', 700);
  await page.locator('#mood-add .levels button').nth(1).click();
  await page.locator('#mood-add textarea').fill('書きなおし'); await page.locator('#mood-add button[type=submit]').click(); await snap('mood-saved');
  await page.locator('.mzoom button').last().click(); await snap('mood-zoom');
  await page.locator('#mood-add .daypick-foot .chip').first().click(); await page.waitForTimeout(200);
  await page.locator('#mood-add .strip .day').nth(14).click(); await snap('mood-dup-day');
  await page.locator('#mood-add button', { hasText: 'DELETE THIS DAY' }).click(); await page.locator('dialog.ask[open] .btn').first().click(); await snap('mood-deleted');
  await page.locator('#mood-add button[type=submit]').click(); await snap('mood-error', 200);
  // SETTINGS：どの行にも今の値が出ていて、押すとシートが下から出る。変えると行の値も変わる
  await go(page, '#/more/settings'); await page.waitForTimeout(300);
  {
    const bad = (msg) => errors.push(`[${lang}] ${msg}`);
    const vals = () => page.locator('.srow .sval').allTextContents(), val = (key) => page.locator(`[data-row=${key}] .sval`).textContent();
    const want = { ja: ['PLACES・MOOD', 'いつもの', 'コルクと画鋲', 'JP + EN'], en: ['PLACES・MOOD', 'ORIGINAL', 'CORK & PINS', 'ALL ENGLISH'], ko: ['PLACES・MOOD', '기본', '코르크와 압정', 'KR + EN'] }[lang];
    if (JSON.stringify(await vals()) !== JSON.stringify(want) || await page.locator('.lowsheet').count()) bad(`設定の行の値がちがう・初めからシートが開いている（${JSON.stringify(await vals())}）`);
    if (await page.locator('.set-me').textContent() !== 'あお' || await page.locator('.pair-name').textContent() !== 'はる') bad('設定のカードに、ふたりの名前が出ていない');
    await openSet(page, 'board'); await page.locator('.lowsheet .chip').nth(1).click();
    if (await val('board') !== { ja: 'ホワイトボードと磁石', en: 'WHITEBOARD & MAGNETS', ko: '화이트보드와 자석' }[lang]) bad(`ボードを変えても、設定の行の値が変わらない（${await val('board')}）`);
    await page.locator('.lowsheet .chip').nth(0).click();
    // 閉じる：外側をタップ・持ち手を下へ引く
    await page.mouse.click(195, 40); await page.waitForTimeout(300);
    if (await page.locator('.lowsheet').count()) bad('外側をタップしても、設定のシートが閉じない');
    // 色のテーマ：6色のボタンとスライダーが、はじめから両方出ている。どちらでえらんでも、もう片方と行の値がついてくる
    await openSet(page, 'theme');
    const picks = page.locator('.theme-picks .pick'), hue = page.locator('.lowsheet .hue');
    const pressed = () => page.locator('.theme-picks .pick[aria-pressed=true]').evaluateAll((l) => l.map((b) => b.dataset.pick).join());
    const pink = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pink').trim());
    if (await picks.count() !== 6 || !(await picks.last().isVisible()) || !(await hue.isVisible())) bad('色のシートに、6色のボタンとスライダーが両方出ていない');
    const first = await pink();
    await hue.fill('100');
    if (await pink() === first || await pressed() !== '' || await val('theme') !== 'CUSTOM' || await page.locator('.pick-name').textContent() !== 'CUSTOM') bad(`スライダーで色が変わらない・値が CUSTOM にならない（${await pressed()} ${await val('theme')}）`);
    await snap('settings-hue', 200);
    await picks.nth(4).click();
    if (await hue.inputValue() !== '205' || await pressed() !== 'sky') bad(`色のボタンを押しても、スライダーがついてこない（${await hue.inputValue()} ${await pressed()}）`);
    await page.locator('.lowsheet button', { hasText: 'RESET' }).click();
    if (await pressed() !== 'original' || await pink() !== first) bad(`RESET で、いつもの色に戻らない（${await pressed()}）`);
    const head = await page.locator('.low-head h2').boundingBox();
    await page.mouse.move(head.x + 10, head.y + 10); await page.mouse.down(); await page.mouse.move(head.x + 10, head.y + 130, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(300);
    if (await page.locator('.lowsheet').count()) bad('持ち手を下へ引いても、設定のシートが閉じない');
  }
  // 名前・色・言語・人の切りかえ
  await openSet(page, 'name');
  await page.locator('.lowsheet input[type=text]').fill('あおくん'); await page.locator('.lowsheet .btn').click(); await snap('settings-name');
  if (await page.locator('.lowsheet').count() || await page.locator('.set-me').textContent() !== 'あおくん') errors.push(`[${lang}] 名前を変えても、シートが閉じない・カードの名前が変わらない`);
  await openSet(page, 'theme'); await page.locator('.theme-picks .pick').nth(3).click(); await snap('settings-theme');
  await go(page, '#/mood'); await snap('mood-themed');
  if (await page.locator('.lowsheet').count()) errors.push(`[${lang}] ほかの画面へ動いても、設定のシートが残る`);
  await go(page, '#/map'); await snap('map-themed', 1200);
  await go(page, '#/more/settings'); await page.waitForTimeout(300); await openSet(page, 'lang');
  await page.locator('.lowsheet .chip', { hasText: lang === 'en' ? 'JP + EN' : 'ALL ENGLISH' }).click(); await snap('settings-lang');
  if (await page.locator('.low-head h2').textContent() !== (lang === 'en' ? '表示の言語' : 'Language')) errors.push(`[${lang}] 言語を変えても、開いているシートが前の言語のまま`);
  await closeSet(page);
  await page.locator('button', { hasText: 'SWITCH TO' }).click(); await snap('settings-switched');
  await routesTour(page, snap);
  // 再読みこみしても同じ
  await page.reload(); await snap('reloaded', 900);
  // 写真：追加フォームの写真欄 → 編集画面（切り取り・色味・飾り）→ 保存
  const IMG = path.join(root, 'assets/tulip-pink.webp');
  const choose = async (click) => { const fc = page.waitForEvent('filechooser'); await click(); await (await fc).setFiles(IMG); };
  const ed = () => page.locator('dialog[open]').last();
  await go(page, '#/more/gift'); await page.waitForTimeout(300);
  await page.locator('.head .btn').click(); await page.waitForTimeout(300);
  await choose(() => page.locator('dialog.modal[open] .drop').click()); await snap('editor-open', 900);
  await ed().locator('.chips .chip', { hasText: '1:1' }).click();
  await ed().locator('button', { hasText: 'ROTATE ⟳' }).click(); await snap('editor-crop');
  await ed().locator('.ed-tab').nth(1).click(); await ed().locator('.ed-filter').nth(2).click(); await snap('editor-filter');
  await ed().locator('.ed-tab').nth(2).click(); await ed().locator('.ed-stk').first().click();
  await ed().locator('button', { hasText: '+ TEXT' }).click(); await page.waitForTimeout(150);
  await ed().locator('.chips .chip', { hasText: 'POLAROID' }).click(); await snap('editor-deco');
  await ed().locator('button', { hasText: 'DONE' }).click(); await snap('editor-done', 800);
  await fillForm(page, { title: '写真つきの贈りもの' }); await submit(page); await snap('photo-added', 800);
  // カードの ADD PHOTO（写真のない記録に、あとから足す）
  await choose(async () => (await openCard(page, '腕時計')).locator('button', { hasText: 'ADD PHOTO' }).click());
  await page.waitForTimeout(600); await ed().locator('button', { hasText: 'DONE' }).click(); await snap('card-photo-added', 900); await closeCard(page);
  // 編集フォームの EDIT PHOTO（続きから直す）→ やめる
  await (await openCard(page, '写真つきの贈りもの')).locator('button', { hasText: 'EDIT' }).first().click(); await page.waitForTimeout(400);
  await page.locator('dialog.modal[open] button', { hasText: 'EDIT PHOTO' }).click(); await snap('photo-reedit', 900);
  await ed().locator('button', { hasText: 'CANCEL' }).click(); await page.waitForTimeout(400);
  await page.locator('dialog.modal[open] button', { hasText: 'REMOVE PHOTO' }).click(); await submit(page); await snap('photo-removed', 700); await closeCard(page);
  // HOME の写真
  await go(page, '#/'); await page.waitForTimeout(400);
  await choose(() => changeHero(page));
  await page.waitForTimeout(600); await ed().locator('button', { hasText: 'DONE' }).click(); await snap('hero-set', 900);
  // バックアップ（まとめる部品は読みこめないので、文章だけのファイルになる）
  await go(page, '#/more/settings'); await page.waitForTimeout(300); await openSet(page, 'backup');
  const dl = page.waitForEvent('download');
  await page.locator('.lowsheet button', { hasText: 'SAVE BACKUP' }).click();
  const d = await dl; fs.writeFileSync(path.join(out, `demo-${lang}-backup-${d.suggestedFilename()}.json`), fs.readFileSync(await d.path()));
  await snap('backup', 500);
  await page.locator('dialog.ask[open] .btn').first().click().catch(() => {});
  if (process.env.EXTRA) {   // 追加した機能：バックアップから戻す、HOME の写真の入れかえで古い分を残さない
    const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('paratrail-demo')));
    const log = (...a) => console.log(`[${lang}]`, ...a);
    const dz = page.waitForEvent('download');
    await page.locator('.lowsheet button', { hasText: 'SAVE BACKUP' }).click();
    const z = await dz; const zipPath = path.join(out, `demo-${lang}-${z.suggestedFilename()}`); await z.saveAs(zipPath);
    log('backup file:', z.suggestedFilename(), fs.statSync(zipPath).size, 'bytes');
    const before = await db();
    const target = before.entries.find((e) => e.title === '腕時計');
    const tc = before.comments.filter((c) => c.entry_id === target.id).length;
    await go(page, '#/more/gift'); await page.waitForTimeout(300);
    await (await openCard(page, '腕時計')).locator('button', { hasText: 'DELETE' }).click(); await page.waitForTimeout(300);
    await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(500);
    const mid = await db();
    log('deleted:', !mid.entries.some((e) => e.id === target.id), 'entries', before.entries.length, '→', mid.entries.length);
    await go(page, '#/more/settings'); await page.waitForTimeout(300); await openSet(page, 'backup');
    let fc = page.waitForEvent('filechooser');
    await page.locator('.lowsheet button', { hasText: 'RESTORE' }).click(); await (await fc).setFiles(zipPath);
    await snap('restore-ask', 900);
    log('ask text:', await page.locator('dialog.ask[open] .ask-text').textContent());
    await page.locator('dialog.ask[open] .btn').first().click(); await snap('restored', 900);
    const after = await db(); const back = after.entries.find((e) => e.id === target.id);
    log('restored:', !!back, 'same date/created:', back?.created_at === target.created_at && back?.date === target.date, 'photo:', String(back?.photo).slice(0, 22),
      'comments back:', after.comments.filter((c) => c.entry_id === target.id).length, 'of', tc, 'entries', after.entries.length);
    if (await page.locator('.lowsheet').count()) errors.push(`[${lang}] 戻し終えたのに、シートが開いたまま`);
    await openSet(page, 'backup');
    fc = page.waitForEvent('filechooser');
    await page.locator('.lowsheet button', { hasText: 'RESTORE' }).click(); await (await fc).setFiles(zipPath);
    await snap('restore-nothing', 900);
    log('2nd time:', await page.locator('dialog.ask[open] .ask-title, dialog.ask[open] h2').first().textContent());
    await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(300);
    // こわれたファイル
    const bad = path.join(out, 'bad.json'); fs.writeFileSync(bad, '{"x":1}');
    fc = page.waitForEvent('filechooser');
    await page.locator('.lowsheet button', { hasText: 'RESTORE' }).click(); await (await fc).setFiles(bad);
    await page.waitForTimeout(600);
    log('bad file:', await page.locator('dialog.ask[open] .ask-title, dialog.ask[open] h2').first().textContent());
    await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(300);
    // HOME の写真を2回入れかえる
    const heroes = async () => (await db()).entries.filter((e) => e.section === 'hero' && e.category === 'a').length;
    log('hero a before:', await heroes());
    for (let k = 0; k < 2; k++) {
      await go(page, '#/'); await page.waitForTimeout(400);
      await choose(() => changeHero(page));
      await page.waitForTimeout(600); await ed().locator('button', { hasText: 'DONE' }).click(); await page.waitForTimeout(900);
    }
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('paratrail-demo')); d.me = d.me === 'a' ? 'b' : 'a'; localStorage.setItem('paratrail-demo', JSON.stringify(d)); });
    await page.reload(); await page.waitForTimeout(900);
    for (let k = 0; k < 2; k++) {
      await choose(() => changeHero(page));
      await page.waitForTimeout(600); await ed().locator('button', { hasText: 'DONE' }).click(); await page.waitForTimeout(900);
    }
    await snap('hero-replaced', 500);
    log('hero a after 2 swaps each by both people:', await heroes(), '| slot shows photo:', await page.locator('.slot.a.has').count());
  }
  await placesMorePhotos(page, snap, lang, IMG, choose, ed);
  // HOME の SAVE：その日の日数を画像にする（今日は記念日なのでテープ入り）。横 1080・縦は画面の比率（1920〜2592）になっているか確かめて、画像も書き出す
  await go(page, '#/'); await page.waitForTimeout(400); await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('.save-days').click();
  await page.locator('dialog.keep .keep-box:not(.busy)').waitFor({ timeout: 10000 });
  await snap('home-save', 300);
  const png = await page.evaluate(async () => {
    const i = document.querySelector('dialog.keep .keep-img');
    if (!i.complete) await new Promise((ok) => { i.onload = ok; });
    const b = await (await fetch(i.src)).blob();
    const data = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result.split(',')[1]); fr.readAsDataURL(b); });
    return { size: `${i.naturalWidth}x${i.naturalHeight}`, data };
  });
  if (!/^1080x(19[2-9]\d|2[0-5]\d\d)$/.test(png.size)) errors.push(`[demo/${lang}] SAVE image size: ${png.size}`);
  fs.writeFileSync(path.join(out, `demo-${lang}-save.png`), Buffer.from(png.data, 'base64'));
  await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
  await logScreen(page, ctx, snap, lang);
  await ctx.close();
}

// 設定の奥の LOG：この端末のエラーと記録を見る・コピー・共有（ブラウザではダウンロード）・消す。いちばん下から check.html へ
async function logScreen(page, ctx, snap, lang) {
  const check = (ok, msg) => { if (!ok) errors.push(`[demo/${lang}] LOG: ${msg}`); };
  await go(page, '#/more/settings'); await page.waitForTimeout(300);
  await page.locator('.sfoot a', { hasText: 'LOG →' }).click(); await page.waitForTimeout(400);
  check(page.url().endsWith('#/more/settings/log'), `画面に行かない（${page.url()}）`);
  check(await page.locator('.head h1').textContent() === 'Log', '見出しがちがう');
  const now = await page.evaluate(() => document.documentElement.lang);   // 流れの途中で言語を切りかえているので、今の言語で見る
  // 開いている間に出たものも、すぐに出る
  await page.evaluate(() => console.warn('テストの行 test line'));
  await page.waitForTimeout(100);
  check(/ WARN テストの行 test line$/m.test(await page.locator('.logview').textContent()), '出たものが画面に出ない');
  // COPY：頭に版・端末・言語・時刻の1行をつける（ブラウザでは版のかわりに web）
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  await page.locator('button', { hasText: 'COPY' }).click(); await page.waitForTimeout(300);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  check(/^Paratrail web · .+ · (ja|en) · 2026-11-28T01:00:00\.000Z\r?\n/.test(clip) && clip.includes(` · ${now} · `) && clip.includes('テストの行 test line'), `コピーした中身がちがう（${clip.slice(0, 80)} … ${clip.slice(-160)}）`);
  check(await page.locator('.log-status').textContent() === (now === 'ja' ? 'コピーしました。' : 'Copied.'), `コピーしたお知らせが出ない（${await page.locator('.log-status').textContent()}）`);
  // SHARE：ブラウザでは .txt をダウンロード（Web の共有シートは使わないようにして確かめる）
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }));
  const dl = page.waitForEvent('download');
  await page.locator('button', { hasText: 'SHARE' }).click();
  const d = await dl;
  check(d.suggestedFilename() === 'paratrail-log-2026-11-28.txt', `ファイルの名前がちがう（${d.suggestedFilename()}）`);
  check(fs.readFileSync(await d.path(), 'utf8').includes('テストの行 test line'), 'ダウンロードしたファイルにログがない');
  // CLEAR：確認してから消す
  await page.locator('.row .link', { hasText: 'CLEAR' }).click(); await page.waitForTimeout(300);
  check(await page.locator('dialog.ask[open]').count() === 1, '消す前に確認が出ない');
  await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(300);
  check(await page.locator('.logbox .empty').count() === 1 && await page.evaluate(() => localStorage.getItem('paratrail-log')) === null, 'CLEAR で消えない');
  await snap('log', 200);   // 消してから書き出す（記録には時刻が入るので）
  // いちばん下から check.html へ。check.html からはここへ戻れる
  check(await page.locator('.log-foot a').getAttribute('href') === 'check.html', 'check.html へのリンクがない');
  check(fs.readFileSync(path.join(root, 'check.html'), 'utf8').includes('href="index.html#/more/settings/log"'), 'check.html から戻るリンクがない');
  await page.locator('.nav a.link').click(); await page.waitForTimeout(300);
  check(page.url().endsWith('#/more/settings'), `← SETTINGS で設定にもどらない（${page.url()}）`);
}

// PLACES：一覧は最近足した5件だけ（MORE で全部）／場所に写真を何枚もつける（足す・外す・見る）
async function placesMorePhotos(page, snap, lang, IMG, choose, ed) {
  const check = (ok, msg) => { if (!ok) errors.push(`[demo/${lang}] ${msg}`); };
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('paratrail-demo')));
  const IMG2 = path.join(root, 'assets/tulip-blue.webp');
  // 途中で読みこみ直しているので、id の通し番号が前に足したものと重ならないように進めておく
  await page.evaluate(() => { let n = 500; crypto.randomUUID = () => `99999999-0000-4000-8000-${String(++n).padStart(12, '0')}`; });
  await go(page, '#/map'); await page.waitForTimeout(1200);
  await page.locator('.chips .chip.all').click(); await snap('places-list-short', 900);
  // 足すフォーム：表紙（編集画面を通す）＋ほかの写真2枚（まとめてえらぶ）
  await page.locator('.addbox .seg button').first().click(); await page.waitForTimeout(200);
  await page.locator('.addbox .field input[type=text]').first().fill('写真がたくさんの場所');
  await choose(() => page.locator('.addbox .drop').click()); await page.waitForTimeout(600);
  await ed().locator('button', { hasText: 'DONE' }).click(); await page.waitForTimeout(600);
  let fc = page.waitForEvent('filechooser');
  await page.locator('.addbox .mph-add').click(); await (await fc).setFiles([IMG, IMG2]);
  await snap('places-add-photos', 900);
  check(await page.locator('.addbox .mph img').count() === 2, 'ADD: ほかの写真が2枚並ばない');
  await page.locator('.addbox button[type=submit]').click(); await snap('places-added-photos', 1300);
  let row = (await db()).entries.find((e) => e.title === '写真がたくさんの場所');
  check(row?.photo && row?.more_photos?.length === 2, `ADD: 保存した写真がちがう（photo=${!!row?.photo} more=${row?.more_photos?.length}）`);
  // 一覧：写真が何枚かある行は重ねて見せる。閉じているときは MORE の上に縦の点
  check(await page.locator('.lrow', { hasText: '写真がたくさんの場所' }).locator('.lstack.n3 img').count() === 3, '一覧で写真が3枚重ならない');
  check(await page.locator('.list .list-dots + .list-more').count() === 1, 'MORE の上に縦の点がない');
  // 一覧：5件 → MORE で全部 → LESS
  check(await page.locator('.list .lrow').count() === 5, `一覧が5件になっていない（${await page.locator('.list .lrow').count()}件）`);
  await page.locator('.list-more', { hasText: 'MORE' }).click(); await snap('places-list-all', 400);
  const total = (await db()).entries.filter((e) => e.section === 'place' || e.section === 'wish').length;
  check(await page.locator('.list .lrow').count() === total, `MORE で全部（${total}件）出ない`);
  await page.locator('.list-more', { hasText: 'LESS' }).click(); await snap('places-list-less', 400);
  check(await page.locator('.list .lrow').count() === 5, 'LESS で5件にもどらない');
  // 詳細：3枚を横にめくって見る
  await page.locator('.lrow', { hasText: '写真がたくさんの場所' }).click(); await snap('places-detail-gallery', 700);
  check(await page.locator('dialog[open] .dgallery img').count() === 3, '詳細に写真が3枚出ない');
  await page.locator('dialog[open] .dg-dot').nth(2).click(); await page.waitForTimeout(700);
  check((await page.locator('dialog[open] .dg-num').textContent()) === '3 / 3', '3枚目にめくれない');
  // なおす：ほかの写真を1枚外して1枚足す（1枚なら編集画面を通す）、表紙も外す → 先頭のほかの写真が表紙になる
  await page.locator('dialog[open] button', { hasText: 'EDIT' }).first().click(); await page.waitForTimeout(500);
  check(await page.locator('dialog.modal[open] .mph img').count() === 2, 'EDIT: 前からのほかの写真が出ない');
  await page.locator('dialog.modal[open] .mph-x').first().click();
  fc = page.waitForEvent('filechooser');
  await page.locator('dialog.modal[open] .mph-add').click(); await (await fc).setFiles(IMG2); await page.waitForTimeout(600);
  await ed().locator('button', { hasText: 'DONE' }).click(); await page.waitForTimeout(500);
  await page.locator('dialog.modal[open] button', { hasText: 'REMOVE PHOTO' }).click(); await snap('places-edit-photos', 500);
  const old = row;
  await submit(page); await snap('places-edited-photos', 900);
  row = (await db()).entries.find((e) => e.title === '写真がたくさんの場所');
  check(row?.photo === old.more_photos[1] && row?.more_photos?.length === 1 && row.more_photos[0] !== old.more_photos[0], 'EDIT: 表紙の入れかわりか、ほかの写真の並びがちがう');
  check(await page.locator('dialog[open] .dgallery img').count() === 2, 'EDIT のあと詳細に写真が2枚出ない');
  // ほかの写真を全部外すと、1枚だけの見た目にもどる（more_photos は空にする）
  await page.locator('dialog[open] button', { hasText: 'EDIT' }).first().click(); await page.waitForTimeout(500);
  await page.locator('dialog.modal[open] .mph-x').first().click(); await submit(page); await snap('places-one-photo', 900);
  row = (await db()).entries.find((e) => e.title === '写真がたくさんの場所');
  check(row?.photo && row?.more_photos === null, `ほかの写真を外しても more_photos が残る（${JSON.stringify(row?.more_photos)}）`);
  check(await page.locator('dialog[open] .dgallery').count() === 0 && await page.locator('dialog[open] img.dphoto').count() === 1, '1枚にもどしたのに詳細の見た目がもどらない');
  if (process.env.EXTRA) {   // バックアップにほかの写真も入り、消してから戻すと写真も全部もどる
    await page.locator('dialog[open] button', { hasText: 'EDIT' }).first().click(); await page.waitForTimeout(500);
    fc = page.waitForEvent('filechooser');
    await page.locator('dialog.modal[open] .mph-add').click(); await (await fc).setFiles([IMG, IMG2]); await page.waitForTimeout(600);
    await submit(page); await page.waitForTimeout(900);
    await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
    await go(page, '#/more/settings'); await page.waitForTimeout(300); await openSet(page, 'backup');
    const dz = page.waitForEvent('download');
    await page.locator('.lowsheet button', { hasText: 'SAVE BACKUP' }).click();
    const zipPath = path.join(out, `demo-${lang}-more-photos-backup.zip`); await (await dz).saveAs(zipPath);
    await go(page, '#/map'); await page.waitForTimeout(900);
    await openRow(page, '写真がたくさんの場所'); await page.waitForTimeout(400);
    await page.locator('dialog[open] button', { hasText: 'DELETE' }).click(); await page.waitForTimeout(300);
    await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(600);
    check(!(await db()).entries.some((e) => e.title === '写真がたくさんの場所'), 'バックアップの確認：消せていない');
    await go(page, '#/more/settings'); await page.waitForTimeout(300); await openSet(page, 'backup');
    fc = page.waitForEvent('filechooser');
    await page.locator('.lowsheet button', { hasText: 'RESTORE' }).click(); await (await fc).setFiles(zipPath); await page.waitForTimeout(900);
    await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(900);
    row = (await db()).entries.find((e) => e.title === '写真がたくさんの場所');
    console.log(`[${lang}] more_photos restored:`, row?.more_photos?.length, 'cover:', !!row?.photo);
    check(row?.photo && row?.more_photos?.length === 2 && row.more_photos.every((p) => p.startsWith('data:image/')), `バックアップから戻したら、ほかの写真がもどらない（${row?.more_photos?.length}）`);
  } else {   // 開いたままの詳細を閉じる（閉じないと、次の HOME の SAVE が押せない）
    await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
  }
}

// Wikipedia・Commons の写真：作者とライセンスを保存して、詳細に出す（設計書 §8.5）。
// 代役の Wikimedia：ライセンスのない写真・自由でない写真は使わない／作者の欄の HTML は文字だけにする／リンクは http(s) だけ
async function creditFlow(browser, lang) {
  const { ctx, page } = await newPage(browser, 'demo', lang);
  const snap = snapper(page, `credit-${lang}`);
  const check = (ok, msg) => { if (!ok) errors.push(`[credit/${lang}] ${msg}`); };
  const asked = [];
  const meta = (o) => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));
  const INFO = {
    'File:NoLicense.jpg': { extmetadata: meta({ Artist: 'だれか' }) },
    'File:NonFree.jpg': { extmetadata: meta({ Artist: 'だれか', LicenseShortName: 'Fair use', NonFree: 'true' }) },
    'File:Tower.jpg': { descriptionurl: 'https://commons.wikimedia.org/wiki/File:Tower.jpg', extmetadata: meta({
      Artist: '<a href="//commons.wikimedia.org/wiki/User:Zqx" onclick="window.__hit=1">Zqx <b>Photo</b></a><img src=x onerror="window.__hit=1">', LicenseShortName: 'CC BY-SA 4.0', LicenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0' }) },
    'File:Plain.jpg': { descriptionurl: 'https://commons.wikimedia.org/wiki/File:Plain.jpg', extmetadata: meta({ LicenseShortName: 'Public domain', LicenseUrl: 'javascript:alert(1)' }) } };
  await ctx.route(/wikipedia\.org|wikimedia\.org/, async (route) => {
    const url = new URL(route.request().url()), q = url.searchParams;
    asked.push({ host: url.hostname, q: Object.fromEntries(q) });
    if (url.hostname === 'upload.wikimedia.org') return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PX });
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(o) });
    if (q.get('titles')) return json({ query: { pages: { 1: { title: q.get('titles'), imagerepository: 'shared', imageinfo: [INFO[q.get('titles')] || {}] } } } });
    if (q.get('prop') === 'pageimages') return json({ query: { pages: Object.fromEntries(['NoLicense', 'NonFree', 'Tower'].map((n, i) => [i + 1, { index: i, title: n, pageimage: `${n}.jpg`, thumbnail: { source: `https://upload.wikimedia.org/${n}/1280px-${n}.jpg` } }])) } });
    return json({ query: { pages: { 9: { index: 1, title: 'File:Plain.jpg', imageinfo: [{ mime: 'image/jpeg', thumburl: 'https://upload.wikimedia.org/Plain/1280px-Plain.jpg' }] } } } });
  });
  const row = () => page.evaluate(() => JSON.parse(localStorage.getItem('paratrail-demo')).entries.find((e) => e.title === 'タワー'));
  // カードには出さない（写真・名前・ひとことだけ。設計書 §3.11）。押してひらいた詳細に出す
  const dlg = () => page.locator('dialog.detail[open]');
  const line = () => dlg().locator('.pcredit');
  const open = async () => { if (!(await dlg().count())) { await page.locator('.card', { hasText: 'タワー' }).locator('.card-open').click(); await page.waitForTimeout(500); } };
  const edit = async () => { await open(); await dlg().locator('button', { hasText: 'EDIT' }).first().click(); await page.waitForTimeout(500); };
  await page.goto(BASE); await page.waitForTimeout(900);
  await go(page, '#/more/gift'); await page.waitForTimeout(300);
  await page.locator('.head .btn').click(); await page.waitForTimeout(300);
  await fillForm(page, { title: 'タワー' }); await snap('picked', 2500);
  check(await page.locator('dialog.modal[open] .cand:not(.dev)').count() === 2, 'ライセンスのわからない写真・自由でない写真が、候補から外れない');
  await submit(page); await page.waitForTimeout(900); await open();
  let c = (await row())?.photo_credit;
  check(JSON.stringify(c) === JSON.stringify({ by: 'Zqx Photo', license: 'CC BY-SA 4.0', license_url: 'https://creativecommons.org/licenses/by-sa/4.0', url: 'https://commons.wikimedia.org/wiki/File:Tower.jpg', from: 'Wikimedia Commons' }), `保存した作者がちがう（${JSON.stringify(c)}）`);
  const want = lang === 'ja' ? '写真：Zqx Photo／CC BY-SA 4.0（Wikimedia Commons）' : 'Photo: Zqx Photo / CC BY-SA 4.0 (Wikimedia Commons)';
  check(await line().textContent() === want && await line().locator('a').count() === 2, `詳細の作者の表示がちがう（${await line().textContent()}）`);
  check(!(await page.evaluate(() => window.__hit)), '作者の欄の HTML が動いた');
  check(await page.locator('.card .pcredit').count() === 0, 'カードに作者が出ている');
  await snap('detail');
  // 飾りつけをしたら「加工あり」
  await edit(); await page.locator('dialog.modal[open] button', { hasText: 'EDIT PHOTO' }).click(); await page.waitForTimeout(900);
  await page.locator('dialog[open]').last().locator('button', { hasText: 'DONE' }).click(); await page.waitForTimeout(600);
  await submit(page); await page.waitForTimeout(900);
  c = (await row())?.photo_credit;
  check(c?.edited === true && c.by === 'Zqx Photo' && (await line().textContent()) === want + (lang === 'ja' ? ' ・ 加工あり' : ' ・ edited'), `「加工あり」にならない（${JSON.stringify(c)}）`);
  // 作者の書いていない写真（Commons）。http(s) でないリンクは出さない
  await edit(); await page.locator('dialog.modal[open] button', { hasText: 'REMOVE PHOTO' }).click();
  await page.locator('dialog.modal[open] .field input[type=text]').last().fill('タワ'); await page.locator('dialog.modal[open] .field input[type=text]').last().fill('タワー'); await page.waitForTimeout(2500);
  await page.locator('dialog.modal[open] .cand:not(.dev)').last().click(); await page.waitForTimeout(700);
  await submit(page); await page.waitForTimeout(900);
  c = (await row())?.photo_credit;
  check(c?.by === null && c.license === 'Public domain' && c.license_url === null && await line().locator('a').count() === 1, `作者のない写真の保存がちがう（${JSON.stringify(c)}）`);
  await snap('no-author');
  // 自分の写真にかえたら、作者の表示は消える
  await edit();
  const fc = page.waitForEvent('filechooser'); await page.locator('dialog.modal[open] .drop').click(); await (await fc).setFiles(path.join(root, 'assets/tulip-pink.webp')); await page.waitForTimeout(900);
  await page.locator('dialog[open]').last().locator('button', { hasText: 'DONE' }).click(); await page.waitForTimeout(600);
  await submit(page); await page.waitForTimeout(900);
  const last = await row();
  check(last?.photo && last.photo_credit === null && await line().count() === 0, `自分の写真にかえても、前の作者が残る（${JSON.stringify(last?.photo_credit)}）`);
  // 聞く先：アプリの言語の Wikipedia と Commons だけ。記事の写真は、自由なライセンスのものだけをたのむ
  const hosts = [...new Set(asked.map((a) => a.host))].sort().join();
  check(hosts === ['commons.wikimedia.org', `${lang}.wikipedia.org`, 'upload.wikimedia.org'].sort().join(), `聞く先がちがう（${hosts}）`);
  check(asked.filter((a) => a.q.prop === 'pageimages').every((a) => a.q.pilicense === 'free'), 'pilicense=free をつけていない');
  await ctx.close();
}

async function liveFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  const snap = snapper(page, 'live');
  const check = (ok, msg) => { if (!ok) errors.push(`[live] ${msg}`); };
  await page.goto(BASE); await snap('login', 900);
  // Apple でサインイン：やめた → 何も出さない。うまくいかない → そう出す。nonce をすりかえたトークン → Supabase が断る
  await signIn(page, 'ao', 'cancel'); await page.waitForTimeout(300);
  check(!(await loginErr(page)) && await page.locator('.apple-btn:enabled').count() === 1, 'サインインをやめたのに、エラーが出た・ボタンが押せないまま');
  await signIn(page, 'ao', 'fail'); await snap('login-error');
  check(!!(await loginErr(page)) && await page.locator('.apple-btn:enabled').count() === 1, 'サインインできないのに、そう出ない・ボタンが押せないまま');
  await signIn(page, 'ao', 'swap'); await page.waitForTimeout(400);
  check(!!(await loginErr(page)) && !(await page.evaluate(() => window.__fake.signIns)), 'nonce をすりかえたトークンでサインインできた');
  await signIn(page); await snap('home', 1200);
  check(await page.evaluate(() => window.__fake.signIns) === 1 && await page.locator('.tabbar').count() === 1, 'Apple でサインインして HOME にならない');
  // Apple に渡したもの：名前だけ（メールはもらわない）・nonce は毎回ちがう 64 けたの16進（ハッシュ）。そのもとの値が Supabase に届いたことは、代役が確かめている
  const calls = await page.evaluate(() => window.__apple.calls);
  check(calls.length === 4 && calls.every((c) => JSON.stringify(c.scopes) === '["fullName"]' && /^[0-9a-f]{64}$/.test(c.nonce)) && new Set(calls.map((c) => c.nonce)).size === 4,
    `Apple に渡すものがちがう（${JSON.stringify(calls)}）`);
  await routesTour(page, snap);
  // 相手が足す → NEW! が付く → 見たら消える
  await go(page, '#/'); await page.waitForTimeout(400);
  await page.evaluate((U2) => {
    const f = window.__fake;
    f.partnerInsert('entries', { id: 'aaaaaaaa-0000-4000-8000-000000000001', section: 'like', category: '食べ物', title: 'たこ焼き', body: '', date: null, lat: null, lng: null, photo: null, author: U2, created_at: '2026-11-28T00:30:00.000Z' });
    f.partnerInsert('comments', { id: 'aaaaaaaa-0000-4000-8000-000000000002', entry_id: '00000000-0000-4000-8000-000000000001', body: '新しいひとこと', author: U2, created_at: '2026-11-28T00:31:00.000Z' });
    f.partnerInsert('entries', { id: 'aaaaaaaa-0000-4000-8000-000000000003', section: 'place', category: null, title: '新しい場所', body: '', date: '2026-11-27', lat: 35.0, lng: 135.7, photo: null, author: U2, created_at: '2026-11-28T00:32:00.000Z' });
    f.partnerInsert('moods', { id: 'aaaaaaaa-0000-4000-8000-000000000004', user_id: U2, date: '2026-11-27', level: 5, note: '', shared: true, created_at: '2026-11-28T00:33:00.000Z' });
  }, U2);
  await snap('home-new', 1500);
  await go(page, '#/more'); await snap('more-new');
  await page.locator('button.acc-head').first().click(); await snap('more-new-open', 1300);
  await go(page, '#/map'); await snap('map-new', 1500);
  await openRow(page, '江ノ島'); await snap('detail-new');
  await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
  await go(page, '#/more'); await snap('more-seen');
  await go(page, '#/'); await snap('home-seen');
  // 自分で足す・ひとこと・行った！
  await go(page, '#/more/like'); await page.waitForTimeout(300);
  await page.locator('.head .btn').click(); await fillForm(page, { title: 'おにぎり', chip: '食べ物' }); await submit(page); await snap('like-added');
  await go(page, '#/map'); await page.waitForTimeout(1000);
  await openRow(page, '富士急ハイランド'); await page.locator('dialog[open] button', { hasText: 'BEEN THERE' }).click();
  await submit(page); await snap('went', 1200);
  await page.locator('dialog[open] .x').click().catch(() => {}); await page.waitForTimeout(300);
  // つながらないとき：あずかる → つながったら送る
  await page.evaluate(() => { window.__fake.offline = true; });
  await go(page, '#/more/dislike'); await page.waitForTimeout(300);
  await page.locator('.head .btn').click(); await fillForm(page, { title: 'オフラインで書いた' }); await submit(page); await snap('offline-added', 900);
  await page.evaluate(() => { window.__fake.offline = false; window.dispatchEvent(new Event('online')); }); await snap('online-sent', 1300);
  await page.evaluate(() => JSON.stringify(window.__fake.tables.entries.map((e) => [e.section, e.title, e.author.slice(0, 2)]))).then((s) => fs.writeFileSync(path.join(out, 'live-db-entries.json'), s));
  // MOOD と設定、ログアウト
  await go(page, '#/mood'); await page.waitForTimeout(400);
  await page.locator('#mood-add .levels button').nth(4).click(); await page.locator('#mood-add button[type=submit]').click(); await snap('mood-saved');
  // 足した行は、どれも今のふたり（C1）に入っている（データベースは自動では入れない）
  const loose = await page.evaluate((C1) => ['entries', 'comments', 'moods'].flatMap((t) => window.__fake.tables[t].filter((r) => r.couple_id !== C1).map((r) => `${t}:${r.title ?? r.id}`)), C1);
  check(!loose.length, `ふたりの付いていない行がある（${loose.join(', ')}）`);
  check(await page.evaluate((C1) => window.__fake.channels.some((c) => c.joined && c.name === `couple:${C1}` && c.opts?.config?.private), C1), '相手の更新の知らせ（今のふたりの非公開チャンネル）に入っていない');
  await go(page, '#/more/settings'); await page.waitForTimeout(300);
  await snap('settings-open');
  check(!(await page.locator('input[type=password], .pwform').count()), '設定にパスワードの欄が残っている（Apple でサインインだけになった）');
  await page.locator('button', { hasText: 'LOG OUT' }).click(); await snap('logged-out', 700);
  await page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort())).then((s) => fs.writeFileSync(path.join(out, 'live-localstorage-keys.json'), s));
  // 場所の写真を何枚も（本番の保存先）：前からの1枚だけの記録にほかの写真を足す
  const rowOf = (title) => page.evaluate((t) => window.__fake.tables.entries.find((e) => e.title === t), title);
  // ほかの写真を足していない保存では more_photos を送らない（photos.sql を流す前のデータベースでも保存できるように）
  check(!('more_photos' in (await rowOf('富士急ハイランド'))), 'ほかの写真のない保存で more_photos を送っている');
  await signIn(page); await page.waitForTimeout(1200);
  await go(page, '#/map'); await page.waitForTimeout(1200);
  await openRow(page, '江ノ島'); await snap('places-old-photo', 600);
  check(await page.locator('dialog[open] img.dphoto').count() === 1 && await page.locator('dialog[open] .dgallery').count() === 0, '前からの1枚だけの記録の見た目が変わった');
  await page.locator('dialog[open] button', { hasText: 'EDIT' }).first().click(); await page.waitForTimeout(500);
  const IMG = path.join(root, 'assets/tulip-pink.webp'), IMG2 = path.join(root, 'assets/tulip-blue.webp');
  const fc = page.waitForEvent('filechooser');
  await page.locator('dialog.modal[open] .mph-add').click(); await (await fc).setFiles([IMG, IMG2]); await page.waitForTimeout(600);
  await submit(page); await snap('places-live-more', 1500);
  const enoshima = await rowOf('江ノ島の水族館');
  check(enoshima?.photo === `${C1}/${U1}/p.jpg` && enoshima?.more_photos?.length === 2 && enoshima.more_photos.every((p) => p.startsWith(`${C1}/${U1}/`)), `本番：ほかの写真の保存がちがう（${JSON.stringify(enoshima?.more_photos)}）`);
  check(await page.locator('dialog[open] .dgallery img').count() === 3, '本番：詳細に写真が3枚出ない');
  await ctx.close();
}

// 画面が出ないまま止まったとき（index.html の読みこみ前のスクリプト）：8 秒しても「Loading…」のままなら、開くときのエラーと check.html へのリンクを出す。
// ふつうに開いたときは出さない。遅れて画面が出たら消える
async function bootFlow(browser) {
  const { ctx, page } = await newPage(browser, 'demo', 'ja');
  const snap = snapper(page, 'boot');
  const check = (ok, msg) => { if (!ok) errors.push(`[boot] ${msg}`); };
  const help = () => page.evaluate(() => {
    const b = document.querySelector('#app .boot-help');
    return b && { errs: [...b.querySelectorAll('.boot-err')].map((p) => p.textContent), link: b.querySelector('a')?.getAttribute('href') || '' };
  });
  const WAIT = 8700;
  const appear = () => page.waitForSelector('#app .boot-help', { timeout: 15000 }).catch(() => null);   // 出るときは、出るまで待つ（遅い機械でもぶれないように）
  // ふつうに開いた → 8 秒たっても出ない
  await page.goto(BASE); await page.waitForTimeout(WAIT);
  check(!(await help()) && !(await page.locator('.loading').count()) && await page.locator('.tabbar').count() === 1, 'ふつうに開いたのに、画面が出ないときのリンクが出た');
  const before = errors.length;
  // 文法のまちがい（モジュールが1つも動かない。log.js も動かない）→ エラーとリンクが出る。リンクから check.html へ行ける（check.html はこわれたファイルを使わない）
  await page.route('**/js/dom.js', async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, body: `${await r.text()}\nexport const = ;` }); });
  await page.reload(); await appear();
  let hp = await help();
  check(hp?.link === 'check.html' && hp.errs.some((m) => /SyntaxError|Unexpected/.test(m) && m.includes('/js/dom.js')), `文法のまちがいで止まったとき、エラーとリンクが出ない（${JSON.stringify(hp)}）`);
  await snap('syntax-error', 0);
  if (hp) {
    await page.locator('#app .boot-help a').click(); await page.waitForTimeout(900);
    check(page.url().endsWith('/check.html') && await page.locator('.log-view').count() === 1, `リンクから check.html に行けない（${page.url()}）`);
  }
  await page.unroute('**/js/dom.js');
  // ファイルを読めない → 読めなかったファイル（入口の app.js として出る）とリンク
  await page.route('**/js/dom.js', (route) => route.fulfill({ status: 404, body: 'not found' }));
  await page.goto(BASE); await appear();
  hp = await help();
  check(hp?.link === 'check.html' && hp.errs.some((m) => m.startsWith('load failed: /js/app.js')), `ファイルを読めずに止まったとき、エラーとリンクが出ない（${JSON.stringify(hp)}）`);
  await page.unroute('**/js/dom.js');
  errors.splice(before, errors.length - before, ...errors.slice(before).filter((e) => !/SyntaxError|Unexpected|dom\.js/.test(e)));   // わざと出したエラー
  // 遅れて画面が出た → いったんリンクが出て、画面が出たら消える
  let release; const held = new Promise((ok) => { release = ok; });
  await page.route('**/js/shell.js', async (route) => { await held; await route.continue(); });
  await page.goto(BASE, { waitUntil: 'commit' }); await appear();
  hp = await help();
  check(hp?.link === 'check.html' && !hp.errs.length, `遅いときにリンクが出ない（${JSON.stringify(hp)}）`);
  release(); await page.waitForTimeout(2000);
  check(!(await help()) && await page.locator('.tabbar').count() === 1, '遅れて画面が出たのに、リンクが残っている・画面が出ない');
  await page.unroute('**/js/shell.js');
  await ctx.close();
}

// LOG（ログインあり・なし）：
//  サインインできないときは理由だけがログに残り（トークン・コード・名前は出さない）、ログインの画面から LOG に行ける（戻るとログインの画面）。
//  check.html の「← アプリにもどる」も、ログインしていなければそこへ。
//  枠の送り：開いたらいちばん下。上のほうを読んでいる途中なら、相手の更新で描きなおしても、書き足しがあっても、その場所のまま
async function liveLogFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  const snap = snapper(page, 'live-log');
  const check = (ok, msg) => { if (!ok) errors.push(`[live-log] ${msg}`); };
  const logView = async () => ({ h1: await page.locator('.head h1').textContent(), back: await page.locator('.nav a.link').textContent(),
    tabs: await page.locator('.tabbar').count(), text: (await page.locator('.logbox').textContent()) || '' });
  await page.goto(BASE); await page.waitForTimeout(600);
  await signIn(page, 'ao', 'fail'); await page.waitForTimeout(800);
  check(!!(await loginErr(page)), 'サインインできないのに、そう出ない');
  await snap('login-failed', 200);
  await page.locator('.login-foot a', { hasText: 'LOG →' }).click(); await page.waitForTimeout(400);
  let lv = await logView();
  check(page.url().endsWith('#/more/settings/log') && lv.h1 === 'Log' && lv.back === '← LOG IN' && !lv.tabs, `ログインの画面から LOG に行けない（${page.url()} ${JSON.stringify({ ...lv, text: '' })}）`);
  check(/ WARN login: FAILED com\.apple\.AuthenticationServices\.AuthorizationError 1000/.test(lv.text), `サインインできなかった理由がログにない（${lv.text.slice(-200)}）`);
  // check.html の「← アプリにもどる」も、ログインしていなければ、ここ（ログインしていないときの LOG）へ
  await page.goto(`${BASE}check.html`); await page.waitForTimeout(600);
  await page.locator('a[href="index.html#/more/settings/log"]').click(); await page.waitForTimeout(900);
  lv = await logView();
  check(lv.h1 === 'Log' && lv.back === '← LOG IN', `check.html から戻ると、ログインしていないときの LOG にならない（${JSON.stringify({ ...lv, text: '' })}）`);
  // ← LOG IN → ログインの画面 → ログインすると HOME
  await page.locator('.nav a.link').click(); await page.waitForTimeout(400);
  check(await page.locator('.apple-btn').count() === 1 && page.url().endsWith('#/'), `← LOG IN でログインの画面にもどらない（${page.url()}）`);
  // Apple が名前もくれた（最初の1回）。前から名前のある人なので、名前は変えない
  await signIn(page, 'ao', 'ok', APPLE_NAME); await page.waitForTimeout(1200);
  check(await page.locator('.tabbar a.on').getAttribute('href').catch(() => '') === '#/' && !(await page.locator('.apple-btn').count()), 'ログインしたら HOME にならない');
  check(await page.evaluate((U1) => window.__fake.tables.profiles.find((p) => p.id === U1)?.display_name, U1) === 'ao', '前からある名前を、Apple の名前で上書きした');
  // ログには、サインインで受けとったもの（トークン・コード・nonce・名前）を出さない（ログアウトしていても LOG は開ける）
  const leaked = await page.evaluate(() => {
    const log = localStorage.getItem('paratrail-log') || '';
    const secrets = ['zqx', 'Zqx', ...window.__apple.calls.map((c) => c.nonce), ...window.__apple.issued.map((o) => o.idToken.split('.')[1])];
    return secrets.filter((s) => s && log.includes(s.slice(0, 24)));
  });
  check(!leaked.length, `サインインで受けとったものがログに出ている（${leaked.map((s) => s.slice(0, 8)).join(', ')}）`);
  await page.evaluate(() => { for (let i = 0; i < 200; i++) console.log(`line ${i}`); });
  await go(page, '#/more/settings/log'); await page.waitForTimeout(400);
  const box = () => page.evaluate(() => { const b = document.querySelector('.logbox'); return { top: Math.round(b.scrollTop), max: b.scrollHeight - b.clientHeight, old: b.dataset.old === '1' }; });
  const scrollTo = (y) => page.evaluate((y) => { const b = document.querySelector('.logbox'); b.scrollTop = y ?? b.scrollHeight; b.dataset.old = '1'; }, y);
  let b = await box();
  check(b.max > 300 && b.top >= b.max - 8, `開いたときに、いちばん下になっていない（${JSON.stringify(b)}）`);
  // 上のほうを読んでいる → 相手が書いた（LOG の画面を描きなおす。前の枠には印をつけておき、入れかわったことを確かめる）
  await scrollTo(120);
  await page.evaluate(([U2, C1]) => window.__fake.partnerInsert('entries', { id: 'bbbbbbbb-0000-4000-8000-0000000000aa', section: 'like', category: '食べ物', title: 'LOG を見ているあいだに',
    body: '', date: null, lat: null, lng: null, photo: null, author: U2, created_at: '2026-11-28T00:50:00.000Z', couple_id: C1 }), [U2, C1]);
  await page.waitForTimeout(1500);
  b = await box();
  check(!b.old, 'LOG の画面が描きなおされていない（確かめにならない）');
  check(b.top === 120, `描きなおしたら、読んでいた場所から動いた（${JSON.stringify(b)}）`);
  // 書き足し：上のほうを読んでいるなら動かない。いちばん下にいれば、ついていく
  await page.evaluate(() => console.log('one more line'));
  b = await box(); check(b.top === 120, `書き足しで、読んでいた場所から動いた（${JSON.stringify(b)}）`);
  await scrollTo(null);
  await page.evaluate(() => { for (let i = 0; i < 5; i++) console.log(`more ${i}`); });
  b = await box(); check(b.top >= b.max - 8, `いちばん下にいたのに、書き足しについていかない（${JSON.stringify(b)}）`);
  // いちばん下で描きなおし → いちばん下のまま
  await page.evaluate(([U2, C1]) => window.__fake.partnerInsert('entries', { id: 'bbbbbbbb-0000-4000-8000-0000000000ab', section: 'like', category: '食べ物', title: 'LOG を見ているあいだに2',
    body: '', date: null, lat: null, lng: null, photo: null, author: U2, created_at: '2026-11-28T00:51:00.000Z', couple_id: C1 }), [U2, C1]);
  await page.waitForTimeout(1500);
  b = await box(); check(!b.old && b.top >= b.max - 8, `いちばん下で描きなおしたら、いちばん下でなくなった（${JSON.stringify(b)}）`);
  // 開きなおしたら、いちばん下から
  await scrollTo(50);
  await go(page, '#/more/settings'); await page.waitForTimeout(300); await go(page, '#/more/settings/log'); await page.waitForTimeout(400);
  b = await box(); check(b.top >= b.max - 8, `開きなおしたときに、いちばん下になっていない（${JSON.stringify(b)}）`);
  await ctx.close();
}

// Apple でサインイン（代役の Apple と Supabase）：
//  アプリの外（プラグインのないブラウザ）では押せず、そう出る。
//  はじめての人：Apple がくれた名前がプロフィールに入る（どのふたりにもいないので最初の画面で、名前の欄に入っている）。名前はログに出さない。
//  2回目（Apple は名前をくれない）・名前を自分でなおしたあと（Apple がまた名前をくれても）は、名前を変えない
async function appleFlow(browser) {
  const check = (ok, msg) => { if (!ok) errors.push(`[live-apple] ${msg}`); };
  {
    const { ctx, page } = await newPage(browser, 'live', 'ja', { apple: false });
    const snap = snapper(page, 'live-apple-browser');
    await page.goto(BASE); await snap('no-plugin', 900);
    check(await page.locator('.apple-btn:disabled').count() === 1 && /iPhone のアプリ/.test(await page.locator('.login-box').textContent()), 'アプリの外なのに Apple でサインインが押せる・そう出ない');
    await ctx.close();
  }
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  const snap = snapper(page, 'live-apple');
  const nameOf = () => page.evaluate(() => window.__fake.tables.profiles.find((p) => p.id === window.__fake.session?.user.id)?.display_name);
  const logOut = async () => { await page.locator('button', { hasText: 'LOG OUT' }).click(); await page.waitForTimeout(700); };
  await page.goto(BASE); await page.waitForTimeout(600);
  await signIn(page, 'new', 'ok', APPLE_NAME); await page.waitForTimeout(1200);
  await snap('new-user');
  check(await nameOf() === 'Zqxgiven Zqxfamily' && await page.locator('.apple-btn').count() === 0, `はじめての人に、Apple がくれた名前が入らない（${await nameOf()}）`);
  check(await page.locator('.welcome-form input').inputValue().catch(() => '') === 'Zqxgiven Zqxfamily', 'はじめての人が、名前の入った最初の画面にならない');
  check(!(await page.evaluate(() => /zqx/i.test(localStorage.getItem('paratrail-log') || ''))), 'サインインで受けとったもの（名前など）がログに出ている');
  await logOut();
  await signIn(page, 'new'); await page.waitForTimeout(1200);
  check(await nameOf() === 'Zqxgiven Zqxfamily', `2回目のサインインで名前が変わった（${await nameOf()}）`);
  await page.evaluate(() => { window.__fake.tables.profiles.find((p) => p.id === window.__fake.session.user.id).display_name = 'よびな'; });
  await logOut();
  await signIn(page, 'new', 'ok', APPLE_NAME); await page.waitForTimeout(1200);
  check(await nameOf() === 'よびな', `自分でなおした名前を、Apple の名前で上書きした（${await nameOf()}）`);
  check(await page.evaluate(() => Object.keys(window.__fake.appleUsers || {}).length) === 1, '同じ Apple の人なのに、アカウントが増えた');
  await ctx.close();
}

// プライバシーポリシー・利用規約・問題を報告のリンク（www/js/links.js）：その言語のページを、新しい窓（アプリでは Safari）で開く
const SITE = 'https://waku68.github.io/Paratrail/';
async function legalLinks(page, lang, where, check) {
  const got = await page.locator('.legal-links a').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.target, a.textContent]));
  const names = { ja: ['プライバシーポリシー', '利用規約', '問題を報告'], en: ['Privacy Policy', 'Terms of Use', 'Report a problem'], ko: ['개인정보 처리방침', '이용약관', '문제 신고'] }[lang];
  const want = ['privacy.html', 'terms.html', 'support.html#report'].map((p, i) => [p, names[i]]);
  check(got.length === 3 && want.every(([p, t], i) => got[i][0] === `${SITE}${lang}/${p}` && got[i][1] === '_blank' && got[i][2] === t),
    `${where} のポリシー・規約・問題を報告のリンクがちがう（${JSON.stringify(got)}）`);
}

// 最初の画面（ログインあり・代役の Supabase。phase2.md の 12）：
//  はじめての人：名前（Apple がくれた名前が入っている・空では進めない）→ 作る → 付き合いはじめた日（えらばないと進めない・先の日はえらべない）→
//  ふたりの場所と招待コードができる → SHARE で、コードの入った文を送る → 描きなおしても、コードの画面のまま →
//  START で、1人のまま書き始められる（どのタブも開ける）
//  （はじめに、ログインの画面のポリシー・規約・問題を報告のリンク。英語の最初の画面と設定は welcomeEnFlow）
//  もう一人：コードをまちがえると断られる → 小文字・ハイフンなしでも通る → 「◯◯さんとペアになりますか？」→ 入る → ふたりの画面
//  まちがいが10回続くと、しばらく受けつけない。ログに招待コード・名前は出ない
async function welcomeFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  const snap = snapper(page, 'live-welcome');
  const check = (ok, msg) => { if (!ok) errors.push(`[live-welcome] ${msg}`); };
  const fake = (fn, arg) => page.evaluate(fn, arg);
  const err = async () => (await page.locator('.welcome > p.err').textContent().catch(() => '')) || '';
  const input = () => page.locator('.welcome-form input');
  const value = () => input().inputValue().catch(() => null);
  const next = async (wait = 800) => { await page.locator('.welcome-form button[type=submit]').click(); await page.waitForTimeout(wait); };
  const uid = () => fake(() => window.__fake.session?.user.id);
  const nameOf = (id) => fake((id) => window.__fake.tables.profiles.find((p) => p.id === id)?.display_name, id);
  const logOut = async () => {
    await go(page, '#/more/settings'); await page.waitForTimeout(300);
    await page.locator('button', { hasText: 'LOG OUT' }).click(); await page.waitForTimeout(700);
  };
  // 共有シートのかわり：送ろうとした文を覚えておく
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ text }) => { (window.__shared ||= []).push(text); } }); });
  await page.goto(BASE); await page.waitForTimeout(600);
  await legalLinks(page, 'ja', 'ログインの画面', check);

  /* はじめての人：名前 */
  await signIn(page, 'aki', 'ok', APPLE_NAME); await page.waitForTimeout(1200);
  const aki = await uid();
  await snap('name');
  check(await value() === 'Zqxgiven Zqxfamily', `名前の欄に、Apple がくれた名前が入っていない（${await value()}）`);
  await input().fill('  '); await next(300);
  check((await err()).includes('名前を入れてください'), `名前が空なのに進めた（${await err()}）`);
  check(await nameOf(aki) === 'Zqxgiven Zqxfamily', '名前が空なのに、プロフィールを書きかえた');
  await snap('name-empty', 100);
  await input().fill('zqxあき'); await next();
  check(await nameOf(aki) === 'zqxあき', `名前がプロフィールに入らない（${await nameOf(aki)}）`);
  await snap('choose');
  // もどると、入れた名前のまま
  await page.locator('.welcome .nav a.link').click(); await page.waitForTimeout(300);
  check(await value() === 'zqxあき', 'もどったら、入れた名前が消えた');
  await next();

  /* 作る：付き合いはじめた日 → ふたりの場所と招待コード */
  await page.locator('.welcome-choices .btn').first().click(); await page.waitForTimeout(400);
  await snap('create', 100);
  check(await page.locator('.welcome .strip .day').last().isDisabled(), '付き合いはじめた日に、先の日がえらべる');
  await page.locator('.welcome-go .btn').click(); await page.waitForTimeout(300);
  check((await err()).includes('付き合いはじめた日をえらんで'), `日をえらばずに作れた（${await err()}）`);
  check(!(await fake((id) => window.__fake.tables.couple_members.some((m) => m.user_id === id), aki)), '日をえらばないのに、ふたりの場所ができた');
  await page.locator('.welcome input.month-native').fill('2024-06-28'); await page.waitForTimeout(200);
  await page.locator('.welcome-go .btn').click(); await page.waitForTimeout(1200);
  const made = await fake((id) => {
    const t = window.__fake.tables, m = t.couple_members.find((x) => x.user_id === id && !x.left_at);
    return { couple: m?.couple_id, start: t.couples.find((c) => c.id === m?.couple_id)?.start_date, invites: t.invites.filter((i) => i.couple_id === m?.couple_id) };
  }, aki);
  const code = made.invites[0]?.code || '', shownCode = code.replace(/^(.{4})(.{4})$/, '$1-$2');
  check(made.couple && made.start === '2024-06-28', `ふたりの場所ができない・付き合いはじめた日が入らない（${JSON.stringify(made)}）`);
  check(made.invites.length === 1 && made.invites[0].created_by === aki, `招待コードができない（${made.invites.length}）`);
  check(code && await page.locator('.invite-code').textContent().catch(() => '') === shownCode, '招待コードが XXXX-XXXX で出ていない');
  await snap('invite');
  await page.locator('.welcome-invite .btn', { hasText: 'SHARE' }).click(); await page.waitForTimeout(300);
  const shared = await fake(() => window.__shared || []);
  check(shared.length === 1 && shared[0].includes(shownCode) && shared[0].includes('Paratrail'), `SHARE で、招待コードの入った文を送っていない（${shared.length}）`);
  // 共有シートから戻った・相手の更新を取りこんだ：描きなおしても、コードの画面のまま
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); }); await page.waitForTimeout(1200);
  check(await page.locator('.invite-code').textContent().catch(() => '') === shownCode, '描きなおしたら、招待コードの画面でなくなった');

  /* START：1人のまま書き始める */
  await page.locator('.welcome-go .btn', { hasText: 'START' }).click(); await page.waitForTimeout(1200);
  check(!(await page.locator('.welcome').count()), 'START を押しても、最初の画面のまま');
  check(await page.locator('.big.first').count() === 1, 'START のあとのホームに、付き合いはじめた日からの日数が出ていない');
  await snap('home-alone');
  for (const hash of ['#/map', '#/mood', '#/more', '#/more/like', '#/more/settings', '#/']) {
    await go(page, hash); await page.waitForTimeout(hash === '#/map' ? 1000 : 400);
    check(!(await page.locator('.welcome').count()) && await page.locator('#app').evaluate((e) => e.childElementCount > 0).catch(() => false), `1人のまま ${hash} が開けない`);
  }
  await logOut();

  /* もう一人：招待コードで入る */
  await signIn(page, 'bo'); await page.waitForTimeout(1200);
  const bo = await uid();
  check(bo !== aki && await value() === '', `2人目の名前の欄が空でない（前の人のが残っている：${await value()}）`);
  await input().fill('zqxぼう'); await next();
  await page.locator('.welcome-choices .btn').nth(1).click(); await page.waitForTimeout(400);
  await snap('join', 100);
  await input().fill('ZZZZ-ZZZZ'); await next();
  check((await err()).includes('ちがうか'), `ちがうコードで断られない（${await err()}）`);
  await snap('join-wrong', 100);
  await input().fill(code.toLowerCase()); await next();
  const q = await page.locator('.welcome-q').textContent().catch(() => '');
  check(q === 'zqxあきさんとペアになりますか？', `入る前に、作った人の名前で聞いていない（${q}）`);
  await snap('confirm', 100);
  await page.locator('.welcome-choices .btn').click(); await page.waitForTimeout(1500);
  const paired = await fake(([c, code]) => {
    const t = window.__fake.tables;
    return { members: t.couple_members.filter((m) => m.couple_id === c && !m.left_at).map((m) => m.user_id).sort(), invite: t.invites.find((i) => i.code === code) };
  }, [made.couple, code]);
  check(JSON.stringify(paired.members) === JSON.stringify([aki, bo].sort()) && paired.invite?.used_by === bo, `招待コードで入れていない（${JSON.stringify(paired)}）`);
  check(!(await page.locator('.welcome').count()) && await page.locator('.big.first').count() === 1, '入ったあと、ふたりのホームにならない');
  const names = await page.evaluate(async () => { const { data } = await import('/js/state.js'); return data.profiles.map((p) => p.display_name).sort().join(','); });
  check(names === 'zqxあき,zqxぼう', `入ったあと、相手の名前が読めていない（${names}）`);
  await snap('home-paired');
  await logOut();

  /* まちがいが続くと、しばらく受けつけない */
  await signIn(page, 'cho'); await page.waitForTimeout(1200);
  await input().fill('zqxちょう'); await next();
  await page.locator('.welcome-choices .btn').nth(1).click(); await page.waitForTimeout(400);
  await page.evaluate(async () => { const { store } = await import('/js/state.js'); for (let i = 0; i < 10; i++) await store.rpc('peek_invite', { invite_code: 'WRONG' }); });
  await input().fill('ZZZZZZZZ'); await next();
  check((await err()).includes('まちがいが続いた'), `10回まちがえても、まだ受けつける（${await err()}）`);
  check(await fake(() => (window.__fake.attempts || []).length) === 11, 'まちがえた回数の数え方が本物とちがう（しばらく受けつけないあいだは数えない）');
  await snap('too-many', 100);

  // 代役のデータベースで、ほかの人として関数を呼ぶ（相手が入った・別の人がふたりの場所を作った、のかわり）。
  // 関数の中身はその場で動くので、アプリが次に読むより前にもとの人に戻る
  const rpcAs = (who, name, args) => page.evaluate(async ([who, name, args]) => {
    const { createClient } = await import('/vendor/supabase.js');
    const db = window.__fake, save = db.session;
    db.session = { user: { id: who } };
    try { const r = await createClient().rpc(name, args); return r.error ? { error: r.error.message } : r.data; } finally { db.session = save; }
  }, [who, name, args]);
  const addProfile = (id, name) => fake(([id, name]) => window.__fake.tables.profiles.push({ id, display_name: name }), [id, name]);
  const DAN = '44444444-4444-4444-8444-000000000001', FAY = '44444444-4444-4444-8444-000000000002';

  /* 作ったのに返事が届かなかった（2回目は already_in_couple）→ そのままコードへ。コードを作れなかった → RETRY */
  const cho = await uid();
  await page.locator('.welcome .nav a.link').click(); await page.waitForTimeout(300);
  await page.locator('.welcome-choices .btn').first().click(); await page.waitForTimeout(400);
  await page.locator('.welcome input.month-native').fill('2025-03-03'); await page.waitForTimeout(200);
  await page.evaluate(async () => {
    const { store } = await import('/js/state.js');
    await store.rpc('create_couple', { first_date: '2025-03-03' });   // 1回目は届いて動いた（返事は届かなかった）
    window.__fake.failOnce = new Set(['make_invite']);               // コードは、はじめは作れない
  });
  await page.locator('.welcome-go .btn').click(); await page.waitForTimeout(1200);
  check(await page.locator('.welcome-invite .err').count() === 1 && await page.locator('.welcome-invite .btn', { hasText: 'RETRY' }).count() === 1,
    '作ったのに返事が届かなかったあと、コードの画面（作れなかったので RETRY）にならない');
  check(await fake((id) => window.__fake.tables.couple_members.filter((m) => m.user_id === id && !m.left_at).length, cho) === 1, '2回作ったら、ふたりの場所が2つになった');
  await snap('invite-retry', 100);
  await page.locator('.welcome-invite .btn', { hasText: 'RETRY' }).click(); await page.waitForTimeout(800);
  const code2 = await fake((id) => window.__fake.tables.invites.find((i) => i.created_by === id && !i.used_at)?.code || '', cho);
  check(code2 && (await page.locator('.invite-code').textContent().catch(() => '')).replace('-', '') === code2, 'RETRY でコードが出ない');

  /* 相手が入った（相手の更新の知らせ）：START の前ならコードの画面のまま、相手は読める → つながらなくても START で書き始められる */
  await addProfile(DAN, 'zqxでん');
  check(!!(await rpcAs(DAN, 'join_couple', { invite_code: code2 }))?.couple_id, '代役で相手が入れない');
  await page.waitForTimeout(1200);
  check(await page.locator('.invite-code').count() === 1, '相手が入ったら、START の前に最初の画面でなくなった');
  const seen = await page.evaluate(async () => { const { data } = await import('/js/state.js'); return data.profiles.map((p) => p.display_name).sort().join(','); });
  check(seen === 'zqxちょう,zqxでん', `相手が入ったことが、知らせで届かない（${seen}）`);
  await fake(() => { window.__fake.offline = true; });
  await page.locator('.welcome-go .btn', { hasText: 'START' }).click(); await page.waitForTimeout(1200);
  check(!(await page.locator('.welcome').count()) && await page.locator('.big.first').count() === 1, `つながらないと、START で書き始められない（${await err()}）`);
  await fake(() => { window.__fake.offline = false; window.dispatchEvent(new Event('online')); }); await page.waitForTimeout(800);
  await snap('home-partner-joined');
  await logOut();

  /* 入ったのに返事が届かなかった：もう入っているのを確かめて、ふたりのホームへ（使ったコードで断られたとは出さない） */
  await addProfile(FAY, 'zqxふぇい');
  await rpcAs(FAY, 'create_couple', { first_date: '2025-05-05' });
  const code3 = (await rpcAs(FAY, 'make_invite', {}))?.code || '';
  await signIn(page, 'eri'); await page.waitForTimeout(1200);
  await input().fill('zqxえり'); await next();
  await page.locator('.welcome-choices .btn').nth(1).click(); await page.waitForTimeout(400);
  await input().fill(code3); await next();
  check(await page.locator('.welcome-q').textContent().catch(() => '') === 'zqxふぇいさんとペアになりますか？', '別の人のコードで、その人の名前を聞いていない');
  await fake(() => { window.__fake.loseOnce = new Set(['join_couple']); });
  await page.locator('.welcome-choices .btn').click(); await page.waitForTimeout(1500);
  check(!(await page.locator('.welcome').count()) && await page.locator('.big.first').count() === 1, `入ったのに返事が届かなかったあと、ふたりのホームにならない（${await err()}）`);
  check(await fake((c) => window.__fake.tables.invites.find((i) => i.code === c)?.used_by, code3) === await uid(), '入ったのに返事が届かなかったとき、入れていない');

  const log = await page.evaluate(() => localStorage.getItem('paratrail-log') || '');
  // コードは小文字でも入れたので、大文字にしてから探す
  const codes = [code, code2, code3].filter(Boolean).flatMap((c) => [c, c.replace(/^(.{4})(.{4})$/, '$1-$2')]);
  check(log.includes('invite_invalid') && codes.length === 6 && !codes.some((c) => log.toUpperCase().includes(c)) && !/zqx/i.test(log), 'ログに招待コードや名前が出ている（または断った理由が出ていない）');
  await ctx.close();
}

// 審査用のコード（設計書 §5.3。supabase/migrations の review.sql）：ふつうの招待コードの欄に入れると、相手の名前を聞いて、
// 相手とサンプルのある新しいふたりに入る。サンプルの写真（photos の review/…）が出る。何回でも使える・止めたら、ふつうのまちがい
async function reviewFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  const snap = snapper(page, 'live-review');
  const check = (ok, msg) => { if (!ok) errors.push(`[live-review] ${msg}`); };
  const fake = (fn, arg) => page.evaluate(fn, arg);
  const err = async () => (await page.locator('.welcome > p.err').textContent().catch(() => '')) || '';
  const input = () => page.locator('.welcome-form input');
  const next = async (wait = 800) => { await page.locator('.welcome-form button[type=submit]').click(); await page.waitForTimeout(wait); };
  const uid = () => fake(() => window.__fake.session?.user.id);
  // コードは毎回ここで作る（本物の値ではない）。相手は代役の中だけの人
  const CODE = 'QZXR7KMW4HTP', PARTNER = '55555555-5555-4555-8555-000000000001';
  await page.goto(BASE); await page.waitForTimeout(600);
  await fake(([code, partner]) => {
    window.__fake.tables.profiles.push({ id: partner, display_name: 'zqx審査の相手' });
    window.__fake.review = { code, partner, startDaysAgo: 400,
      entries: [{ by_partner: true, days_ago: 30, data: { section: 'place', title: 'zqxサンプルの場所', body: '仮の本文', lat: 35.0, lng: 139.0, photo: 'review/sample-1.jpg' } },
        { by_partner: true, data: { section: 'wish', title: 'zqx行きたいところ' } }, { by_partner: false, data: { section: 'like', title: 'zqx好きなもの', category: '食べ物' } }],
      comments: [{ entry: 0, by_partner: true, body: 'zqxひとこと' }], moods: [{ by_partner: true, days_ago: 1, level: 4, shared: true }] };
  }, [CODE, PARTNER]);
  const enter = async (who, code) => {
    await signIn(page, who); await page.waitForTimeout(1200);
    await input().fill(`zqx${who}`); await next();
    await page.locator('.welcome-choices .btn').nth(1).click(); await page.waitForTimeout(400);
    await input().fill(code); await next();
  };
  const logOut = async () => {
    await go(page, '#/more/settings'); await page.waitForTimeout(300);
    await page.locator('button', { hasText: 'LOG OUT' }).click(); await page.waitForTimeout(700);
  };

  /* 1人目の審査の人：XXXX-XXXX-XXXX の形で入れる → 相手の名前で聞く → 入るとホーム */
  await enter('gin', `${CODE.slice(0, 4)}-${CODE.slice(4, 8)}-${CODE.slice(8)}`.toLowerCase());
  const q = await page.locator('.welcome-q').textContent().catch(() => '');
  check(q === 'zqx審査の相手さんとペアになりますか？', `審査用のコードで、相手の名前を聞いていない（${q}・${await err()}）`);
  await page.locator('.welcome-choices .btn').click(); await page.waitForTimeout(1500);
  check(!(await page.locator('.welcome').count()) && await page.locator('.big.first').count() === 1, `審査用のコードで入ったあと、ふたりのホームにならない（${await err()}）`);
  const gin = await uid();
  const c1 = await fake((id) => window.__fake.coupleOf(id), gin);
  const seen = await page.evaluate(async () => { const { data } = await import('/js/state.js'); return { entries: data.entries.map((e) => e.title).sort(), names: data.profiles.map((p) => p.display_name).sort() }; });
  check(JSON.stringify(seen.entries) === JSON.stringify(['zqxサンプルの場所', 'zqx好きなもの', 'zqx行きたいところ'].sort()), `サンプルの記録が見えない（${seen.entries.join(',')}）`);
  check(seen.names.includes('zqx審査の相手'), `相手の名前が読めていない（${seen.names.join(',')}）`);
  await snap('home');
  // サンプルの写真（review/…）が、記録の詳細で出る
  await go(page, '#/map'); await page.waitForTimeout(1200);
  await openRow(page, 'zqxサンプルの場所'); await page.waitForTimeout(800);
  const shown = await page.locator('img[src*="review/sample-1.jpg"]').count();
  check(shown > 0, `サンプルの写真が出ない（${await page.locator('img').evaluateAll((xs) => xs.map((x) => x.getAttribute('src')).join(' '))}）`);
  await snap('sample-photo');
  await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
  await logOut();

  /* 2人目：同じコードで、別の新しいふたりに入る（1人目のふたりは見えない） */
  await enter('hana', CODE);
  await page.locator('.welcome-choices .btn').click(); await page.waitForTimeout(1500);
  const hana = await uid();
  const c2 = await fake((id) => window.__fake.coupleOf(id), hana);
  check(!!c2 && c2 !== c1 && !(await page.locator('.welcome').count()), `2人目が、別の新しいふたりに入れていない（${c1} ${c2}）`);
  const mine2 = await page.evaluate(async () => { const { data } = await import('/js/state.js'); return [...new Set(data.entries.map((e) => e.couple_id))]; });
  check(JSON.stringify(mine2) === JSON.stringify([c2]), `2人目に、ほかのふたりの記録が見える（${mine2.join(',')}）`);
  await logOut();

  /* 止めたコードは、ふつうのまちがい */
  await fake(() => { window.__fake.review.enabled = false; });
  await enter('ivy', CODE);
  check((await err()).includes('ちがうか'), `止めた審査用のコードで断られない（${await err()}）`);
  check(await fake(() => (window.__fake.attempts || []).length) === 1, '止めた審査用のコードを、まちがいに数えていない');

  const log = await page.evaluate(() => localStorage.getItem('paratrail-log') || '');
  check(!log.toUpperCase().includes(CODE) && !/zqx/i.test(log), 'ログに審査用のコードや名前が出ている');
  await ctx.close();
}

// 最初の画面の英語：書き出しで見た目を見る・横にはみ出さない（流れの確かめは live-welcome）
async function welcomeEnFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'en');
  const snap = snapper(page, 'live-welcome-en');
  const check = (ok, msg) => { if (!ok) errors.push(`[live-welcome-en] ${msg}`); };
  const fits = async (step) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `英語の ${step} が横にはみ出す`);
  const next = async () => { await page.locator('.welcome-form button[type=submit]').click(); await page.waitForTimeout(800); };
  await page.goto(BASE); await page.waitForTimeout(600);
  await legalLinks(page, 'en', '英語のログインの画面', check);
  await signIn(page, 'en1'); await page.waitForTimeout(1200);
  await legalLinks(page, 'en', '英語の最初の画面', check);
  await page.locator('.welcome-form input').fill('zqxAki'); await snap('name', 100); await fits('name');
  await next(); await snap('choose', 100); await fits('choose');
  await page.locator('.welcome-choices .btn').first().click(); await page.waitForTimeout(400); await snap('create', 100); await fits('create');
  await page.locator('.welcome input.month-native').fill('2024-06-28'); await page.waitForTimeout(200);
  await page.locator('.welcome-go .btn').click(); await page.waitForTimeout(1200); await snap('invite'); await fits('invite');
  check(/^Valid until .+\. Works once\.$/.test(await page.locator('.welcome-invite .muted').first().textContent().catch(() => '')), '英語の招待コードの期限の文がちがう');
  const code = await page.locator('.invite-code').textContent().catch(() => '');
  await page.locator('.welcome-go .btn', { hasText: 'START' }).click(); await page.waitForTimeout(1200);
  await go(page, '#/more/settings'); await page.waitForTimeout(300);
  await legalLinks(page, 'en', '英語の設定', check);
  await page.locator('button', { hasText: 'LOG OUT' }).click(); await page.waitForTimeout(700);
  await signIn(page, 'en2'); await page.waitForTimeout(1200);
  await page.locator('.welcome-form input').fill('zqxBo'); await next();
  await page.locator('.welcome-choices .btn').nth(1).click(); await page.waitForTimeout(400);
  await page.locator('.welcome-form input').fill('ZZZZ-ZZZZ'); await next(); await snap('join-wrong', 100); await fits('join');
  await page.locator('.welcome-form input').fill(code); await next(); await snap('confirm', 100); await fits('confirm');
  check(await page.locator('.welcome-q').textContent().catch(() => '') === 'Pair up with zqxAki?', '英語の「ペアになりますか？」がちがう');
  await ctx.close();
}

// 代役のデータベースで、ほかの人として関数・Edge Function を呼ぶ（相手が解除した・なおした・退会した、のかわり）
const rpcAsOn = (page) => (who, name, args = {}) => page.evaluate(async ([who, name, args]) => {
  const { createClient } = await import('/vendor/supabase.js');
  const db = window.__fake, save = db.session;
  db.session = { user: { id: who } };
  try { const r = await createClient().rpc(name, args); return r.error ? { error: r.error.message } : r.data; } finally { db.session = save; }
}, [who, name, args]);
const fnAsOn = (page) => (who, name, body = {}) => page.evaluate(async ([who, name, body]) => {
  const { createClient } = await import('/vendor/supabase.js');
  const db = window.__fake, save = db.session;
  db.session = { user: { id: who } };
  try { const r = await createClient().functions.invoke(name, { body }); return r.error ? { error: r.error.message } : r.data; } finally { db.session = save; }
}, [who, name, body]);

// 設定の「ふたり」と「アカウント」（phase2.md の 13）。ao（U1）と haru（U2）のふたり（C1）から：
//  付き合いはじめた日をなおす・前の日付に戻す → 相手がなおしたら知らせる（知らせで・開いたときに）→ 相手が解除した → 元に戻す（ふたりとも押す）
//  → 送っていない書きこみがあると解除しない → 自分で解除 → 自分の分を保存 → 元に戻せないとき → 1人で作りなおして、招待コードを見る・作り直す
//  → 相手のコードで入る（記録があると断る・返事が届かなくても入れている）→ 相手がアカウントを削除 → 自分もアカウントを削除（最初の画面から）
//  → 同じ Apple ID で入ると新しい空のアカウント → 設定からアカウントを削除（1人だけのふたりはすぐ消える）
async function pairFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  const snap = snapper(page, 'live-pair');
  const check = (ok, msg) => { if (!ok) errors.push(`[live-pair] ${msg}`); };
  const fake = (fn, arg) => page.evaluate(fn, arg);
  const rpcAs = rpcAsOn(page), fnAs = fnAsOn(page);
  const asked = () => page.locator('dialog.ask[open]');
  const askText = async () => (await asked().textContent().catch(() => '')) || '';
  const okAsk = async (wait = 1000) => { await asked().locator('.btn').first().click(); await page.waitForTimeout(wait); };
  const cancelAsk = async () => { await asked().locator('.btn.ghost').click(); await page.waitForTimeout(400); };
  const sheet = () => page.locator('dialog.pair-sheet[open]');
  const sheetErr = async () => (await sheet().locator('p.err').textContent().catch(() => '')) || '';
  const settings = async () => { await go(page, '#/more/settings'); await page.waitForTimeout(600); await closeSet(page); };
  const focus = async (wait = 1200) => { await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(wait); };
  const row = (id) => fake((id) => ({ ...window.__fake.tables.couples.find((c) => c.id === id) }), id);
  const members = (id) => fake((id) => window.__fake.tables.couple_members.filter((m) => m.couple_id === id && !m.left_at).map((m) => m.user_id).sort(), id);
  const uid = () => fake(() => window.__fake.session?.user.id);
  const days = async () => Number(await page.locator('.big.first').textContent().catch(() => 'NaN'));
  // いちばん下の赤い字（unpair・delete）を押して、シートの赤いボタン
  const inDanger = async (key) => { await openSet(page, key); return page.locator('.lowsheet .btn.danger'); };
  const closed = () => page.locator('.welcome-closed');
  const offline = async (on) => { await fake((on) => { window.__fake.offline = on; if (!on) window.dispatchEvent(new Event('online')); }, on); await page.waitForTimeout(on ? 100 : 1200); };
  const writeDislike = async (title) => {
    await go(page, '#/more/dislike'); await page.waitForTimeout(400);
    await page.locator('.head .btn').click(); await fillForm(page, { title }); await submit(page); await page.waitForTimeout(700);
  };
  const pending = () => page.evaluate(async () => { const { store } = await import('/js/state.js'); return store.pending(); });
  const shownCode = (x) => x.replace(/^(.{4})(.{4})$/, '$1-$2');
  const codes = [];   // 出てきた招待コード（ログに出ていないかを、最後に見る）
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ text }) => { (window.__shared ||= []).push(text); } }); });
  await page.goto(BASE); await page.waitForTimeout(600);
  await signIn(page); await page.waitForTimeout(1200);
  const homeDays = await days();

  /* 設定：相手・付き合いはじめた日・ペアを解除・アカウントを削除 */
  await settings();
  await snap('settings');
  check((await page.locator('.pair-name').textContent().catch(() => '')) === 'haru', '設定に相手の名前が出ていない');
  check((await page.locator('.pair-day').textContent().catch(() => '')) === '2024.06.28', '設定に付き合いはじめた日が出ていない');
  check(((await (await inDanger('delete')).textContent()) || '').includes('DELETE ACCOUNT') && ((await (await inDanger('unpair')).textContent()) || '').includes('UNPAIR'), 'ペアを解除・アカウントを削除のボタンがない');
  check(await page.locator('.lowsheet button', { hasText: 'SAVE BACKUP' }).count() === 1, 'ペアを解除のところに、バックアップをすすめるボタンがない');
  await snap('settings-unpair', 100); await closeSet(page);
  check(!(await page.locator('.pair-invite').count()), '相手がいるのに、招待コードの欄が出ている');

  /* 付き合いはじめた日をなおす：「前 → 新しい」とホームの日数を見せて確かめる。やめたら変えない */
  await page.locator('.pair-date').click(); await page.waitForTimeout(400);
  check(await sheet().locator('input.month-native').getAttribute('max') === '2026-11-28', '付き合いはじめた日に、先の日がえらべる');
  await sheet().locator('input.month-native').fill('2024-07-01'); await page.waitForTimeout(200);
  await snap('date-sheet', 100);
  await sheet().locator('button[type=submit]').click(); await page.waitForTimeout(400);
  const changeAsk = await askText();
  const m = changeAsk.match(/2024\.06\.28 → 2024\.07\.01。ホームの日数は (\d+) → (\d+) になります/);
  check(!!m && Number(m[1]) === homeDays && Number(m[2]) === homeDays - 3, `なおす前の確かめに「前 → 新しい」とホームの日数が出ていない（${changeAsk.slice(0, 120)}／ホーム ${homeDays}）`);
  await snap('date-ask', 100);
  await cancelAsk();
  check((await row(C1)).start_date === '2024-06-28', 'やめたのに、付き合いはじめた日が変わった');
  check(await sheet().count() === 1, 'やめたら、日付のダイアログまで閉じた');
  await sheet().locator('button[type=submit]').click(); await page.waitForTimeout(400);
  await okAsk(1200);
  let c = await row(C1);
  check(c.start_date === '2024-07-01' && c.start_date_prev === '2024-06-28' && c.start_date_changed_by === U1, `付き合いはじめた日がなおらない（${JSON.stringify(c)}）`);
  check(!(await sheet().count()) && !(await asked().count()), 'なおしたあと、ダイアログが残っている（自分でなおしたのに知らせが出た？）');
  check((await page.locator('.pair-day').textContent().catch(() => '')) === '2024.07.01', 'なおした日が設定に出ていない');
  const prev = (await page.locator('.pair-prev .muted').textContent().catch(() => '')) || '';
  check(prev.includes('前の日付：2024.06.28') && prev.includes('12月28日まで戻せます'), `前の日付と、戻せる日が出ていない（${prev}）`);
  await snap('date-changed');
  await go(page, '#/'); await page.waitForTimeout(500);
  check(await days() === homeDays - 3, `ホームの日数が、確かめで見せた数になっていない（${await days()}）`);

  /* 前の日付に戻す */
  await settings();
  await page.locator('.pair-prev button', { hasText: 'CHANGE BACK' }).click(); await page.waitForTimeout(400);
  check((await askText()).includes('2024.07.01 → 2024.06.28'), '前の日付に戻す前の確かめに「前 → 新しい」が出ていない');
  await okAsk(1200);
  c = await row(C1);
  check(c.start_date === '2024-06-28' && c.start_date_prev === null, `前の日付に戻らない（${JSON.stringify(c)}）`);
  check(!(await page.locator('.pair-prev').count()), '戻したあとも、前の日付に戻すが出ている');

  /* 日数の数え方：はじめの日を 1 日めにすると、ふたりの日数と100日ごとの記念日が1日ずれる。月ごとは変わらない */
  const countNow = async () => (await page.locator('.lowsheet .count-now').textContent().catch(() => '')) || '';
  const countRow = async () => (await page.locator('[data-row=count] .sval').textContent().catch(() => '')) || '';
  check(await countRow() === 'つぎの日が1日め', `日数の数え方の、はじめの値がちがう（${await countRow()}）`);
  await openSet(page, 'count'); await snap('count-sheet', 100);
  check((await countNow()).includes(`${homeDays}日`), `数え方のシートに、今の日数が出ていない（${await countNow()}）`);
  await offline(true); await page.locator('.lowsheet .chip').nth(1).click(); await page.waitForTimeout(500);
  check(await asked().count() === 1 && (await row(C1)).count_from_one === false, 'つながらないのに、数え方が変わった・知らせが出ない');
  await okAsk(300); await offline(false);
  check(await page.locator('.lowsheet .chip:disabled').count() === 0, '変えられなかったあと、数え方のボタンが押せないまま');
  await page.locator('.lowsheet .chip').nth(1).click(); await page.waitForTimeout(900);
  check((await row(C1)).count_from_one === true && (await countNow()).includes(`${homeDays + 1}日`), `数え方をえらんでも変わらない（${await countNow()}）`);
  check(await page.locator('.lowsheet .chip').nth(1).getAttribute('aria-pressed') === 'true', 'えらんだ数え方に印がつかない');
  await snap('count-first', 100); await closeSet(page);
  check(await countRow() === 'はじめの日が1日め', `行の値が変わらない（${await countRow()}）`);
  await go(page, '#/'); await page.waitForTimeout(500);
  check(await days() === homeDays + 1, `ホームの日数が1日ずれない（${await days()}）`);
  await go(page, '#/more/anniv'); await page.waitForTimeout(500);
  const annivCard = async () => (await page.locator('.cards .card').first().textContent().catch(() => '')) || '';
  check((await annivCard()).includes(`${homeDays + 1}日`) && (await annivCard()).includes('900日まで、あと16日') && (await annivCard()).includes('2年5ヶ月'), `記念日の画面の数え方がちがう（${await annivCard()}）`);
  // 899 日前にはじまった：はじめの日が 1 日めなら、今日が 900 日
  const startAs = async (d) => { await fake(([C1, d]) => { window.__fake.tables.couples.find((x) => x.id === C1).start_date = d; }, [C1, d]); await go(page, '#/'); await focus(); };
  const tapes = async () => (await page.locator('.home').textContent().catch(() => '')) || '';
  await startAs('2024-06-12'); check((await tapes()).includes('HAPPY 900 DAYS'), `900 日のテープが出ない（${await tapes()}）`);
  // 相手がもとにもどしたら、こちらもすぐ変わる
  check(!((await rpcAs(U2, 'set_count_from_one', { from_one: false }))?.error), '代役で相手が数え方を変えられない');
  await page.waitForTimeout(1500);
  check(await days() === 899 && !(await tapes()).includes('HAPPY 900 DAYS'), `相手が数え方を変えても、こちらが変わらない（${await days()}）`);
  await startAs('2024-06-28'); check(await days() === homeDays, 'もとの日数に戻らない');
  await settings();

  /* 相手がなおした：知らせで届いたら、すぐ知らせる。同じものは2回知らせない */
  check(!((await rpcAs(U2, 'set_start_date', { new_date: '2024-06-20' }))?.error), '代役で相手が付き合いはじめた日をなおせない');
  await page.waitForTimeout(1500);
  const told = await askText();
  check(told.includes('haruさんが、付き合いはじめた日をなおしました') && told.includes('2024.06.28 → 2024.06.20'), `相手がなおしたことを知らせない（${told.slice(0, 120)}）`);
  await snap('partner-changed', 100);
  await okAsk(300);
  await focus();
  check(!(await asked().count()), '同じ「相手がなおした」を2回知らせた');
  check((await page.locator('.pair-day').textContent().catch(() => '')) === '2024.06.20', '相手がなおした日が設定に出ていない');
  // 知らせが届かなかった（アプリを閉じていた）：開いたとき（読みなおしたとき）に知らせる。前の日付に戻したときは「新しい日付」
  await fake(([C1, U2]) => { const k = window.__fake.tables.couples.find((x) => x.id === C1); Object.assign(k, { start_date: '2024-06-28', start_date_prev: null, start_date_changed_at: '2026-11-28T01:30:00.000Z', start_date_changed_by: U2 }); }, [C1, U2]);
  await focus();
  const told2 = await askText();
  check(told2.includes('haruさんが') && told2.includes('新しい日付：2024.06.28'), `開いたときに、相手がなおしたことを知らせない（${told2.slice(0, 120)}）`);
  await okAsk(300);

  /* 相手が解除した：最初の画面（名前はあるので、作る／入るの段）に、解除したふたりと元に戻す・自分の分を保存 */
  await go(page, '#/'); await page.waitForTimeout(400);
  check(!((await rpcAs(U2, 'unpair'))?.error), '代役で相手が解除できない');
  await page.waitForTimeout(1500);
  check(await page.locator('.welcome').count() === 1 && await closed().count() === 1, '相手が解除したのに、最初の画面（解除したふたりつき）にならない');
  check(((await closed().textContent().catch(() => '')) || '').includes('11月28日からとじています。12月28日までは'), 'とじたふたりの日付が出ていない');
  check(await closed().locator('button', { hasText: 'RESTORE PAIR' }).count() === 1 && await closed().locator('button', { hasText: 'SAVE MY ENTRIES' }).count() === 1, '元に戻す・自分の分を保存のボタンがない');
  await snap('partner-unpaired');

  /* 元に戻す：自分が押す → 相手を待つ → 相手も押す → もとのふたり */
  await closed().locator('button', { hasText: 'RESTORE PAIR' }).click(); await page.waitForTimeout(300);
  await okAsk(1200);
  check((await askText()).includes('相手を待っています'), '元に戻すを押したあと、相手を待っていると知らせない');
  await okAsk(300);
  check(((await closed().textContent().catch(() => '')) || '').includes('RESTORE PAIR を押しました') && !(await closed().locator('button', { hasText: 'RESTORE PAIR' }).count()), '押したあとも、元に戻すのボタンが出ている');
  await snap('restore-waiting');
  check((await rpcAs(U2, 'restore_couple', { couple: C1 }))?.restored === true, '代役で相手が元に戻せない');
  await focus();
  check(!(await page.locator('.welcome').count()) && await days() === homeDays, '元に戻したのに、ふたりのホームにならない');
  check(JSON.stringify(await members(C1)) === JSON.stringify([U1, U2].sort()), '元に戻したのに、ふたりがもとのふたりにいない');

  /* まだ送っていない書きこみがあると、解除しない（新しいふたりに入れられないので） */
  await offline(true);
  await writeDislike('zqx送る前');
  check(await pending() === 1, 'つながらないのに、書きこみが送る予定に入らない');
  await settings();
  await (await inDanger('unpair')).click(); await page.waitForTimeout(300);
  await okAsk(1500);
  check((await askText()).includes('まだ送っていない書きこみがあります'), `送っていない書きこみがあるのに、止めずに解除しようとした（${(await askText()).slice(0, 80)}）`);
  check(!(await row(C1)).closing_at, '送っていない書きこみがあるのに、解除した');
  await okAsk(300);
  await offline(false);
  check(await pending() === 0, 'つながったのに、書きこみが送れていない');

  /* 自分で解除：やめたら何もしない → 解除 → 最初の画面に解除したふたり */
  await fake(([C1, U2]) => { window.__fake.tables.entries.find((e) => e.title === '抹茶ラテ').photo = `${C1}/${U2}/q.jpg`; }, [C1, U2]);   // 相手が差しかえた写真（自分では読めない）
  await settings();
  // 解除の前にすすめるバックアップ（SAVE BACKUP）。あとで新しいふたりに戻す
  const dlB = page.waitForEvent('download');
  await openSet(page, 'unpair'); await page.locator('.lowsheet button', { hasText: 'SAVE BACKUP' }).click();
  const fileB = await dlB;
  const backupPath = path.join(out, 'live-pair-backup.zip'); await fileB.saveAs(backupPath); await page.waitForTimeout(600);
  check(fileB.suggestedFilename().endsWith('.zip') && !(await asked().count()), `解除の前のバックアップが zip にならない（${fileB.suggestedFilename()}）`);
  if (await asked().count()) await okAsk(300);
  await (await inDanger('unpair')).click(); await page.waitForTimeout(300);
  check((await askText()).includes('ペアを解除しますか？') && await asked().locator('.btn.danger').count() === 1, 'ペアを解除する前に、赤いボタンで確かめていない');
  await snap('unpair-ask', 100);
  await cancelAsk();
  check(!(await row(C1)).closing_at, 'やめたのに解除した');
  await (await inDanger('unpair')).click(); await page.waitForTimeout(300);
  await fake(() => { window.__fake.loseOnce = new Set(['unpair']); });   // 解除できたのに返事が届かない
  await okAsk(1800);
  check(!(await askText()).includes('うまくいきませんでした'), `解除できたのに返事が届かなかっただけで、うまくいかなかったと出る（${(await askText()).slice(0, 60)}）`);
  c = await row(C1);
  check(c.closing_reason === 'unpair' && !!c.closing_at && !(await members(C1)).length, `解除できていない（${JSON.stringify(c)}）`);
  check(await page.locator('.welcome').count() === 1 && await closed().count() === 1, '解除したあと、最初の画面（解除したふたりつき）にならない');
  check(await page.evaluate(() => location.hash) === '#/', '解除したあと、設定のアドレスのまま');

  /* 自分の分を保存：自分が書いた記録・ひとこと・気分と、読める写真。読めない写真は飛ばして知らせる */
  const dl = page.waitForEvent('download');
  await closed().locator('button', { hasText: 'SAVE MY ENTRIES' }).click();
  const file = await dl;
  const zipPath = path.join(out, 'live-pair-mine.zip'); await file.saveAs(zipPath);
  await page.waitForTimeout(600);
  check(file.suggestedFilename() === 'paratrail-mine-2026-11-28.zip', `保存するファイルの名前がちがう（${file.suggestedFilename()}）`);
  check((await askText()).includes('1枚の写真は読めなかった'), `読めなかった写真を知らせない（${(await askText()).slice(0, 80)}）`);
  await snap('save-mine-skipped', 100);
  await okAsk(300);
  {
    const JSZip = require('jszip');
    const z = await JSZip.loadAsync(fs.readFileSync(zipPath));
    const j = JSON.parse(await z.file('paratrail.json').async('string'));
    const want = await fake(([C1, U1]) => { const t = window.__fake.tables; return {
      entries: t.entries.filter((e) => e.couple_id === C1 && e.author === U1).length,
      photos: t.entries.filter((e) => e.couple_id === C1 && e.author === U1 && e.photo?.startsWith(`${C1}/${U1}/`)).length,
      comments: t.comments.filter((x) => x.couple_id === C1 && x.author === U1).length, moods: t.moods.filter((x) => x.couple_id === C1 && x.user_id === U1).length }; }, [C1, U1]);
    const photos = Object.keys(z.files).filter((n) => n.startsWith('photos/') && !z.files[n].dir);
    check(j.entries.length === want.entries && j.entries.every((e) => e.author === U1) && j.entries.some((e) => e.title === 'zqx送る前'), `保存した記録が、自分が書いた分とちがう（${j.entries.length}／${want.entries}）`);
    check(j.comments.length === want.comments && j.comments.every((x) => x.author === U1) && j.moods.length === want.moods && j.moods.every((x) => x.user_id === U1), '保存したひとこと・気分が、自分の分とちがう');
    check(photos.length === want.photos && photos.length > 0 && j.entries.find((e) => e.title === '抹茶ラテ')?.photo === null, `保存した写真の数がちがう（${photos.length}／${want.photos}）`);
    check(JSON.stringify(j.profiles) === JSON.stringify([{ id: U1, display_name: 'ao' }]), '保存した中に、相手のプロフィールが入っている');
  }

  /* 元に戻せないとき：30日すぎた・相手がもう別のふたりにいる */
  const purge = c.purge_after;
  await fake((C1) => { window.__fake.tables.couples.find((x) => x.id === C1).purge_after = '2026-11-01T00:00:00.000Z'; }, C1);
  await closed().locator('button', { hasText: 'RESTORE PAIR' }).click(); await page.waitForTimeout(300);
  await okAsk(1000);
  check((await askText()).includes('もう元に戻せません'), `30日すぎたのに、元に戻せないと言わない（${(await askText()).slice(0, 80)}）`);
  await okAsk(300);
  check(!(await closed().count()), 'もう元に戻せないのに、とじたふたりが出たまま（うまくいかなかったあと、読みなおしていない）');
  await fake(([C1, p]) => { window.__fake.tables.couples.find((x) => x.id === C1).purge_after = p; }, [C1, purge]);
  await focus();
  const CH = await rpcAs(U2, 'create_couple', { first_date: '2025-05-05' });
  await closed().locator('button', { hasText: 'RESTORE PAIR' }).click(); await page.waitForTimeout(300);
  await okAsk(1000);
  check((await askText()).includes('相手がもう別のふたりの場所に入っている'), `相手が別のふたりにいるのに、そう言わない（${(await askText()).slice(0, 80)}）`);
  await okAsk(300);

  /* 1人でふたりの場所を作りなおす → 設定で招待コードを見る・送る・作り直す */
  await page.locator('.welcome-choices .btn').first().click(); await page.waitForTimeout(400);
  await page.locator('.welcome input.month-native').fill('2025-01-01'); await page.waitForTimeout(200);
  await page.locator('.welcome-go .btn').click(); await page.waitForTimeout(1200);
  await page.locator('.welcome-go .btn', { hasText: 'START' }).click(); await page.waitForTimeout(1200);
  const mine = await fake((U1) => window.__fake.tables.couple_members.find((m) => m.user_id === U1 && !m.left_at)?.couple_id, U1);
  const code1 = await fake((c) => window.__fake.tables.invites.find((i) => i.couple_id === c && !i.used_at)?.code || '', mine);
  codes.push(code1);
  await settings();
  check(((await page.locator('.sitem', { hasText: '相手' }).first().textContent().catch(() => '')) || '').includes('まだ相手がいません'), '1人なのに、まだ相手がいないと出ていない');
  check(code1 && (await page.locator('.pair-invite .invite-code').textContent().catch(() => '')) === shownCode(code1), '設定に、今の招待コードが出ていない');
  check((await page.locator('[data-row=unpair]').textContent()) === 'ふたりの場所をとじる' && ((await (await inDanger('unpair')).textContent()) || '').includes('CLOSE THIS SPACE'), '1人なのに「ペアを解除」になっている');
  check(((await page.locator('.sitem', { hasText: 'とじたふたりの場所' }).textContent().catch(() => '')) || '').includes('11月28日からとじています'), '設定に、とじたふたりが出ていない');
  await closeSet(page); await snap('settings-solo');
  /* 新しいふたりに戻す：解除の前の SAVE BACKUP と、自分の分（SAVE MY ENTRIES）。前のふたりに同じ記録が残っていても戻る（ID を作りなおす）。
     どちらのファイルでも同じ ID になるので、両方戻しても・2回戻しても増えない */
  {
    const inMine = () => fake((c) => { const t = window.__fake.tables; return { entries: t.entries.filter((e) => e.couple_id === c), comments: t.comments.filter((x) => x.couple_id === c), moods: t.moods.filter((x) => x.couple_id === c) }; }, mine);
    const readJ = async (p) => JSON.parse(await (await require('jszip').loadAsync(fs.readFileSync(p))).file('paratrail.json').async('string'));
    const j = await readJ(zipPath), jb = await readJ(backupPath);
    const myB = jb.entries.filter((e) => e.author === U1);
    check(jb.entries.length > 0 && jb.entries.every((e) => e.couple_id === C1) && myB.length === j.entries.length, `解除の前のバックアップに、ふたりの ID がない・自分の分の数が合わない（${myB.length}／${j.entries.length}）`);
    const restoreZip = async (p) => { await openSet(page, 'backup'); const fc = page.waitForEvent('filechooser'); await page.getByRole('button', { name: 'RESTORE', exact: true }).click(); await (await fc).setFiles(p); await page.waitForTimeout(900); };
    await restoreZip(backupPath);
    check((await askText()).includes(`記録 ${myB.length}件`), `解除の前のバックアップを、新しいふたりに戻すと言わない（${(await askText()).slice(0, 80)}）`);
    await okAsk(2500);
    let got = await inMine();
    const oldIds = new Set(jb.entries.map((e) => e.id));
    const alive = new Set(got.entries.map((e) => e.id));
    check(got.entries.length === myB.length && got.entries.every((e) => !oldIds.has(e.id) && e.author === U1), `新しいふたりに、自分の記録が戻らない（${got.entries.length}／${myB.length}）`);
    check(got.entries.filter((e) => e.photo).length === myB.filter((e) => e.photo).length && got.entries.filter((e) => e.photo).every((e) => e.photo.includes(`${mine}/${U1}/`)), '戻した記録の写真が、新しいふたりのフォルダにない');
    check(got.moods.length === j.moods.length && got.comments.length > 0 && got.comments.every((x) => alive.has(x.entry_id)), `気分・ひとことが戻らない、またはひとことの記録が合わない（${got.moods.length}／${j.moods.length}、${got.comments.length}）`);
    check(await fake((C1) => window.__fake.tables.entries.filter((e) => e.couple_id === C1).length, C1) > 0, '前のふたりの記録が消えている');
    check(await pending() === 0, '戻した書きこみが送れていない');
    await restoreZip(zipPath);
    check((await askText()).includes('戻すものはありませんでした'), `自分の分のファイルを戻すと、バックアップから戻した分と別に増える（${(await askText()).slice(0, 80)}）`);
    await okAsk(600);
    await restoreZip(backupPath);
    check((await askText()).includes('戻すものはありませんでした'), `2回目も戻そうとする（${(await askText()).slice(0, 80)}）`);
    await okAsk(600);
    got = await inMine();
    check(got.entries.length === myB.length && got.moods.length === j.moods.length, `2回戻すと増える（${got.entries.length}）`);
    // あとで相手のコードで入る（記録があると断られる）ので、戻したものを消しておく
    await fake((c) => { const t = window.__fake.tables; for (const k of ['entries', 'comments', 'moods']) t[k] = t[k].filter((x) => x.couple_id !== c);
      window.__fake.uploads = window.__fake.uploads.filter((n) => !n.replace(/^secret\//, '').startsWith(`${c}/`)); }, mine);
    await closeSet(page); await focus(); await settings();
  }
  await page.locator('.pair-invite .btn', { hasText: 'SHARE' }).click(); await page.waitForTimeout(300);
  check((await fake(() => window.__shared || [])).some((t) => t.includes(shownCode(code1))), '設定の SHARE で、招待コードの入った文を送っていない');
  await page.locator('.pair-invite .btn', { hasText: 'NEW CODE' }).click(); await page.waitForTimeout(1200);
  const code2 = await fake((c) => window.__fake.tables.invites.find((i) => i.couple_id === c && !i.used_at)?.code || '', mine);
  codes.push(code2);
  check(code2 && code2 !== code1 && (await page.locator('.pair-invite .invite-code').textContent().catch(() => '')) === shownCode(code2), 'NEW CODE でコードが作り直されない');
  check(!(await fake((c) => window.__fake.tables.invites.some((i) => i.code === c), code1)), 'NEW CODE のあとも、前のコードが使える');

  /* 相手のコードで入る：記録があると断る → ちがうコード → 返事が届かなくても入れている */
  const codeH = (await rpcAs(U2, 'make_invite'))?.code || '';
  codes.push(codeH);
  await writeDislike('zqxひとりで書いた');
  await settings();
  const join = async (code) => {
    await page.locator('.pair-join .btn').click(); await page.waitForTimeout(300);
    await sheet().locator('input').fill(code); await sheet().locator('button[type=submit]').click(); await page.waitForTimeout(800);
  };
  await join(codeH);
  check((await askText()).includes('haruさんとペアになりますか？'), `入る前に、相手の名前で聞いていない（${(await askText()).slice(0, 60)}）`);
  await snap('join-ask', 100);
  await okAsk(1000);
  check((await sheetErr()).includes('CLOSE THIS SPACE'), `記録があるのに入れた・理由が出ない（${await sheetErr()}）`);
  await snap('join-has-records', 100);
  check(JSON.stringify(await members(CH)) === JSON.stringify([U2]), '記録があるのに、相手のふたりに入った');
  await sheet().locator('.x').click(); await page.waitForTimeout(300);
  await fake(() => { const t = window.__fake.tables; t.entries = t.entries.filter((e) => e.title !== 'zqxひとりで書いた'); });
  await join('ZZZZ-ZZZZ');
  check((await sheetErr()).includes('ちがうか'), `ちがうコードで断られない（${await sheetErr()}）`);
  await sheet().locator('input').fill(codeH.toLowerCase()); await sheet().locator('button[type=submit]').click(); await page.waitForTimeout(800);
  await fake(() => { window.__fake.loseOnce = new Set(['join_couple']); });
  await okAsk(1800);
  check(!(await sheet().count()) && !(await page.locator('.welcome').count()), `返事が届かなかったあと、入ったのにダイアログが残る・最初の画面になる（${await sheetErr()}）`);
  check(JSON.stringify(await members(CH)) === JSON.stringify([U1, U2].sort()), '相手のコードで入れていない');
  check(!(await row(mine)).id, '入ったのに、前の1人だけのふたりが残っている');
  await go(page, '#/'); await page.waitForTimeout(500);
  check(await page.locator('.big.first').count() === 1, '入ったあと、相手のふたりのホームにならない');

  /* 相手がアカウントを削除：解除中になる（元に戻せない。自分の分は保存できる）。前に解除したふたりも元に戻せなくなる */
  check((await fnAs(U2, 'delete-account', {}))?.deleted === true, '代役で相手がアカウントを削除できない');
  await page.waitForTimeout(1500);
  const after = (await closed().textContent().catch(() => '')) || '';
  check(await page.locator('.welcome').count() === 1 && after.includes('相手がアカウントを削除したので、元には戻せません'), `相手が退会したのに、最初の画面（元に戻せない）にならない（${after.slice(0, 80)}）`);
  check(!(await closed().locator('button', { hasText: 'RESTORE PAIR' }).count()) && await closed().locator('button', { hasText: 'SAVE MY ENTRIES' }).count() === 2, '相手が退会したのに、元に戻すが出ている（前に解除したふたりも）');
  check((await row(CH)).closing_reason === 'account_deleted' && (await row(C1)).closing_reason === 'account_deleted', '相手が退会したのに、ふたりが元に戻せるまま');
  await snap('partner-deleted');

  /* 自分もアカウントを削除（最初の画面から）：やめる → Apple をやめた → 届かなかった → Apple がうまくいかない → このまま削除 */
  await page.locator('.welcome-delete summary').click(); await page.waitForTimeout(200);
  await snap('welcome-delete', 100);
  const del = () => page.locator('.welcome-delete .btn.danger').click();
  await del(); await page.waitForTimeout(300);
  check((await askText()).includes('アカウントを削除しますか？') && await asked().locator('.btn.danger').count() === 1, 'アカウントを削除する前に、赤いボタンで確かめていない');
  await snap('delete-ask', 100);
  await cancelAsk();
  await page.evaluate(() => { window.__apple.mode = 'cancel'; });
  await del(); await page.waitForTimeout(300); await okAsk(600);
  check((await askText()).includes('Apple の確認ができませんでした'), `Apple をやめたのに、そのまま削除するかを聞かない（${(await askText()).slice(0, 60)}）`);
  await snap('delete-no-apple', 100);
  await cancelAsk();
  check(await fake((U1) => window.__fake.tables.profiles.some((p) => p.id === U1), U1), 'やめたのに、アカウントを削除した');
  await page.evaluate(() => { window.__apple.mode = 'ok'; });
  await fake(() => { window.__fake.failOnce = new Set(['delete-account']); });
  await del(); await page.waitForTimeout(300); await okAsk(1200);
  check((await askText()).includes('削除できませんでした'), `削除できなかったのに知らせない（${(await askText()).slice(0, 60)}）`);
  await okAsk(300);
  check(await uid() === U1, '削除できなかったのに、ログアウトした');
  await page.evaluate(() => { window.__apple.mode = 'fail'; });
  await del(); await page.waitForTimeout(300); await okAsk(600);
  check((await askText()).includes('Apple の確認ができませんでした'), 'Apple がうまくいかなかったのに、そのまま削除するかを聞かない');
  await okAsk(2000);
  check(await fake(() => JSON.stringify(window.__fake.deleted?.at(-1))) === JSON.stringify({ who: U1, code: false }), 'Apple なしで削除できない');
  check(!(await uid()) && await page.locator('.apple-btn').count() === 1, '削除したあと、ログインの画面にならない');
  check((await askText()).includes('アカウントを削除しました') && (await askText()).includes('Apple でサインイン'), `削除したあと、Apple から外す案内を出さない（${(await askText()).slice(0, 80)}）`);
  await snap('deleted', 100);
  await okAsk(300);
  check(!(await fake((U1) => window.__fake.tables.profiles.some((p) => p.id === U1) || window.__fake.tables.couple_members.some((m) => m.user_id === U1) || window.__fake.tables.entries.some((e) => e.author === U1), U1)), '削除したのに、プロフィール・メンバー・記録が残っている');

  /* 同じ Apple ID で入ると、新しい空のアカウント → 1人で作って書く → 設定からアカウントを削除（1人だけのふたりはすぐ消える） */
  await page.evaluate(() => { window.__apple.mode = 'ok'; });
  await signIn(page); await page.waitForTimeout(1200);
  const fresh = await uid();
  check(fresh && fresh !== U1 && await page.locator('.welcome-form input').inputValue().catch(() => null) === '' && !(await closed().count()), `同じ Apple ID で、新しい空のアカウントにならない（${fresh}）`);
  await page.locator('.welcome-form input').fill('zqxあたらしい'); await page.locator('.welcome-form button[type=submit]').click(); await page.waitForTimeout(800);
  await page.locator('.welcome-choices .btn').first().click(); await page.waitForTimeout(400);
  await page.locator('.welcome input.month-native').fill('2025-02-02'); await page.waitForTimeout(200);
  await page.locator('.welcome-go .btn').click(); await page.waitForTimeout(1200);
  await page.locator('.welcome-go .btn', { hasText: 'START' }).click(); await page.waitForTimeout(1200);
  const solo = await fake((u) => window.__fake.tables.couple_members.find((m) => m.user_id === u && !m.left_at)?.couple_id, fresh);
  codes.push(await fake((c) => window.__fake.tables.invites.find((i) => i.couple_id === c)?.code || '', solo));
  await writeDislike('zqx消える');
  // つながらないあいだに書いた分は、アカウントを削除したら端末からも消す（もう送れない）
  await offline(true); await writeDislike('zqx送れないまま');
  await fake(() => { window.__fake.offline = false; });   // つながったが、送りなおすきっかけはまだない
  await settings();
  const calls = await page.evaluate(() => window.__apple.calls.length);
  await (await inDanger('delete')).click(); await page.waitForTimeout(300); await okAsk(2000);
  const last = await page.evaluate(() => window.__apple.calls.at(-1));
  check(await page.evaluate(() => window.__apple.calls.length) === calls + 1 && Array.isArray(last?.scopes) && !last.scopes.length && /^[0-9a-f]{64}$/.test(last?.nonce || ''), 'アカウントを削除する前に、名前もメールもいらない Apple を出していない');
  check(await fake(() => JSON.stringify(window.__fake.deleted?.at(-1))) === JSON.stringify({ who: fresh, code: true }), '設定から削除できない・Apple のコードを渡していない');
  check(!(await row(solo)).id && !(await fake(() => window.__fake.tables.entries.some((e) => e.title === 'zqx消える'))), '1人だけのふたりが、削除したあとも残っている');
  check(!(await uid()) && (await askText()).includes('アカウントを削除しました'), '設定から削除したあと、ログインの画面とお知らせにならない');
  const leftOver = await page.evaluate((u) => Object.keys(localStorage).filter((k) => k.startsWith('paratrail-outbox'))
    .flatMap((k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } }).filter((o) => o.uid === u).length, fresh);
  check(leftOver === 0, `アカウントを削除したのに、まだ送っていない書きこみが端末に残っている（${leftOver}）`);
  check(await fake(() => window.__fake.signIns) === 2, `削除のための Apple で、サインインしなおしている（${await fake(() => window.__fake.signIns)}）`);
  await okAsk(300);

  // ログには、名前・招待コード・Apple のコードを出さない
  const log = await page.evaluate(() => localStorage.getItem('paratrail-log') || '');
  const all = codes.filter(Boolean).flatMap((x) => [x, shownCode(x)]);
  check(codes.filter(Boolean).length === 4 && !all.some((x) => log.toUpperCase().includes(x)), 'ログに招待コードが出ている');
  check(!/zqx|haru/i.test(log), `ログに名前・Apple のコードが出ている（${(log.match(/.{0,60}(zqx|haru).{0,20}/i) || [''])[0]}）`);
  check(log.includes('restore_unavailable') && log.includes('partner_moved_on') && log.includes('delete: apple FAILED'), 'ログに、うまくいかなかった理由のキーが出ていない');
  await ctx.close();
}

// 設定の「ふたり」と「アカウント」の英語：書き出しで見た目を見る・横にはみ出さない（流れの確かめは live-pair）
/* 付き合いはじめた日を、あとで入れる（2026-12-06 に決めた）：日付がないあいだのホーム・記念日・設定 → 相手が入れたら知らせる →
   ホームの SET で自分で入れる → 最初の画面で日をえらばずに作る（招待コードの文も） */
async function dateLaterFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  const snap = snapper(page, 'live-date');
  const check = (ok, msg) => { if (!ok) errors.push(`[live-date] ${msg}`); };
  const fake = (fn, arg) => page.evaluate(fn, arg);
  const rpcAs = rpcAsOn(page);
  const asked = () => page.locator('dialog.ask[open]');
  const askText = async () => (await asked().textContent().catch(() => '')) || '';
  const okAsk = async (wait = 1000) => { await asked().locator('.btn').first().click(); await page.waitForTimeout(wait); };
  const cancelAsk = async () => { await asked().locator('.btn.ghost').click(); await page.waitForTimeout(400); };
  const sheet = () => page.locator('dialog.pair-sheet[open]');
  const row = (id) => fake((id) => ({ ...window.__fake.tables.couples.find((c) => c.id === id) }), id);
  const empty = (C) => fake((C) => { Object.assign(window.__fake.tables.couples.find((c) => c.id === C), { start_date: null, start_date_prev: null, start_date_changed_at: null, start_date_changed_by: null, start_date_change: null }); }, C);
  const focus = async (wait = 1200) => { await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(wait); };
  const home = async () => { await go(page, '#/'); await page.waitForTimeout(900); };
  const stageY = async () => Math.round((await page.locator('.home .stage').boundingBox())?.y ?? -1);
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ text }) => { (window.__shared ||= []).push(text); } }); });
  await page.goto(BASE); await page.waitForTimeout(600);
  const withDateY = await (async () => { await signIn(page); await page.waitForTimeout(1200); return stageY(); })();
  await empty(C1); await focus();

  /* ホーム：形は変えずに、日数の場所に案内と SET。SINCE は場所だけ（見えない）・SAVE はない */
  await home();
  const slot = page.locator('.home .days-empty');
  check(await slot.count() === 1 && ((await slot.textContent()) || '').includes('付き合いはじめた日を入れると、ここに日数が出ます') && await slot.locator('button', { hasText: 'SET' }).count() === 1, 'ホームの日数の場所に、案内と SET が出ていない');
  check(!(await page.locator('.home .big.first').count()) && !(await page.locator('.save-days').count()) && !(await page.locator('.home .tag').isVisible()), '日付がないのに、日数・SAVE・SINCE が見える');
  check(Math.abs(await stageY() - withDateY) <= 2, `日付がないと、ホームの形が変わる（写真の台の位置 ${await stageY()}／日付があるとき ${withDateY}）`);
  await snap('home-empty');

  /* 記念日：付き合いはじめた日の記念日は出さずに、1行の案内。足した記念日はそのまま */
  await go(page, '#/more/anniv'); await page.waitForTimeout(500);
  check(((await page.locator('.anniv-nodate').textContent().catch(() => '')) || '').includes('付き合いはじめた日を入れると') && !(await page.locator('.card h2', { hasText: /^付き合いはじめた日$/ }).count()), '記念日に、日付がないことの案内が出ていない・付き合いはじめた日のカードが出ている');
  check(await page.locator('.card').count() > 0, '日付がないと、足した記念日まで消える');
  await snap('anniv-empty');

  /* 設定：まだ入っていません ＋ SET */
  await go(page, '#/more/settings'); await page.waitForTimeout(600);
  check((await page.locator('.pair-day').textContent().catch(() => '')) === 'まだ入っていません' && await page.locator('.pair-date .set-go').textContent().catch(() => '') === 'SET', '設定に「まだ入っていません」と SET が出ていない');
  check(!(await page.locator('.pair-prev').count()), '日付がないのに、前の日付に戻すが出ている');
  await snap('settings-empty');

  /* 相手が入れた：知らせが来て、「入れました」と出る（「なおしました」ではない）。ホームに日数が出る */
  await home();
  await rpcAs(U2, 'set_start_date', { new_date: '2024-06-20' }); await page.waitForTimeout(1500);
  const told = await askText();
  check(told.includes('haruさんが、付き合いはじめた日を入れました') && told.includes('2024.06.20。ホームに日数が出るようになりました'), `相手が入れたのに「入れました」と知らせない（${told.slice(0, 80)}）`);
  await snap('partner-set', 100);
  await okAsk(600);
  check(await page.locator('.home .big.first').count() === 1 && !(await slot.count()) && await page.locator('.home .tag').isVisible(), '相手が入れたのに、ホームに日数が出ない');
  await focus();
  check(!(await asked().count()), '相手が入れた知らせが、2回出る');

  /* 自分でホームの SET から入れる：「入れる」の言い方で確かめる。やめたら変えない。相手に知らせるもの（set）として残る */
  await empty(C1); await focus(); await home();
  await slot.locator('button', { hasText: 'SET' }).click(); await page.waitForTimeout(400);
  check(((await sheet().textContent().catch(() => '')) || '').includes('入れると、ふたりのホームに日数が出ます') && await sheet().locator('input.month-native').getAttribute('max') === '2026-11-28', 'SET の説明が「入れる」の言い方でない・先の日がえらべる');
  await sheet().locator('button[type=submit]').click(); await page.waitForTimeout(300);
  check(((await sheet().textContent().catch(() => '')) || '').includes('付き合いはじめた日をえらんで'), '日をえらばずに入れられる');
  await sheet().locator('input.month-native').fill('2024-06-28'); await page.waitForTimeout(200);
  await sheet().locator('button[type=submit]').click(); await page.waitForTimeout(400);
  const setAsk = await askText();
  check(setAsk.includes('付き合いはじめた日を入れますか？') && /2024\.06\.28 にします。ホームの日数は \d+ になります。相手にも知らせます/.test(setAsk) && setAsk.includes('SET'), `入れる前の確かめが「入れる」の言い方でない（${setAsk.slice(0, 100)}）`);
  await snap('set-ask', 100);
  await cancelAsk();
  check((await row(C1)).start_date === null, 'やめたのに、付き合いはじめた日が入った');
  await sheet().locator('button[type=submit]').click(); await page.waitForTimeout(400);
  await okAsk(1200);
  const c = await row(C1);
  check(c.start_date === '2024-06-28' && c.start_date_change === 'set' && c.start_date_changed_by === U1 && c.start_date_prev === null, `ホームの SET で入らない（${JSON.stringify(c)}）`);
  check(!(await asked().count()) && !(await sheet().count()), '自分で入れたのに、知らせ・ダイアログが残る');
  check(await page.locator('.home .big.first').count() === 1 && Math.abs(await stageY() - withDateY) <= 2, '入れたのに、ホームに日数が出ない・形が変わる');
  await snap('home-set');

  /* 最初の画面：日をえらばずに作れる（あとで入れる）。招待コードの文に、どこから入れるか・あと何日かを入れる */
  const p2 = await newPage(browser, 'live', 'ja');
  const page2 = p2.page;
  const snap2 = snapper(page2, 'live-date-welcome');
  await page2.addInitScript(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ text }) => { (window.__shared ||= []).push(text); } }); });
  await page2.goto(BASE); await page2.waitForTimeout(600);
  await signIn(page2, 'mio', 'ok', APPLE_NAME); await page2.waitForTimeout(1200);
  const mio = await page2.evaluate(() => window.__fake.session?.user.id);
  await page2.locator('.welcome-form input').fill('zqxみお'); await page2.locator('.welcome-form button[type=submit]').click(); await page2.waitForTimeout(800);
  await page2.locator('.welcome-choices .btn').first().click(); await page2.waitForTimeout(400);
  check(await page2.locator('.welcome-later .btn').count() === 1 && ((await page2.locator('.welcome').textContent()) || '').includes('あとからホームや設定で入れられます'), '最初の画面に、日付をあとで入れるボタンがない');
  await snap2('create-later', 100);
  await page2.locator('.welcome-later .btn').click(); await page2.waitForTimeout(1500);
  const C2 = await page2.evaluate((id) => window.__fake.tables.couple_members.find((m) => m.user_id === id && !m.left_at)?.couple_id, mio);
  const c2 = await page2.evaluate((id) => ({ ...window.__fake.tables.couples.find((c) => c.id === id) }), C2);
  check(!!C2 && c2.start_date === null, `日をえらばずに作れない（${JSON.stringify(c2)}）`);
  check(await page2.locator('.welcome-invite .invite-code').count() === 1, '日をえらばずに作ったあと、招待コードの段にならない');
  await page2.locator('.welcome-invite .btn', { hasText: 'SHARE' }).click(); await page2.waitForTimeout(300);
  const shared = (await page2.evaluate(() => window.__shared || [])).at(-1) || '';
  check(shared.includes('アプリを開いて「招待コードを入れる」から、このコードを入れてね：') && shared.includes('（7日間使えます）'), `送る文に、どこから入れるか・あと何日かがない（${shared.replace(/[A-Z0-9]{4}-[A-Z0-9]{4}/g, 'XXXX-XXXX')}）`);
  await page2.locator('.welcome-go .btn', { hasText: 'START' }).click(); await page2.waitForTimeout(1200);
  check(await page2.locator('.home .days-empty').count() === 1, '日をえらばずに作ったあと、ホームに案内が出ない');
  await snap2('home-after-create', 100);
  await p2.ctx.close();
  await ctx.close();
}

// 韓国語（ログインあり・代役の Supabase）：最初の画面・設定の全部のシート・確認の窓を見て回る。
//  横にはみ出さない・日本語の文が残っていない（使う人の書いた中身は、ここでは日本語にしない）・フォントが韓国語用・ポリシーのリンクが ko・ボタンの下に韓国語
async function koFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ko');
  const snap = snapper(page, 'live-ko');
  const check = (ok, msg) => { if (!ok) errors.push(`[live-ko] ${msg}`); };
  const look = async (step, wait = 100) => {
    await snap(step, wait);
    const st = await page.evaluate(() => {
      const box = document.querySelector('dialog.ask[open]') || document.querySelector('dialog[open]') || document.body;
      const words = [box.innerText, ...[...box.querySelectorAll('[aria-label],[placeholder]')].flatMap((e) => [e.getAttribute('aria-label'), e.getAttribute('placeholder')])].filter(Boolean).join('\n');
      const cut = [...box.querySelectorAll('button:not(.save-days), .btn, .chip, .srow, label')].filter((e) => e.offsetWidth && getComputedStyle(e).overflowX === 'visible' && e.scrollWidth > e.clientWidth + 2).map((e) => e.textContent.slice(0, 30));
      return { over: document.documentElement.scrollWidth > window.innerWidth, kana: words.match(/.{0,12}[ぁ-んァ-ヶ].{0,12}/)?.[0], cut };
    });
    check(!st.over, `${step} が横にはみ出す`); check(!st.kana, `${step} に日本語が残っている（${st.kana}）`); check(!st.cut.length, `${step} で字がはみ出す（${st.cut.join(' / ')}）`);
  };
  const ask = () => page.locator('dialog.ask[open]');
  await page.goto(BASE); await page.waitForTimeout(600);
  await legalLinks(page, 'ko', '韓国語のログインの画面', check); await look('login');
  check(await page.evaluate(() => { const c = getComputedStyle(document.body); return c.wordBreak === 'keep-all' && !c.fontFamily.includes('M PLUS'); }), '韓国語なのに、フォントか折り方が日本語のまま');
  // はじめての人：名前 → 作る → 招待コード → 1人の設定
  await signIn(page, 'ko1'); await page.waitForTimeout(1200);
  await look('welcome-name');
  await page.locator('.welcome-form input').fill('zqxA'); await page.locator('.welcome-form button[type=submit]').click(); await page.waitForTimeout(800);
  await look('welcome-choose');
  check((await page.locator('.welcome-choices .btn-sub').allTextContents()).join() === '둘의 공간 만들기,초대 코드 입력', '最初の画面のボタンの下に、韓国語が出ない');
  await page.locator('.welcome-choices .btn').first().click(); await page.waitForTimeout(400); await look('welcome-create');
  await page.locator('.welcome input.month-native').fill('2024-06-28'); await page.waitForTimeout(200);
  await page.locator('.welcome-go .btn').first().click(); await page.waitForTimeout(1200); await look('welcome-invite');
  await page.locator('.welcome-go .btn', { hasText: 'START' }).click(); await page.waitForTimeout(1200); await look('home-new', 600);
  for (const [name, hash] of [['map', '#/map'], ['mood', '#/mood'], ['more', '#/more'], ['like', '#/more/like'], ['values', '#/more/values'], ['anniv', '#/more/anniv'], ['secret', '#/more/secret'], ['log', '#/more/settings/log']]) { await go(page, hash); await look(`new-${name}`, 500); }
  await go(page, '#/more/settings'); await page.waitForTimeout(500); await look('settings-solo');
  await legalLinks(page, 'ko', '韓国語の設定', check);
  await page.locator('button', { hasText: 'LOG OUT' }).click(); await page.waitForTimeout(700);
  // ふたり：設定のシート・日付をなおす・解除・削除の確認
  await signIn(page); await page.waitForTimeout(1200);
  await go(page, '#/more/settings'); await page.waitForTimeout(600); await closeSet(page);
  for (const key of ['name', 'quota', 'count', 'tabs', 'theme', 'board', 'lang', 'backup', 'unpair', 'delete']) { await openSet(page, key); await look(`sheet-${key}`); }
  await closeSet(page);
  await page.locator('.pair-date').click(); await page.waitForTimeout(400);
  await page.locator('dialog.pair-sheet[open] input.month-native').fill('2024-07-01'); await page.waitForTimeout(200);
  await page.locator('dialog.pair-sheet[open] button[type=submit]').click(); await page.waitForTimeout(400); await look('date-ask');
  await ask().locator('.btn').first().click(); await page.waitForTimeout(1200);
  await openSet(page, 'unpair'); await page.locator('.lowsheet .btn.danger').click(); await page.waitForTimeout(300); await look('unpair-ask');
  check((await ask().locator('.btn-sub').allTextContents()).join() === '페어 해제하기,취소', '解除の確認のボタンの下に、韓国語が出ない');
  await ask().locator('.btn').first().click(); await page.waitForTimeout(1800); await look('welcome-closed');
  check((await page.locator('.welcome-closed').textContent().catch(() => '')).includes('11월 28일에 닫았어요. 12월 28일까지는'), '韓国語の日付の書き方がちがう');
  await page.locator('.welcome-delete summary').click(); await page.waitForTimeout(200);
  await page.locator('.welcome-delete .btn.danger').click(); await page.waitForTimeout(300); await look('delete-ask');
  await ctx.close();
}
async function pairEnFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'en');
  const snap = snapper(page, 'live-pair-en');
  const check = (ok, msg) => { if (!ok) errors.push(`[live-pair-en] ${msg}`); };
  const fits = async (step) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `英語の ${step} が横にはみ出す`);
  const rpcAs = rpcAsOn(page);
  const asked = () => page.locator('dialog.ask[open]');
  const askText = async () => (await asked().textContent().catch(() => '')) || '';
  const okAsk = async (wait = 1000) => { await asked().locator('.btn').first().click(); await page.waitForTimeout(wait); };
  const cancelAsk = async () => { await asked().locator('.btn.ghost').click(); await page.waitForTimeout(400); };
  const sheet = () => page.locator('dialog.pair-sheet[open]');
  const settings = async () => { await go(page, '#/more/settings'); await page.waitForTimeout(600); await closeSet(page); };
  await page.goto(BASE); await page.waitForTimeout(600);
  await signIn(page); await page.waitForTimeout(1200);
  await settings(); await snap('settings'); await fits('settings');
  for (const key of ['name', 'quota', 'count', 'tabs', 'theme', 'board', 'lang', 'backup', 'unpair', 'delete']) { await openSet(page, key); await snap(`sheet-${key}`, 50); await fits(`sheet ${key}`); }
  await closeSet(page);
  await page.locator('.pair-date').click(); await page.waitForTimeout(400);
  await sheet().locator('input.month-native').fill('2024-07-01'); await page.waitForTimeout(200);
  await snap('date-sheet', 100); await fits('date sheet');
  await sheet().locator('button[type=submit]').click(); await page.waitForTimeout(400);
  check(/^2024\.06\.28 → 2024\.07\.01\. Your day count on Home goes from \d+ to \d+\. We'll let your partner know\.$/.test(await asked().locator('.ask-text').textContent().catch(() => '')), '英語の「前 → 新しい」の文がちがう');
  await snap('date-ask', 100); await fits('date ask');
  await okAsk(1200);
  await snap('date-changed'); await fits('date changed');
  await rpcAs(U2, 'set_start_date', { new_date: '2024-06-20' }); await page.waitForTimeout(1500);
  check((await askText()).includes('haru changed the day you started dating'), `英語の「相手がなおした」がちがう（${(await askText()).slice(0, 80)}）`);
  await snap('partner-changed', 100); await fits('partner changed');
  await okAsk(300);
  await openSet(page, 'unpair'); await page.locator('.lowsheet .btn.danger').click(); await page.waitForTimeout(300);
  await snap('unpair-ask', 100); await fits('unpair ask');
  await okAsk(1800);
  await snap('welcome-closed'); await fits('welcome closed');
  check(((await page.locator('.welcome-closed').textContent().catch(() => '')) || '').includes('Closed on Nov 28. Until Dec 28'), '英語の解除したふたりの文がちがう');
  await page.locator('.welcome-delete summary').click(); await page.waitForTimeout(200);
  await page.locator('.welcome-delete .btn.danger').click(); await page.waitForTimeout(300);
  await snap('delete-ask', 100); await fits('delete ask');
  await cancelAsk();
  await page.locator('.welcome-choices .btn').first().click(); await page.waitForTimeout(400);
  await page.locator('.welcome input.month-native').fill('2025-01-01'); await page.waitForTimeout(200);
  await page.locator('.welcome-go .btn').click(); await page.waitForTimeout(1200);
  await page.locator('.welcome-go .btn', { hasText: 'START' }).click(); await page.waitForTimeout(1200);
  await settings(); await snap('settings-solo'); await fits('settings solo');
  await ctx.close();
}

// アプリの代役で、最初の画面の SHARE（アプリでは共有シート）。コードの入った文を渡す・やめたときは何も出さない
async function nativeWelcomeFlow(browser) {
  const check = (ok, msg) => { if (!ok) errors.push(`[native-welcome] ${msg}`); };
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  await page.addInitScript(fakeCapacitor);
  await page.goto(BASE); await page.waitForTimeout(900);
  await signIn(page, 'gin'); await page.waitForTimeout(1200);
  await page.locator('.welcome-form input').fill('zqxぎん'); await page.locator('.welcome-form button[type=submit]').click(); await page.waitForTimeout(800);
  await page.locator('.welcome-choices .btn').first().click(); await page.waitForTimeout(400);
  await page.locator('.welcome input.month-native').fill('2024-06-28'); await page.waitForTimeout(200);
  await page.locator('.welcome-go .btn').click(); await page.waitForTimeout(1200);
  const shownCode = await page.locator('.invite-code').textContent().catch(() => '');
  const share = page.locator('.welcome-invite .btn', { hasText: 'SHARE' });
  const said = () => page.locator('.welcome-invite p[role=status]').textContent().catch(() => '');
  await share.click(); await page.waitForTimeout(400);
  const sent = await page.evaluate(() => window.__native.shared.map((o) => o.text || ''));
  check(/^[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(shownCode) && sent.length === 1 && sent[0].includes(shownCode), `アプリの SHARE で、コードの入った文を共有シートに渡していない（${sent.length}）`);
  check(!(await said()), 'アプリの共有シートなのに「コピーしました」と出た');
  await page.evaluate(() => { window.__native.cancelShare = true; });
  await share.click(); await page.waitForTimeout(400);
  check(await page.evaluate(() => window.__native.shared.length) === 2 && !(await page.locator('.welcome > p.err').textContent().catch(() => '')) && !(await said()),
    '共有シートをやめたのに、何か出た');
  await ctx.close();
}

// ふたりが変わったとき（ログインあり・代役の Supabase）：
//  前のふたりで書いて送れていなかった分は、新しいふたりに入れずに知らせる → 新しいふたりの画面になる → チャンネルも入れかわる →
//  バックアップから戻すと、バックアップの中のふたりでなく今のふたりに入る → どのふたりにもいなくなったら最初の画面（名前から）で、書けない
async function coupleFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  const snap = snapper(page, 'live-couple');
  const check = (ok, msg) => { if (!ok) errors.push(`[live-couple] ${msg}`); };
  const fake = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(BASE); await page.waitForTimeout(600);
  await signIn(page); await page.waitForTimeout(1200);
  // 代役が本物の表の欄で止めていること（ない欄・空にできない欄を空で）。これが効いていないと、ほかの確かめが甘くなる
  const strict = await page.evaluate(async (C1) => {
    const { createClient } = await import('/vendor/supabase.js');
    const t = createClient().from('entries');
    const a = await createClient().from('entries').insert({ id: 'x1', couple_id: C1, section: 'like', nope: 1 });
    const b = await t.insert({ id: 'x2', couple_id: C1, section: 'like', title: null });
    return `${a.error?.code}/${b.error?.code}`;
  }, C1);
  check(strict === 'PGRST204/23502', `代役が表の欄を確かめていない（${strict}）`);
  // ひとことも、今のふたりに入る
  await page.evaluate(async () => { const { store } = await import('/js/state.js'); await store.addComment('00000000-0000-4000-8000-000000000001', 'ふたりのひとこと'); });
  check(await fake((C1) => window.__fake.tables.comments.find((c) => c.body === 'ふたりのひとこと')?.couple_id === C1, C1), 'ひとことに今のふたりが付いていない');
  // つながらないときに書く → そのあいだに、別のふたりに移った → つながっても、新しいふたりには入らない
  await fake(() => { window.__fake.offline = true; });
  await go(page, '#/more/dislike'); await page.waitForTimeout(300);
  await page.locator('.head .btn').click(); await fillForm(page, { title: 'まえのふたりで書いた' }); await submit(page); await page.waitForTimeout(600);
  const C2 = await fake((U1) => window.__fake.moveToNewCouple(U1), U1);
  await fake(() => { window.__fake.offline = false; window.dispatchEvent(new Event('online')); }); await page.waitForTimeout(1500);
  check(!(await fake(() => window.__fake.tables.entries.some((e) => e.title === 'まえのふたりで書いた'))), '前のふたりで書いた分が、新しいふたりに入った');
  const told = (await page.locator('dialog.ask[open]').textContent().catch(() => '')) || '';
  check(told.includes('ペアを解除する前に書いて'), `前のふたりで書いた分を送れなかったと知らせていない（${told.slice(0, 80)}）`);
  await snap('dropped', 200);
  await page.locator('dialog.ask[open] .btn').first().click().catch(() => {}); await page.waitForTimeout(400);
  check(await page.evaluate(async () => { const { store } = await import('/js/state.js'); return store.pending(); }) === 0, '送れなかった分が、まだ送る予定に残っている');
  // 新しいふたりの画面（記録は空・付き合った日はまだない）。知らせのチャンネルも新しいふたりへ
  // （お知らせを出しているあいだは描きなおさないので、閉じたあと取りなおす）
  await go(page, '#/'); await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(1200); await snap('new-couple', 300);
  check(!(await page.locator('.big.first').count()), '付き合った日がないのに日数が出ている');
  check(await page.evaluate(() => !document.body.textContent.includes('江ノ島')), '新しいふたりの画面に、前のふたりの記録が出ている');
  const chans = await fake(() => window.__fake.channels.filter((c) => c.joined).map((c) => c.name));
  check(chans.length === 1 && chans[0] === `couple:${C2}`, `知らせのチャンネルが新しいふたりに入れかわっていない（${chans.join(', ')}）`);
  // もう一度：オフラインで書いたあと別のふたりに移り、つながったのは「前に出た」だけ（送りなおさない）→ 新しいふたりで書く。
  // そのとき、いっしょに送ろうとした前のふたりの分も、だまって消さずに知らせる
  await fake(() => { window.__fake.offline = true; });
  await go(page, '#/more/dislike'); await page.waitForTimeout(300);
  await page.locator('.head .btn').click(); await fillForm(page, { title: 'まえのふたりで書いた2' }); await submit(page); await page.waitForTimeout(600);
  const C3 = await fake((U1) => window.__fake.moveToNewCouple(U1, 'c0c0c0c0-0000-4000-8000-0000000000fe'), U1);
  await fake(() => { window.__fake.offline = false; window.dispatchEvent(new Event('focus')); }); await page.waitForTimeout(1200);
  await page.locator('.head .btn').click(); await fillForm(page, { title: 'あたらしいふたりで書いた' }); await submit(page); await page.waitForTimeout(1200);
  const told2 = (await page.locator('dialog.ask[open]').textContent().catch(() => '')) || '';
  check(told2.includes('ペアを解除する前に書いて'), `新しく書いたときに捨てた前のふたりの分を、知らせていない（${told2.slice(0, 80)}）`);
  await page.locator('dialog.ask[open] .btn').first().click().catch(() => {}); await page.waitForTimeout(400);
  const rows2 = await fake(() => window.__fake.tables.entries.filter((e) => e.title.includes('ふたりで書いた')).map((e) => `${e.title}@${e.couple_id}`));
  check(JSON.stringify(rows2) === JSON.stringify([`あたらしいふたりで書いた@${C3}`]), `新しいふたりで書いた分だけが入っていない（${rows2.join(', ')}）`);
  // バックアップから戻す：中のふたり（よそのふたり）でなく、今のふたりに入る
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-couple-'));
  const foreign = 'ffffffff-0000-4000-8000-000000000001', eid = 'eeeeeeee-0000-4000-8000-000000000001';
  const backup = path.join(tmp, 'paratrail.json');
  fs.writeFileSync(backup, JSON.stringify({ exported_at: '2026-11-01T00:00:00.000Z', start_date: '2024-06-28', profiles: [],
    entries: [{ id: eid, couple_id: foreign, section: 'like', category: '食べ物', title: '戻した好き', body: '', date: null, lat: null, lng: null, photo: null, author: U1, created_at: '2026-10-01T00:00:00.000Z' }],
    moods: [{ id: 'eeeeeeee-0000-4000-8000-000000000002', couple_id: foreign, user_id: U1, date: '2026-10-02', level: 3, note: '', shared: true, created_at: '2026-10-02T00:00:00.000Z' }],
    comments: [{ id: 'eeeeeeee-0000-4000-8000-000000000003', couple_id: foreign, entry_id: eid, body: '戻したひとこと', author: U1, created_at: '2026-10-03T00:00:00.000Z' }] }));
  await go(page, '#/more/settings'); await page.waitForTimeout(300); await openSet(page, 'backup');
  const fc = page.waitForEvent('filechooser');
  await page.locator('.lowsheet button', { hasText: 'RESTORE' }).click(); await (await fc).setFiles(backup); await page.waitForTimeout(600);
  await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(1200);
  // よそのふたりの記録なので、ID は作りなおして入る（設定の movedId）。中身で探す
  const back = await fake((U1) => { const t = window.__fake.tables; return {
    e: t.entries.filter((r) => r.title === '戻した好き'), m: t.moods.filter((r) => r.user_id === U1 && r.date === '2026-10-02'), c: t.comments.filter((r) => r.body === '戻したひとこと') }; }, U1);
  const all = [...back.e, ...back.m, ...back.c];
  check(all.length === 3 && all.every((r) => r.couple_id === C3 && !r.id.startsWith('eeeeeeee')) && back.c[0]?.entry_id === back.e[0]?.id,
    `バックアップから戻した分が今のふたりに入っていない・ひとことが戻した記録についていない（${JSON.stringify(all.map((r) => [r.id.slice(0, 8), r.couple_id === C3]))}）`);
  check(back.m[0]?.shared === false, '「共有」の印がついた昔の気分を戻したら、相手に見えるままになった');
  fs.rmSync(tmp, { recursive: true, force: true });
  // どのふたりにもいなくなった → 最初の画面（名前から。今の名前が入っている）。書こうとしても止まる。チャンネルからも出る
  await fake(([U1, C3]) => { const m = window.__fake.tables.couple_members.find((x) => x.user_id === U1 && x.couple_id === C3); m.left_at = new Date().toISOString(); }, [U1, C3]);
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(1200);
  await snap('no-couple', 300);
  check(await page.locator('.welcome-form input').inputValue().catch(() => '') === 'ao', 'どのふたりにもいないのに、最初の画面（今の名前が入った名前の欄）にならない');
  const blocked = await page.evaluate(async () => { const { store } = await import('/js/state.js'); try { await store.saveEntry({ section: 'like', title: 'どこにも書けない' }); return 'saved'; } catch (e) { return e.message; } });
  check(blocked.includes('まだふたりの場所がありません'), `どのふたりにもいないのに書けた（${blocked}）`);
  check(!(await fake(() => window.__fake.channels.length)), 'どのふたりにもいないのに、知らせのチャンネルに残っている');
  await ctx.close();
}

// アプリの代役：window.Capacitor と、画面が使うプラグイン（Preferences・Filesystem・Share・App。Apple でサインインは、先に入れた appleStandIn を引きつぐ）をページの中だけで動かす（ページの中で動く）。
// Preferences と Library と Cache は sessionStorage に置いて、読みこみなおしても残す（iOS の保存場所のかわり）。共有に出したファイル（Cache の share/）は大きいので残さない。
// convertFileSrc は、Cache などのファイルの中身を data: の URL にして返す（アプリでは capacitor://localhost/_capacitor_file_/… の URL）
function fakeCapacitor() {
  const apple = window.Capacitor?.Plugins?.AppleSignIn;
  const load = (k) => JSON.parse(sessionStorage.getItem(k) || '{}');
  const prefs = load('__prefs'), LIBRARY = load('__library'), CACHE = load('__cache');
  const dirs = { LIBRARY, CACHE };
  const keep = () => {
    sessionStorage.setItem('__prefs', JSON.stringify(prefs)); sessionStorage.setItem('__library', JSON.stringify(LIBRARY));
    sessionStorage.setItem('__cache', JSON.stringify(Object.fromEntries(Object.entries(CACHE).filter(([k]) => !k.startsWith('share/')))));
  };
  const N = window.__native = { prefs, dirs, shared: [], listeners: {}, calls: {}, cancelShare: false, iconSets: [], failIcon: false, haptics: [] };
  N.fire = (name) => (N.listeners[name] || []).forEach((f) => f());
  const later = (v) => new Promise((ok) => setTimeout(() => ok(v), 1));
  const fail = (m) => new Promise((_, no) => setTimeout(() => no(new Error(m)), 1));
  // 本物の Filesystem プラグインのエラーは番号（code）つき。0008＝ファイルがない、0013＝読み書きに失敗した
  const failCode = (code, m) => new Promise((_, no) => setTimeout(() => no(Object.assign(new Error(m), { code })), 1));
  const notFound = (method, path) => failCode('OS-PLUG-FILE-0008', `'${method}' failed because file at '${path}' does not exist.`);
  const count = (name, fn) => (...a) => { N.calls[name] = (N.calls[name] || 0) + 1; return fn(...a); };
  const dir = (d) => { if (!dirs[d]) throw new Error(`directory ${d}`); return dirs[d]; };
  const enc = (e) => e || 'base64';
  window.Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'ios',
    isPluginAvailable: (name) => name in (window.Capacitor.Plugins || {}),
    convertFileSrc: count('convertFileSrc', (uri) => {
      if (uri.startsWith('/inbox/')) return uri.includes('broken') ? 'data:' : N.inbox.photo;
      const m = /^file:\/\/\/([A-Z]+)\/(.+)$/.exec(uri), f = m && dirs[m[1]]?.[m[2]];
      return f ? `data:image/png;base64,${f.encoding === 'utf8' ? btoa(f.data) : f.data}` : 'data:,';
    }),
    Plugins: {
      Preferences: {
        get: ({ key }) => later({ value: key in prefs ? prefs[key] : null }),
        set: ({ key, value }) => { prefs[key] = String(value); keep(); return later(); },
        remove: ({ key }) => { delete prefs[key]; keep(); return later(); },
        keys: () => (sessionStorage.getItem('__failKeys') ? fail('keys failed (test)') : later({ keys: Object.keys(prefs) })),
      },
      Filesystem: {
        writeFile: count('writeFile', ({ path, data, directory, encoding }) => { dir(directory)[path] = { data, encoding: enc(encoding) }; keep(); return later({ uri: `file:///${directory}/${path}` }); }),
        appendFile: count('appendFile', ({ path, data, directory, encoding }) => {
          const f = dir(directory)[path];
          if (!f || f.encoding !== enc(encoding)) return fail('append: no such file');
          f.data += data; keep(); return later();
        }),
        readFile: ({ path, directory, encoding }) => {
          if (N.failRead?.(path)) return failCode('OS-PLUG-FILE-0013', `'readFile' failed with: The file couldn't be opened. (test)`);   // テストで読めなくする
          const f = dir(directory)[path]; return f && f.encoding === enc(encoding) ? later({ data: f.data }) : notFound('readFile', path);
        },
        stat: count('stat', ({ path, directory }) => {
          const f = dir(directory)[path];
          return f ? later({ type: 'file', size: f.encoding === 'utf8' ? f.data.length : atob(f.data).length, uri: `file:///${directory}/${path}`, ctime: 0, mtime: 0 }) : notFound('stat', path);
        }),
        deleteFile: ({ path, directory }) => { const d = dir(directory); if (!(path in d)) return notFound('deleteFile', path); delete d[path]; keep(); return later(); },
        rmdir: ({ path, directory }) => {
          const d = dir(directory), ks = Object.keys(d).filter((k) => k.startsWith(`${path}/`));
          if (!ks.length) return fail('Folder does not exist');
          ks.forEach((k) => delete d[k]); keep(); return later();
        },
      },
      Share: { share: (o) => { N.shared.push(o); return N.cancelShare ? fail('Share canceled') : later({ activityType: 'fake' }); } },
      App: {
        addListener: (name, cb) => { (N.listeners[name] ||= []).push(cb); return later({ remove() {} }); },
        getInfo: () => later({ name: 'Paratrail', id: 'app.paratrail.test', version: '0.0.1', build: '7' }),
      },
      // ホーム画面のアイコン（AppIconPlugin.swift）。今のアイコンは sessionStorage に置いて、読みこみなおしても残す（iOS が覚えているかわり）
      AppIcon: {
        get: () => later({ name: sessionStorage.getItem('__icon') || null, supported: true }),
        set: ({ name }) => {
          N.iconSets.push(name ?? null);
          if (N.failIcon) return fail('icon failed (test)');
          if (name) sessionStorage.setItem('__icon', name); else sessionStorage.removeItem('__icon');
          return later({ name: name ?? null });
        },
      },
      // 振動（@capacitor/haptics）。呼ばれた順に「impact:MEDIUM」「notification:SUCCESS」「selectionChanged」などを覚える
      Haptics: {
        impact: ({ style } = {}) => { N.haptics.push(`impact:${style}`); return later(); },
        notification: ({ type } = {}) => { N.haptics.push(`notification:${type}`); return later(); },
        selectionStart: () => { N.haptics.push('selectionStart'); return later(); },
        selectionChanged: () => { N.haptics.push('selectionChanged'); return later(); },
        selectionEnd: () => { N.haptics.push('selectionEnd'); return later(); },
        vibrate: () => { N.haptics.push('vibrate'); return later(); },
      },
      // 通知（@capacitor/push-notifications）。window.__native.push の perm（今の許可）・answer（窓で押す答え）・fail（宛先をもらえない）で変える
      PushNotifications: (() => {
        const X = N.push = { perm: sessionStorage.getItem('__perm') || 'prompt', answer: 'granted', fail: false, token: 'ab'.repeat(32), calls: [], listeners: {} };
        const tell = (name, v) => setTimeout(() => (X.listeners[name] || []).forEach((f) => f(v)), 1);
        return {
          addListener: (name, cb) => { (X.listeners[name] ||= []).push(cb); return later({ remove() {} }); },
          checkPermissions: () => later({ receive: X.perm }),
          requestPermissions: () => { X.calls.push('ask'); if (X.perm === 'prompt') { X.perm = X.answer; sessionStorage.setItem('__perm', X.perm); } return later({ receive: X.perm }); },
          register: () => { X.calls.push('register'); if (X.fail) tell('registrationError', { error: 'zqx' }); else tell('registration', { value: X.token }); return later(); },
          unregister: () => { X.calls.push('unregister'); return later(); },
        };
      })(),
      // アプリ内課金（StorePlugin.swift。設計書 D1）。window.__native.store の mode（ok・cancel・pending・fail）と restoreMode（ok・cancel）で答えを変える。
      // 取引は、Apple の署名のかわりに「zqxapple」を付けた JWS の形（代役の Supabase の verify-purchase が読む）。
      // owned：この Apple ID の購入（復元・entitlements で返す。読みこみなおしても残す）。approve()：保護者が承認した（アプリの外で決まった取引が届く）
      Store: (() => {
        const S = N.store = { mode: 'ok', restoreMode: 'ok', owned: JSON.parse(sessionStorage.getItem('__owned') || '[]'), finished: [], calls: [], listeners: [] };
        const keepOwned = () => sessionStorage.setItem('__owned', JSON.stringify(S.owned));
        const b64u = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
        const tx = (o = {}) => {
          const n = S.owned.length + 1;
          const t = { transactionId: `${7000 + n}`, originalTransactionId: `${9000 + n}`, bundleId: 'com.waku68.paratrail', productId: 'com.waku68.paratrail.photos',
            purchaseDate: Date.now(), signedDate: Date.now(), inAppOwnershipType: 'PURCHASED', environment: 'Sandbox', appAccountToken: o.token };
          const out = { jws: `${b64u({ alg: 'ES256' })}.${b64u(t)}.zqxapple`, transactionId: t.transactionId, productId: t.productId, revoked: false };
          S.owned.push(out); keepOwned();
          return out;
        };
        S.approve = () => { const t = tx(); S.listeners.forEach((f) => f(t)); return t; };
        return {
          products: ({ ids }) => later({ products: ids.filter((id) => id === 'com.waku68.paratrail.photos').map((id) => ({ id, displayPrice: '¥1,000', displayName: 'Photos' })) }),
          purchase: ({ id, appAccountToken }) => {
            S.calls.push({ id, appAccountToken });
            if (S.mode === 'cancel') return later({ status: 'cancelled' });
            if (S.mode === 'pending') return later({ status: 'pending' });
            if (S.mode === 'fail') return fail('purchase failed (test)');
            return later({ status: 'purchased', ...tx({ token: appAccountToken }) });
          },
          entitlements: () => later({ transactions: S.owned.filter((t) => !t.revoked) }),
          restore: () => (S.restoreMode === 'cancel' ? failCode('CANCELED', 'canceled (test)') : later({ transactions: S.owned.filter((t) => !t.revoked) })),
          finish: ({ transactionId }) => { S.finished.push(transactionId); return later(); },
          addListener: (name, cb) => { if (name === 'transaction') S.listeners.push(cb); return later({ remove() {} }); },
        };
      })(),
      // 曲（MusicPlugin.swift）。window.__native.music の status・after（connect のあとの status）・fail（play のエラーの code）で答えを変える。
      // state(…)：進みぐあいの知らせを届ける
      Music: (() => {
        const M = N.music = { status: { auth: 'notDetermined', full: false, region: 'jp' }, after: null, fail: null, calls: [], listeners: [] };
        M.state = (s) => M.listeners.forEach((f) => f({ playing: true, ended: false, time: 0, duration: 0, ...s }));
        const call = (name) => () => { M.calls.push(name); return later(); };
        return {
          status: () => later({ ...M.status }),
          connect: () => { M.calls.push('connect'); if (M.after) M.status = M.after; return later({ ...M.status }); },
          play: ({ id, preview }) => {
            M.calls.push(`play:${id}:${preview ? 'url' : '-'}`);
            if (M.fail) return failCode(M.fail, 'music failed (test)');
            return M.status.full ? later({ mode: 'full' }) : preview ? later({ mode: 'preview' }) : failCode('NO_PREVIEW', 'no preview (test)');
          },
          pause: call('pause'), resume: call('resume'), stop: call('stop'),
          addListener: (name, cb) => { if (name === 'state') M.listeners.push(cb); return later({ remove() {} }); },
        };
      })(),
      // 受け取り箱（InboxPlugin.swift）。window.__native.inbox の items（item.json の形。新しい順。読みこみなおしても残す）・fail（消せない）
      Inbox: (() => {
        const I = N.inbox = { items: JSON.parse(sessionStorage.getItem('__inbox') || '[]'), fail: false, removed: [], photo: '' };
        const c = document.createElement('canvas'); c.width = 60; c.height = 40; c.getContext('2d').fillRect(0, 0, 60, 40); I.photo = c.toDataURL('image/jpeg');
        const save = () => sessionStorage.setItem('__inbox', JSON.stringify(I.items));
        I.put = (o) => { I.items.unshift({ id: `ZQX-${I.items.length + I.removed.length + 1}`, createdAt: '2026-11-28T01:00:00Z', urls: [], texts: [], types: [], places: [], images: [], ...o }); save(); };
        return {
          list: () => later({ items: JSON.parse(JSON.stringify(I.items)), appGroup: true, trace: '' }),
          remove: ({ id }) => { if (I.fail) return fail('remove failed (test)'); I.removed.push(id); I.items = I.items.filter((x) => x.id !== id); save(); return later(); },
        };
      })(),
      // ウィジェットの置き場（WidgetsPlugin.swift）。window.__native.widgets の files（名前 → base64）・summary（さいごのまとめ）・saves・turns（ランダムの写真を次の組にした回数）・clears・fail（写真を置けない）
      Widgets: (() => {
        const W = N.widgets = { files: {}, summary: null, saves: 0, turns: 0, clears: 0, fail: false };
        return {
          files: () => later({ files: Object.keys(W.files) }),
          put: ({ file, data }) => { if (W.fail) return fail('put failed (test)'); if (!/^[a-z0-9-]+\.jpg$/.test(file) || !data) return fail('bad photo'); W.files[file] = data; return later(); },
          save: ({ summary, keep }) => { W.summary = JSON.parse(summary); W.saves++; for (const k of Object.keys(W.files)) if (!keep.includes(k)) delete W.files[k]; return later(); },
          turn: () => { W.turns++; return later(); },
          clear: () => { W.files = {}; W.summary = null; W.clears++; return later(); },
        };
      })(),
      ...(apple && { AppleSignIn: apple }),
    },
  };
}
// 受け取ったもの（共有シート。設計書 §7）：タブの上の帯 → 一覧 → 入れる場所をえらぶ → わかっているものが入ったフォーム → 保存したら箱から消える
async function inboxFlow(browser) {
  const check = (ok, msg) => { if (!ok) errors.push(`[inbox] ${msg}`); };
  {   // ブラウザ（共有シートがない）：帯は出ない。貼るところだけ使える。英語
    const { ctx, page } = await newPage(browser, 'demo', 'en');
    await page.goto(BASE); await page.waitForTimeout(900);
    check(!(await page.locator('.inbox-bar').count()), 'ブラウザで帯が出た');
    await go(page, '#/more/inbox'); await page.waitForTimeout(400);
    await page.locator('.inbox-paste input').fill('https://example.com/zqx'); await page.locator('.inbox-paste .btn').click(); await page.waitForTimeout(300);
    check(await page.locator('.inbox-item').count() === 1 && await page.locator('.inbox-to .btn-sub').count() === 0, '英語だけの画面で貼れない・ボタンに小さな字が付いた');
    await snapper(page, 'inbox-en')('pasted', 200);
    await ctx.close();
  }
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  await page.addInitScript(fakeCapacitor);
  await page.addInitScript(() => { window.__places = [{ id: 'IZQX', name: 'zqx水族館', sub: '', lat: 35.3, lng: 139.4 }]; });
  page.setDefaultTimeout(5000);
  const snap = snapper(page, 'inbox');
  const put = (o) => page.evaluate((x) => window.__native.inbox.put(x), o);
  const front = async () => { await page.evaluate(() => window.__native.fire('resume')); await page.waitForTimeout(500); };
  const bar = page.locator('.inbox-bar'), items = page.locator('.inbox-item'), form = page.locator('dialog.modal[open]');
  const item = (kind) => page.locator(`.inbox-item[data-kind=${kind}]`);
  const val = (what) => form.locator(what === 'memo' ? 'textarea' : '.mbody input[type=text]').first().inputValue();
  const mine = () => page.evaluate(() => window.__fake.tables.entries.filter((e) => (e.title || '').startsWith('zqx')).map((e) => ({ ...e })));
  const save = async () => { await form.locator('button[type=submit]').click(); await page.waitForTimeout(900); };
  const row = async (title) => (await mine()).find((e) => e.title === title);
  await page.goto(BASE); await page.waitForTimeout(900); await signIn(page); await page.waitForTimeout(1200);
  check(!(await bar.count()), '何も届いていないのに帯が出た');
  // 表に戻ったら、帯が出る
  await put({ places: [{ name: 'zqx水族館', placeId: 'IZQX' }] });
  await put({ urls: ['https://tabelog.com/tokyo/A1/1/'], title: 'zqx食堂 （ぜっと） - 銀座/食堂 | 食べログ' });
  await put({ images: [{ file: 'photo-1.jpg', path: '/inbox/a/photo-1.jpg', width: 60, height: 40, takenAt: '2026:05:03 10:00:00', latitude: 35.1, longitude: 139.2 },
    { file: 'photo-2.jpg', path: '/inbox/a/photo-2.jpg', width: 60, height: 40 }] });
  await front();
  check((await bar.textContent().catch(() => '')).includes('3 件'), `帯の数がちがう（${await bar.textContent().catch(() => 'なし')}）`);
  await snap('bar', 200);
  await bar.click(); await page.waitForTimeout(500);
  check(await items.count() === 3 && !(await bar.count()), '一覧に3つ出ない・一覧の画面にも帯が出た');
  await snap('list', 300);
  // ページ → 行きたいところ：題名が名前、リンクがメモ。書かずに閉じたら（何も聞かれず）残っている
  await item('page').locator('[data-to=wish]').click(); await page.waitForTimeout(500);
  check(await val('name') === 'zqx食堂' && await val('memo') === 'https://tabelog.com/tokyo/A1/1/', `ページの名前・メモがちがう（${await val('name')}）`);
  await snap('form-page', 200);
  await form.locator('.x').click(); await page.waitForTimeout(400);
  check(!(await page.locator('dialog[open]').count()) && await items.count() === 3, '書かずに閉じたら、聞かれた・消えた');
  await item('page').locator('[data-to=wish]').click(); await page.waitForTimeout(500); await save();
  let r = await row('zqx食堂');
  check(r?.section === 'wish' && r.body === 'https://tabelog.com/tokyo/A1/1/' && await items.count() === 2, `保存がちがう・箱から消えない（${r?.section}・${await items.count()}）`);
  check((await page.locator('.inbox-saved').textContent()).includes('WISHES'), '入れた場所が出ない');
  // Apple マップの場所：Place ID だけを保存する（座標は入れない）
  await item('place').locator('[data-to=wish]').click(); await page.waitForTimeout(600);
  check((await form.textContent()).includes('場所を設定しました') || await form.locator('.field [role=status]', { hasText: /./ }).count() > 0, '地図の場所が入っていない');
  await save(); r = await row('zqx水族館');
  check(r?.place_id === 'IZQX' && r.lat == null && r.lng == null, `Place ID だけの保存でない（${r?.place_id}・${r?.lat}）`);
  // 写真 → 過ごした場所：表紙＋ほかの写真・いちばん早い日・写真の位置
  await item('photos').locator('[data-to=place]').click(); await page.waitForTimeout(900);
  check(await form.locator('.drop-img:not([hidden])').count() === 1 && await form.locator('.mph').count() === 1, '写真が表紙とほかの写真に入っていない');
  await snap('form-photos', 200);
  await form.locator('input[type=text]').first().fill('zqx海辺'); await save(); r = await row('zqx海辺');
  check(r?.section === 'place' && r.date === '2026-05-03' && r.lat === 35.1 && r.lng === 139.2 && !!r.photo && r.more_photos?.length === 1, `写真の保存がちがう（${JSON.stringify([r?.section, r?.date, r?.lat, r?.lng, !!r?.photo, r?.more_photos?.length])}）`);
  check(!(await items.count()) && (await page.evaluate(() => window.__native.inbox.items.length)) === 0, '保存したのに、箱に残った');
  // メモの中のリンクは押せる
  await page.evaluate(async (id) => { (await import('/js/entries.js')).openDetail(id); }, (await row('zqx食堂')).id); await page.waitForTimeout(400);
  check(await page.locator('.dbody a').getAttribute('href') === 'https://tabelog.com/tokyo/A1/1/', 'メモのリンクが押せない');
  await page.locator('dialog.detail .x').click(); await page.waitForTimeout(300);
  // 曲：Likes の「曲」に、曲をえらんだ形で入る。引けない曲は、リンクをメモに入れて知らせる
  await page.evaluate(() => { window.__songs = [{ id: '1440857786', name: 'zqx曲', artist: 'zqxの人', url: 'https://music.apple.com/jp/song/1440857786', preview: null, art: null }]; });
  await put({ urls: ['https://music.apple.com/jp/album/x/1?i=999'] }); await put({ urls: ['https://music.apple.com/jp/album/x/1?i=1440857786'] }); await front();
  await items.first().locator('[data-to=like]').click(); await page.waitForTimeout(700);
  check((await form.locator('.song-chosen').textContent()).includes('zqx曲'), '曲がえらばれていない');
  await save(); r = await row('zqx曲');
  check(r?.section === 'like' && r.category === '曲' && r.song?.id === '1440857786' && !r.body, `曲の保存がちがう（${JSON.stringify([r?.category, r?.song?.id, r?.body])}）`);
  await items.first().locator('[data-to=like]').click(); await page.waitForTimeout(700);
  check((await page.locator('dialog.ask[open]').textContent().catch(() => '')).includes('曲を読めなかった'), '引けない曲を知らせない');
  await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(500);
  check(await val('memo') === 'https://music.apple.com/jp/album/x/1?i=999', '引けない曲のリンクがメモに入らない');
  await form.locator('.x').click(); await page.waitForTimeout(400);
  // 捨てる：聞いてから。消せなかったら残して知らせる
  await items.first().locator('.link').click(); await page.waitForTimeout(300);
  await page.locator('dialog.ask[open] .btn').last().click(); await page.waitForTimeout(400);
  check(await items.count() === 1, 'やめたのに捨てた');
  await page.evaluate(() => { window.__native.inbox.fail = true; });
  await items.first().locator('.link').click(); await page.waitForTimeout(300);
  await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(500);
  check((await page.locator('dialog.ask[open]').textContent().catch(() => '')).includes('捨てられません') && await items.count() === 1, '捨てられなかったのに、知らせない・一覧から消えた');
  await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(300);
  await page.evaluate(() => { window.__native.inbox.fail = false; });
  await items.first().locator('.link').click(); await page.waitForTimeout(300);
  await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(500);
  check(!(await items.count()), '捨てられない');
  // 読めない写真は知らせて、箱に残す
  await put({ images: [{ file: 'photo-1.jpg', path: '/inbox/broken/photo-1.jpg', width: 60, height: 40 }] }); await front();
  await items.first().locator('[data-to=place]').click(); await page.waitForTimeout(600);
  check((await page.locator('dialog.ask[open]').textContent().catch(() => '')).includes('写真を読めません') && await items.count() === 1, '読めない写真を知らせない・箱から消えた');
  await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(300);
  // 貼る：文の中のリンクも読む。貼ったものは聞かずに捨てられる
  await page.locator('.inbox-paste input').fill('zqxカフェ https://maps.app.goo.gl/AbC'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  check(await item('gmaps').locator('h2').textContent() === 'zqxカフェ', '貼ったリンクの名前が読めない');
  await snap('pasted', 200);
  await item('gmaps').locator('.link').click(); await page.waitForTimeout(400);
  check(!(await item('gmaps').count()), '貼ったものを捨てられない');
  // MORE の行に印。中身はログに出ない
  await go(page, '#/more'); await page.waitForTimeout(500);
  check((await page.locator('a.acc-head[href="#/more/inbox"]').textContent()).includes('NEW') && await bar.count() === 1, 'MORE の行に印がない・帯がない');
  await snap('more', 300);
  const log = await page.evaluate(async () => (await import('/js/log.js')).logText());
  check(/inbox: 3 \(photos, page, place\)/.test(log) && !/zqx|tabelog|goo\.gl/i.test(log.split('\n').filter((l) => l.includes('inbox')).join()), '受け取ったものがログに出た・数が出ない');
  await ctx.close();
}

// アプリの代役で、アプリの中でしか通らない道を流す（native.js）：消えない保存場所・共有・前に出た／裏に回った
async function nativeFlow(browser) {
  const check = (ok, msg) => { if (!ok) errors.push(`[native] ${msg}`); };
  const shared = (page) => page.evaluate(() => ({ list: window.__native.shared.map((o) => o.files?.[0] || ''),
    cache: Object.fromEntries(Object.entries(window.__native.dirs.CACHE).map(([k, v]) => [k, v.data.slice(0, 12)])) }));
  {   // お試しモード
    const { ctx, page } = await newPage(browser, 'demo', 'ja');
    await page.addInitScript(fakeCapacitor);
    let downloads = 0; page.on('download', () => { downloads++; });
    const snap = snapper(page, 'native-demo');
    await page.goto(BASE); await snap('start', 900);
    // 言語と色のテーマは Preferences にも書く
    await go(page, '#/more/settings'); await page.waitForTimeout(300); await openSet(page, 'lang');
    await page.locator('.chip', { hasText: 'ALL ENGLISH' }).click(); await page.waitForTimeout(200);
    await openSet(page, 'theme'); await page.locator('.theme-picks [data-pick=mint]').click(); await page.waitForTimeout(200);
    const p1 = await page.evaluate(() => ({ ...window.__native.prefs }));
    check(p1['paratrail-lang'] === 'en', `言語が Preferences に入らない（${p1['paratrail-lang']}）`);
    check(JSON.parse(p1['paratrail-theme'] || '{}').hue === 150 && /--pink:/.test(p1['paratrail-theme-css'] || ''), '色のテーマが Preferences に入らない');
    // iOS が WebView の保存場所を消した → 開きなおすと Preferences から戻る
    const pink = await page.evaluate(() => document.documentElement.style.getPropertyValue('--pink'));
    await page.evaluate(() => { for (const k of ['paratrail-lang', 'paratrail-theme', 'paratrail-theme-css']) localStorage.removeItem(k); });
    await page.reload(); await snap('restored', 900);
    check(await page.evaluate(() => document.documentElement.lang) === 'en', '言語が Preferences から戻らない');
    check(await page.evaluate(() => document.documentElement.style.getPropertyValue('--pink')) === pink, '色のテーマが Preferences から戻らない');
    check(await page.evaluate(() => localStorage.getItem('paratrail-lang')) === 'en', '戻した言語が localStorage に入らない');
    // ホーム画面のアイコン（設定の APP ICON）：テーマを変えただけでは変えない → タップでプラグインに名前を渡す →
    // 開きなおしても iOS に聞いた今のアイコンがえらばれている → ORIGINAL で null（いつものアイコン）→ 失敗したらお知らせで、えらんだことにしない
    await go(page, '#/more/settings'); await page.waitForTimeout(400); await openSet(page, 'icon');
    const iconChip = (name) => page.locator(`.icon-picks .pick[aria-label=${name}]`);
    const pressedIcon = () => page.locator('.icon-picks .pick[aria-pressed=true]').getAttribute('aria-label', { timeout: 3000 }).catch(() => '');
    const iconSets = () => page.evaluate(() => window.__native.iconSets);
    check(await page.locator('.icon-picks .pick').count() === 6, `アプリのアイコンの選択肢が6つでない（${await page.locator('.icon-picks .pick').count()}）`);
    check(!(await iconSets()).length && (await pressedIcon()).includes('ORIGINAL'), `テーマを変えただけでアイコンが変わった・いつものアイコンがえらばれていない（${await pressedIcon()}）`);
    await iconChip('LAVENDER').click(); await page.waitForTimeout(300);
    check(JSON.stringify(await iconSets()) === '["AppIcon-Lavender"]' && (await pressedIcon()).includes('LAVENDER'), `アイコンの切りかえで名前を渡していない（${JSON.stringify(await iconSets())}）`);
    await openSet(page, 'icon'); await snap('app-icon', 200);
    await page.reload(); await page.waitForTimeout(900); await go(page, '#/more/settings'); await page.waitForTimeout(400); await openSet(page, 'icon');
    check((await pressedIcon()).includes('LAVENDER'), `開きなおすと、今のアイコンがえらばれていない（${await pressedIcon()}）`);
    await iconChip('ORIGINAL').click(); await page.waitForTimeout(300);
    check(JSON.stringify(await iconSets()) === '[null]', `ORIGINAL で、いつものアイコン（null）に戻していない（${JSON.stringify(await iconSets())}）`);
    await page.evaluate(() => { window.__native.failIcon = true; });
    await iconChip('MINT').click(); await page.waitForTimeout(400);
    const iconErr = (await page.locator('dialog.ask[open]').textContent().catch(() => '')) || '';
    check(iconErr.includes("Couldn't change the app icon"), `アイコンを変えられなかったときに知らせていない（${iconErr.slice(0, 60)}）`);
    await page.locator('dialog.ask[open] .btn').first().click().catch(() => {}); await page.waitForTimeout(300);
    check((await pressedIcon()).includes('ORIGINAL'), `アイコンを変えられなかったのに、えらんだことになった（${await pressedIcon()}）`);
    await page.evaluate(() => { window.__native.failIcon = false; });
    // 日数の画像：Cache に書いて共有シート
    await go(page, '#/'); await page.waitForTimeout(400); await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('.save-days').click();
    await page.locator('dialog.keep .keep-box:not(.busy)').waitFor({ timeout: 10000 });
    await page.locator('dialog.keep button', { hasText: 'SAVE' }).click(); await page.waitForTimeout(500);
    let sh = await shared(page);
    const png = sh.list[0] || '';
    check(/^file:\/\/\/CACHE\/share\/paratrail-\d+days\.png$/.test(png), `日数の画像の共有がちがう（${JSON.stringify(sh.list)}）`);
    check(sh.cache[png.replace('file:///CACHE/', '')]?.startsWith('iVBORw0KGgo'), '共有した日数の画像が PNG でない');
    check(!(await page.locator('dialog.keep .err').textContent()), `日数の画像の共有でエラー（${await page.locator('dialog.keep .err').textContent()}）`);
    // 共有シートを閉じた（やめた）だけなら、エラーを出さない
    await page.evaluate(() => { window.__native.cancelShare = true; });
    await page.locator('dialog.keep button', { hasText: 'SAVE' }).click(); await page.waitForTimeout(500);
    check((await shared(page)).list.length === 2, '2回目の SAVE で共有シートを出していない');
    check(!(await page.locator('dialog.keep .err').textContent()), '共有をやめただけなのにエラーが出る');
    await page.evaluate(() => { window.__native.cancelShare = false; });
    await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
    // バックアップ：zip を Cache に書いて共有シート。前に出した画像は消えている
    await go(page, '#/more/settings'); await page.waitForTimeout(300); await openSet(page, 'backup');
    await page.locator('.lowsheet button', { hasText: 'SAVE BACKUP' }).click(); await page.waitForTimeout(1500);
    sh = await shared(page);
    check(sh.list[2] === 'file:///CACHE/share/paratrail-2026-11-28.zip', `バックアップの共有がちがう（${sh.list[2]}）`);
    check(JSON.stringify(Object.keys(sh.cache)) === '["share/paratrail-2026-11-28.zip"]' && sh.cache['share/paratrail-2026-11-28.zip'].startsWith('UEsDB'),
      `Cache の中がちがう（前の画像が残っている・zip でない）：${JSON.stringify(sh.cache)}`);
    check(!(await page.locator('dialog.ask[open]').count()), 'バックアップのあとにお知らせが出た');
    await snap('backup', 300);
    // 中のファイルは paratrail.json。前の Our Odyssey のバックアップ（中が our-odyssey.json）も戻せる
    const JSZip = require('jszip');
    const z = await JSZip.loadAsync(Buffer.from(await page.evaluate(() => window.__native.dirs.CACHE['share/paratrail-2026-11-28.zip'].data), 'base64'));
    check(!!z.file('paratrail.json') && !z.file('our-odyssey.json'), `バックアップの中のファイルの名前がちがう（${Object.keys(z.files).filter((n) => n.endsWith('.json'))}）`);
    z.file('our-odyssey.json', await z.file('paratrail.json').async('string')); z.remove('paratrail.json');
    const oldZip = path.join(out, 'native-demo-old-backup.zip');
    fs.writeFileSync(oldZip, await z.generateAsync({ type: 'nodebuffer' }));
    const demoDb = () => page.evaluate(() => JSON.parse(localStorage.getItem('paratrail-demo')));
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('paratrail-demo')); d.entries = d.entries.filter((e) => e.title !== '満員電車'); localStorage.setItem('paratrail-demo', JSON.stringify(d)); });
    await page.reload(); await page.waitForTimeout(900); await openSet(page, 'backup');
    const fc = page.waitForEvent('filechooser');
    await page.locator('.lowsheet button', { hasText: 'RESTORE' }).click(); await (await fc).setFiles(oldZip); await page.waitForTimeout(600);
    await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(900);
    check((await demoDb()).entries.some((e) => e.title === '満員電車'), '前の Our Odyssey のバックアップ（our-odyssey.json）から戻せない');
    // 大きなファイルは 3 MB ずつに分けて書く。つなげたものが元と同じか
    const big = await page.evaluate(async () => {
      const { shareFile } = await import('/js/native.js');
      const n = 7 * 1024 * 1024 + 5, bytes = new Uint8Array(n);
      for (let i = 0; i < n; i++) bytes[i] = (i * 31 + 7) & 255;
      const before = window.__native.calls.appendFile || 0;
      await shareFile(new Blob([bytes]), 'big.bin');
      const bin = atob(window.__native.dirs.CACHE['share/big.bin'].data);
      let same = bin.length === n;
      for (let i = 0; same && i < n; i += 4093) same = bin.charCodeAt(i) === bytes[i];
      return { same: same && bin.charCodeAt(n - 1) === bytes[n - 1], appends: window.__native.calls.appendFile - before };
    });
    check(big.same && big.appends === 2, `分けて書いたファイルが元とちがう（${JSON.stringify(big)}）`);
    // LOG：開いたとき（ほかのモジュールが動く前）に出たものも残る。版を出す。SHARE は Cache に書いて共有シート
    await page.evaluate(() => sessionStorage.setItem('__failKeys', '1'));
    await page.reload(); await page.waitForTimeout(900);
    await page.evaluate(() => sessionStorage.removeItem('__failKeys'));
    await go(page, '#/more/settings/log'); await page.waitForTimeout(400);
    check(/ WARN restore prefs: keys failed \(test\)|WARN keys failed \(test\)/.test(await page.locator('.logview').textContent()), `開いたときに出たものがログにない（${(await page.locator('.logbox').textContent()).slice(-120)}）`);
    check(await page.locator('.log-ver').textContent() === 'Paratrail 0.0.1 (7)', `アプリの版が出ない（${await page.locator('.log-ver').textContent()}）`);
    await page.locator('button', { hasText: 'SHARE' }).click(); await page.waitForTimeout(500);
    sh = await shared(page);
    const logFile = 'file:///CACHE/share/paratrail-log-2026-11-28.txt';
    const logTxt = Buffer.from(await page.evaluate(() => window.__native.dirs.CACHE['share/paratrail-log-2026-11-28.txt']?.data || ''), 'base64').toString('utf8');
    check(sh.list.at(-1) === logFile && /^Paratrail 0\.0\.1 \(7\) · .+ · en · /.test(logTxt) && logTxt.includes('keys failed (test)'), `ログの共有がちがう（${sh.list.at(-1)} ${logTxt.slice(0, 60)}）`);
    await page.locator('.row .link', { hasText: 'CLEAR' }).click(); await page.waitForTimeout(300);
    await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(300);
    await snap('log', 200);
    // 開くときにこわれて真っ白になっても、エラーは残っていて check.html で見られる（log.js をいちばん初めに読みこんでいるので）
    const before = errors.length;
    await page.route('**/js/dom.js', async (route) => {
      const r = await route.fetch();
      await route.fulfill({ response: r, body: `${await r.text()}\nthrow new Error('boot test');` });
    });
    await page.reload(); await page.waitForTimeout(900);
    await page.unroute('**/js/dom.js');
    errors.splice(before, errors.length - before, ...errors.slice(before).filter((e) => !e.includes('boot test')));   // わざと出したエラー
    await page.goto(`${BASE}check.html`); await page.waitForTimeout(800);
    check((await page.locator('.log-view').textContent()).includes('boot test'), '開くときのエラーが check.html のログにない');
    // 読みこめなかったとき（設定の LOG に行けない）は、その画面から check.html へ行ける。エラーはログに残っている
    await page.goto(BASE); await page.waitForTimeout(600);
    await page.evaluate(() => localStorage.setItem('paratrail-demo', '{"entries":5}'));
    await page.reload(); await page.waitForTimeout(900);
    const failLink = page.locator('#app a.link[href="check.html"]');
    check(await failLink.count() === 1, '読みこめなかった画面に check.html へのリンクがない');
    if (await failLink.count()) {
      await failLink.click(); await page.waitForTimeout(800);
      check(/ WARN start: /.test(await page.locator('.log-view').textContent()), '読みこめなかったエラーが check.html のログにない');
    }
    check(downloads === 0, `アプリなのにダウンロードした（${downloads}）`);
    await ctx.close();
  }
  {   // ログインあり（代役の Supabase）
    const { ctx, page } = await newPage(browser, 'live', 'ja');
    await page.addInitScript(fakeCapacitor);
    const snap = snapper(page, 'native-live');
    const login = async () => { await signIn(page); await page.waitForTimeout(1200); };
    const lib = () => page.evaluate(() => Object.fromEntries(Object.entries(window.__native.dirs.LIBRARY)
      .map(([k, v]) => [k, v.encoding === 'utf8' ? JSON.parse(v.data) : v.data.length])));
    await page.goto(BASE); await page.waitForTimeout(900); await login(); await snap('home', 300);
    // ログインの状態は Preferences に置く（supabase-js の auth.storage）
    const auth = await page.evaluate(async () => {
      const s = window.__fake.opts?.auth?.storage;
      if (!s) return 'none';
      await s.setItem('sb-test-auth-token', 'v1');
      const a = window.__native.prefs['sb-test-auth-token'], b = await s.getItem('sb-test-auth-token');
      await s.removeItem('sb-test-auth-token');
      return `${a}/${b}/${'sb-test-auth-token' in window.__native.prefs}`;
    });
    check(auth === 'v1/v1/false', `ログインの状態の置き場がちがう（${auth}）`);
    let L = await lib();
    check(L['paratrail-cache.json']?.entries?.length > 0, '最後に取れた内容が Library に書かれない');
    // つながらないときに書く → まだ送っていない書きこみと写真が Library にも入る
    await page.evaluate(() => { window.__fake.offline = true; });
    await go(page, '#/more/dislike'); await page.waitForTimeout(300);
    await page.locator('.head .btn').click(); await fillForm(page, { title: 'アプリでオフライン' }); await submit(page); await page.waitForTimeout(600);
    const photo = await page.evaluate(async () => {
      const { store } = await import('/js/state.js');
      const bytes = new Uint8Array(3000).map((_, i) => i & 255);
      const path = await store.uploadPhoto(new Blob([bytes], { type: 'image/jpeg' }));
      const back = new Uint8Array(await (await fetch(await store.photoUrl(path))).arrayBuffer());
      return { path, same: back.length === 3000 && back.every((v, i) => v === (i & 255)) };
    });
    check(photo.same, 'まだ送っていない写真を Library から読みもどせない');
    await page.waitForTimeout(300);
    L = await lib();
    const ob = L['paratrail-outbox.json'] || [];
    check(ob.some((o) => o.kind === 'insert' && o.row?.title === 'アプリでオフライン') && ob.some((o) => o.kind === 'upload' && o.path === photo.path),
      `まだ送っていない分が Library にない（${JSON.stringify(ob.map((o) => o.kind))}）`);
    check(L[`paratrail/${photo.path}`] > 0, 'まだ送っていない写真が Library にない');
    await snap('offline', 300);
    // iOS が WebView の保存場所を消した → 開きなおすと Library から戻し、ログインしたら送る
    await page.evaluate(() => { localStorage.removeItem('paratrail-outbox'); });
    await page.reload(); await page.waitForTimeout(900); await login(); await page.waitForTimeout(800);
    const sent = await page.evaluate((p) => ({ entry: window.__fake.tables.entries.some((e) => e.title === 'アプリでオフライン'), photo: window.__fake.uploads.includes(p) }), photo.path);
    L = await lib();
    check(sent.entry && sent.photo, `Library から戻した分が送られない（${JSON.stringify(sent)}）`);
    check((L['paratrail-outbox.json'] || ['?']).length === 0 && !(`paratrail/${photo.path}` in L), `送ったあとも Library に残っている（${JSON.stringify(Object.keys(L))}）`);
    // 送った写真は、そのまま見た写真の控え（Cache の photos/）にも入れる。そこから読める
    const upped = await page.evaluate(async (p) => {
      const { store } = await import('/js/state.js');
      const u = await store.photoUrl(p), back = new Uint8Array(await (await fetch(u)).arrayBuffer());
      return { cached: `photos/${p}` in window.__native.dirs.CACHE, data: u.startsWith('data:image/png;base64,'), same: back.length === 3000 && back.every((v, i) => v === (i & 255)) };
    }, photo.path);
    check(upped.cached && upped.data && upped.same, `送った写真が控えに入らない・控えから読めない（${JSON.stringify(upped)}）`);
    // 裏に回った → NEW! の「見た」を Preferences にも書く
    const seenKey = `paratrail-seen:${U1}`;
    await page.evaluate((k) => { localStorage.removeItem(k); delete window.__native.prefs[k]; window.__native.fire('pause'); }, seenKey);
    await page.waitForTimeout(200);
    check(!!(await page.evaluate((k) => window.__native.prefs[k], seenKey)), '裏に回ったときに「見た」が Preferences に残らない');
    // 前に出た → 相手の更新を取りなおす
    await go(page, '#/more/like'); await page.waitForTimeout(400);
    const seen = () => page.evaluate(() => document.body.textContent.includes('前に出たら見える'));
    await page.evaluate(([U2, C1]) => window.__fake.tables.entries.push({ id: 'bbbbbbbb-0000-4000-8000-000000000001', section: 'like', category: '食べ物', title: '前に出たら見える',
      body: '', date: null, lat: null, lng: null, photo: null, author: U2, created_at: '2026-11-28T00:40:00.000Z', couple_id: C1 }), [U2, C1]);
    await page.waitForTimeout(600);
    check(!(await seen()), '前に出る前に、もう取りなおしている（確かめにならない）');
    await page.evaluate(() => window.__native.fire('resume')); await page.waitForTimeout(1200);
    check(await seen(), '前に出たときに取りなおさない');
    await snap('resumed', 300);
    // 見た写真は Cache の photos/ に控えて、ファイルの URL（convertFileSrc）で出す。開きなおしても、取りに行かない
    const photoGets = []; page.on('request', (r) => { if (r.url().includes('/sign/photos/')) photoGets.push(r.url()); });
    const withPhoto = ([U2, C1]) => window.__fake.tables.entries.push({ id: 'bbbbbbbb-0000-4000-8000-000000000002', section: 'like', category: '食べ物', title: '写真のある好き',
      body: '', date: null, lat: null, lng: null, photo: `${C1}/${U2}/q.jpg`, author: U2, created_at: '2026-11-28T00:41:00.000Z', couple_id: C1 });
    // 写真のある好きの写真と、ほかの写真（もとからあるもの）。どれもファイルの URL で出ているか
    const shown = () => page.evaluate(() => ({ mine: [...document.querySelectorAll('article.card')].filter((c) => c.querySelector('h2')?.textContent === '写真のある好き')
      .map((c) => c.querySelector('img.photo')?.src.slice(0, 22) || 'none'), all: [...document.querySelectorAll('img.photo')].every((i) => i.src.startsWith('data:image/png;base64,')) }));
    await page.evaluate(withPhoto, [U2, C1]); await page.evaluate(() => window.__native.fire('resume')); await page.waitForTimeout(1200);
    check(JSON.stringify(await shown()) === '{"mine":["data:image/png;base64,"],"all":true}', `見た写真をファイルの URL で出していない（${JSON.stringify(await shown())}）`);
    check(await page.evaluate((p) => `photos/${p}` in window.__native.dirs.CACHE, `${C1}/${U2}/q.jpg`), '見た写真が Cache に控えられない');
    check(photoGets.length === 1, `見た写真を1回だけ取りに行っていない（${photoGets.length}）`);
    await snap('photo', 300);
    await page.reload(); await page.waitForTimeout(900); await login();
    await page.evaluate(withPhoto, [U2, C1]); await page.evaluate(() => window.__native.fire('resume')); await page.waitForTimeout(1200);
    await go(page, '#/more/like'); await page.waitForTimeout(400);
    check(JSON.stringify(await shown()) === '{"mine":["data:image/png;base64,"],"all":true}', `開きなおしたら、控えた写真が出ない（${JSON.stringify(await shown())}）`);
    check(photoGets.length === 1, `開きなおしたら、控えた写真をまた取りに行った（${photoGets.length}）`);
    // 写真を消したら、控えも消す
    await page.evaluate(async (p) => { const { store } = await import('/js/state.js'); await store.removePhoto(p); }, photo.path); await page.waitForTimeout(200);
    check(!(await page.evaluate((p) => `photos/${p}` in window.__native.dirs.CACHE, photo.path)), '消した写真の控えが残る');
    // 一覧に写真がたくさんあっても、取ってきて書くのはいちどに4枚まで。どれも控えから出る
    const many = await page.evaluate(async ([U2, C1]) => {
      const { store } = await import('/js/state.js');
      const f = window.fetch; let now = 0, most = 0;
      window.fetch = async (...a) => {
        if (!String(a[0]).includes('/sign/photos/')) return f(...a);
        most = Math.max(most, ++now);
        try { await new Promise((ok) => setTimeout(ok, 50)); return await f(...a); } finally { now--; }
      };
      try {
        const us = await Promise.all(Array.from({ length: 12 }, (_, i) => store.photoUrl(`${C1}/${U2}/many-${i}.jpg`)));
        return { most, all: us.every((u) => u.startsWith('data:image/png;base64,')) };
      } finally { window.fetch = f; }
    }, [U2, C1]);
    check(many.most > 1 && many.most <= 4 && many.all, `写真の控えを作るのが、いちどに4枚までになっていない（${JSON.stringify(many)}）`);
    // まだ送っていない写真を読めなかった → 写真を消さずに残し、うしろの記録も待つ。読めるようになったら送る。
    // 読めないままなら何回かで見切って知らせ、うしろの記録は送る。ファイルがない（番号 0008）なら、だまって片づける
    const queue = (title) => page.evaluate(async (title) => {
      const { store } = await import('/js/state.js');
      window.__fake.offline = true;
      const path = await store.uploadPhoto(new Blob([new Uint8Array(500).fill(7)], { type: 'image/jpeg' }));
      await store.saveEntry({ section: 'like', category: '食べ物', title, body: '', date: null, lat: null, lng: null, photo: path });
      return path;
    }, title);
    const flushNow = () => page.evaluate(async () => { const { store } = await import('/js/state.js'); await store.flush(); await new Promise((ok) => setTimeout(ok, 100)); });
    const sendState = (p) => page.evaluate((p) => {
      const ob = JSON.parse(localStorage.getItem('paratrail-outbox') || '[]');
      return { file: `paratrail/${p}` in window.__native.dirs.LIBRARY, up: window.__fake.uploads.includes(p), rows: window.__fake.tables.entries.filter((e) => e.photo === p).length,
        ob: ob.map((o) => o.kind).join(), tries: ob.find((o) => o.path === p)?.tries || 0, told: document.querySelector('dialog.ask[open]')?.textContent || '' };
    }, p);
    const p1 = await queue('読めない写真のあと');
    await page.evaluate((p) => { window.__native.failRead = (x) => x.includes(p); window.__fake.offline = false; }, p1);
    await flushNow();
    let ss = await sendState(p1);
    check(ss.file && !ss.up && !ss.rows && ss.ob === 'upload,insert' && ss.tries >= 1 && !ss.told, `読めなかった写真を捨てた・うしろの記録を先に送った（${JSON.stringify(ss)}）`);
    await page.evaluate(() => { window.__native.failRead = null; }); await flushNow();
    ss = await sendState(p1);
    check(!ss.file && ss.up && ss.rows === 1 && !ss.ob && !ss.told, `読めるようになった写真が送られない（${JSON.stringify(ss)}）`);
    const p2 = await queue('読めないままの写真のあと');
    await page.evaluate((p) => { window.__native.failRead = (x) => x.includes(p); window.__fake.offline = false; }, p2);
    for (let i = 0; i < 8 && (await sendState(p2)).ob; i++) await flushNow();
    ss = await sendState(p2);
    check(!ss.file && !ss.up && ss.rows === 1 && !ss.ob && ss.told.includes('写真を読めなかった'), `読めないままの写真を見切っていない・知らせていない（${JSON.stringify(ss)}）`);
    await page.locator('dialog.ask[open] .btn').first().click().catch(() => {}); await page.waitForTimeout(300);
    const p3 = await queue('なくなった写真のあと');
    await page.evaluate((p) => { delete window.__native.dirs.LIBRARY[`paratrail/${p}`]; window.__native.failRead = null; window.__fake.offline = false; }, p3);
    await flushNow();
    ss = await sendState(p3);
    check(!ss.up && ss.rows === 1 && !ss.ob && !ss.told, `なくなった写真の片づけがちがう（${JSON.stringify(ss)}）`);
    // ログアウトしたら、最後に取れた内容は Library からも、見た写真の控えも消す
    await go(page, '#/more/settings'); await page.waitForTimeout(300);
    await page.locator('button', { hasText: 'LOG OUT' }).click(); await page.waitForTimeout(700);
    check(!('paratrail-cache.json' in await lib()), 'ログアウトしても、最後に取れた内容が Library に残る');
    const left = await page.evaluate(() => Object.keys(window.__native.dirs.CACHE).filter((k) => k.startsWith('photos/')));
    check(!left.length, `ログアウトしても、見た写真の控えが残る（${JSON.stringify(left)}）`);
    await ctx.close();
  }
}

// 振動（native.js の haptic。設計書 §3.8）：アプリの代役で、決めたところで決めた型を呼ぶか・設定の OFF で止まるか。
// ブラウザ（代役なし）では振動の欄を出さない。テストの日（2026-11-28）は、お試しモードの付き合った日（2024-06-28）の月の記念日
// 写真の上限と買い切り（設計書 D1）。ao（U1）と haru（U2）のふたり（C1）、アプリの代役で：
//  設定に 0 / 100 枚 → バックアップから戻すとき、入りきらない写真は先に知らせて写真なしで戻す → 99 枚まで埋めて、100 枚目は置ける → 写真をえらぶ前に「いっぱい」と「上限を外す（¥1,000）」→ 上限をこえた写真は代役の Supabase が断り、わかる言葉で知らせる
//  → 買うのをやめた → 買えたのにサーバーに届かない（取引は終えない）→ 前に出たとき送りなおして上限が外れる（取引を終える）→ 相手から見ても 5,000 枚
//  → 返金で外れる → 復元しても古い取引では戻らない → 承認待ち → 承認されたら（アプリの外の取引）外れる → 相手のアカウントで復元すると「別のアカウントで使われています」
//  ブラウザ（アプリでない）では買えないと出す
// 記念日の朝の通知（www/js/push.js。設計書 §6.1）：設定のスイッチ・許可の窓・サーバーにあずける中身・サインアウト。送るほうは supabase/tests の notify
async function notifyFlow(browser) {
  const check = (ok, msg) => { if (!ok) errors.push(`[notify] ${msg}`); };
  {   // ブラウザ・お試し：出さない
    for (const kind of ['live', 'demo']) {
      const { ctx, page } = await newPage(browser, kind, 'ja');
      if (kind === 'demo') await page.addInitScript(fakeCapacitor);
      await page.goto(BASE); await page.waitForTimeout(900); if (kind === 'live') { await signIn(page); await page.waitForTimeout(1200); }
      await go(page, '#/more/settings'); await page.waitForTimeout(500);
      check(!(await page.locator('.notify-switch').count()), `${kind}：設定に通知の欄が出た`);
      await go(page, '#/more/anniv'); await page.waitForTimeout(400);
      check(!(await page.locator('.anniv-notify').count()), `${kind}：記念日の画面に通知の案内が出た`);
      await ctx.close();
    }
  }
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  await page.addInitScript(fakeCapacitor);
  page.setDefaultTimeout(5000);
  const snap = snapper(page, 'notify');
  const S = () => page.evaluate(() => ({ devices: window.__fake.devices, calls: window.__native.push.calls.splice(0), pref: localStorage.getItem('paratrail-notify'), me: window.__fake.session?.user.id }));
  const sw = page.locator('.notify-switch');
  const on = async () => (await sw.getAttribute('aria-checked')) === 'true';
  const note = () => page.locator('.srow-note', { has: sw }).locator('.muted').textContent();
  const settings = async () => { await go(page, '#/'); await page.waitForTimeout(200); await go(page, '#/more/settings'); await page.waitForTimeout(600); };
  await page.goto(BASE); await page.waitForTimeout(900); await signIn(page); await page.waitForTimeout(1200);
  let s = await S();
  check(!s.calls.length && !Object.keys(s.devices).length, `オンにする前に、許可を聞いた・宛先をあずけた（${s.calls}）`);
  // 記念日の画面の案内 → 設定
  await go(page, '#/more/anniv'); await page.waitForTimeout(400); await snap('anniv', 200);
  await page.locator('.anniv-notify a').click(); await page.waitForTimeout(600);
  check(await sw.count() === 1 && !(await on()), '設定に通知のスイッチがない・はじめからオン');
  await sw.scrollIntoViewIfNeeded(); await snap('off', 200);
  // 許可の窓で「許可しない」→ オフのまま、どこで直すかが出る
  await page.evaluate(() => { window.__native.push.answer = 'denied'; });
  await sw.click(); await page.waitForTimeout(400);
  s = await S();
  check(!(await on()) && (await note()).includes('通知を許可') && s.calls.join() === 'ask' && !Object.keys(s.devices).length, `許可しなかったときがちがう（${s.calls}・${await note()}）`);
  await snap('denied', 200);
  // iPhone の設定で許可した → オンにすると、宛先・言語・時間帯をあずける
  await page.evaluate(() => { window.__native.push.perm = 'granted'; sessionStorage.setItem('__perm', 'granted'); });
  await sw.click(); await page.waitForTimeout(400);
  s = await S();
  const T1 = 'ab'.repeat(32), tz = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  check(await on() && s.pref === s.me && JSON.stringify(s.devices) === JSON.stringify({ [T1]: { user_id: s.me, lang: 'ja', tz } }), `オンにしたときの中身がちがう（${JSON.stringify(s)}）`);
  check(!(await note()).includes('通知を許可'), `許可したのに、直しかたが出たまま（${await note()}）`);
  await snap('on', 200);
  await go(page, '#/more/anniv'); await page.waitForTimeout(400);
  check(!(await page.locator('.anniv-notify').count()), 'オンなのに、記念日の画面に案内が出る');
  // 言語を変えると、送る文の言語も変わる
  await settings(); await openSet(page, 'lang'); await page.locator('.lowsheet .chip', { hasText: 'ALL ENGLISH' }).click(); await page.waitForTimeout(500);
  s = await S(); check(s.devices[T1]?.lang === 'en', `言語を変えても、あずけた言語が変わらない（${JSON.stringify(s.devices)}）`);
  // 開きなおすと、あずけなおす（代役のサーバーは空に、サインインもなしにもどる）。表に戻っただけで変わりがなければ、送りなおさない
  await page.reload(); await page.waitForTimeout(900); await signIn(page); await page.waitForTimeout(1200);
  s = await S(); check(s.devices[T1]?.lang === 'en' && !s.calls.includes('ask'), `開きなおしたときに、あずけなおさない（${JSON.stringify(s)}）`);
  await page.evaluate(() => { window.__fake.devices = {}; window.__native.fire('resume'); }); await page.waitForTimeout(500);
  s = await S(); check(!Object.keys(s.devices).length, '変わっていないのに、もう一度送った');
  const T2 = 'cd'.repeat(32);
  await page.evaluate((t) => { window.__native.push.token = t; window.__native.fire('resume'); }, T2); await page.waitForTimeout(500);
  s = await S(); check(!!s.devices[T2], '宛先が変わったのに、新しくしない');
  // オフ：サーバーの宛先を消し、iPhone でもやめる
  await settings(); await sw.click(); await page.waitForTimeout(500);
  s = await S(); check(!(await on()) && !Object.keys(s.devices).length && s.calls.includes('unregister') && s.pref === 'off', `オフにしたときがちがう（${JSON.stringify(s)}）`);
  // 宛先をもらえない：お知らせを出して、オフのまま
  await page.evaluate(() => { window.__native.push.fail = true; });
  await sw.click(); await page.waitForTimeout(500);
  const ask = page.locator('dialog.ask[open]');
  check(await ask.count() === 1 && !/zqx/.test(await ask.textContent()) && !(await on()), 'もらえなかったときのお知らせがちがう');
  await ask.locator('.btn').first().click(); await page.waitForTimeout(300);
  await page.evaluate(() => { window.__native.push.fail = false; });
  // サインアウト：宛先を消す。ネットがなくて消せなくても、iPhone でやめる。同じ人が戻ったら、またオン
  await sw.click(); await page.waitForTimeout(500); await S();
  await page.evaluate(async () => { const { store } = await import('/js/state.js'); await store.signOut(); }); await page.waitForTimeout(300);
  s = await S(); check(!Object.keys(s.devices).length && s.calls.includes('unregister'), `サインアウトしても、宛先が残った（${JSON.stringify(s)}）`);
  await page.reload(); await page.waitForTimeout(1200);
  s = await S(); check(s.calls.join() === 'unregister', `サインインしていないのに、受けとりをやめない（${s.calls}）`);
  await signIn(page); await page.waitForTimeout(1500);
  s = await S(); check(Object.keys(s.devices).length === 1 && !s.calls.includes('ask'), `同じ人が戻ったのに、またオンにならない（${JSON.stringify(s)}）`);
  await ctx.close();
}

async function quotaFlow(browser) {
  const check = (ok, msg) => { if (!ok) errors.push(`[quota] ${msg}`); };
  {   // ブラウザ
    const { ctx, page } = await newPage(browser, 'live', 'ja');
    await page.goto(BASE); await page.waitForTimeout(900); await signIn(page); await page.waitForTimeout(1200);
    await go(page, '#/more/settings'); await page.waitForTimeout(800); await openSet(page, 'quota');
    const t = (await page.locator('.lowsheet').textContent().catch(() => '')) || '';
    check(t.includes('0 / 100 枚') && t.includes('iPhone のアプリから') && !(await page.locator('.quota-btns').count()), `ブラウザの設定の写真の枚数がちがう（${t.slice(0, 80)}）`);
    await ctx.close();
  }
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  await page.addInitScript(fakeCapacitor);
  const snap = snapper(page, 'quota');
  const fake = (fn, arg) => page.evaluate(fn, arg);
  const rpcAs = rpcAsOn(page);
  const asked = () => page.locator('dialog.ask[open]');
  const askText = async () => (await asked().textContent().catch(() => '')) || '';
  const closeAsk = async () => { await asked().locator('.btn').last().click(); await page.waitForTimeout(400); };
  const settings = async () => { await go(page, '#/'); await page.waitForTimeout(200); await go(page, '#/more/settings'); await page.waitForTimeout(800); await openSet(page, 'quota'); };
  const card = async () => (await page.locator('.lowsheet').textContent().catch(() => '')) || '';
  const S = () => fake(() => ({ finished: window.__native.store.finished, calls: window.__native.store.calls, purchases: window.__fake.purchases }));
  const upload = () => fake(async () => {
    const { store } = await import('/js/state.js');
    try { await store.uploadPhoto(new Blob([new Uint8Array(100)], { type: 'image/jpeg' })); return 'ok'; } catch (e) { return e.message; }
  });
  await page.goto(BASE); await page.waitForTimeout(900); await signIn(page); await page.waitForTimeout(1200);
  await settings();
  let c = await card();
  check(await page.locator('.quota-count').textContent() === '0 / 100' && c.includes('0 / 100 枚') && c.includes('100 枚まで無料'), `はじめの写真の枚数がちがう（${c.slice(0, 80)}）`);
  check(await page.locator('.quota-btns .btn').textContent() === '上限を外す（¥1,000）' && await page.locator('.quota-btns .link').textContent() === '購入を復元', '上限を外す（値段つき）・購入を復元のボタンがない');
  const sales = (scope) => page.locator(`${scope} .sales-link`).evaluateAll((as) => as.map((x) => [x.getAttribute('href'), x.target, x.textContent].join()).join('|'));
  const SALES = `${SITE}ja/tokushoho.html,_blank,特定商取引法に基づく表示`;
  check(await sales('.lowsheet') === SALES, `写真の枚数のシートに、特定商取引法の表示へのリンクがない（${await sales('.lowsheet')}）`);
  await snap('settings-free', 200);
  // バックアップから戻すとき、写真が上限に入りきらない：先に知らせて、文字は全部戻し、入りきらない写真の記録は写真なしで戻す
  {
    await openSet(page, 'backup');
    // アプリでは zip を Cache に書いて共有シートに渡す（そこから取り出す）
    await page.locator('.lowsheet button', { hasText: 'SAVE BACKUP' }).click(); await page.waitForTimeout(1500);
    if (await asked().count()) await closeAsk();   // 読めなかった写真の知らせ
    const zipPath = path.join(out, 'quota-backup.zip');
    fs.writeFileSync(zipPath, Buffer.from(await page.evaluate(() => Object.entries(window.__native.dirs.CACHE).find(([k]) => k.endsWith('.zip'))?.[1].data || ''), 'base64'));
    const mineWithPhotos = (c1, u1) => window.__fake.tables.entries.filter((e) => e.couple_id === c1 && e.author === u1 && e.photo);
    const gone = await fake(([c1, u1, f]) => { const ids = new Set(eval(f)(c1, u1).map((e) => e.id));
      window.__fake.tables.entries = window.__fake.tables.entries.filter((e) => !ids.has(e.id)); return ids.size; }, [C1, U1, mineWithPhotos.toString()]);
    await fake((c1) => { for (let i = 0; i < 99; i++) window.__fake.uploads.push(`${c1}/22222222-2222-4222-8222-222222222222/b${i}.jpg`); }, C1);
    await closeSet(page); await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(1200);
    await settings(); await openSet(page, 'backup');
    const fc = page.waitForEvent('filechooser'); await page.getByRole('button', { name: 'RESTORE', exact: true }).click(); await (await fc).setFiles(zipPath); await page.waitForTimeout(900);
    const ra = await askText();
    check(gone >= 2 && /写真は \d+ 枚ですが、写真の上限まであと 1 枚です/.test(ra), `戻す写真が上限に入りきらないのに、先に知らせない（${gone}・${ra.slice(0, 160)}）`);
    await snap('restore-over-limit', 200);
    await asked().locator('.btn').first().click(); await page.waitForTimeout(2500);
    const back = await fake(([c1, u1, f]) => eval(f)(c1, u1).length, [C1, U1, mineWithPhotos.toString()]);
    const all = await fake(([c1, u1]) => window.__fake.tables.entries.filter((e) => e.couple_id === c1 && e.author === u1).length, [C1, U1]);
    const used = await fake((c1) => window.__fake.uploads.filter((n) => n.replace(/^secret\//, '').startsWith(`${c1}/`)).length, C1);
    check(back === 1 && used === 100, `上限をこえて写真を戻した・1枚も戻さない（写真つき ${back}・置き場 ${used}）`);
    check(await fake(([c1, u1]) => window.__fake.tables.entries.filter((e) => e.couple_id === c1 && e.author === u1 && !e.photo).length, [C1, U1]) >= gone - 1 && all > 0, '入りきらない写真の記録が、写真なしで戻っていない');
    await fake(() => { window.__fake.uploads = []; });
  }
  // 99 枚まで埋める（相手の写真・自分だけの写真もまぜて）→ 100 枚目は置ける
  await fake((c1) => { for (let i = 0; i < 99; i++) window.__fake.uploads.push(`${i % 4 ? '' : 'secret/'}${c1}/22222222-2222-4222-8222-222222222222/f${i}.jpg`); }, C1);
  await settings();
  check((await card()).includes('99 / 100 枚'), `99 枚の表示がちがう（${(await card()).slice(0, 40)}）`);
  check(await upload() === 'ok', '100 枚目を置けない');
  // 写真をえらぶ前に知らせる（えらぶ画面は開かない）
  await go(page, '#/more/like'); await page.waitForTimeout(400);
  await page.locator('.head .btn').click(); await page.waitForTimeout(400);
  await page.locator('dialog.modal[open] .drop').click(); await page.waitForTimeout(600);
  let a = await askText();
  check(a.includes('写真がいっぱいです') && a.includes('100 枚まで') && a.includes('文字だけの記録') && a.includes('上限を外す（¥1,000）'), `いっぱいのお知らせがちがう（${a.slice(0, 120)}）`);
  check(await sales('dialog.ask[open]') === SALES, `いっぱいのお知らせに、特定商取引法の表示へのリンクがない（${await sales('dialog.ask[open]')}）`);
  await snap('full-ask', 200);
  await asked().locator('.btn.ghost').click(); await page.waitForTimeout(300);
  await page.locator('dialog.modal[open] .x').click().catch(() => {}); await page.waitForTimeout(300);
  // 先に知らせるのをすりぬけても、代役の Supabase（本物は置き場の決まり）が断る。わかる言葉で知らせ、送りなおさない
  const over = await upload();
  check(over.includes('上限'), `上限をこえた写真が断られない・知らせがちがう（${over}）`);
  check(await fake(async () => (await import('/js/state.js')).store.pendingPhotos()) === 0, '断られた写真が、送るものに残っている');
  // 買うのをやめた：何も出ない・上限のまま
  await settings();
  await fake(() => { window.__native.store.mode = 'cancel'; });
  await page.locator('.quota-btns .btn').click(); await page.waitForTimeout(600);
  check(!(await asked().count()) && (await S()).purchases.length === 0, '買うのをやめたのに何か起きた');
  // 買えたのに、サーバーに届かない → 確かめられないと知らせ、取引は終えない
  await fake(() => { window.__native.store.mode = 'ok'; window.__fake.failOnce = new Set(['verify-purchase']); });
  await page.locator('.quota-btns .btn').click(); await page.waitForTimeout(800);
  a = await askText();
  let st = await S();
  check(a.includes('購入を確かめられませんでした') && !st.finished.length && !st.purchases.length, `届かなかったときの知らせ・取引の扱いがちがう（${a.slice(0, 40)} 終えた ${st.finished.length}）`);
  check(st.calls[st.calls.length - 1]?.appAccountToken === U1 && st.calls[st.calls.length - 1]?.id === 'com.waku68.paratrail.photos', `買うときに製品 ID・ログインした人の ID を渡していない（${JSON.stringify(st.calls)}）`);
  await closeAsk();
  // 前に出たとき（開きなおしたとき）、端末の購入を送りなおして上限が外れ、取引を終える
  // （代役の Supabase は読みこみなおすと空になるので、読みこみなおさずに「前に出た」を送る）
  await fake(() => window.__native.fire('resume')); await page.waitForTimeout(1200);
  st = await S();
  check(st.purchases.length === 1 && st.purchases[0].user_id === U1 && !st.purchases[0].revoked && st.finished.length === 1, `開きなおしても送りなおさない（${JSON.stringify(st)}）`);
  await settings();
  c = await card();
  check(c.includes('100 / 5,000 枚') && c.includes('上限を外しました') && !(await page.locator('.quota-btns').count()), `買ったあとの設定がちがう（${c.slice(0, 80)}）`);
  await snap('settings-paid', 200);
  const theirs = await rpcAs(U2, 'photo_quota');
  check(theirs?.limit === 5000 && theirs?.buyer === 'partner', `相手から見て上限が外れていない（${JSON.stringify(theirs)}）`);
  check(await upload() === 'ok', '買ったあとに 101 枚目を置けない');
  // 返金（本物は App Store の知らせ。返金のほうが新しい署名）→ 上限に戻る。前の写真は数えたまま、足すのは止まる
  await fake(() => { const p = window.__fake.purchases[0]; p.revoked = true; p.signed += 1; });
  await settings();
  c = await card();
  check(c.includes('101 / 100 枚') && await page.locator('.quota-bar.full').count() === 1 && await page.locator('.quota-btns').count() === 1, `返金のあとの設定がちがう（${c.slice(0, 60)}）`);
  // 復元しても、端末に残っていた古い取引では戻らない
  await page.locator('.quota-btns .link').click(); await page.waitForTimeout(800);
  a = await askText();
  check(a.includes('この購入は返金されています') && (await S()).purchases[0].revoked, `返金ずみの購入を復元したときがちがう（${a.slice(0, 40)}）`);
  await closeAsk();
  // 復元をやめた：何も出ない
  await fake(() => { window.__native.store.restoreMode = 'cancel'; });
  await page.locator('.quota-btns .link').click(); await page.waitForTimeout(600);
  check(!(await asked().count()), '復元をやめたのに何か出た');
  await fake(() => { window.__native.store.restoreMode = 'ok'; });
  // 承認待ち → 承認された（アプリの外で決まった取引が届く）→ 外れる
  await fake(() => { window.__native.store.mode = 'pending'; });
  await page.locator('.quota-btns .btn').click(); await page.waitForTimeout(600);
  a = await askText();
  check(a.includes('購入の承認を待っています') && (await S()).purchases.length === 1, `承認待ちのときがちがう（${a.slice(0, 40)}）`);
  await closeAsk();
  await fake(() => window.__native.store.approve()); await page.waitForTimeout(800);
  a = await askText();
  st = await S();
  check(a.includes('上限を外しました') && st.purchases.length === 2 && !st.purchases[1].revoked, `承認されたあとに外れない（${a.slice(0, 40)}）`);
  await snap('thanks', 200);
  await closeAsk();
  // 相手のアカウント（同じ端末・同じ Apple ID）で復元：もう ao の購入なので「別のアカウントで使われています」。ふたりの上限も外れない
  await fake(() => { for (const p of window.__fake.purchases) { p.revoked = true; p.signed += 1; } });
  await closeSet(page); await page.locator('button', { hasText: 'LOG OUT' }).click(); await page.waitForTimeout(700);
  await signIn(page, 'haru'); await page.waitForTimeout(1500);
  await settings();
  await page.locator('.quota-btns .link').click(); await page.waitForTimeout(800);
  a = await askText();
  st = await S();
  check(a.includes('別のアカウントで使われています') && st.purchases.every((p) => p.user_id === U1), `相手のアカウントでの復元がちがう（${a.slice(0, 40)}）`);
  await closeAsk();
  check((await card()).includes('/ 100 枚'), '別のアカウントの購入で上限が外れた');
  await ctx.close();
}

async function hapticsFlow(browser) {
  const check = (ok, msg) => { if (!ok) errors.push(`[haptics] ${msg}`); };
  {   // ブラウザ
    const { ctx, page } = await newPage(browser, 'demo', 'ja');
    await page.goto(BASE); await page.waitForTimeout(900);
    await go(page, '#/more/settings'); await page.waitForTimeout(300);
    check(!(await page.locator('.haptics-switch').count()), 'ブラウザなのに、設定に振動の欄が出た');
    await page.goto(`${BASE}check.html`); await page.waitForTimeout(600);
    await page.locator('#haptics button[data-kind=done]').click(); await page.waitForTimeout(300);
    const said = await page.locator('#haptics .results').textContent();
    check(/振動を使えません/.test(said), `ブラウザの check.html で、振動を使えないと出ない（${said}）`);
    await ctx.close();
  }
  const { ctx, page } = await newPage(browser, 'demo', 'ja');
  await page.addInitScript(fakeCapacitor);
  const snap = snapper(page, 'haptics');
  // それまでに呼ばれた分を取り出して、空にする
  const felt = async (ms = 300) => { await page.waitForTimeout(ms); return (await page.evaluate(() => window.__native.haptics.splice(0))).join(); };
  const SELECT = 'selectionStart,selectionChanged,selectionEnd', DONE = 'notification:SUCCESS';
  // 記念日に開いたら1回。タブを行き来しても、もう一度はしない
  await page.goto(BASE); await page.waitForTimeout(600);
  let f = await felt(); check(f === DONE, `記念日に開いたときの振動がちがう（${f}）`);
  await go(page, '#/map'); await page.waitForTimeout(300); await go(page, '#/'); await page.waitForTimeout(300);
  f = await felt(); check(f === '', `記念日の振動が、タブを行き来したらまた出た（${f}）`);
  // 気分：5段階をえらぶ（同じのをもう一度押しても出さない）→ 保存で「できた」→ 保存に失敗したら「だめ」とお知らせ
  await go(page, '#/mood'); await page.waitForTimeout(300);
  const level = page.locator('#mood-add .levels button').nth(3);
  await level.click(); f = await felt(); check(f === SELECT, `気分をえらんだときの振動がちがう（${f}）`);
  await level.click(); f = await felt(); check(f === '', `同じ気分をもう一度押したら振動した（${f}）`);
  await page.locator('#mood-add button[type=submit]').click(); f = await felt(600); check(f === DONE, `気分を保存したときの振動がちがう（${f}）`);
  await page.evaluate(async () => { const { store } = await import('/js/state.js'); store.saveMood = async () => { throw new Error('zqx test'); }; });
  await page.locator('#mood-add button[type=submit]').click(); f = await felt(600);
  check(f === 'notification:ERROR' && await page.locator('dialog.ask[open]').count() === 1, `保存に失敗したときの振動・お知らせがちがう（${f}）`);
  await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(300);
  await page.reload(); await page.waitForTimeout(900); await felt(0);
  // 記録を足す（フォーム）で「できた」。書いていない欄があるだけ（保存していない）なら出さない
  await go(page, '#/more/like'); await page.waitForTimeout(300);
  await page.locator('.head .btn').click(); await page.waitForTimeout(400);
  await submit(page); f = await felt(); check(f === '', `入れていない欄があるだけで振動した（${f}）`);
  await fillForm(page, { title: 'zqx ラーメン', chip: '食べ物' }); await submit(page);
  f = await felt(900); check(f === DONE, `記録を足したときの振動がちがう（${f}）`);
  // ボード：長押しで詳細（持ち上げる）→ ひとことを送ると「できた」
  await go(page, '#/more'); await page.waitForTimeout(300);
  for (const b of await page.locator('button.acc-head').all()) await b.click();
  await page.waitForTimeout(600); await felt(0);
  const card = page.locator('.cork-board .pol', { hasText: '抹茶ラテ' });
  await card.click({ delay: 600 }); f = await felt(); check(f === 'impact:MEDIUM', `ボードの長押しの振動がちがう（${f}）`);
  await page.locator('dialog[open] .talk input').fill('zqx ひとこと'); await page.locator('dialog[open] .talk button[type=submit]').click();
  f = await felt(600); check(f === DONE, `ひとことを送ったときの振動がちがう（${f}）`);
  await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
  // ボード：タップでえらぶ（振動なし）→ 動かしはじめで「持ち上げる」、離して「置く」
  await card.scrollIntoViewIfNeeded(); await card.click(); await page.waitForTimeout(300);
  f = await felt(); check(f === '', `ボードのカードをえらんだだけで振動した（${f}）`);
  const box = await card.boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 30, y + 20, { steps: 6 }); await page.mouse.up();
  f = await felt(); check(f === 'impact:MEDIUM,impact:LIGHT', `ボードのカードを動かしたときの振動がちがう（${f}）`);
  // 設定：はじめは ON → OFF にすると Preferences に off、どこでも振動しない → ON にすると1回ためしに振動する
  await go(page, '#/more/settings'); await page.waitForTimeout(400);
  const hapticsSwitch = page.locator('.haptics-switch[role=switch]');
  const pressed = async () => ((await hapticsSwitch.getAttribute('aria-checked')) === 'true' ? 'ON' : 'OFF');
  check(await pressed() === 'ON', `振動の設定が、はじめから ON でない（${await pressed()}）`);
  await hapticsSwitch.scrollIntoViewIfNeeded(); await snap('setting', 200);
  await hapticsSwitch.click(); f = await felt();
  check(f === '' && await pressed() === 'OFF' && await page.evaluate(() => window.__native.prefs['paratrail-haptics']) === 'off', `OFF にできない・Preferences に入らない（${f}）`);
  await go(page, '#/mood'); await page.waitForTimeout(300);
  await page.locator('#mood-add .levels button').nth(1).click(); await page.locator('#mood-add button[type=submit]').click();
  f = await felt(600); check(f === '', `OFF なのに振動した（${f}）`);
  await page.reload(); await page.waitForTimeout(900);
  f = await felt(); check(f === '', `OFF なのに、記念日に開いたときに振動した（${f}）`);
  await go(page, '#/more/settings'); await page.waitForTimeout(400);
  check(await pressed() === 'OFF', `開きなおすと OFF が残っていない（${await pressed()}）`);
  await hapticsSwitch.click(); f = await felt();
  check(f === SELECT && await page.evaluate(() => window.__native.prefs['paratrail-haptics']) === 'on', `ON にしたときに、ためしの振動がない（${f}）`);
  // check.html の「振動」：型ごとのボタンが、アプリと同じ道（haptic）でその型を呼ぶ。設定が OFF なら呼ばずに NG
  await page.goto(`${BASE}check.html`); await page.waitForTimeout(800); await felt(0);
  const results = () => page.locator('#haptics .results').textContent();
  check(/振動のプラグイン（Haptics）：あり/.test(await results()) && /「振動」：ON/.test(await results()), `check.html の振動の様子がちがう（${await results()}）`);
  for (const [kind, want] of [['select', SELECT], ['lift', 'impact:MEDIUM'], ['drop', 'impact:LIGHT'], ['done', DONE], ['fail', 'notification:ERROR']]) {
    await page.locator(`#haptics button[data-kind=${kind}]`).click(); f = await felt();
    check(f === want, `check.html の ${kind} の振動がちがう（${f}）`);
  }
  await page.locator('#haptics').scrollIntoViewIfNeeded(); await snap('check-page', 200);
  await page.evaluate(() => localStorage.setItem('paratrail-haptics', 'off'));
  await page.locator('#haptics button[data-kind=done]').click(); f = await felt();
  check(f === '' && /「振動」が OFF/.test(await results()), `check.html で、設定が OFF なのに振動した・知らせない（${f}）`);
  await ctx.close();
}
// 初めての人へのツアー（www/js/tour.js）と、ロード画面（index.html の #splash・js/splash.js）：
//  開くとロード画面 → 消えてからツアー。HOME の写真 → 年表 → PLACES のタブを押す → 地図 → MOOD のタブ → グラフ → MORE のタブ → 一覧（DONE で HOME）。
//  うしろの画面は押せない。光らせたタブだけ押せる。終える・飛ばすと二度と出ない。設定の TAKE THE TOUR で、もう一度（Esc・SKIP で閉じる）
const tourState = (page) => page.evaluate(() => {
  const t = document.querySelector('.tour'), ring = t?.querySelector('.tour-ring')?.getBoundingClientRect();
  return t && { n: t.querySelector('.tour-n').textContent, text: t.querySelector('.tour-text').textContent,
    next: t.querySelector('.tour-btns .btn').hidden ? null : t.querySelector('.tour-btns .btn').textContent,
    ring: ring && [ring.left, ring.top, ring.right, ring.bottom].map(Math.round), inert: document.getElementById('app').inert };
});
// 光らせた所が、その要素（の見えている上のほう）を囲んでいるか
const ringAround = async (page, sel) => {
  const [st, box] = await Promise.all([tourState(page), page.locator(sel).first().boundingBox()]);
  if (!st?.ring || !box) return false;
  const [l, t, r] = st.ring;
  return l <= box.x + 1 && r >= box.x + box.width - 1 && t <= Math.max(box.y, 8) + 1;
};
// 光らせる枠は動いて追いつく（スクロール・枠の動き）ので、囲むまで少し待つ（遅い機械でもぶれないように）
const ringOn = async (page, sel, also = async () => true, ms = 5000) => {
  for (const end = Date.now() + ms; ;) {
    if (await ringAround(page, sel) && await also()) return true;
    if (Date.now() > end) return false;
    await page.waitForTimeout(150);
  }
};
async function tourWalk(page, check, snap, { lang, last }) {
  const ja = lang === 'ja';
  const next = async () => { await page.locator('.tour-btns .btn').click(); await page.waitForTimeout(500); };
  const tapHole = async () => { const b = await page.locator('.tour-hole').boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(1000); };
  let st = await tourState(page);
  check(st?.n === '1 / 8' && st.text === (ja ? '写真の枠をタップすると、ふたりの写真を入れられます。' : 'Tap a photo frame to add a photo of the two of you.') && st.next === 'NEXT' && st.inert, `ツアーの1つ目がちがう（${JSON.stringify(st)}）`);
  check(await ringOn(page, '.home .stage'), `1つ目で写真の台を光らせていない（${JSON.stringify(st?.ring)}）`);
  // うしろの写真の枠は押せない（押しても何も開かない）
  const slot = await page.locator('.home .slot.a').boundingBox();
  await page.mouse.click(slot.x + slot.width / 2, slot.y + slot.height / 2); await page.waitForTimeout(400);
  check(!(await page.locator('dialog[open]').count()) && (await tourState(page))?.n === '1 / 8', 'ツアーのあいだに、うしろの写真の枠を押せた');
  await snap('tour-1');
  await next();
  const tl = await ringOn(page, '.home-tl', async () => await page.evaluate(() => window.scrollY) > 0);   // 年表までスクロールして、枠が追いつくまで
  st = await tourState(page);
  check(st?.n === '2 / 8' && tl, `2つ目で年表までスクロールして光らせていない（${JSON.stringify(st)}）`);
  await next(); st = await tourState(page);
  check(st?.n === '3 / 8' && st.next === null && st.text === (ja ? 'PLACES をタップしてみてください。' : 'Try tapping PLACES.') && await ringOn(page, '.tabbar a[href="#/map"]'), `3つ目で PLACES のタブを光らせていない・NEXT が出ている（${JSON.stringify(st)}）`);
  check(await page.locator('.tour-hole').getAttribute('aria-label') === (ja ? 'Places を開く' : 'Open Places'), 'タブを押すボタンに読み上げの名前がない');
  await snap('tour-3');
  // 光っていないタブ（MOOD）は押せない
  const mood = await page.locator('.tabbar a[href="#/mood"]').boundingBox();
  await page.mouse.click(mood.x + mood.width / 2, mood.y + mood.height / 2); await page.waitForTimeout(400);
  check(await page.evaluate(() => location.hash) !== '#/mood', 'ツアーのあいだに、光っていないタブを押せた');
  await tapHole(); st = await tourState(page);
  check(await page.evaluate(() => location.hash) === '#/map' && st?.n === '4 / 8' && await ringOn(page, '.places-top'), `PLACES のタブを押しても、地図の手順にならない（${JSON.stringify(st)}）`);
  await snap('tour-4', 600);
  await next(); await tapHole(); st = await tourState(page);
  check(await page.evaluate(() => location.hash) === '#/mood' && st?.n === '6 / 8' && await ringOn(page, '.mood-top'), `MOOD のタブを押しても、グラフの手順にならない（${JSON.stringify(st)}）`);
  await next(); await tapHole(); st = await tourState(page);
  check(await page.evaluate(() => location.hash) === '#/more' && st?.n === '8 / 8' && st.next === 'DONE' && st.text.includes(last) && await ringOn(page, '.view .acc'), `MORE のタブを押しても、最後の手順にならない・文がちがう（${JSON.stringify(st)}）`);
  await snap('tour-8');
  await next();
  check(await page.evaluate(() => location.hash) === '#/' && !(await tourState(page)) && !(await page.evaluate(() => document.getElementById('app').inert)), 'DONE で HOME にもどらない・ツアーが残る');
  check(await page.evaluate(() => localStorage.getItem('paratrail-tour')) === 'done', 'DONE のあと、見た印がない');
}
async function tourFlow(browser, lang) {
  const { ctx, page } = await newPage(browser, 'demo', lang, { tour: true });
  const snap = snapper(page, `tour-${lang}`);
  const check = (ok, msg) => { if (!ok) errors.push(`[tour/${lang}] ${msg}`); };
  const ja = lang === 'ja';
  // 開いたすぐはロード画面（紺の地に飛行機と名前）。最初の画面を描いたら消えて、それからツアー
  await page.goto(BASE, { waitUntil: 'commit' });
  const splash = await page.waitForSelector('#splash', { state: 'attached', timeout: 5000 }).then(() => page.evaluate(() => ({
    bg: getComputedStyle(document.getElementById('splash')).backgroundColor, plane: document.querySelector('#splash .splash-plane')?.getAttribute('src'),
    word: document.querySelector('#splash .splash-word')?.textContent, hidden: document.getElementById('splash').getAttribute('aria-hidden') }))).catch(() => null);
  check(splash?.bg === 'rgb(22, 32, 79)' && splash.plane === 'assets/plane.svg' && splash.word === 'Paratrail' && splash.hidden === 'true', `開いたすぐにロード画面がない（${JSON.stringify(splash)}）`);
  await page.waitForSelector('.tour', { timeout: 8000 }).catch(() => null);
  check(!(await page.locator('#splash').count()), 'ツアーが出たのに、ロード画面が残っている');
  await tourWalk(page, check, snap, { lang, last: ja ? '相手が書いたもの・なおしたものには NEW! がつきます。' : 'Anything your partner adds or changes gets a NEW! mark.' });
  // 開きなおしても、もう出ない
  await page.reload(); await page.waitForTimeout(2000);
  check(!(await tourState(page)) && await page.locator('.tabbar').count() === 1, '終えたのに、開きなおすとまたツアーが出る');
  // 設定から、もう一度（HOME にもどって、はじめから）。Esc で閉じる
  const again = async () => { await go(page, '#/more/settings'); await page.waitForTimeout(500); await page.locator('button', { hasText: 'TAKE THE TOUR' }).click(); await page.waitForTimeout(600); };
  await go(page, '#/more/settings'); await page.waitForTimeout(500);
  check(await page.locator('.srow', { hasText: 'TAKE THE TOUR' }).count() === 1, '設定に TAKE THE TOUR がない');
  await snap('settings-guide');
  await again();
  let st = await tourState(page);
  check(await page.evaluate(() => location.hash) === '#/' && st?.n === '1 / 8', `TAKE THE TOUR で、HOME のはじめからにならない（${JSON.stringify(st)}）`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check(!(await tourState(page)) && !(await page.evaluate(() => document.getElementById('app').inert)), 'Esc でツアーが閉じない');
  // SKIP でも閉じる（途中の画面のまま）
  await again(); await page.locator('.tour-btns .btn').click(); await page.waitForTimeout(400);
  await page.locator('.tour-btns .link', { hasText: 'SKIP' }).click(); await page.waitForTimeout(300);
  check(!(await tourState(page)) && await page.evaluate(() => location.hash) === '#/', 'SKIP でツアーが閉じない');
  await ctx.close();
}
// ログインあり：最初の画面（名前・ふたりの場所を作る・招待コード）のあいだは出さない。START でふだんの画面になったら出る。
// 相手がまだいないので、最後の文は招待コードの場所（SETTINGS）
async function tourLiveFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja', { tour: true });
  const snap = snapper(page, 'tour-live');
  const check = (ok, msg) => { if (!ok) errors.push(`[tour/live] ${msg}`); };
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} }); });
  await page.goto(BASE); await page.waitForTimeout(1500);
  check(!(await tourState(page)) && await page.locator('.apple-btn').count() === 1, 'ログインの画面で、ツアーが出た');
  await signIn(page, 'zqxsolo', 'ok', APPLE_NAME); await page.waitForTimeout(1200);
  await page.locator('.welcome-form input').fill('zqxそろ'); await page.locator('.welcome-form button[type=submit]').click(); await page.waitForTimeout(800);
  await page.locator('.welcome-choices .btn').first().click(); await page.waitForTimeout(400);
  await page.locator('.welcome input.month-native').fill('2024-06-28'); await page.waitForTimeout(200);
  await page.locator('.welcome-go .btn').click(); await page.waitForTimeout(1200);
  check(!(await tourState(page)) && await page.locator('.invite-code').count() === 1, '招待コードの画面で、ツアーが出た');
  await page.locator('.welcome-go .btn', { hasText: 'START' }).click(); await page.waitForTimeout(1500);
  check(!(await page.locator('.welcome').count()), 'START を押しても、最初の画面のまま');
  await tourWalk(page, check, snap, { lang: 'ja', last: '招待コードは SETTINGS からいつでも送れます。' });
  await ctx.close();
}

// 運営者からのお知らせ（www/js/announce.js）：一度だけ出る・閉じた印は端末に残る・古い順に1つずつ・設定からもう一度読める。
// 書きかけ・ほかの窓・ツアーのあいだは出ない。書きかけのお知らせ・期間の外・お試しモードでは出ない
async function announceFlow(browser) {
  const check = (ok, msg) => { if (!ok) errors.push(`[announce] ${msg}`); };
  const row = (n, o = {}) => ({ id: `aaaaaaaa-0000-4000-8000-00000000000${n}`, published: true, starts_at: `2026-11-2${n}T00:00:00.000Z`, ends_at: null,
    title_ja: `zqx題${n}`, body_ja: `zqx文${n}\nhttps://example.com/zqx${n}`, title_en: `zqxTitle${n}`, body_en: `zqxBody${n}`, title_ko: '', body_ko: '', ...o });
  const ROWS = [row(2), row(1), row(3, { published: false }), row(4, { starts_at: '2026-12-20T00:00:00.000Z' }), row(5, { ends_at: '2026-11-26T00:00:00.000Z' })];
  const put = (page, rows) => page.addInitScript((rows) => { window.__seed.announcements = rows; }, rows);
  const pop = (page) => page.locator('dialog.ask[open]');
  const title = async (page) => (await pop(page).count() ? pop(page).locator('.ask-title').textContent() : null);
  const ok = async (page) => { await pop(page).locator('.btn').click(); await page.waitForTimeout(500); };
  {
    const { ctx, page } = await newPage(browser, 'live', 'ja');
    await put(page, ROWS);
    const snap = snapper(page, 'announce');
    await page.goto(BASE); await page.waitForTimeout(1200);
    check(!(await pop(page).count()), 'ログインの前に出た');
    await signIn(page); await page.waitForSelector('.tabbar', { timeout: 8000 }); await page.waitForTimeout(2600);
    check(await title(page) === 'zqx題1', `はじめに、いちばん古いお知らせが出ない（${await title(page)}）`);
    check((await pop(page).locator('.ask-kicker').textContent()).includes('運営者') && await pop(page).locator('.ask-text a').getAttribute('href') === 'https://example.com/zqx1', '運営者からの印・リンクがない');
    await snap('first', 100);
    await page.mouse.click(195, 20); await page.waitForTimeout(400); check(await title(page) === 'zqx題1', '窓の外側をタップしたら、お知らせが閉じた');
    await ok(page); check(await title(page) === 'zqx題2', `つづけて、次のお知らせが出ない（${await title(page)}）`);
    await ok(page); await page.waitForTimeout(2300);
    check(!(await pop(page).count()), `書きかけ・期間の外のお知らせが出た（${await title(page)}）`);
    // 設定からもう一度読める（出ているものだけ・新しい順）
    await go(page, '#/more/settings'); await page.waitForTimeout(500); await openSet(page, 'announce');
    check((await page.locator('.announce-item h3').allTextContents()).join() === 'zqx題2,zqx題1', '設定のお知らせの一覧がちがう');
    await snap('settings', 100); await closeSet(page);
    // 開きなおしても、もう出ない
    await page.reload(); await page.waitForTimeout(1200); await signIn(page); await page.waitForSelector('.tabbar', { timeout: 8000 }); await page.waitForTimeout(2600);
    check(!(await pop(page).count()), `一度見たお知らせが、また出た（${await title(page)}）`);
    await ctx.close();
  }
  {   // 英語・長い文：窓が画面に入りきる。開いたあとに出したお知らせも、表に戻ったときに読む。シートが開いているあいだは待つ
    const { ctx, page } = await newPage(browser, 'live', 'en');
    await page.goto(BASE); await page.waitForTimeout(1200); await signIn(page); await page.waitForSelector('.tabbar', { timeout: 8000 });
    await go(page, '#/more/settings'); await page.waitForTimeout(500); await openSet(page, 'lang');
    const front = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.evaluate((r) => window.__fake.tables.announcements.push(r), row(1, { body_en: 'zqx long line of text for the notice. '.repeat(90) }));
    await front(); await page.waitForTimeout(400);
    check(await page.evaluate(async () => (await import('/js/announce.js')).announcementList()) === null, '10 分たたないのに、また読んだ');
    await page.clock.setFixedTime(new Date('2026-11-28T10:11:00+09:00')); await front(); await page.waitForTimeout(400);
    check(await page.evaluate(async () => (await import('/js/announce.js')).announcementList()?.length) === 1, '表に戻っても、お知らせを読みなおさない');
    check(await page.locator('.lowsheet[open]').count() && !(await pop(page).count()), 'シートの上にお知らせが出た');
    await closeSet(page); await page.waitForTimeout(2600);
    check(await title(page) === 'zqxTitle1', `シートを閉じても出ない（${await title(page)}）`);
    const fit = await page.evaluate(() => { const c = document.querySelector('.ask-card').getBoundingClientRect(), b = document.querySelector('.ask-card .btn').getBoundingClientRect(), t = document.querySelector('.ask-text'); return { in: c.top >= 0 && c.bottom <= innerHeight && b.bottom <= c.bottom, scroll: t.scrollHeight > t.clientHeight }; });
    check(fit.in && fit.scroll, `長い文で、窓が画面に入りきらない（${JSON.stringify(fit)}）`);
    await snapper(page, 'announce-en')('long', 100);
    await ctx.close();
  }
  {   // ツアーが先。読めないときは、だまって次の機会に
    const { ctx, page } = await newPage(browser, 'live', 'ja', { tour: true });
    await put(page, [row(1)]);
    await page.goto(BASE); await page.waitForTimeout(1200); await signIn(page); await page.waitForSelector('.tour', { timeout: 8000 }); await page.waitForTimeout(2600);
    check(!(await pop(page).count()), 'ツアーの上にお知らせが出た');
    await page.locator('.tour .link').click(); await page.waitForTimeout(2600);
    check(await title(page) === 'zqx題1', 'ツアーのあとに、お知らせが出ない');
    await ctx.close();
  }
  {
    const { ctx, page } = await newPage(browser, 'demo', 'ja');
    await put(page, [row(1)]);
    await page.goto(BASE); await page.waitForTimeout(3500); check(!(await pop(page).count()), 'お試しモードで出た');
    await go(page, '#/more/settings'); await page.waitForTimeout(400); check(!(await page.locator('[data-row=announce]').count()), 'お知らせがないのに、設定に行が出た');
    await ctx.close();
  }
}

// 「訳がおかしいところを知らせる」（www/js/report.js）：言語・版・さっきの画面がつく・空と上限のエラー・お試しモードはサポートのページへ・書いた文はログに残らない
async function reportFlow(browser) {
  const check = (ok, msg) => { if (!ok) errors.push(`[report] ${msg}`); };
  const box = (page, i) => page.locator('.lowsheet textarea').nth(i);
  const send = async (page) => { await page.locator('.report-form button[type=submit]').click(); await page.waitForTimeout(600); };
  const LABEL = { ja: '訳がおかしいところを知らせる', en: 'Report a translation problem', ko: '어색한 번역 알리기' };
  for (const lang of ['ja', 'en', 'ko']) {
    const { ctx, page } = await newPage(browser, 'live', lang);
    const snap = snapper(page, `report-${lang}`);
    await page.goto(BASE); await page.waitForTimeout(1200); await signIn(page); await page.waitForSelector('.tabbar', { timeout: 8000 });
    for (const hash of ['#/map', '#/more/like', '#/more', '#/more/settings']) { await go(page, hash); await page.waitForTimeout(400); }
    check((await page.locator('.sfoot [data-row=report]').textContent()) === LABEL[lang], `${lang}：設定のいちばん下にリンクがない`);
    await openSet(page, 'report'); await snap('sheet', 100);
    const over = await page.evaluate(() => { const b = document.querySelector('.low-body'); return b.scrollWidth > b.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth; });
    check(!over, `${lang}：シートが横にはみ出す`);
    await send(page);
    check((await page.locator('.report-form .err').textContent()).length > 5 && !(await page.evaluate(() => window.__fake.reports.length)), `${lang}：空のまま送れた`);
    await box(page, 0).fill('  zqx-wrong-text  '); await box(page, 1).fill('zqx-better'); await send(page);
    const got = await page.evaluate(() => window.__fake.reports);
    check(got.length === 1 && got[0].lang === lang && got[0].wrong === 'zqx-wrong-text' && got[0].better === 'zqx-better' && got[0].version === 'web' && got[0].screens === 'home > map > more/like > more', `${lang}：送った中身がちがう（${JSON.stringify(got)}）`);
    check(!(await page.locator('.lowsheet[open]').count()) && await page.locator('dialog.ask[open]').count() === 1, `${lang}：送ったあとに、シートが閉じてお礼が出ない`);
    await snap('thanks', 100); await page.locator('dialog.ask[open] .btn').click(); await page.waitForTimeout(400);
    if (lang === 'ja') {
      // 送れなかった：書いた文は残り、英語の原文は出ない。つながったら送れる
      await openSet(page, 'report'); check(await box(page, 0).inputValue() === '', '送ったあとも、前の文が残っている');
      await box(page, 0).fill('zqx-second');
      await page.evaluate(() => { window.__fake.offline = true; }); await send(page);
      check((await page.locator('.report-form .err').textContent()).includes('もう一度') && await box(page, 0).inputValue() === 'zqx-second', '送れなかったときの知らせがない・書いた文が消えた');
      await page.evaluate(() => { window.__fake.offline = false; const r = window.__fake.reports; while (r.length < 20) r.push({ ...r[0] }); }); await send(page);
      check((await page.locator('.report-form .err').textContent()).includes('明日'), '1日の上限の知らせが出ない'); await snap('limit', 100);
      await page.evaluate(() => { window.__fake.reports.length = 1; }); await send(page);
      check(await page.evaluate(() => window.__fake.reports.length) === 2, 'つながっても送れない');
      await page.locator('dialog.ask[open] .btn').click(); await page.waitForTimeout(300);
      check(!(await page.evaluate(async () => (await import('/js/log.js')).logText())).includes('zqx-'), '書いた文がログに残っている');
    }
    await ctx.close();
  }
  const { ctx, page } = await newPage(browser, 'demo', 'ja');
  await page.goto(BASE); await page.waitForTimeout(2500); await go(page, '#/more/settings'); await page.waitForTimeout(400); await openSet(page, 'report');
  check(!(await page.locator('.lowsheet textarea').count()) && (await page.locator('.lowsheet a.link').getAttribute('href')).endsWith('/ja/support.html#report'), 'お試しモードで、サポートのページへのリンクが出ない');
  await snapper(page, 'report-demo')('sheet', 100);
  await ctx.close();
}

// 画面に出すエラーの文（js/errors.js）と、上の行のロゴの位置。ログインあり
//  ・サーバーやブラウザの英語の原文は画面に出さない（ログには残す）。自分で書いた文（said）はそのまま出す
//  ・ロゴは、左の「戻る」があってもなくても画面のまんなか
async function errorTextFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  const check = (ok, msg) => { if (!ok) errors.push(`[error text] ${msg}`); };
  const logo = async (where) => {
    const off = await page.evaluate(() => { const r = document.querySelector('.nav .word')?.getBoundingClientRect(); return r ? (r.left + r.right) / 2 - document.documentElement.clientWidth / 2 : null; });
    check(off !== null && Math.abs(off) <= 1, `${where}：ロゴがまんなかにない（ずれ ${off}px）`);
  };
  await page.goto(BASE); await page.waitForTimeout(1500);
  await logo('ログイン');
  await signIn(page); await page.waitForSelector('.tabbar', { timeout: 8000 });
  for (const hash of ['#/map', '#/more', '#/more/like', '#/more/settings', '#/more/settings/log']) { await go(page, hash); await page.waitForTimeout(500); await logo(hash); }
  const shown = async (make) => {
    await page.evaluate(async (src) => {
      const { act } = await import('/js/shell.js'), { said } = await import('/js/errors.js');
      const e = src === 'raw' ? new Error('new row violates row-level security policy') : said('zqx自分で書いた理由');
      await act(() => { throw e; });
    }, make);
    await page.waitForTimeout(300);
    const text = await page.locator('dialog.ask').textContent();
    await page.locator('dialog.ask .btn').click(); await page.waitForTimeout(400);
    return text;
  };
  const raw = await shown('raw'), mine = await shown('said');
  check(!raw.includes('row-level') && raw.includes('もう一度ためしてください'), `サーバーの英語の原文が画面に出た（${raw}）`);
  check(mine.includes('zqx自分で書いた理由'), `自分で書いた理由が出ない（${mine}）`);
  check(await page.evaluate(() => (localStorage.getItem('paratrail-log') || '').includes('row-level')), 'エラーの原文がログに残っていない');
  await ctx.close();
}

// 下のタブ（www/js/tabs.js）：まんなかの2つを設定でえらぶ。タブにないものは MORE に入り、タブにしたものは MORE から出る。
const tabNames = (page) => page.evaluate(() => [...document.querySelectorAll('.tabbar a')].map((a) => a.textContent + (a.classList.contains('on') ? '*' : '') + (a.classList.contains('has-new') ? '!' : '')).join(' '));
const rowNames = (page) => page.evaluate(() => [...document.querySelectorAll('.acc > li .en')].map((e) => e.textContent).join(' '));
// ウィジェットに渡すもの（www/js/widget.js）：1日ごとの数字と文・写真えらび・写真ごとの「出す・出さない」・サインアウトと解除で消す
async function widgetFlow(browser) {
  const check = (ok, msg) => { if (!ok) errors.push(`[widget] ${msg}`); };
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  await page.addInitScript(fakeCapacitor);
  page.setDefaultTimeout(5000);
  const logs = []; page.on('console', (m) => logs.push(m.text()));
  const snap = snapper(page, 'widget');
  const W = () => page.evaluate(() => { const { summary, files, saves, turns, clears } = window.__native.widgets; return { summary, files: Object.keys(files), saves, turns, clears }; });
  // 続けて描いたときに1回にまとめる分（1.2 秒）と、置き終わるのを待つ
  const settle = async () => { await page.waitForTimeout(1400); await page.evaluate(async () => (await import('/js/widget.js')).widgetIdle()); };
  const redraw = () => page.evaluate(async () => { await (await import('/js/shell.js')).refresh(); });
  await page.goto(BASE); await page.waitForTimeout(900);
  // それぞれちがう写真にして、出してはいけないもの（自分だけの写真・Wikipedia の写真・行きたいところ・好きなもの）も混ぜる
  await page.evaluate(() => {
    const f = window.__fake.tables, one = f.entries.find((e) => e.section === 'hero'), dir = one.photo.slice(0, one.photo.lastIndexOf('/'));
    let n = 0; for (const e of f.entries) if (e.photo) e.photo = `${dir}/zqx${++n}.jpg`;
    const add = (o) => f.entries.push({ ...f.entries[0], id: `zqx-${++n}`, title: '', body: '', date: null, more_photos: null, photo: `${dir}/zqx${n}.jpg`, ...o });
    add({ section: 'secret', title: 'zqx秘密', photo: `secret/${dir}/zqx${n}.jpg` });
    add({ id: 'zqx-wiki', title: 'zqx百科', photo_credit: { by: 'zqx', license: 'CC BY 4.0' } });
  });
  await signIn(page); await page.waitForTimeout(700); await settle();
  let w = await W(), s = w.summary;
  check(!!s, 'まとめを置いていない');
  if (!s) { await ctx.close(); return; }
  const n = Math.round((Date.UTC(2026, 10, 28) - Date.UTC(2024, 5, 28)) / 864e5), day = (d) => JSON.stringify(s.days[d]);
  check(day('2026-11-28') === JSON.stringify({ n, say: `ふたりで${n}日`, next: '2年5ヶ月', what: '2年5ヶ月', on: '2026.11.28', left: '今日' }), `今日の分がちがう（${day('2026-11-28')}）`);
  check(day('2026-11-29') === JSON.stringify({ n: n + 1, say: `ふたりで${n + 1}日`, next: 'クリスマスまで', what: 'クリスマス', on: '2026.12.24', left: 'あと25日' }), `あしたの分がちがう（${day('2026-11-29')}）`);
  check(s.days['2027-06-28']?.next === '3周年' && Object.keys(s.days).length === 400 && s.start === '2024-06-28', `先の日の分がちがう（${day('2027-06-28')}）`);
  check(s.fromOne === false, `数え方が入っていない（${s.fromOne}）`);
  const titles = (l) => l.map((x) => x.title).sort().join();
  check(titles(s.random) === ',,手編みのマフラー,江ノ島の水族館', `ランダムの写真がちがう（${titles(s.random)}）`);
  check(!s.pinned.length && /^b-[0-9a-f]{24}\.jpg$/.test(s.back || '') && w.files.length === 5 && w.files.includes(s.back), `置いた写真がちがう（${w.files.length}・${s.back}）`);
  check(/^#[0-9A-F]{6}$/i.test(s.colors.pink) && s.colors.navy === '#16204F', '色がちがう');
  const size = await page.evaluate(async (f) => { const b = await (await fetch(`data:image/jpeg;base64,${window.__native.widgets.files[f]}`)).blob(); return b.type + (await createImageBitmap(b)).width; }, s.back);
  check(/^image\/jpeg\d+$/.test(size), `JPEG でない（${size}）`);
  // 変わっていなければ、もう一度は置かない
  await redraw(); await settle(); check((await W()).saves === w.saves, '変わっていないのに、また置いた');
  // ランダムの写真は、アプリを開いたときに1回だけ次の組にする。画面を描いただけでは変えず、表に戻ったらもう一度
  check(w.turns === 1 && (await W()).turns === 1, `開いたときの、写真の入れかえがちがう（${w.turns}・${(await W()).turns}）`);
  await page.evaluate(() => window.__native.fire('resume')); await settle();
  { const x = await W(); check(x.turns === 2 && x.saves === w.saves, `表に戻ったときの、写真の入れかえがちがう（${x.turns}・${x.saves}）`); }
  // 写真ごとのえらび方：固定用 → 出さない
  const idOf = (t) => page.evaluate((x) => window.__fake.tables.entries.find((e) => e.title === x).id, t);
  const open = async (id) => { await page.evaluate(async (x) => { (await import('/js/entries.js')).openDetail(x); }, id); await page.waitForTimeout(400); };
  await open(await idOf('江ノ島の水族館')); await page.locator('.widget-link').click(); await page.waitForTimeout(400);
  check(await page.locator('[data-widget=auto]').getAttribute('aria-pressed') === 'true', 'はじめが「おまかせ」でない');
  await page.locator('[data-widget=pin]').click(); await snap('sheet', 300); await settle();
  s = (await W()).summary; check(titles(s.pinned) === '江ノ島の水族館' && s.pinned[0].date === '2024.08.11', `固定用に入らない（${titles(s.pinned)}）`);
  await page.locator('[data-widget=hide]').click(); await settle();
  w = await W(); s = w.summary; check(!s.pinned.length && !titles(s.random).includes('江ノ島') && w.files.length === 4, `「出さない」にしても残った（${titles(s.random)}・${w.files.length}）`);
  await closeSet(page); await page.locator('dialog.detail .x').click(); await page.waitForTimeout(300);
  for (const [t, what] of [['zqx百科', 'Wikipedia の写真'], ['抹茶ラテ', '好きなもの'], ['zqx秘密', '自分だけの写真']]) {
    await open(await idOf(t)); check(!(await page.locator('.widget-link').count()), `${what}に、ウィジェットのリンクが出た`); await page.locator('dialog.detail .x').click(); await page.waitForTimeout(300);
  }
  // HOME の左の写真を出さないようにしたら、右の写真になる
  const back = s.back;
  await page.locator('.slot.a').click(); await page.waitForTimeout(400); await snap('viewer', 200);
  await page.locator('dialog.viewer .widget-link').click(); await page.waitForTimeout(400); await page.locator('[data-widget=hide]').click(); await settle();
  s = (await W()).summary; check(s.back && s.back !== back, `HOME の左の写真を「出さない」にしても、うしろの写真が変わらない（${s.back}・${back}・${JSON.stringify(await page.evaluate(() => localStorage.getItem('paratrail-widget')))}）`);
  await closeSet(page); await page.locator('dialog.viewer .x').click(); await page.waitForTimeout(300);
  // 設定の行（置き方）と、英語
  await go(page, '#/more/settings'); await page.waitForTimeout(400); await openSet(page, 'widget'); await snap('settings', 200);
  await openSet(page, 'lang'); await page.locator('.lowsheet .chip', { hasText: 'ALL ENGLISH' }).click(); await closeSet(page); await settle();
  s = (await W()).summary; check(s.days['2026-11-29'].left === 'in 25 days' && s.days['2026-11-29'].next === 'クリスマス', `英語にしても、文が変わらない（${JSON.stringify(s.days['2026-11-29'])}）`);
  // 写真を置けなくても、日数は出る。次のときにもう一度ためす
  await page.evaluate(() => { const w = window.__native.widgets; w.fail = true; w.files = {}; }); await page.evaluate(() => { const e = window.__fake.tables.entries.find((x) => x.title === '手編みのマフラー'); e.title = 'zqxマフラー'; });
  await redraw(); await settle(); w = await W();
  check(w.summary.back === null && !w.summary.random.length && w.summary.days['2026-11-28'].n === n, '写真を置けないとき、まとめがちがう');
  await page.evaluate(() => { window.__native.widgets.fail = false; }); await redraw(); await settle(); w = await W();
  check(w.summary.back && titles(w.summary.random) === ',zqxマフラー', `写真を、次のときに置きなおさない（${titles(w.summary.random)}）`);
  // サインアウトで消える（置いている途中でも残らない）。同じ人が戻ったら、また出て、「出さない」は覚えている
  await redraw(); await page.evaluate(async () => { const { store } = await import('/js/state.js'); await store.signOut(); await (await import('/js/shell.js')).start(); }); await settle();
  w = await W(); check(w.clears >= 1 && !w.summary && !w.files.length, `サインアウトしても残った（${w.files.length}）`);
  await signIn(page); await page.waitForTimeout(700); await settle();
  s = (await W()).summary; check(s && !titles(s.random).includes('江ノ島'), '戻ったら出ない・「出さない」を忘れた');
  // 解除で消える
  await page.evaluate(() => { window.__fake.tables.couple_members.forEach((m) => { m.left_at = '2026-11-28T00:00:00Z'; }); });
  await redraw().catch(() => {}); await settle(); w = await W();
  check(!w.summary && !w.files.length, '解除しても残った');
  check(!logs.some((l) => /^widget/.test(l) && /zqx|江ノ島|マフラー|\.jpg/.test(l)), 'ログに、写真の題や名前が出た');
  check(logs.some((l) => /^widget: \d+ photos/.test(l)), 'ログに枚数が出ていない');
  await ctx.close();
}
async function tabsFlow(browser) {
  const { ctx, page } = await newPage(browser, 'demo', 'ja');
  await page.addInitScript(fakeCapacitor);
  const snap = snapper(page, 'tabs');
  const check = (ok, msg) => { if (!ok) errors.push(`[tabs] ${msg}`); };
  const is = async (want, msg, get = tabNames) => { const got = await get(page); check(got === want, `${msg}（${got}）`); };
  const back = () => page.locator('.nav a').textContent().catch(() => null);
  const at = (hash) => page.evaluate((h) => location.hash === h, hash);
  await page.goto(BASE); await page.waitForTimeout(900);
  await is('Days* Places Mood More', 'はじめのタブがちがう');
  await go(page, '#/more'); await page.waitForTimeout(500);
  await is('Likes Gifts Values Dislikes Days Secret Inbox Settings', 'MORE の行がちがう', rowNames);
  // 設定でえらぶ：先にえらんでいたほうが抜ける。書きかけの名前は消えない。Preferences にも入る
  await go(page, '#/more/settings'); await page.waitForTimeout(500);
  const chip = (name) => page.locator('.tab-chips .chip', { hasText: name });
  const draft = page.locator('.lowsheet input[type=text]'), now = () => page.locator('[data-row=tabs] .sval').textContent();
  await openSet(page, 'name'); await draft.fill('zqx書きかけ');
  await openSet(page, 'tabs'); check(await now() === 'PLACES・MOOD', `行に、今のタブが出ない（${await now()}）`);
  await chip('MOOD').click(); await is('Days Places Mood More*', 'もうタブにあるものを押したら、変わった');
  await chip('LIKES').click(); await is('Days Mood Likes More*', 'LIKES をえらんでも、下のタブが変わらない');
  check(await chip('LIKES').getAttribute('aria-pressed') === 'true' && await chip('PLACES').getAttribute('aria-pressed') === 'false', 'えらんだものの印がちがう');
  check(await now() === 'MOOD・LIKES', `えらんでも、行の今の値が変わらない（${await now()}）`);
  check(await page.evaluate(() => window.__native.prefs['paratrail-tabs']) === '["mood","like"]', 'えらんだタブが Preferences に入らない');
  await snap('settings', 200);
  await openSet(page, 'name'); check(await draft.inputValue() === 'zqx書きかけ', 'タブを変えたら、書きかけの名前が消えた');
  await closeSet(page);
  // MORE：LIKES が出て、PLACES が入る。PLACES の画面からは MORE へ戻れる
  await go(page, '#/more'); await page.waitForTimeout(500);
  await is('Gifts Values Dislikes Days Secret Places Inbox Settings', 'タブを変えたあとの MORE の行がちがう', rowNames);
  await snap('more');
  await page.locator('a.acc-head', { hasText: 'Places' }).click(); await page.waitForTimeout(900);
  check(await at('#/map') && await back() === '← MORE', `タブにない PLACES から MORE に戻れない（${await back()}）`);
  await is('Days Mood Likes More*', 'タブにない PLACES で、MORE のタブが光らない');
  // LIKES のタブ：ボードの画面 → VIEW ALL → LIKES に戻る
  await page.locator('.tabbar a', { hasText: 'Likes' }).click(); await page.waitForTimeout(600);
  await is('Days Mood Likes* More', 'LIKES のタブが光らない');
  check(await at('#/board/like') && await page.locator('.board-tab .cork-grid .pol').count() > 3 && await back() === null, 'LIKES のタブに、ボードが出ない');
  await snap('board');
  await page.locator('.acc-all').click(); await page.waitForTimeout(500);
  check(await at('#/more/like') && await back() === '← LIKES', `LIKES の一覧から、タブに戻れない（${await back()}）`);
  await is('Days Mood Likes* More', 'LIKES の一覧で、LIKES のタブが光らない');
  await page.locator('.nav a').click(); await page.waitForTimeout(400);
  check(await at('#/board/like'), '← LIKES で、ボードの画面にもどらない');
  // 開きなおしても残る。ツアーは、タブになっているものだけを回る（PLACES がないので6つ）
  await page.reload(); await page.waitForTimeout(900);
  await is('Days Mood Likes* More', '開きなおすと、えらんだタブが残っていない');
  await go(page, '#/more/settings'); await page.waitForTimeout(400);
  await page.locator('button', { hasText: 'TAKE THE TOUR' }).click(); await page.waitForTimeout(700);
  let st = await tourState(page);
  check(st?.n === '1 / 6', `タブにない画面が、ツアーに入っている（${st?.n}）`);
  await page.locator('.tour-btns .btn').click(); await page.waitForTimeout(400); await page.locator('.tour-btns .btn').click(); await page.waitForTimeout(500);
  check(await ringOn(page, '.tabbar a[href="#/mood"]'), 'PLACES がないとき、ツアーが次に MOOD のタブを光らせない');
  await page.locator('.tour-hole').click(); await page.waitForTimeout(800); st = await tourState(page);
  check(st?.n === '4 / 6' && st.text.includes('SETTINGS でほかのタブに変えられます'), `MOOD の説明に、タブを変えられることが出ない（${JSON.stringify(st)}）`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // タブから外したら、前のボードの場所は MORE の下の一覧へ。控えがおかしいときは、はじめの2つ
  await page.evaluate(() => localStorage.setItem('paratrail-tabs', '["map","values"]'));
  await go(page, '#/board/like'); await page.waitForTimeout(400);
  check(await at('#/more/like') && await back() === '← MORE', 'タブから外した LIKES のボードの場所が、一覧へ行かない');
  await go(page, '#/board/values'); await page.waitForTimeout(400);
  await is('Days Places Values* More', 'VALUES のタブが光らない'); await snap('board-values');
  for (const bad of ['["map"]', '["map","map"]', '["map","zqx"]', '{"0":"map"}', 'zqx']) {
    await page.evaluate((v) => localStorage.setItem('paratrail-tabs', v), bad);
    await go(page, '#/more'); await page.waitForTimeout(150); await go(page, '#/'); await page.waitForTimeout(250);
    await is('Days* Places Mood More', `控えがおかしい（${bad}）のに、はじめのタブにならない`);
  }
  await ctx.close();
  // NEW の点は、そのものがいる所に出る：LIKES がタブなら LIKES に、PLACES がタブになければ MORE に（行には NEW）
  const live = await newPage(browser, 'live', 'ja');
  await live.page.addInitScript(() => localStorage.setItem('paratrail-tabs', '["mood","like"]'));
  await live.page.goto(BASE); await live.page.waitForTimeout(900); await signIn(live.page); await live.page.waitForSelector('.tabbar', { timeout: 8000 });
  const add = (id, section, title) => live.page.evaluate((row) => window.__fake.partnerInsert('entries', row),
    { id: `cccccccc-0000-4000-8000-00000000000${id}`, couple_id: C1, section, category: section === 'like' ? '食べ物' : null, title, body: '', date: null, lat: null, lng: null, photo: null, author: U2, created_at: '2026-11-28T00:30:00.000Z' });
  await go(live.page, '#/more/settings'); await add(1, 'like', 'zqxたこ焼き'); await live.page.waitForTimeout(1500);
  let dots = await tabNames(live.page); check(dots === 'Days Mood Likes! More*', `相手が LIKES に足したときの点がちがう（${dots}）`);
  await add(2, 'wish', 'zqx行きたい'); await live.page.waitForTimeout(1500);
  dots = await tabNames(live.page); check(dots === 'Days Mood Likes! More*!', `タブにない PLACES に足したときの点がちがう（${dots}）`);
  await go(live.page, '#/more'); await live.page.waitForTimeout(500);
  const chips = await live.page.evaluate(() => [...document.querySelectorAll('.acc > li')].filter((l) => l.querySelector('.newchip')).map((l) => l.querySelector('.en').textContent).join());
  check(chips === 'Places', `NEW のつく行がちがう（${chips}）`);
  await live.ctx.close();
}

// ライセンスの画面（設定のいちばん下）と、はじめの言語・地図のはじめの場所（端末に合わせる。設計書 §8.8）
async function licenseFlow(browser, lang) {
  const { ctx, page } = await newPage(browser, 'demo', lang);
  const snap = snapper(page, `licenses-${lang}`);
  const check = (ok, msg) => { if (!ok) errors.push(`[licenses ${lang}] ${msg}`); };
  await page.goto(BASE); await page.waitForTimeout(900); await go(page, '#/more/settings'); await page.waitForTimeout(400);
  await page.locator('.sfoot a', { hasText: 'LICENSES' }).click(); await page.waitForSelector('.lic', { timeout: 5000 });
  const want = JSON.parse(fs.readFileSync(path.join(root, 'vendor/licenses/index.json'), 'utf8'));
  check(await page.locator('.lic').count() === want.length, `一覧の数がちがう（${await page.locator('.lic').count()}／${want.length}）`);
  await snap('list', 200);
  const one = page.locator('.lic', { hasText: 'jszip' }); await one.locator('summary').click(); await page.waitForTimeout(500);
  const text = await one.locator('.lic-text').textContent();
  check(text.includes('Copyright (c) 2009') && !text.includes('GENERAL PUBLIC'), 'JSZip の全文（MIT だけ）が出ない');
  await snap('open', 200);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '長い行で、画面が横にはみ出す');
  await page.locator('.nav a').click(); await page.waitForTimeout(300); check(page.url().endsWith('#/more/settings'), '設定に戻れない');
  await ctx.close();
}
async function deviceFlow(browser) {
  const check = (ok, msg) => { if (!ok) errors.push(`[device] ${msg}`); };
  for (const [locale, saved, want] of [['ja-JP', '', 'ja'], ['en-US', '', 'en'], ['ko-KR', '', 'ko'], ['fr-FR', '', 'en'], ['en-US', 'ja', 'ja']]) {
    const { ctx, page } = await newPage(browser, 'demo', 'ja', { locale, zone: 'America/New_York' });
    if (saved) await page.addInitScript((v) => localStorage.setItem('paratrail-lang', v), saved);
    await page.goto(BASE); await page.waitForTimeout(700);
    check(await page.evaluate(() => document.documentElement.lang) === want, `端末が ${locale}・設定が「${saved || 'まだ'}」のとき、${want} にならない`);
    if (locale === 'en-US' && !saved) {
      // 場所の記録がなければ、時間帯のあたりから。1つでもあれば、そのあたりから
      const start = () => page.evaluate(async () => (await import('/js/places.js')).startAt());
      check(Math.abs((await start()).at.lat - 35.4872) < 0.1, `記録のあるところから始まらない（${JSON.stringify(await start())}）`);
      await page.evaluate(() => localStorage.removeItem('paratrail-demo')); await page.reload(); await page.waitForTimeout(700);
      check(Math.abs((await start()).at.lng + 75) < 20, `記録がないとき、端末の地域から始まらない（${JSON.stringify(await start())}）`);
      await go(page, '#/more/settings'); await page.waitForTimeout(400);
      check(await page.locator('.set-me').textContent() === 'You' && await page.locator('.pair-name').textContent() === 'Partner', 'お試しモードの名前が、その言語になっていない');
    }
    await ctx.close();
  }
}

// PLACES と場所えらび（mapkit.js・places.js・pages/map.js）。地図は代役（fake-mapkit.js）。
// さがしてえらんだ場所は Place ID だけを保存し、座標はどこにも残さない（Apple の規約。docs/phase3.md）
async function mapFlow(browser, lang) {
  const { ctx, page } = await newPage(browser, 'live', lang);
  const snap = snapper(page, `places-${lang}`);
  const check = (ok, msg) => { if (!ok) errors.push(`[places ${lang}] ${msg}`); };
  const L = (ja, en) => (lang === 'en' ? en : ja);
  const PLACES = [
    { id: 'PZQXTOWER1', name: 'タワー', sub: '港区', lat: 35.658611, lng: 139.745411 }, { id: 'PZQXTOWER2', name: 'タワー前', sub: '港区', lat: 35.661222, lng: 139.731122 },
    { id: null, name: 'タワー通り1丁目', sub: '港区', lat: 35.671133, lng: 139.761133 }, { id: 'PZQXFAR', name: '遠い海', sub: 'LA', lat: 34.011344, lng: -118.491344 }];
  await page.addInitScript((p) => { window.__places = p; }, PLACES);
  const asked = () => page.evaluate(() => (window.__mapsAsked || []).splice(0));
  const maps = () => page.evaluate(() => (window.mapkit?.maps || []).length);
  const view = () => page.evaluate(() => { const m = window.mapkit.maps.at(-1); return [m.center.latitude, m.center.longitude, m.cameraDistance].map((x) => +x.toFixed(3)).join(); });
  const pins = () => page.locator('.big-map .pin-box').count();
  const row = (title) => page.evaluate((t) => window.__fake.tables.entries.find((e) => e.title === t), title);
  const places = async () => { await go(page, '#/'); await page.waitForTimeout(250); await go(page, '#/map'); await page.waitForTimeout(700); };
  await page.goto(BASE); await page.waitForTimeout(900); await signIn(page); await page.waitForSelector('.tabbar', { timeout: 8000 });
  check(!(await page.evaluate(() => !!window.mapkit)), '地図をひらく前から、Apple の地図を読んでいる');

  /* トークンがとれないときは知らせて、次にひらいたら出る */
  await page.evaluate(() => { window.__fake.failOnce = new Set(['maps-token']); });
  await go(page, '#/map'); await page.waitForTimeout(700);
  check((await page.locator('.big-map').textContent()).includes(L('地図を読みこめませんでした', "Couldn't load the map")), 'トークンがとれないとき、地図が出ないわけが出ない');
  await places();
  const first = await pins();
  check(first > 0 && await maps() === 1, `次にひらいても、地図が出ない（ピン ${first}）`);
  check(!(await asked()).length, 'Place ID の記録がないのに、場所を引いている');

  /* 相手がさがしてえらんだ場所（Place ID だけ）：まとめて1回で引いて、ピンを出す。なくなった場所は「地図なし」 */
  for (const [i, place_id] of ['PZQXTOWER1', 'PZQXFAR', 'PZQXGONE'].entries()) {
    await page.evaluate((r) => window.__fake.partnerInsert('entries', r), { id: `dddddddd-0000-4000-8000-00000000000${i}`, couple_id: C1, section: 'place', category: null, title: `ID の場所${i}`, body: '', date: null, lat: null, lng: null, place_id, photo: null, author: U2, created_at: `2026-11-28T00:3${i}:00.000Z` });
  }
  await page.waitForTimeout(1500); await places();
  let a = (await asked()).filter((x) => x.ids);
  check(a.length === 1 && a[0].ids.length === 3 && a[0].lang === lang, `Place ID を、まとめて1回で引いていない（${JSON.stringify(a)}）`);
  check(await pins() === first + 2, `引いた場所のピンが出ない（${await pins()}）`);
  const small = (t) => page.locator('.lrow', { hasText: t }).locator('small').textContent();
  check((await small('ID の場所2')).includes(L('地図なし', 'no pin')) && !(await small('ID の場所0')).includes(L('地図なし', 'no pin')), 'なくなった場所だけに「地図なし」が出ていない');
  await snap('pins', 300);
  await places(); check(!(await asked()).length, 'ひらくたびに、同じ場所を引いている');
  // Apple のロゴとボタンは、見出しにも凡例にもかからない（隠さない決まり）
  const box = (s) => page.locator(s).first().boundingBox();
  const [logo, zoom, leg, head] = [await box('.big-map .mk-logo'), await box('.big-map .mk-zoom-control'), await box('.legend'), await box('.places-top > .head')];
  check(logo.y + logo.height <= leg.y && zoom.y + zoom.height <= leg.y && zoom.y >= head.y + head.height, 'Apple のロゴかボタンが、凡例や見出しにかかっている');

  /* ピンの吹き出し：ピンの上に出て、引っぱっている途中もついてくる。地図か同じピンをタップすると閉じる */
  await page.locator('.places-top > .chips .chip.wish').click(); await page.waitForTimeout(700);
  const pin = page.locator('.big-map .pin-box').first(), pop = page.locator('.mpop-bubble');
  const gap = async () => { const p = await pin.boundingBox(), b = await pop.boundingBox(); return [Math.round(p.x - b.x), Math.round(p.y - b.y)].join(); };
  await pin.click(); await page.waitForTimeout(400);
  check(await pop.isVisible(), 'ピンをタップしても、吹き出しが出ない');
  const g0 = await gap(), m = await box('.big-map'), y = leg.y - 60;
  await page.mouse.move(m.x + 250, y); await page.mouse.down(); await page.mouse.move(m.x + 235, y - 12, { steps: 4 }); await page.waitForTimeout(80);
  check(await gap() === g0, `引っぱっている途中、吹き出しがピンからずれる（${g0} → ${await gap()}）`);
  await page.mouse.up(); await page.waitForTimeout(200);
  check(await pop.isVisible(), '地図を動かしただけで、吹き出しが閉じた');
  await page.mouse.click(m.x + 60, y); await page.waitForTimeout(150); check(!(await pop.isVisible()), '地図をタップしても、吹き出しが閉じない');
  await pin.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(150); check(await pop.isVisible(), 'ピンを Enter で押せない');
  await pin.click(); await page.waitForTimeout(150); check(!(await pop.isVisible()), '同じピンをもう一度タップしても、閉じない');
  // 動かしたあとは、はなれて戻っても同じところ。はなれたら地図をかたづける
  const v0 = await view(); await go(page, '#/more'); await page.waitForTimeout(400);
  check(await maps() === 0, `画面をはなれても、地図が残っている（${await maps()}）`);
  await go(page, '#/map'); await page.waitForTimeout(700);
  check(await view() === v0 && await maps() === 1, `はなれて戻ると、見ていたところが変わる（${v0} → ${await view()}）`);
  await page.locator('.places-top > .chips .chip').first().click(); await page.waitForTimeout(500);

  /* 場所えらび：書いた名前でさがす。勝手にはえらばない。えらぶと Place ID だけを保存する */
  const add = page.locator('.addbox'), status = add.locator('[role=status]'), hit = add.locator('.geo-hit');
  const title = async (t) => { await add.locator('.field input[type=text]').first().fill(t); };
  const pick = async () => { await add.locator('button', { hasText: 'PICK ON MAP' }).click(); await page.waitForTimeout(700); };
  const save = async () => { await add.locator('button[type=submit]').click(); await page.waitForTimeout(1200); };
  const SET = L('場所をえらんであります', 'Location set');
  await asked(); await title('タワー'); await pick();
  a = await asked();
  check(a.length === 1 && a[0].q === 'タワー' && !a[0].near, `書いた名前でさがしていない・広く見ているのに近くを送っている（${JSON.stringify(a)}）`);
  check(await hit.count() === 3 && await add.locator('.pin-num').count() === 3 && await add.locator('.geo-hit.on').count() === 0 && !(await status.textContent()).includes(SET), 'さがしただけで、勝手にえらんでいる（か、候補が出ない）');
  await snap('search', 200);
  await add.locator('.pin-num').nth(1).click({ force: true }); await page.waitForTimeout(300);
  check(await hit.nth(1).getAttribute('aria-pressed') === 'true' && (await status.textContent()).includes(SET), '地図の番号のピンで、えらべない');
  await snap('picked', 200); await title('タワーの思い出'); await save();
  let r = await row('タワーの思い出');
  check(r?.place_id === 'PZQXTOWER2' && r.lat === null && r.lng === null, `Place ID だけを保存していない（${JSON.stringify(r)}）`);
  check(!(await asked()).filter((x) => x.ids).length, 'えらんだばかりの場所を、もう一度引いている');
  check(await page.locator('.big-map .pin-box', { hasText: 'タワーの思い出' }).count() === 1, 'えらんだ場所のピンが、PLACES に出ない');

  /* 保存できない場所（Place ID なし）は動くだけ。タップして置くと座標を保存する。2回目は、見ているところの近くをさがす */
  await title('自分のピン'); await pick();
  check((await status.textContent()).includes(L('見つかりませんでした', 'Not found')), '見つからないときの文が出ない');
  await asked(); await add.locator('.search-row input').fill('タワー通り'); await add.locator('.search-row button').click(); await page.waitForTimeout(400);
  await hit.first().click(); await page.waitForTimeout(300);
  const note = add.locator('.geo-note');
  check((await note.textContent()).includes(L('「タワー通り1丁目」は、このままでは保存できません', "can't be saved as is")), 'Place ID のない場所をえらんだのに、わけが出ない');
  check(await add.locator('.geo-hit.on, .pin-num.on, .map.pick .pin.place').count() === 0 && !(await status.textContent()).includes(SET), 'Place ID のない場所なのに、えらんだ印が付く');
  await snap('no-id');
  await add.locator('button[type=submit]').click(); await page.waitForTimeout(500);
  check((await add.locator('.err').allTextContents()).join().includes(L('場所がまだ決まっていません', "isn't set yet")) && !(await row('自分のピン')), 'ピンを置いていないのに、だまって保存した');
  await asked(); await add.locator('.search-row input').fill('タワー'); await add.locator('.search-row input').press('Enter'); await page.waitForTimeout(400);
  a = await asked(); check(Math.abs(a[0]?.near?.lat - 35.671) < 0.05, `見ているところの近くを送っていない（${JSON.stringify(a)}）`);
  await add.locator('.map.pick').click({ position: { x: 60, y: 60 } }); await page.waitForTimeout(300);
  check(await add.locator('.geo-hit.on, .pin-num.on').count() === 0 && await add.locator('.pin.place').count() === 1 && (await status.textContent()).includes(SET), '地図をタップしても、置けない（か、前にえらんだ印が残る）');
  check(await note.textContent() === '', 'ピンを置いたのに、保存できないわけが残っている');
  await save(); r = await row('自分のピン');
  check(r?.place_id === null && Math.abs(r.lat - 35.66) < 0.05 && Math.abs(r.lng - 139.745) < 0.05, `タップした場所の座標が保存されない（${JSON.stringify([r?.lat, r?.lng, r?.place_id])}）`);

  /* なおす：前の場所が出て、CLEAR で消せる。1日の上限に届いたら、そう出る */
  await openRow(page, 'タワーの思い出'); await page.waitForTimeout(400); await page.locator('dialog.detail[open] button', { hasText: 'EDIT' }).first().click(); await page.waitForTimeout(400);
  const dlg = page.locator('dialog.modal[open]').last();
  check((await dlg.locator('[role=status]').first().textContent()).includes(SET), 'なおす画面で、場所がえらんであることが出ない');
  await dlg.locator('button', { hasText: 'PICK ON MAP' }).click(); await page.waitForTimeout(500);
  check(await dlg.locator('.map.pick .pin.place').count() === 1, 'なおす画面の地図に、今の場所のピンが出ない');
  await page.evaluate(() => { window.__mapsFull = true; });
  await dlg.locator('.search-row input').fill('海'); await dlg.locator('.search-row button').click(); await page.waitForTimeout(300);
  check((await dlg.locator('[role=status]').first().textContent()).includes(L('回数をこえました', 'search limit')), '上限に届いたことが出ない');
  await page.evaluate(() => { window.__mapsFull = false; });
  await dlg.locator('button', { hasText: 'CLEAR' }).click(); await submit(page); await page.waitForTimeout(1200);
  r = await row('タワーの思い出'); check(r.place_id === null && r.lat === null, `CLEAR しても、場所が消えない（${JSON.stringify([r.place_id, r.lat])}）`);

  /* 「行った！」で場所を足す：自分の「行きたいところ」でも、相手のでも、場所が残ってピンが出る */
  for (const [who, name, i] of [[U1, '自分の行きたい', 8], [U2, '相手の行きたい', 9]]) {
    await page.locator('dialog[open] .x').click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(300);
    await page.evaluate((r) => window.__fake.partnerInsert('entries', r), { id: `dddddddd-0000-4000-8000-00000000000${i}`, couple_id: C1, section: 'wish', category: null, title: name, body: '', date: null, lat: null, lng: null, place_id: null, photo: null, author: who, created_at: `2026-11-28T00:4${i}:00.000Z` });
    await page.waitForTimeout(1500); await places();
    await openRow(page, name); await page.waitForTimeout(400); await page.locator('dialog.detail[open] button', { hasText: 'BEEN THERE' }).click(); await page.waitForTimeout(400);
    const went = page.locator('dialog.modal[open]').last();
    await went.locator('button', { hasText: 'PICK ON MAP' }).click(); await page.waitForTimeout(600);
    await went.locator('.search-row input').fill('タワー'); await went.locator('.search-row button').click(); await page.waitForTimeout(400);
    await went.locator('.geo-hit').first().click(); await page.waitForTimeout(300);
    await submit(page); await page.waitForTimeout(1500); r = await row(name);
    check(r?.section === 'place' && r.place_id === 'PZQXTOWER1', `${name}：「行った！」で足した場所が残らない（${JSON.stringify([r?.section, r?.place_id, r?.lat])}）`);
    await places(); check(await page.locator('.big-map .pin-box', { hasText: name }).count() === 1, `${name}：「行った！」のあと、ピンが出ない`);
  }
  /* バックアップの中の Place ID も戻る */
  await page.locator('dialog[open] .x').click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(300);
  await go(page, '#/more/settings'); await page.waitForTimeout(400); await openSet(page, 'backup');
  const file = page.waitForEvent('filechooser'); await page.locator('.lowsheet button', { hasText: 'RESTORE' }).click();
  await (await file).setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ moods: [], comments: [], entries: [
    { id: 'eeeeeeee-0000-4000-8000-000000000001', couple_id: C1, author: U1, section: 'place', title: '戻した場所', body: '', date: null, category: null, lat: null, lng: null, place_id: 'PZQXTOWER1', photo: null, created_at: '2026-10-01T00:00:00.000Z' }] })) });
  await page.waitForTimeout(500); await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(1200);
  r = await row('戻した場所'); check(r?.place_id === 'PZQXTOWER1', `バックアップから、Place ID が戻らない（${JSON.stringify(r)}）`);

  /* さがした場所の座標・住所は、端末のどこにも残さない */
  const kept = await page.evaluate(async () => {
    const out = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })];
    for (const { name } of await indexedDB.databases()) {
      const db = await new Promise((ok) => { const q = indexedDB.open(name); q.onsuccess = () => ok(q.result); });
      for (const s of db.objectStoreNames) out.push(JSON.stringify(await new Promise((ok) => { const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => ok(q.result); })));
      db.close();
    }
    return out.join(' ');
  });
  check(!/35\.6586|139\.7454|35\.6612|139\.7311|34\.0113|118\.4913|遠い海|zqxmaptoken/.test(kept), 'さがした場所の座標か名前（かトークン）が、端末に残っている');
  // 出したあとで Apple に断られたら、わけを出す
  await places(); await page.evaluate(() => window.mapkit.refuse()); await page.waitForTimeout(100);
  check((await page.locator('.big-map').textContent()).includes(L('地図を読みこめませんでした', "Couldn't load the map")), 'Apple に断られたのに、わけが出ない');
  await ctx.close();
}

// アプリの画面を、本物の Apple の地図で動かす（GitHub Actions の「Music check」から。ONLY=map）。
// MAPKIT_TOKEN がなければ代役で流れるので、代役と本物が同じようにふるまうかも分かる。
// 記録・場所さがしは代役のデータ。トークンは出さない
async function realMapFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  const snap = snapper(page, 'realmap');
  const say = (s) => console.log(`[map] ${s}`);
  const check = (ok, msg) => { say(`${ok ? 'OK' : 'NG'} ${msg}`); if (!ok) errors.push(`[map] ${msg}`); };
  const settle = process.env.MAPKIT_TOKEN ? 3500 : 300;
  await page.addInitScript(({ t, p }) => { window.__mapToken = t; window.__places = p; }, { t: process.env.MAPKIT_TOKEN || '', p: [
    { id: 'PZQXTOWER1', name: 'タワー', sub: '港区', lat: 35.658611, lng: 139.745411 }, { id: 'PZQXTOWER2', name: 'タワー前', sub: '港区', lat: 35.661222, lng: 139.731122 },
    { id: 'PZQXFAR', name: '遠い海', sub: 'LA', lat: 34.011344, lng: -118.491344 }] });
  await page.goto(BASE); await page.waitForTimeout(900); await signIn(page); await page.waitForSelector('.tabbar', { timeout: 8000 });
  await page.evaluate((r) => window.__fake.partnerInsert('entries', r), { id: 'dddddddd-0000-4000-8000-000000000000', couple_id: C1, section: 'place', category: null, title: 'ID の場所', body: '', date: null, lat: null, lng: null, place_id: 'PZQXFAR', photo: null, author: U2, created_at: '2026-11-28T00:30:00.000Z' });
  await page.waitForTimeout(1200);
  const box = (s) => page.locator(s).first().boundingBox();
  // ピンの足もとが、地図のいう場所にあるか（いちばん大きいずれ、px）
  const off = () => page.evaluate(() => { const m = window.mapkit.maps.at(-1); return Math.max(...m.annotations.map((a) => {
    const r = a.element.getBoundingClientRect(), p = m.convertCoordinateToPointOnPage(a.coordinate), middle = r.height < 40;
    return Math.hypot(r.left + r.width / 2 + scrollX - p.x, (middle ? r.top + r.height / 2 : r.bottom) + scrollY - p.y);
  })); });
  const inside = () => page.evaluate(() => { const b = document.querySelector('.big-map').getBoundingClientRect(), leg = document.querySelector('.legend').getBoundingClientRect().top, head = document.querySelector('.places-top > .head').getBoundingClientRect().bottom;
    const r = [...document.querySelectorAll('.big-map .pin-box')].map((e) => e.getBoundingClientRect()); return [r.length, r.filter((x) => x.left >= b.left && x.right <= b.right && x.top >= head - 1 && x.bottom <= leg + 1).length]; });
  await go(page, '#/map'); await page.waitForSelector('.big-map .pin-box', { timeout: 20000 }); await page.waitForTimeout(settle);
  const [n, seen] = await inside();
  check(n > 2 && seen === n, `ピンが全部、見えるところに入る（日本とロサンゼルス。${seen}/${n}）`);
  check(await off() < 2, `ピンの足もとが場所と合う（ずれ ${(await off()).toFixed(1)}px）`);
  // ロゴ・規約のリンク・ズームボタンは、この入れ物の中に出る（中身は外から読めない）。見出しにも凡例にもかからないか
  const leg = await box('.legend'), top = await box('.places-top > .head'), ctl = await box('.big-map .mk-controls-container');
  check(ctl.height > 100 && ctl.y >= top.y + top.height - 1 && ctl.y + ctl.height <= leg.y + 1, `ロゴとボタンの入れ物が、見出しと凡例のあいだに入る（${Math.round(ctl.y)}〜${Math.round(ctl.y + ctl.height)}／${Math.round(top.y + top.height)}〜${Math.round(leg.y)}）`);
  await snap('all');
  // しぼりこむと1つの場所に寄る → 吹き出し → 引っぱってもついてくる
  await page.locator('.places-top > .chips .chip.wish').click(); await page.waitForTimeout(settle);
  const pin = page.locator('.big-map .pin-box').first(), pop = page.locator('.mpop-bubble');
  const gap = async () => page.evaluate(() => { const p = document.querySelector('.big-map .pin-box').getBoundingClientRect(), b = document.querySelector('.mpop-bubble').getBoundingClientRect(); return [p.x - b.x, p.y - b.y].map(Math.round); });
  const pb = await pin.boundingBox();
  await page.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2); await page.waitForTimeout(500);
  check(await pop.isVisible(), 'ピンをタップすると、吹き出しが出る');
  await snap('bubble');
  const g0 = await gap(), y = leg.y - 60;
  await page.mouse.move(250, y); await page.mouse.down(); await page.mouse.move(235, y - 14, { steps: 6 }); await page.waitForTimeout(120);
  const g1 = await gap(); check(Math.hypot(g0[0] - g1[0], g0[1] - g1[1]) <= 3 && (await pin.boundingBox()).x !== pb.x, `引っぱっている途中も、吹き出しがついてくる（${g0} → ${g1}）`);
  await page.mouse.up(); await page.waitForTimeout(settle);
  await page.mouse.click(60, y); await page.waitForTimeout(700); check(!(await pop.isVisible()), '地図をタップすると閉じる');
  const view = () => page.evaluate(() => { const m = window.mapkit.maps.at(-1); return [m.center.latitude, m.center.longitude, m.cameraDistance]; });
  const v0 = await view(); await go(page, '#/more'); await page.waitForTimeout(500);
  check(await page.evaluate(() => window.mapkit.maps.length) === 0, '画面をはなれると、地図がかたづく');
  await go(page, '#/map'); await page.waitForTimeout(settle); const v1 = await view();
  check(Math.abs(v0[0] - v1[0]) < 0.002 && Math.abs(v0[1] - v1[1]) < 0.002 && Math.abs(v0[2] / v1[2] - 1) < 0.02, `戻ると、見ていたところのまま（${v0.map((x) => x.toFixed(3))} → ${v1.map((x) => x.toFixed(3))}）`);
  // 場所えらび
  const add = page.locator('.addbox'), status = add.locator('[role=status]');
  await add.locator('.field input[type=text]').first().fill('タワー'); await add.locator('button', { hasText: 'PICK ON MAP' }).click(); await page.waitForTimeout(settle);
  await add.locator('.map.pick').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  check(await add.locator('.pin-num').count() === 2 && await off() < 2, `候補の番号が、場所の上に出る（ずれ ${(await off()).toFixed(1)}px）`);
  const nb = await add.locator('.pin-num').nth(1).boundingBox(); await page.mouse.click(nb.x + 13, nb.y + 13); await page.waitForTimeout(settle);
  check((await status.textContent()).includes('場所をえらんであります') && await add.locator('.geo-hit.on').count() === 1, '番号をタップしてえらべる');
  await snap('pick');
  const mb = await add.locator('.map.pick').boundingBox();
  await page.evaluate(() => { const m = window.mapkit.maps.at(-1); window.__seen = []; for (const n of ['single-tap', 'double-tap', 'long-press', 'select', 'deselect']) m.addEventListener(n, () => window.__seen.push(n)); });
  await page.mouse.click(mb.x + 70, mb.y + 50); await page.waitForTimeout(settle);
  say(`タップの知らせ：${await page.evaluate(() => window.__seen.join())}・${await status.textContent()}・触ったもの ${await page.evaluate(([x, y]) => document.elementsFromPoint(x, y).slice(0, 6).map((e) => `${e.tagName}.${e.className?.baseVal ?? e.className}`).join(' < '), [mb.x + 70, mb.y + 50])}`);
  const put = await page.evaluate(() => { const e = document.querySelector('.map.pick .pin.place'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  check(put && Math.hypot(put[0] - mb.x - 70, put[1] - mb.y - 50) < 2 && await add.locator('.geo-hit.on').count() === 0, `タップしたところにピンが置ける（${put?.map((x) => x.toFixed(1))}／${[mb.x + 70, mb.y + 50]}）`);
  await ctx.close();
}

// HOME の写真を大きく見る画面：見る・変える・消す。相手の写真は消せず、変えても残る
async function heroFlow(browser, lang) {
  const { ctx, page } = await newPage(browser, 'live', lang);
  const snap = snapper(page, `hero-${lang}`);
  const check = (ok, msg) => { if (!ok) errors.push(`[hero ${lang}] ${msg}`); };
  const IMG = path.join(root, 'assets/tulip-pink.webp');
  await page.goto(BASE); await page.waitForTimeout(900); await signIn(page); await page.waitForSelector('.home .slot.a.has', { timeout: 8000 });
  const dlg = page.locator('dialog.viewer[open]'), btn = (t) => dlg.locator('.btn', { hasText: t }), confirm = page.locator('dialog.ask[open]');
  const db = () => page.evaluate(() => ({ rows: window.__fake.tables.entries.filter((e) => e.section === 'hero'), uploads: window.__fake.uploads }));
  const of = async (k, who) => (await db()).rows.filter((e) => e.category === k && e.author === who);
  const open = async (k) => { await page.locator(`.slot.${k}`).click(); await page.waitForTimeout(400); };
  const put = async (click) => { const fc = page.waitForEvent('filechooser'); await click(); await (await fc).setFiles(IMG); await page.waitForTimeout(700);
    await page.locator('dialog[open]').last().locator('button', { hasText: 'DONE' }).click(); await page.waitForTimeout(1200); };
  let picks = 0; page.on('filechooser', () => { picks++; });
  // 自分の写真：押したら大きく出るだけ（写真選びは出ない）。変える・消すができる
  await open('a'); await snap('mine');
  check(await dlg.count() === 1 && picks === 0, '写真を押したら、大きく見る画面にならない');
  check((await dlg.textContent()).includes('ao') && await btn('CHANGE').count() === 1 && await btn('DELETE').count() === 1, '自分の写真の画面がちがう');
  const fits = () => page.evaluate(() => { const d = document.querySelector('dialog.viewer'); return d.scrollWidth <= innerWidth && d.scrollHeight <= innerHeight; });
  check(await fits(), '大きく見る画面が、画面に入りきらない');
  check((await dlg.textContent()) === (lang === 'en' ? '×Added by aoCHANGEDELETE' : '×aoが入れた写真CHANGEDELETE'), `自分の写真の画面に、よけいな字がある（${await dlg.textContent()}）`);
  const x = await dlg.locator('.x').boundingBox(); check(x.width >= 44 && x.height >= 44, `× が小さい（${x.width}×${x.height}）`);
  await page.setViewportSize({ width: 320, height: 568 }); await page.waitForTimeout(200); check(await fits(), '小さい画面で、大きく見る画面が入りきらない');
  await page.setViewportSize({ width: 390, height: 844 });
  await btn('CHANGE').click(); await page.waitForTimeout(400);
  check(picks === 1 && await dlg.count() === 1, 'CHANGE で写真選びにならない（やめたら、大きく見る画面のまま）');
  await btn('DELETE').click(); await page.waitForTimeout(400); await confirm.locator('.btn.ghost').click(); await page.waitForTimeout(400);
  check((await of('a', U1)).length === 1 && await dlg.count() === 1, '消すのをやめたのに、消えた・閉じた');
  await dlg.locator('.x').click(); await page.waitForTimeout(400); check(await dlg.count() === 0, '× で閉じない');
  // 相手の写真：消すボタンがない。変えても相手の写真は残る
  await open('b'); await snap('partner');
  check((await dlg.textContent()).includes('haru') && await btn('DELETE').count() === 0 && await dlg.locator('.viewer-note').count() === 1, '相手の写真の画面がちがう');
  await put(() => btn('CHANGE').click());
  check(await dlg.count() === 0 && (await of('b', U2)).length === 1 && (await of('b', U1)).length === 1, '変えたあと、相手の写真が残っていない・画面が閉じない');
  // 自分の写真を消す：保存先の写真も消えて、相手の写真がまた出る
  const mine = (await of('b', U1))[0]?.photo;
  check(!!mine && (await db()).uploads.includes(mine), '変えた写真が送られていない');
  await open('b'); await btn('DELETE').click(); await page.waitForTimeout(400);
  check((await confirm.textContent()).includes('haru'), '消す前に、相手の写真がまた出ることを知らせない'); await snap('confirm');
  await confirm.locator('.btn.danger').click(); await page.waitForTimeout(1200);
  check(await dlg.count() === 0 && (await of('b', U1)).length === 0 && !(await db()).uploads.includes(mine), '消した写真が残っている');
  await open('b'); check((await dlg.textContent()).includes('haru') && await btn('DELETE').count() === 0, '自分の写真を消しても、相手の写真にもどらない');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400); check(await dlg.count() === 0, 'Esc で閉じない');
  // 見ているあいだに相手が入れても、見ている写真は変わらない（開いているあいだは描きなおさない決まり）。閉じると、相手の写真になる
  await open('a');
  await page.evaluate((row) => window.__fake.partnerInsert('entries', row), { id: 'cccccccc-0000-4000-8000-000000000009', couple_id: C1, section: 'hero', category: 'a', title: '', body: '', date: null, lat: null, lng: null, photo: `${C1}/${U2}/q.jpg`, author: U2, created_at: '2026-11-28T00:30:00.000Z' });
  await page.waitForTimeout(1000); await dlg.locator('.x').click();
  check(await page.waitForSelector('.slot.a.is-new', { timeout: 8000 }).then(() => true, () => false), '相手が入れた写真に、NEW がつかない');
  await open('a'); check((await dlg.textContent()).includes('haru') && await btn('DELETE').count() === 0, '相手が入れた写真に変わらない');
  await dlg.locator('.x').click(); await page.waitForTimeout(400);
  // 空の枠：今までどおり、すぐ写真選び
  await page.evaluate((id) => { const f = window.__fake, t = f.tables; t.entries = t.entries.filter((e) => e.section !== 'hero'); f.emit('entries', { id, couple_id: t.couples[0].id }, 'delete'); }, 'x');
  await page.waitForSelector('.slot.a:not(.has)', { timeout: 8000 }); const n = picks;
  await open('a'); check(picks === n + 1 && await dlg.count() === 0, '空の枠を押しても、写真選びにならない');
  await ctx.close();
}

// HOME の写真の入れかえ：送りおわるのを待たずに切りかわる。送っている途中で閉じても、開きなおせば続きから送る。
// 上限で送れなかったら、知らせて前の写真に戻る（前の写真は消えない）。編集の画面から、写真をえらびなおせる
async function heroSlowFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  const check = (ok, msg) => { if (!ok) errors.push(`[hero slow] ${msg}`); };
  const IMG = path.join(root, 'assets/tulip-pink.webp'), IMG2 = path.join(root, 'assets/tulip-blue.webp');
  await page.goto(BASE); await page.waitForTimeout(900); await signIn(page); await page.waitForSelector('.home .slot.a.has', { timeout: 8000 });
  const ed = page.locator('dialog.editor[open]'), viewer = page.locator('dialog.viewer[open]');
  const shown = () => page.locator('.slot.a').evaluate((b) => b.style.backgroundImage);
  const row = () => page.evaluate((u) => window.__fake.tables.entries.filter((e) => e.section === 'hero' && e.category === 'a' && e.author === u).map((e) => e.photo), U1);
  const uploads = () => page.evaluate(() => window.__fake.uploads);
  const pick = async () => { const fc = page.waitForEvent('filechooser'); await changeHero(page); await (await fc).setFiles(IMG); await ed.waitFor(); await page.waitForTimeout(400); };
  const done = () => ed.locator('button', { hasText: 'DONE' }).click();
  const before = await shown(), [old] = await row();

  // 送れない（上限）：知らせて、前の写真に戻る
  await pick();
  await page.evaluate(() => { window.__fake.beforeUpload = () => new Promise((ok) => { window.__go = ok; }); });
  await done(); await page.waitForTimeout(700);
  check(await shown() !== before && await viewer.count() === 0, 'DONE を押しても、送りおわるまで写真が切りかわらない');
  check((await row())[0] === old, '送りおわる前に、記録が変わっている');
  await page.evaluate(() => { window.__fake.beforeUpload = null; window.__go('new row violates row-level security policy'); });
  await page.waitForTimeout(1200);
  check(await page.locator('dialog.ask[open]').count() === 1, '送れなかったのに、知らせない');
  await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(500);
  check(await shown() === before && (await row())[0] === old, '送れなかったのに、前の写真に戻らない');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('paratrail-outbox') || '[]').length) === 0, '送れなかった分が、送る予定に残っている');

  // 編集の画面から、えらびなおす：直した位置は元に戻り、CANCEL ではなくそのまま DONE できる
  await pick();
  const size = () => ed.locator('.ed-canvas').evaluate((c) => c.toDataURL().length), first = await size();
  const again = page.waitForEvent('filechooser'); await ed.locator('button', { hasText: 'ANOTHER PHOTO' }).click(); await (await again).setFiles(IMG2); await page.waitForTimeout(600);
  check(await ed.count() === 1 && await size() !== first, 'ANOTHER PHOTO でえらんだ写真に変わらない');

  // 続けて2回入れかえても、最後の写真になる。送っている途中で閉じても、開きなおせば続きから送る
  await page.evaluate(() => { window.__fake.beforeUpload = () => new Promise((ok) => { window.__go = ok; }); });
  await done(); await page.waitForTimeout(700); const one = await shown();
  await pick(); await done(); await page.waitForTimeout(700); const two = await shown();
  check(one !== before && two !== one, '続けて入れかえると、写真が切りかわらない');
  const queued = await page.evaluate(() => JSON.parse(localStorage.getItem('paratrail-outbox') || '[]').map((o) => o.kind));
  check(queued.filter((k) => k === 'upload').length === 2 && queued.filter((k) => k === 'update').length === 2, `写真といっしょに、記録も端末にあずけていない（${queued}）`);
  await page.evaluate(() => { window.__fake.beforeUpload = null; window.__go(); });
  await page.waitForTimeout(2000);
  const now = await row(), up = await uploads();
  check(now.length === 1 && now[0] !== old && up.includes(now[0]), '最後の写真が記録に入っていない');
  check(!up.includes(old) && up.filter((n) => n.includes(U1) && !n.startsWith('secret/')).length === 1, `前の写真が片づいていない（${up}）`);
  check(await shown() === two, '送りおわったら、写真が変わった');
  await ctx.close();
}

// 一覧のカード（LIKES・GIFTS・DISLIKES・SECRET）：見るだけの形。押すと詳細がひらき、直す・消す・コメントはその中
async function cardsFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  const snap = snapper(page, 'cards');
  const check = (ok, msg) => { if (!ok) errors.push(`[cards] ${msg}`); };
  await page.goto(BASE); await page.waitForTimeout(900); await signIn(page); await page.waitForSelector('.tabbar', { timeout: 8000 });
  const card = (t) => page.locator('.card', { hasText: t }), dlg = page.locator('dialog.detail[open]');
  await page.evaluate(([U2, C1, U1]) => { const e = window.__fake.tables.entries, base = { body: '', date: null, lat: null, lng: null, photo: null, couple_id: C1, created_at: '2026-11-28T00:20:00.000Z' };
    e.push({ ...base, id: 'dddddddd-0000-4000-8000-000000000001', section: 'like', category: '食べ物', title: 'zqx相手の', author: U2 }, { ...base, id: 'dddddddd-0000-4000-8000-000000000002', section: 'like', category: '食べ物', title: 'zqx自分の', author: U1 },
      { ...base, id: 'dddddddd-0000-4000-8000-000000000003', section: 'secret', category: null, title: '', photo: `${C1}/${U1}/p.jpg`, author: U1, created_at: '2026-11-28T00:21:00.000Z' });
    window.__fake.emit('entries', { id: 'x', couple_id: C1 }); }, [U2, C1, U1]);
  await page.waitForTimeout(1200);
  for (const k of ['like', 'gift', 'dislike', 'secret']) {
    await go(page, `#/more/${k}`); await page.waitForTimeout(500);
    const r = await page.evaluate(() => ({ cards: document.querySelectorAll('.card').length, extra: [...document.querySelectorAll('.card button, .card details')].filter((b) => !b.matches('.card-open') && !b.closest('.song')).length, open: document.querySelectorAll('.card > .card-open').length }));
    check(r.cards > 0 && r.extra === 0 && r.open === r.cards, `${k} の一覧に、よけいなボタンがある（${JSON.stringify(r)}）`);
    await snap(k);
  }
  // 名前のない SECRET もひらける。ひとことの欄はない
  await page.locator('.card-open').first().click(); await page.waitForTimeout(400);
  check(await dlg.locator('.dtitle').count() === 0 && await dlg.locator('.talk').count() === 0 && await dlg.locator('button', { hasText: 'DELETE' }).count() === 1, '名前のない SECRET の詳細がちがう');
  await closeCard(page);
  // 相手の記録：直す・消すはない。ひとことはすぐ書けて、数がカードに出る（0 のときは出ない）
  await go(page, '#/more/like'); await page.waitForTimeout(500);
  check(await card('zqx相手の').locator('.card-talk').count() === 0, 'ひとことがないのに、数が出ている');
  await openCard(page, 'zqx相手の');
  check(await dlg.locator('button', { hasText: /EDIT|DELETE|ADD PHOTO/ }).count() === 0, '相手の記録に、直す・消すが出ている');
  await dlg.locator('.talk input').fill('zqxいいね'); await dlg.locator('.talk button[type=submit]').click(); await page.waitForTimeout(900); await snap('detail');
  await closeCard(page);
  check(await card('zqx相手の').locator('.card-talk').textContent() === '1' && await card('zqx相手の').locator('.card-talk').getAttribute('aria-label') === 'ひとこと 1件', 'ひとことの数がカードに出ない');
  // カードのどこを押してもひらく（字の上・下の数の上）。曲の再生は、詳細をひらかない
  const at = await card('zqx相手の').locator('.card-talk svg').boundingBox(); await page.mouse.click(at.x + 5, at.y + 5); await page.waitForTimeout(400);
  check(await dlg.count() === 1, 'カードの下のほうを押しても、ひらかない'); await closeCard(page);
  await card('Wonderwall').locator('.song button').first().click(); await page.waitForTimeout(400);
  check(await page.locator('dialog.modal[open] .song-pick').count() === 1 && await dlg.count() === 0, '曲の PICK A SONG を押しても、えらぶ画面がひらかない');
  await page.locator('dialog.modal[open] .x').click(); await page.waitForTimeout(350);
  // 自分の記録：写真を足す・直す・消すは詳細の中。消したら詳細も閉じる
  await openCard(page, 'zqx自分の'); check(await dlg.locator('button', { hasText: /^(ADD PHOTO|EDIT|DELETE)$/ }).count() === 3, '自分の記録の詳細に、写真を足す・直す・消すがそろっていない'); await snap('mine');
  await dlg.locator('button', { hasText: 'DELETE' }).click(); await page.waitForTimeout(400); await page.locator('dialog.ask[open] .btn.danger').click(); await page.waitForTimeout(1200);
  check(await dlg.count() === 0 && await card('zqx自分の').count() === 0, '消したのに、詳細か一覧に残っている');
  await ctx.close();
}

// 細工した中身（バックアップのファイル・相手の記録）で、画面の中のプログラムが動かないか。
// 戻すところ（backup-rows.js）で止まるかと、それをすりぬけて届いても画面（消印・気分のグラフ・曲のリンク）で動かないかを、別々に見る
async function tamperFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  const check = (ok, msg) => { if (!ok) errors.push(`[tamper] ${msg}`); };
  const bad = '"><img src=x onerror="window.__zqx=1">';
  const ran = () => page.evaluate(() => window.__zqx === 1 || !!document.querySelector('img[onerror]'));
  const look = async (when) => {
    for (const hash of ['#/', '#/mood', '#/more/like', '#/more/anniv']) { await go(page, hash); await page.waitForTimeout(700); check(!(await ran()), `${when}：${hash} で、日付に入れた HTML が動く`); }
  };
  await page.goto(BASE); await page.waitForTimeout(900); await signIn(page); await page.waitForTimeout(1200);
  /* 戻す：おかしな日付は空に、おかしな気分は入れない。オフラインでも（送るまえの分が画面に出るあいだも）動かない */
  const at = '2026-10-01T00:00:00.000Z';
  const E = (id, o) => ({ id: `eeeeeeee-0000-4000-8000-00000000000${id}`, author: U1, section: 'place', title: 'zqx戻した', body: '', date: null, category: null, lat: null, lng: null, photo: null, created_at: at, ...o });
  const M = (id, o) => ({ id: `eeeeeeee-0000-4000-8000-00000000010${id}`, user_id: U1, date: '2026-10-05', level: 3, note: '', shared: false, created_at: at, ...o });
  await page.evaluate(() => { window.__fake.offline = true; });
  await go(page, '#/more/settings'); await page.waitForTimeout(400); await openSet(page, 'backup');
  const file = page.waitForEvent('filechooser'); await page.locator('.lowsheet button', { hasText: 'RESTORE' }).click();
  await (await file).setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ comments: [],
    entries: [E(1, { date: `2026-10-02${bad}` })], moods: [M(1), M(2, { date: `2026-10-06${bad}` }), M(3, { date: '2026-10-07', level: bad })] })) });
  await page.waitForTimeout(600); await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(900);
  await look('戻したあと（オフライン）');
  await page.evaluate(() => { window.__fake.offline = false; window.dispatchEvent(new Event('online')); }); await page.waitForTimeout(1500);
  const back = await page.evaluate(() => { const t = window.__fake.tables; return [t.entries.filter((e) => e.title === 'zqx戻した').map((e) => e.date), t.moods.filter((m) => m.id.startsWith('eeeeeeee')).map((m) => m.date)]; });
  check(JSON.stringify(back) === JSON.stringify([[null], ['2026-10-05']]), `戻した中身がちがう（${JSON.stringify(back)}）`);
  /* すりぬけて届いた分：画面の側でも動かない（日付のうしろに - を入れて、日付としては読めるようにする。グラフの線はくずれない） */
  const slip = `-${bad}`;
  await page.evaluate(([rows, mood]) => { rows.forEach((r) => window.__fake.partnerInsert('entries', r)); window.__fake.partnerInsert('moods', mood); }, [[
    E(4, { title: 'zqx届いた', date: `2026-10-02${slip}`, author: U2 }),
    ...['javascript:window.__zqx=1', 'https://zqx.example/song/1', 'tel:0', 'https://music.apple.com.zqx.example/x', 'https://music.apple.com/jp/song/1'].map((url, i) => E(5 + i, { section: 'like', category: '曲', author: U2, title: `zqx曲${i}`, song: { provider: 'apple', id: `90${i}`, name: 'n', artist: 'a', url } })),
  ], M(4, { date: `2026-10-08${slip}` })]);
  await page.waitForTimeout(1500);
  await look('届いた分');
  await go(page, '#/mood'); await page.waitForTimeout(500);
  check(await page.locator('.mchart .pt[data-date="2026-10-05"][aria-label*="2026.10.05"]').count() === 1, '気分の点の日付・読み上げの名前がない');
  await go(page, '#/more/like'); await page.waitForTimeout(700);
  const links = await page.locator('.song-links a', { hasText: 'APPLE MUSIC' }).evaluateAll((l) => l.map((a) => a.getAttribute('href')).filter((u) => !u.includes('/search?')));
  check(JSON.stringify(links) === JSON.stringify(['https://music.apple.com/jp/song/1']), `曲のリンクに、Apple Music でないものが出ている（${JSON.stringify(links)}）`);
  await ctx.close();
}

// 曲（設計書 §8.4、docs/phase3.md の 9）：アプリの中（代役の MusicPlugin）と、ブラウザ（流せない）
async function songFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'ja');
  await page.addInitScript(fakeCapacitor);
  const snap = snapper(page, 'song-ja');
  const check = (ok, msg) => { if (!ok) errors.push(`[song] ${msg}`); };
  const dlg = page.locator('dialog[open]:not(.ask)');
  const played = () => page.evaluate(() => window.__native.music.calls.splice(0).join());
  const asked = () => page.evaluate(() => (window.__musicAsked || []).splice(0));
  const saved = (t) => page.evaluate((t) => window.__fake.tables.entries.find((e) => e.title === t)?.song, t);
  const music = (o) => page.evaluate((o) => Object.assign(window.__native.music, o), o);
  const state = (o) => page.evaluate((o) => window.__native.music.state(o), o);
  const told = async () => { const t = await page.locator('dialog.ask[open]').textContent({ timeout: 1500 }).catch(() => ''); if (t) await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(300); return t; };
  const close = async () => { await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300); };
  await page.goto(BASE); await page.waitForTimeout(900); await signIn(page); await page.waitForTimeout(1200);
  await page.evaluate(([C1, U1]) => { const base = { section: 'like', category: '曲', body: '', date: null, lat: null, lng: null, photo: null, couple_id: C1, author: U1, created_at: '2026-11-28T00:20:00.000Z' };
    const old = (id, name) => ({ id, name, artist: 'Oasis', art: 'https://img.example/old.jpg', preview: 'https://audio.example/old.m4a', url: 'https://music.apple.com/x', from: 'Apple Music' });
    window.__fake.tables.entries.push({ ...base, id: 'eeeeeeee-0000-4000-8000-000000000001', title: 'zqx前の', song: old(2, 'Wonderwall (Live)') },
      { ...base, id: 'eeeeeeee-0000-4000-8000-000000000002', title: 'zqx予備', song: { ...old(77, 'Zqx Deezer'), from: 'Deezer' } },
      { ...base, id: 'eeeeeeee-0000-4000-8000-000000000003', title: 'zqxほかの国', song: { provider: 'apple', id: '4', name: 'Elsewhere', artist: 'Zqx', url: 'https://music.apple.com/us/song/4', sf: 'us' } });
    window.__fake.emit('entries', { id: 'x', couple_id: C1 }); }, [C1, U1]);
  await page.waitForTimeout(1200);
  // 一覧：4つのカードの曲を、1回でまとめて引く。前の形（Apple Music）は番号で引ける。Deezer のもの・えらんでいないものは引かない
  await go(page, '#/more/like'); await page.waitForTimeout(900);
  const a1 = await asked();
  check(a1.length === 1 && a1[0].sf === 'jp' && [...a1[0].ids].sort().join() === '2,4', `一覧の曲の引き方がちがう（${JSON.stringify(a1)}）`);
  const inCard = (t) => page.locator('.card', { hasText: t }).locator('.song');
  check(await inCard('zqx前の').locator('img').getAttribute('src') === 'https://img.example/b/600x600bb.jpg', '前の形の曲に、引いたジャケットが出ない');
  check(await inCard('zqxほかの国').locator('.song-btn, img').count() === 0 && (await inCard('zqxほかの国').textContent()).includes('この国の'), 'この国で聴けない曲に、再生かジャケットが出ている');
  check(await inCard('zqx予備').locator('button').textContent() === 'PICK A SONG', 'Deezer の曲に PICK A SONG が出ない');
  await snap('list');
  // 試聴：流す → 進む → 止める → 続き → 終わる。押しただけでは許可を聞かない
  const btn = inCard('zqx前の').locator('.song-btn');
  await btn.click(); await page.waitForTimeout(300);
  check(await played() === 'play:2:url' && await btn.evaluate((b) => b.classList.contains('on')), '▶ で試聴が流れない');
  await state({ time: 15, duration: 30 });
  check(await inCard('zqx前の').locator('.song-bar i').evaluate((b) => b.style.width) === '50%', '進みぐあいの線が出ない');
  await btn.click(); await page.waitForTimeout(200); await btn.click(); await page.waitForTimeout(200);
  check(await played() === 'pause,resume', '止める・続きから、がちがう');
  await state({ playing: false, ended: true }); await page.waitForTimeout(100);
  check(!await btn.evaluate((b) => b.classList.contains('on')), '終わったのに、流れている見た目のまま');
  // 全曲：許可の窓 → 断った・契約がない・契約がある
  const full = inCard('zqx前の').locator('button', { hasText: 'FULL SONG' });
  await music({ after: { auth: 'authorized', full: true, region: 'us' } });
  await full.click(); await page.waitForTimeout(400);
  check(await played() === 'connect' && await full.isHidden() && (await inCard('zqx前の').textContent()).includes('全曲'), '許可したのに、全曲にならない');
  await asked(); await btn.click(); await page.waitForTimeout(300);
  const a2 = await asked();
  check(await played() === 'play:2:url' && a2[0]?.sf === 'us', `全曲：国を取りなおしていない（${JSON.stringify(a2)}）`);
  await state({ time: 60, duration: 240 });
  // 画面をはなれても、同じ曲の続き。別の曲を押したら入れかわる。流せない・試聴がないときは知らせる
  await music({ status: { auth: 'authorized', full: false, region: 'jp' }, fail: 'FAILED' });
  await state({ playing: false, ended: true }); await btn.click();
  check((await told()).includes('流せませんでした'), '流せなかったのに、知らせがない');
  await music({ fail: null }); await played();
  // 曲をえらぶ：さがす → 試聴 → PICK → 保存。ID と曲名だけが入る（ジャケット・試聴の URL は入らない）。写真の候補にもならない
  await asked(); await inCard('zqx予備').locator('button').click(); await page.waitForTimeout(400);
  await dlg.locator('.song-q').fill('Wonderwall'); await page.waitForTimeout(1100); await snap('pick');
  const rows = dlg.locator('.song-row');
  check(await rows.count() === 3 && await rows.first().locator('img').count() === 1, `候補がちがう（${await rows.count()}）`);
  await rows.nth(2).locator('.song-btn').click();
  check((await told()).includes('試聴がありません'), '試聴のない曲で、知らせがない');
  await rows.first().locator('.song-btn').click(); await page.waitForTimeout(300); await played();
  await rows.first().locator('.song-choose').click(); await page.waitForTimeout(400);
  check((await played()).includes('stop'), 'えらんだのに、試聴が止まらない');
  const arts = await dlg.locator('img[src*="img.example"]:visible').evaluateAll((l) => l.map((x) => x.closest('.song-chosen') ? 'song' : x.parentElement.className));
  check(arts.join() === 'song', `ジャケットが写真の候補に出ている（${arts}）`); await snap('picked');
  await submit(page); await page.waitForTimeout(900);
  const row = await saved('zqx予備');
  check(JSON.stringify(row) === JSON.stringify({ provider: 'apple', id: '1', name: 'Wonderwall', artist: 'Oasis', url: 'https://music.apple.com/jp/song/1', sf: 'us' }), `保存した中身がちがう（${JSON.stringify(row)}）`);
  // 上限に届いた・つながらない
  await inCard('Wonderwall Oasis').locator('button', { hasText: 'PICK A SONG' }).click(); await page.waitForTimeout(400);
  await page.evaluate(() => { window.__musicFull = true; });
  await dlg.locator('.song-q').fill('Wonderwall x'); await page.waitForTimeout(1000);
  check((await dlg.locator('.song-status').textContent()).includes('回数'), '上限に届いたときの字がちがう');
  await page.evaluate(() => { window.__musicFull = false; });
  // ためし聴きしたまま閉じたら止まる
  await dlg.locator('.song-q').fill('Wonderwall'); await page.waitForTimeout(1000);
  await rows.first().locator('.song-btn').click(); await page.waitForTimeout(300);
  check(await played() === 'play:1:url', '前に閉じた曲えらびのせいで、ためし聴きが止まる');
  await close(); await state({ time: 3, duration: 30 }); await page.waitForTimeout(100);
  { const p = await played(); check(p === 'stop', `閉じたのに、ためし聴きが止まらない（${p}）`); }
  // 詳細
  await openCard(page, 'zqx予備'); await page.waitForTimeout(400); check(await dlg.locator('.song-btn').count() === 1, '詳細に再生が出ない'); await snap('detail'); await close();
  // ボードの小さなボタン：詳細はひらかない
  await go(page, '#/more'); await page.waitForTimeout(300);
  for (const b of await page.locator('button.acc-head').all()) await b.click();
  await page.waitForTimeout(700); await played();
  await page.locator('.cork-board .pol', { hasText: 'zqx前の' }).locator('.song-play').click(); await page.waitForTimeout(400);
  check((await played()).startsWith('play:2') && await dlg.count() === 0, 'ボードの再生がちがう'); await snap('board');
  await ctx.close();
  // ブラウザ：流せないので、ボタンもジャケットも出さない（リンクだけ）
  const b = await newPage(browser, 'live', 'en', { locale: 'en-US' });
  await b.page.goto(BASE); await b.page.waitForTimeout(900); await signIn(b.page); await b.page.waitForTimeout(1200);
  await b.page.evaluate(() => { const e = window.__fake.tables.entries.find((x) => x.title === 'Wonderwall Oasis'); e.song = { provider: 'apple', id: '1', name: 'Wonderwall', artist: 'Oasis', url: 'https://music.apple.com/jp/song/1' }; window.__fake.emit('entries', { id: 'x', couple_id: e.couple_id }); });
  await b.page.waitForTimeout(1000); await go(b.page, '#/more/like'); await b.page.waitForTimeout(700);
  const s = b.page.locator('.card', { hasText: 'Wonderwall Oasis' }).locator('.song');
  check(await s.locator('button, img').count() === 0 && await s.locator('a').count() === 3, 'ブラウザなのに、再生かジャケットが出ている');
  await snapper(b.page, 'song-en')('browser');
  await b.ctx.close();
}

// ボード（js/cork.js）：動かしたことのあるボードに足したカードが、前からあるカードの下に隠れない。前からのカードも動かない
async function corkFlow(browser) {
  const { ctx, page } = await newPage(browser, 'demo', 'ja');
  const snap = snapper(page, 'cork');
  await page.addInitScript(() => localStorage.setItem('paratrail-tabs', '["mood","like"]'));   // LIKES のボードをタブに出す
  // 読みこみなおしても、足したものの ID が重ならないように（ふだんの代役は 1 から数えなおす）
  await page.addInitScript(() => { crypto.randomUUID = () => { const n = +(sessionStorage.getItem('__n') || 0) + 1; sessionStorage.setItem('__n', n); return `99999999-0000-4000-8000-${String(n).padStart(12, '0')}`; }; });
  const check = (ok, msg) => { if (!ok) errors.push(`[cork] ${msg}`); };
  const pol = (t) => page.locator('.cork-board .pol', { hasText: t });
  const open = async () => { await go(page, '#/board/like'); await page.waitForTimeout(900); };
  // どのカードも、見えている面積の8割より多くが、ほかのカードに隠れていない（点をならべて、いちばん上がだれかを見る）
  const seen = () => page.evaluate(() => { scrollTo(0, 0); return Object.fromEntries([...document.querySelectorAll('.cork-board .pol')].map((el) => {
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect(); let mine = 0, n = 0;
    for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const top = document.elementFromPoint(r.left + (r.width * i) / 10, r.top + (r.height * j) / 10); if (!top?.closest('.cork-board')) continue; n++; if (el.contains(top)) mine++; }
    return [el.querySelector('b').textContent, n ? Math.round((mine / n) * 100) : 0];
  })); });
  const spots = () => page.evaluate(() => { const g = document.querySelector('.cork-grid').getBoundingClientRect(); return Object.fromEntries([...document.querySelectorAll('.cork-board .pol')].map((el) => { const r = el.getBoundingClientRect(); return [el.querySelector('b').textContent, [r.left - g.left, r.top - g.top].map(Math.round)]; })); });
  const drag = async (t, dx, dy) => {
    await pol(t).scrollIntoViewIfNeeded(); await pol(t).click(); await page.waitForTimeout(250);
    const b = await pol(t).boundingBox(), [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(150);
    await page.locator('.cork-bar .done').click(); await page.waitForTimeout(150);
  };
  const add = async (title) => { await page.locator('.btn', { hasText: '+ ADD' }).first().click(); await page.waitForTimeout(400); await fillForm(page, { title, chip: '食べ物' }); await submit(page); await page.waitForTimeout(1000); };
  const still = (a, b) => Object.keys(a).filter((k) => !b[k] || Math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1]) > 3);
  await page.goto(BASE); await page.waitForTimeout(900); await open();
  // 何も動かしていないボードは、今までどおり：新しいものが左上
  await add('zqx一つめ');
  const first = await spots();
  check(first['zqx一つめ'][0] < 20 && first['zqx一つめ'][1] < 20, `動かしていないボードで、新しいカードが左上でない（${first['zqx一つめ']}）`);
  // 1枚動かしてから足す：左上は空いていない → 隠れないところへ。ほかは動かない。開きなおしても同じ
  await drag('zqx一つめ', 25, 30);
  const before = await spots();
  await add('zqx二つめ'); await add('zqx三つめ');
  const after = await spots(), s1 = await seen();
  check(!still(before, after).length, `足したら、前からあるカードが動いた（${still(before, after)}）`);
  check(s1['zqx二つめ'] >= 85 && s1['zqx三つめ'] >= 85, `足したカードが隠れている（${JSON.stringify(s1)}）`); await snap('added');
  await page.reload(); await page.waitForTimeout(900); await open();
  check(!still(after, await spots()).length, '開きなおすと、場所が変わる');
  // 前の版で覚えた並び（動かしたカードだけ覚えている）に、隠れているカードがあっても、出てくる
  await page.evaluate(() => { const l = JSON.parse(localStorage.getItem('paratrail-cork')), k = Object.keys(l.like); const big = k[0];
    localStorage.setItem('paratrail-cork', JSON.stringify({ like: { [big]: { x: 0, y: 0, k: 2, z: 5 } } })); });
  await page.reload(); await page.waitForTimeout(900); await open();
  const s2 = await seen(); check(Object.values(s2).every((v) => v >= 80), `前の版の並びで、隠れているカードがある（${JSON.stringify(s2)}）`); await snap('old-layout');
  // 段の数を決めたボード（右へ伸びる）
  await page.evaluate(() => { localStorage.setItem('paratrail-board', JSON.stringify({ sizes: { like: { w: 1, rows: 2 } } })); localStorage.removeItem('paratrail-cork'); });
  await page.reload(); await page.waitForTimeout(900); await open();
  await drag('zqx三つめ', 20, 10); await add('zqx四つめ');
  const s3 = await seen(); check(s3['zqx四つめ'] >= 85, `段を決めたボードで、足したカードが隠れている（${JSON.stringify(s3)}）`); await snap('rows');
  await ctx.close();
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: process.env.MAPKIT_TOKEN ? ['--enable-unsafe-swiftshader'] : [] });
let closed = true;
try {
  const only = process.env.ONLY || 'ja,en,ko,live,native,boot';   // map：地図だけ。本物の Apple の地図でも流せる（realMapFlow）
  // FLOWS=pairFlow,welcomeFlow：名前の流れだけ（ONLY のなかで）。わざと壊したコードで1つだけ流すときに
  const FLOWS = process.env.FLOWS?.split(',');
  const pick = (group, name, fn) => only.includes(group) && (!FLOWS || FLOWS.includes(name)) && fn;
  for (const f of [pick('ja', 'demoFlow', () => demoFlow(browser, 'ja')), pick('en', 'demoFlow', () => demoFlow(browser, 'en')), pick('ko', 'demoFlow', () => demoFlow(browser, 'ko')), pick('ko', 'koFlow', () => koFlow(browser)),
    pick('live', 'liveFlow', () => liveFlow(browser)), pick('live', 'coupleFlow', () => coupleFlow(browser)), pick('live', 'liveLogFlow', () => liveLogFlow(browser)),
    pick('live', 'appleFlow', () => appleFlow(browser)), pick('live', 'welcomeFlow', () => welcomeFlow(browser)), pick('live', 'welcomeEnFlow', () => welcomeEnFlow(browser)), pick('live', 'reviewFlow', () => reviewFlow(browser)),
    pick('live', 'pairFlow', () => pairFlow(browser)), pick('live', 'pairEnFlow', () => pairEnFlow(browser)), pick('live', 'dateLaterFlow', () => dateLaterFlow(browser)), pick('boot', 'bootFlow', () => bootFlow(browser)),
    pick('native', 'nativeFlow', () => nativeFlow(browser)), pick('native', 'nativeWelcomeFlow', () => nativeWelcomeFlow(browser)),
    pick('ja', 'corkFlow', () => corkFlow(browser)), pick('native', 'hapticsFlow', () => hapticsFlow(browser)), pick('native', 'quotaFlow', () => quotaFlow(browser)), pick('native', 'inboxFlow', () => inboxFlow(browser)), pick('native', 'widgetFlow', () => widgetFlow(browser)), pick('native', 'notifyFlow', () => notifyFlow(browser)), pick('native', 'tabsFlow', () => tabsFlow(browser)),
    pick('ja', 'creditFlow', () => creditFlow(browser, 'ja')), pick('en', 'creditFlow', () => creditFlow(browser, 'en')),
    pick('ja', 'tourFlow', () => tourFlow(browser, 'ja')), pick('en', 'tourFlow', () => tourFlow(browser, 'en')), pick('live', 'tourLiveFlow', () => tourLiveFlow(browser)),
    pick('live', 'errorTextFlow', () => errorTextFlow(browser)), pick('live', 'announceFlow', () => announceFlow(browser)), pick('live', 'reportFlow', () => reportFlow(browser)), pick('live', 'cardsFlow', () => cardsFlow(browser)), pick('live', 'heroFlow', () => heroFlow(browser, 'ja')), pick('live', 'heroFlow', () => heroFlow(browser, 'en')), pick('live', 'heroSlowFlow', () => heroSlowFlow(browser)),
    pick('map', 'realMapFlow', () => realMapFlow(browser)), pick('ja', 'licenseFlow', () => licenseFlow(browser, 'ja')), pick('en', 'licenseFlow', () => licenseFlow(browser, 'en')),
    pick('en', 'deviceFlow', () => deviceFlow(browser)),
    pick('live', 'songFlow', () => songFlow(browser)),
    pick('live', 'tamperFlow', () => tamperFlow(browser)),
    pick('live', 'mapFlow', () => mapFlow(browser, 'ja')), pick('live', 'mapFlow', () => mapFlow(browser, 'en'))].filter(Boolean)) {
    try { await f(); } catch (e) { errors.push(`FLOW FAILED: ${e.message.split('\n')[0]}`); if (process.env.STACK) console.log(e.stack); }
  }
} finally {
  // 流れが途中で落ちると、閉じるのが返ってこないことがある（ダウンロード待ちのまま、など）。待ちつづけると結果が出ないので、15秒で見切る
  closed = await Promise.race([browser.close().then(() => true, () => false), new Promise((r) => setTimeout(() => r(false), 15000))]);
  server.close();
}
fs.writeFileSync(path.join(out, 'errors.txt'), errors.join('\n') + '\n');
console.log(`${fs.readdirSync(out).length} files, ${errors.length} errors`);
if (errors.length) console.log(errors.slice(0, 12).join('\n'));
process.exitCode = errors.length ? 1 : 0;   // CI（check.yml の screens）で、エラーがあれば落とす
if (!closed) { console.log('ブラウザが閉じなかったので、ここで終える'); setTimeout(() => process.exit(), 500); }
