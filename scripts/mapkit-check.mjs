// 画面の地図（MapKit JS 6）の確かめ（GitHub Actions の「Music check」から動く）。本物の Apple の地図を、ヘッドレスの Chrome で動かす。
// 手元やふだんの Check では、Apple の地図は代役（tests/fake-mapkit.js）なので、代役の前提が本物と合っているかをここで見る。
// 環境変数：MAPKIT_KEY_*（なければ APPLE_KEY_*）・APPLE_TEAM_ID（Secrets）、CHROME、SHOTS（スクリーンショットの置き場所）。鍵とトークンは出さない
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { envKey } from './jwt.mjs';
import { mapkitToken } from '../supabase/functions/_shared/apple-maps.js';

const { chromium } = createRequire(new URL('../tests/package.json', import.meta.url))('playwright');
const keys = envKey('MAPKIT');
const out = [];
let bad = 0;
const hide = (s) => String(s).replace(/eyJ[\w.-]+/g, '（トークン）').slice(0, 3000);
const say = (s) => { console.log(hide(s)); out.push(hide(s)); };
const step = async (what, f) => { try { say(`${what}：${JSON.stringify(await f())}`); } catch (e) { bad++; say(`${what}：NG ${String(e?.message ?? e).split('\n')[0]}`); } };
const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });

const server = http.createServer((_, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><meta charset="utf-8"><style>body{margin:0}#m{width:390px;height:520px;margin-top:60px}.pin{width:24px;height:24px;border-radius:50%;background:#c33}</style><div id="m"></div>'); }).listen(8199);
if (!keys) { bad++; say('鍵がない'); } else {
  const token = await mapkitToken({ keys });
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) say(`console ${m.type()}: ${m.text()}`); });
  await page.goto('http://localhost:8199/');
  const shot = async (n) => { if (shots) await page.screenshot({ path: path.join(shots, `${n}.png`) }); };
  const wait = (ms) => page.waitForTimeout(ms);
  await step('読みこみ', () => page.evaluate(async (t) => {
    await new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'https://cdn.apple-mapkit.com/mk/6/mapkit.core.js'; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => ng(new Error('load')); document.head.append(s); });
    const mk = window.mapkit; window.seen = [];
    mk.addEventListener('configuration-change', (e) => window.seen.push(`設定 ${e.status}`));
    mk.addEventListener('error', (e) => window.seen.push(`エラー ${e.status}`));
    mk.init({ authorizationCallback: (done) => done(t), language: 'ja' });
    await mk.load(['map', 'annotations']);
    return { version: mk.version, libs: mk.loadedLibraries, keys: ['Map', 'Annotation', 'Padding', 'CameraZoomRange', 'MapRect'].filter((k) => mk[k]) };
  }, token));
  await step('地図とピン', () => page.evaluate(async () => {
    const mk = window.mapkit;
    const map = window.map = new mk.Map(document.getElementById('m'), { showsCompass: 'hidden', isRotationEnabled: false, showsMapTypeControl: false, showsZoomControl: true, colorScheme: 'light',
      padding: new mk.Padding(80, 0, 40, 0), region: new mk.CoordinateRegion(new mk.Coordinate(35.68, 139.76), new mk.CoordinateSpan(0.3, 0.3)) });
    for (const n of ['single-tap', 'select', 'deselect', 'region-change-start', 'region-change-end', 'scroll-start', 'scroll-end', 'zoom-start', 'zoom-end']) map.addEventListener(n, (e) => window.seen.push(`${n}${e.pointOnPage ? ` ${Math.round(e.pointOnPage.x)},${Math.round(e.pointOnPage.y)}` : ''}`));
    const el = window.pinEl = document.createElement('div'); el.className = 'pin'; el.addEventListener('click', () => window.seen.push('pin click'));
    window.pin = new mk.Annotation(new mk.Coordinate(35.68, 139.76), () => el, { anchorOffset: new DOMPoint(0, -12), calloutEnabled: false, animates: false, size: { width: 24, height: 24 } });
    map.addAnnotation(window.pin);
    return 'ok';
  }));
  await wait(6000); await shot('1-start');
  const pinAt = () => page.evaluate(() => { const r = window.pinEl.getBoundingClientRect(), p = window.map.convertCoordinateToPointOnPage(window.pin.coordinate); return { pin: [r.left + 12, r.top + 12].map(Math.round), conv: [p.x, p.y].map(Math.round), size: [r.width, r.height] }; });
  await step('ピンの場所（中心がそろうか）', pinAt);
  await step('余白（上80・下40）のまんなか', () => page.evaluate(() => { const c = window.map.center; const p = window.map.convertCoordinateToPointOnPage(c); return { c: [c.latitude, c.longitude], at: [p.x, p.y].map(Math.round), span: window.map.region.span.latitudeDelta }; }));
  await step('出来事（はじめ）', () => page.evaluate(() => window.seen.splice(0)));
  const p = await pinAt();
  await page.touchscreen.tap(...p.pin); await wait(900);
  await step('ピンをタップ', () => page.evaluate(() => window.seen.splice(0)));
  await page.touchscreen.tap(60, 400); await wait(900);
  await step('地図をタップ', () => page.evaluate(() => { const c = window.map.convertPointOnPageToCoordinate(new DOMPoint(60, 400)); return [window.seen.splice(0), [c.latitude, c.longitude]]; }));
  await page.mouse.move(200, 400); await page.mouse.down(); await page.mouse.move(120, 330, { steps: 8 });
  await step('引っぱっている途中のピン', pinAt);
  await page.mouse.up(); await wait(1800);
  await step('引っぱった', () => page.evaluate(() => window.seen.splice(0)));
  await step('ロゴと規約のリンク・ボタン', () => page.evaluate(() => { const all = []; const walk = (r) => r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); const c = String(e.className?.baseVal ?? e.className ?? ''); if (/logo|legal|zoom|control/i.test(c) || e.tagName === 'A') { const b = e.getBoundingClientRect(); all.push(`${e.tagName}.${c.slice(0, 40)} ${[b.left, b.top, b.width, b.height].map(Math.round)}`); } }); walk(document); return all.slice(0, 14); }));
  await step('いちばん引く', () => page.evaluate(() => { const m = window.map; m.cameraDistance = 9e7; const v = m.visibleMapRect; return { d: Math.round(m.cameraDistance), rect: [v.origin.x, v.origin.y, v.size.width, v.size.height].map((x) => +x.toFixed(3)), center: m.center.latitude }; }));
  await wait(3000); await shot('2-world');
  await step('上へ引っぱりすぎ（北極の外）', () => page.evaluate(() => { const m = window.map; m.center = new window.mapkit.Coordinate(84, 139); const v = m.visibleMapRect; return { rect: [v.origin.x, v.origin.y, v.size.width, v.size.height].map((x) => +x.toFixed(3)), center: m.center.latitude }; }));
  await wait(2500); await shot('3-north');
  await step('日付変更線：東の端（179）から、-179 のピン', () => page.evaluate(async () => {
    const mk = window.mapkit, m = window.map;
    m.region = new mk.CoordinateRegion(new mk.Coordinate(0, 179), new mk.CoordinateSpan(20, 20));
    window.pin.coordinate = new mk.Coordinate(0, -179);
    await new Promise((r) => setTimeout(r, 1500));
    const q = m.convertCoordinateToPointOnPage(window.pin.coordinate), r = window.pinEl.getBoundingClientRect();
    return { conv: Math.round(q.x), pin: Math.round(r.left + 12), center: m.center.longitude };
  }));
  await shot('4-dateline');
  for (let i = 0; i < 3; i++) { await page.mouse.move(350, 400); await page.mouse.down(); await page.mouse.move(40, 400, { steps: 8 }); await page.mouse.up(); await wait(900); }
  await step('東へ動かしつづける（つながっているか）', () => page.evaluate(() => window.map.center.longitude));
  await shot('5-east');
  await step('2つの場所をおさめる（東京・ロサンゼルス）', () => page.evaluate(async () => {
    const mk = window.mapkit, m = window.map;
    const two = [[35.68, 139.76], [34.05, -118.24]].map(([a, b]) => new mk.Annotation(new mk.Coordinate(a, b), () => Object.assign(document.createElement('div'), { className: 'pin' }), { size: { width: 24, height: 24 } }));
    m.showItems(two, { animate: false, padding: new mk.Padding(20, 20, 20, 20) });
    await new Promise((r) => setTimeout(r, 1500));
    return { center: m.center.longitude, xs: two.map((a) => Math.round(a.element.getBoundingClientRect().left)) };
  }));
  await shot('6-two');
  await step('1つの場所をおさめる', () => page.evaluate(async () => { const m = window.map, mk = window.mapkit; m.showItems([window.pin], { animate: false, minimumSpan: new mk.CoordinateSpan(0.05, 0.05) }); await new Promise((r) => setTimeout(r, 1200)); return m.region.span.latitudeDelta; }));
  await step('あとかたづけ', () => page.evaluate(() => { window.map.destroy(); return [document.getElementById('m').childElementCount, window.seen.splice(0).filter((s) => /エラー|設定/.test(s))]; }));
  await browser.close();
  // アプリの画面（PLACES・場所えらび）を、本物の地図で動かす（tests/run.mjs の realMapFlow）
  const root = new URL('../', import.meta.url).pathname;
  const r = spawnSync(process.execPath, ['run.mjs', path.join(root, 'www'), path.join(shots || path.join(root, '..'), 'app')], {
    cwd: path.join(root, 'tests'), encoding: 'utf8', timeout: 240000, env: { PATH: process.env.PATH, HOME: process.env.HOME, CHROME: process.env.CHROME, ONLY: 'map', SHOTS: '1', MAPKIT_TOKEN: token } });
  if (r.status) bad++;
  `${r.stdout}\n${r.stderr}`.split('\n').filter((l) => /^\[map\]|error|FAILED/i.test(l)).slice(0, 30).forEach(say);
}
server.close();
if (process.env.GITHUB_ACTIONS) console.log(`::${bad ? 'error' : 'notice'} title=MapKit check::${out.join('\n').replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A')}`);
process.exit(bad ? 1 : 0);
