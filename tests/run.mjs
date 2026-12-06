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
const COUPLE = { id: C1, start_date: '2024-06-28', start_date_prev: null, start_date_changed_at: null, start_date_changed_by: null, created_at: '2026-01-01T00:00:00.000Z', closing_at: null, purge_after: null };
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
const ITUNES = { results: [
  { trackId: 1, trackName: 'Wonderwall', artistName: 'Oasis', previewUrl: 'https://audio.example/1.m4a', artworkUrl100: 'https://img.example/a/100x100bb.jpg', trackViewUrl: 'https://music.apple.com/1' },
  { trackId: 2, trackName: 'Wonderwall (Live)', artistName: 'Oasis', previewUrl: 'https://audio.example/2.m4a', artworkUrl100: 'https://img.example/b/100x100bb.jpg', trackViewUrl: 'https://music.apple.com/2' }] };
const NOMINATIM = [
  { lat: '35.6586', lon: '139.7454', name: '東京タワー', display_name: '東京タワー, 芝公園, 港区, 東京都, 日本', extratags: { wikipedia: 'ja:東京タワー' } },
  { lat: '35.6600', lon: '139.7300', name: '東京タワー前', display_name: '東京タワー前, 港区, 東京都, 日本', extratags: {} }];

const errors = [];
// 設定のたたんである所（バックアップ・色のこまかい調整）を開いておく
const openFolds = (page) => page.evaluate(() => document.querySelectorAll('details.sfold').forEach((d) => { d.open = true; }));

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

async function newPage(browser, mode, lang, { apple = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, timezoneId: 'Asia/Tokyo', locale: 'ja-JP', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-11-28T10:00:00+09:00'));
  const demo = { me: A, profiles: [{ id: A, display_name: 'あお', notify: false }, { id: B, display_name: 'はる', notify: false }], ...seed(A, B, DATA_PX) };
  const live = { profiles: [{ id: U1, display_name: 'ao', notify: false }, { id: U2, display_name: 'haru', notify: false }],
    couples: [COUPLE], couple_members: [U1, U2].map((user_id) => ({ couple_id: C1, user_id, joined_at: COUPLE.created_at, left_at: null })),
    ...inCouple(seed(U1, U2, `${C1}/${U1}/p.jpg`)) };
  await page.addInitScript(({ mode, lang, demo, live, schema }) => {
    window.__schema = schema;
    let n = 0; crypto.randomUUID = () => `99999999-0000-4000-8000-${String(++n).padStart(12, '0')}`;
    let s = 42; Math.random = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      if (lang === 'en') localStorage.setItem('paratrail-lang', 'en');
      if (mode === 'demo') localStorage.setItem('paratrail-demo', JSON.stringify(demo));
    }
    window.__seed = live;
  }, { mode, lang, demo, live, schema: SCHEMA });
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
    if (url.hostname === 'unpkg.com' && url.pathname.includes('/leaflet@')) {
      const f = path.join(here, 'node_modules/leaflet/dist', url.pathname.split('/dist/')[1]);
      return route.fulfill({ status: 200, contentType: MIME[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    }
    if (url.hostname === 'tile.openstreetmap.org' || url.hostname === 'fake.supabase.co' || url.hostname === 'img.example') return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PX });
    if (url.hostname === 'itunes.apple.com') {
      const cb = url.searchParams.get('callback');
      return cb ? route.fulfill({ status: 200, contentType: 'text/javascript', body: `${cb}(${JSON.stringify(ITUNES)})` }) : json(ITUNES);
    }
    if (url.hostname === 'nominatim.openstreetmap.org') return json(url.pathname.includes('reverse') ? { extratags: {} } : NOMINATIM);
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
    const html = await page.evaluate(() => {
      const c = document.body.cloneNode(true);
      c.querySelectorAll('.leaflet-tile-pane').forEach((e) => e.replaceChildren());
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
  await page.locator('dialog[open] .talk summary').click().catch(() => {});
  await page.locator('dialog[open] .talk input').fill('テストのひとこと'); await page.locator('dialog[open] .talk button[type=submit]').click(); await snap('detail-commented');
  await page.locator('dialog[open] .talk .c button').last().click(); await page.locator('dialog.ask[open] .btn').first().click(); await snap('detail-comment-deleted');
  await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
  await page.locator('.cork-board .pol', { hasText: 'Wonderwall' }).click({ delay: 600 }); await snap('detail-song', 900);
  await page.locator('dialog[open] .song .chip').first().click(); await snap('detail-song-next');
  await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
  await page.locator('.cork-board .song-play').first().click(); await snap('song-badge-tap', 600);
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
  await fillForm(page, { title: 'ラーメン', body: 'しょうゆ', chip: lang === 'en' ? 'Food' : '食べ物' }); await snap('like-form-filled', 1300);
  await submit(page); await snap('like-added');
  await page.locator('.chips .chip').first().click(); await page.waitForTimeout(200);
  await page.locator('.card', { hasText: 'ラーメン' }).locator('button', { hasText: 'EDIT' }).click(); await snap('like-edit-form');
  await fillForm(page, { title: 'みそラーメン' });
  await page.locator('dialog[open] .x').click(); await snap('like-edit-guard', 300);
  await page.locator('dialog.ask[open] .btn.ghost').click(); await page.waitForTimeout(250);
  await submit(page); await snap('like-edited');
  await page.locator('.card', { hasText: 'みそラーメン' }).locator('button', { hasText: 'DELETE' }).click(); await snap('like-delete-ask', 300);
  await page.locator('dialog.ask[open] .btn').first().click(); await snap('like-deleted');
  // 写真を足す（編集画面を通す）
  await go(page, '#/more/dislike'); await page.waitForTimeout(300);
  await go(page, '#/more/gift'); await page.waitForTimeout(300);
  // GIFTS：「もらったもの」をえらんで足す（相手から、と出る）
  await page.locator('.head .btn').click(); await page.waitForTimeout(300);
  await fillForm(page, { title: 'ペアのマグカップ', chip: lang === 'en' ? 'Received' : 'もらったもの' }); await snap('gift-received-form');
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
  await page.locator('.leaflet-marker-icon').first().click({ force: true }); await snap('map-bubble');
  await page.locator('.mpop-more').click(); await snap('map-detail');
  await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
  await openRow(page, '富士急ハイランド'); await snap('wish-detail');
  await page.locator('dialog[open] button', { hasText: 'BEEN THERE' }).click(); await snap('went-form');
  await fillForm(page, { body: '行ってきた' }); await submit(page); await snap('went-done', 1200);
  await page.locator('dialog[open] .x').click().catch(() => {}); await page.waitForTimeout(300);
  await page.locator('.addbox .seg button').nth(1).click(); await snap('map-add-wish');
  await page.locator('.addbox .field input[type=text]').first().fill('東京タワー');
  await page.locator('.addbox button', { hasText: 'PICK ON MAP' }).click(); await snap('map-add-geo', 1800);
  await page.locator('.addbox .geo-hit').nth(1).click(); await snap('map-add-geo2', 600);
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
  // SETTINGS：名前・色・言語・人の切りかえ
  await go(page, '#/more/settings'); await page.waitForTimeout(300); await openFolds(page);
  await page.locator('.sitem input[type=text]').first().fill('あおくん'); await page.locator('.sitem .btn').first().click(); await snap('settings-name');
  await page.locator('.theme-chips .chip').nth(3).click(); await snap('settings-theme');
  await go(page, '#/mood'); await snap('mood-themed'); await go(page, '#/map'); await snap('map-themed', 1200);
  await go(page, '#/more/settings'); await page.waitForTimeout(300); await openFolds(page);
  await page.locator('.sitem .chips .chip', { hasText: lang === 'en' ? 'JP + EN' : 'ALL ENGLISH' }).click(); await snap('settings-lang');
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
  await choose(() => page.locator('.card', { hasText: '腕時計' }).locator('button', { hasText: 'ADD PHOTO' }).click());
  await page.waitForTimeout(600); await ed().locator('button', { hasText: 'DONE' }).click(); await snap('card-photo-added', 900);
  // 編集フォームの EDIT PHOTO（続きから直す）→ やめる
  await page.locator('.card', { hasText: '写真つきの贈りもの' }).locator('button', { hasText: 'EDIT' }).first().click(); await page.waitForTimeout(400);
  await page.locator('dialog.modal[open] button', { hasText: 'EDIT PHOTO' }).click(); await snap('photo-reedit', 900);
  await ed().locator('button', { hasText: 'CANCEL' }).click(); await page.waitForTimeout(400);
  await page.locator('dialog.modal[open] button', { hasText: 'REMOVE PHOTO' }).click(); await submit(page); await snap('photo-removed', 700);
  // HOME の写真
  await go(page, '#/'); await page.waitForTimeout(400);
  await choose(() => page.locator('.slot.a').click());
  await page.waitForTimeout(600); await ed().locator('button', { hasText: 'DONE' }).click(); await snap('hero-set', 900);
  // バックアップ（まとめる部品は読みこめないので、文章だけのファイルになる）
  await go(page, '#/more/settings'); await page.waitForTimeout(300); await openFolds(page);
  const dl = page.waitForEvent('download');
  await page.locator('button', { hasText: 'SAVE BACKUP' }).click();
  const d = await dl; fs.writeFileSync(path.join(out, `demo-${lang}-backup-${d.suggestedFilename()}.json`), fs.readFileSync(await d.path()));
  await snap('backup', 500);
  await page.locator('dialog.ask[open] .btn').first().click().catch(() => {});
  if (process.env.EXTRA) {   // 追加した機能：バックアップから戻す、HOME の写真の入れかえで古い分を残さない
    const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('paratrail-demo')));
    const log = (...a) => console.log(`[${lang}]`, ...a);
    const dz = page.waitForEvent('download');
    await page.locator('button', { hasText: 'SAVE BACKUP' }).click();
    const z = await dz; const zipPath = path.join(out, `demo-${lang}-${z.suggestedFilename()}`); await z.saveAs(zipPath);
    log('backup file:', z.suggestedFilename(), fs.statSync(zipPath).size, 'bytes');
    const before = await db();
    const target = before.entries.find((e) => e.title === '腕時計');
    const tc = before.comments.filter((c) => c.entry_id === target.id).length;
    await go(page, '#/more/gift'); await page.waitForTimeout(300);
    await page.locator('.card', { hasText: '腕時計' }).locator('button', { hasText: 'DELETE' }).click(); await page.waitForTimeout(300);
    await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(500);
    const mid = await db();
    log('deleted:', !mid.entries.some((e) => e.id === target.id), 'entries', before.entries.length, '→', mid.entries.length);
    await go(page, '#/more/settings'); await page.waitForTimeout(300); await openFolds(page);
    let fc = page.waitForEvent('filechooser');
    await page.locator('button', { hasText: 'RESTORE' }).click(); await (await fc).setFiles(zipPath);
    await snap('restore-ask', 900);
    log('ask text:', await page.locator('dialog.ask[open] .ask-text').textContent());
    await page.locator('dialog.ask[open] .btn').first().click(); await snap('restored', 900);
    const after = await db(); const back = after.entries.find((e) => e.id === target.id);
    log('restored:', !!back, 'same date/created:', back?.created_at === target.created_at && back?.date === target.date, 'photo:', String(back?.photo).slice(0, 22),
      'comments back:', after.comments.filter((c) => c.entry_id === target.id).length, 'of', tc, 'entries', after.entries.length);
    fc = page.waitForEvent('filechooser');
    await page.locator('button', { hasText: 'RESTORE' }).click(); await (await fc).setFiles(zipPath);
    await snap('restore-nothing', 900);
    log('2nd time:', await page.locator('dialog.ask[open] .ask-title, dialog.ask[open] h2').first().textContent());
    await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(300);
    // こわれたファイル
    const bad = path.join(out, 'bad.json'); fs.writeFileSync(bad, '{"x":1}');
    fc = page.waitForEvent('filechooser');
    await page.locator('button', { hasText: 'RESTORE' }).click(); await (await fc).setFiles(bad);
    await page.waitForTimeout(600);
    log('bad file:', await page.locator('dialog.ask[open] .ask-title, dialog.ask[open] h2').first().textContent());
    await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(300);
    // HOME の写真を2回入れかえる
    const heroes = async () => (await db()).entries.filter((e) => e.section === 'hero' && e.category === 'a').length;
    log('hero a before:', await heroes());
    for (let k = 0; k < 2; k++) {
      await go(page, '#/'); await page.waitForTimeout(400);
      await choose(() => page.locator('.slot.a').click());
      await page.waitForTimeout(600); await ed().locator('button', { hasText: 'DONE' }).click(); await page.waitForTimeout(900);
    }
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('paratrail-demo')); d.me = d.me === 'a' ? 'b' : 'a'; localStorage.setItem('paratrail-demo', JSON.stringify(d)); });
    await page.reload(); await page.waitForTimeout(900);
    for (let k = 0; k < 2; k++) {
      await choose(() => page.locator('.slot.a').click());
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
    await go(page, '#/more/settings'); await page.waitForTimeout(300); await openFolds(page);
    const dz = page.waitForEvent('download');
    await page.locator('button', { hasText: 'SAVE BACKUP' }).click();
    const zipPath = path.join(out, `demo-${lang}-more-photos-backup.zip`); await (await dz).saveAs(zipPath);
    await go(page, '#/map'); await page.waitForTimeout(900);
    await openRow(page, '写真がたくさんの場所'); await page.waitForTimeout(400);
    await page.locator('dialog[open] button', { hasText: 'DELETE' }).click(); await page.waitForTimeout(300);
    await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(600);
    check(!(await db()).entries.some((e) => e.title === '写真がたくさんの場所'), 'バックアップの確認：消せていない');
    await go(page, '#/more/settings'); await page.waitForTimeout(300); await openFolds(page);
    fc = page.waitForEvent('filechooser');
    await page.locator('button', { hasText: 'RESTORE' }).click(); await (await fc).setFiles(zipPath); await page.waitForTimeout(900);
    await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(900);
    row = (await db()).entries.find((e) => e.title === '写真がたくさんの場所');
    console.log(`[${lang}] more_photos restored:`, row?.more_photos?.length, 'cover:', !!row?.photo);
    check(row?.photo && row?.more_photos?.length === 2 && row.more_photos.every((p) => p.startsWith('data:image/')), `バックアップから戻したら、ほかの写真がもどらない（${row?.more_photos?.length}）`);
  } else {   // 開いたままの詳細を閉じる（閉じないと、次の HOME の SAVE が押せない）
    await page.locator('dialog[open] .x').click(); await page.waitForTimeout(300);
  }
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
  await go(page, '#/more/settings'); await page.waitForTimeout(300); await openFolds(page);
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

// 最初の画面（ログインあり・代役の Supabase。phase2.md の 12）：
//  はじめての人：名前（Apple がくれた名前が入っている・空では進めない）→ 作る → 付き合いはじめた日（えらばないと進めない・先の日はえらべない）→
//  ふたりの場所と招待コードができる → SHARE で、コードの入った文を送る → 描きなおしても、コードの画面のまま →
//  START で、1人のまま書き始められる（どのタブも開ける）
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
    await go(page, '#/more/settings'); await page.waitForTimeout(300); await openFolds(page);
    await page.locator('button', { hasText: 'LOG OUT' }).click(); await page.waitForTimeout(700);
  };
  // 共有シートのかわり：送ろうとした文を覚えておく
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ text }) => { (window.__shared ||= []).push(text); } }); });
  await page.goto(BASE); await page.waitForTimeout(600);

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

// 最初の画面の英語：書き出しで見た目を見る・横にはみ出さない（流れの確かめは live-welcome）
async function welcomeEnFlow(browser) {
  const { ctx, page } = await newPage(browser, 'live', 'en');
  const snap = snapper(page, 'live-welcome-en');
  const check = (ok, msg) => { if (!ok) errors.push(`[live-welcome-en] ${msg}`); };
  const fits = async (step) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `英語の ${step} が横にはみ出す`);
  const next = async () => { await page.locator('.welcome-form button[type=submit]').click(); await page.waitForTimeout(800); };
  await page.goto(BASE); await page.waitForTimeout(600);
  await signIn(page, 'en1'); await page.waitForTimeout(1200);
  await page.locator('.welcome-form input').fill('zqxAki'); await snap('name', 100); await fits('name');
  await next(); await snap('choose', 100); await fits('choose');
  await page.locator('.welcome-choices .btn').first().click(); await page.waitForTimeout(400); await snap('create', 100); await fits('create');
  await page.locator('.welcome input.month-native').fill('2024-06-28'); await page.waitForTimeout(200);
  await page.locator('.welcome-go .btn').click(); await page.waitForTimeout(1200); await snap('invite'); await fits('invite');
  check(/^Valid until .+\. Works once\.$/.test(await page.locator('.welcome-invite .muted').first().textContent().catch(() => '')), '英語の招待コードの期限の文がちがう');
  const code = await page.locator('.invite-code').textContent().catch(() => '');
  await page.locator('.welcome-go .btn', { hasText: 'START' }).click(); await page.waitForTimeout(1200);
  await go(page, '#/more/settings'); await page.waitForTimeout(300); await openFolds(page);
  await page.locator('button', { hasText: 'LOG OUT' }).click(); await page.waitForTimeout(700);
  await signIn(page, 'en2'); await page.waitForTimeout(1200);
  await page.locator('.welcome-form input').fill('zqxBo'); await next();
  await page.locator('.welcome-choices .btn').nth(1).click(); await page.waitForTimeout(400);
  await page.locator('.welcome-form input').fill('ZZZZ-ZZZZ'); await next(); await snap('join-wrong', 100); await fits('join');
  await page.locator('.welcome-form input').fill(code); await next(); await snap('confirm', 100); await fits('confirm');
  check(await page.locator('.welcome-q').textContent().catch(() => '') === 'Pair up with zqxAki?', '英語の「ペアになりますか？」がちがう');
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
    moods: [{ id: 'eeeeeeee-0000-4000-8000-000000000002', couple_id: foreign, user_id: U1, date: '2026-10-02', level: 3, note: '', shared: false, created_at: '2026-10-02T00:00:00.000Z' }],
    comments: [{ id: 'eeeeeeee-0000-4000-8000-000000000003', couple_id: foreign, entry_id: eid, body: '戻したひとこと', author: U1, created_at: '2026-10-03T00:00:00.000Z' }] }));
  await go(page, '#/more/settings'); await page.waitForTimeout(300); await openFolds(page);
  const fc = page.waitForEvent('filechooser');
  await page.locator('button', { hasText: 'RESTORE' }).click(); await (await fc).setFiles(backup); await page.waitForTimeout(600);
  await page.locator('dialog.ask[open] .btn').first().click(); await page.waitForTimeout(1200);
  const back = await fake(() => ['entries', 'moods', 'comments'].map((t) => window.__fake.tables[t].filter((r) => r.id.startsWith('eeeeeeee')).map((r) => r.couple_id)).flat());
  check(back.length === 3 && back.every((c) => c === C3), `バックアップから戻した分が今のふたりに入っていない（${JSON.stringify(back)}）`);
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
  const N = window.__native = { prefs, dirs, shared: [], listeners: {}, calls: {}, cancelShare: false };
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
    convertFileSrc: count('convertFileSrc', (uri) => {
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
      ...(apple && { AppleSignIn: apple }),
    },
  };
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
    await go(page, '#/more/settings'); await page.waitForTimeout(300);
    await page.locator('.chip', { hasText: 'ALL ENGLISH' }).click(); await page.waitForTimeout(200);
    await page.locator('.theme-chips .chip', { hasText: 'MINT' }).click(); await page.waitForTimeout(200);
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
    await go(page, '#/more/settings'); await page.waitForTimeout(300); await openFolds(page);
    await page.locator('button', { hasText: 'SAVE BACKUP' }).click(); await page.waitForTimeout(1500);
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
    await page.reload(); await page.waitForTimeout(900); await openFolds(page);
    const fc = page.waitForEvent('filechooser');
    await page.locator('button', { hasText: 'RESTORE' }).click(); await (await fc).setFiles(oldZip); await page.waitForTimeout(600);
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

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
try {
  const only = process.env.ONLY || 'ja,en,live,native,boot';
  for (const f of [only.includes('ja') && (() => demoFlow(browser, 'ja')), only.includes('en') && (() => demoFlow(browser, 'en')), only.includes('live') && (() => liveFlow(browser)), only.includes('live') && (() => coupleFlow(browser)), only.includes('live') && (() => liveLogFlow(browser)), only.includes('live') && (() => appleFlow(browser)), only.includes('live') && (() => welcomeFlow(browser)), only.includes('live') && (() => welcomeEnFlow(browser)), only.includes('boot') && (() => bootFlow(browser)),
    only.includes('native') && (() => nativeFlow(browser)), only.includes('native') && (() => nativeWelcomeFlow(browser))].filter(Boolean)) {
    try { await f(); } catch (e) { errors.push(`FLOW FAILED: ${e.message.split('\n')[0]}`); }
  }
} finally { await browser.close(); server.close(); }
fs.writeFileSync(path.join(out, 'errors.txt'), errors.join('\n') + '\n');
console.log(`${fs.readdirSync(out).length} files, ${errors.length} errors`);
if (errors.length) console.log(errors.slice(0, 12).join('\n'));
process.exitCode = errors.length ? 1 : 0;   // CI（check.yml の screens）で、エラーがあれば落とす
