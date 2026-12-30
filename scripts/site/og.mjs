// 紹介ページを送ったときに出る画像（docs/site/img/og-<言語>.jpg、1200×630）。ページのはじめの画面をそのまま撮る。
// CHROME=<Chrome の場所> node scripts/site/og.mjs（先に build.mjs。日数はストアの画像と同じ 2026-12-28 で止める）
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), SITE = path.join(here, '../../docs/site');
const { chromium } = createRequire(path.join(here, '../../tests/'))('playwright');
const TYPE = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { let p = path.join(SITE, q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(p)] || 'text/plain' }); r.end(b); }); }).listen(8151);
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
await Promise.all(['ja', 'en', 'ko'].map(async (l) => {
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.clock.setFixedTime(new Date('2026-12-28T12:00:00+09:00'));
  await p.goto(`http://localhost:8151/${l}/`);
  // 画像では押せないものは出さない
  await p.addStyleTag({ content: 'header nav,.since,.hint,.soon{display:none!important}header{grid-template-columns:1fr!important;justify-items:center}.hero{height:630px;min-height:0}.count{--fs:232px!important}h1{margin-top:4px!important;font-size:42px!important}.lead{font-size:20px!important}.stage{flex-basis:0!important}.tulip{height:420px!important}.tulip.far{display:none!important}.tape{bottom:16px!important}.phones{display:none!important}' });
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(SITE, `img/og-${l}.jpg`), type: 'jpeg', quality: 86 });
}));
await b.close(); srv.close();
