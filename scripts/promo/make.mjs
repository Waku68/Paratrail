// 広報の縦動画（1080×1920・30fps・音なし）を、アプリの本物の画面（お試しモード・見本の中身だけ）から作る。
// 使い方：scripts/promo/README.md。書き出しは scripts/promo/out/（リポジトリには入れない）
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, copyFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = dirname(fileURLToPath(import.meta.url)), WWW = join(HERE, '../../www'), OUT = join(HERE, 'out'), CAP = join(OUT, 'cap');
const pad = (n) => String(n).padStart(2, '0'), range = (n) => [...Array(n).keys()];
const THEMES = [['いつもの', 346], ['ピーチ', 18], ['レモン', 48], ['ミント', 150], ['そら', 205], ['ラベンダー', 268]];   // www/js/theme.js の PRESETS

// 絵のならび：at（何コマ目から）と key（out/cap の名前）
const count = (from, len) => range(40).map((i) => ({ at: from + Math.round(i * len / 39), key: `d${pad(i)}` }));
const scroll = (from) => range(60).map((i) => ({ at: from + i, key: `s${pad(i)}` }));
const COLORS = [...THEMES.map((_, i) => ({ at: 40 + i * 17, key: `c${i}`, pop: true })), ...range(18).map((i) => ({ at: 142 + i * 4, key: `c${i % 6}` }))];
const VIDEOS = {
  // 問いかけの型：見た人が自分の日数を言いたくなる
  days: { hook: 'ふたりで何日目か、\nすぐ言える？', hookEnd: 46, tag: 'ふたりの、離陸の日から。', shots: [...count(50, 62), ...scroll(142)],
    caps: [{ at: 58, text: '開くたび、今日の日数。' }, { at: 146, text: '思い出は、1本の線に。' }], end: 214, len: 285 },
  // 作った話の型：最初のメモ → 今のアプリ
  memo: { hook: '寝てるときに\n降ってきたアプリ', hookEnd: 42, tag: 'アプリにしました。', shots: [{ at: 0, key: 'memo' }, ...count(112, 50), ...scroll(184)],
    caps: [{ at: 50, text: '最初は、このメモだけ。' }, { at: 112, text: '彼女と使うために作って' }, { at: 184, text: '友達も欲しがったので' }], end: 252, len: 322 },
  // えらんでもらう型：コメントで答えやすい
  color: { hook: 'ふたりの色、\nどれにする？', hookEnd: 34, tag: 'ふたりの、離陸の日から。', shots: COLORS,
    caps: [...THEMES.map(([text], i) => ({ at: 40 + i * 17, text, hard: true })), { at: 142, text: 'コメントで教えて！' }], end: 214, len: 280 },
  // 曲に合わせる型：絵は beat.html、曲は music.py（自作）。120 BPM なので、60fps で1拍がちょうど30コマ
  beat: { page: 'beat.html', fps: 60, len: 1020, music: 'music.py' },
};

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer((q, r) => {
  const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^([/\\.])+/, '') || 'index.html';
  const f = /^(comp|beat)\.html$/.test(p) ? join(HERE, p) : p.startsWith('cap') ? join(OUT, p) : join(WWW, p);
  if (!existsSync(f)) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }).end(readFileSync(f));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const URL0 = `http://127.0.0.1:${server.address().port}`;

// 見本の写真：著作権も人物もない、その場で描いた空と飛行機雲
const sky = (kind) => {
  const c = document.createElement('canvas'); c.width = 900; c.height = 1200; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 1200);
  ({ a: ['#2b3a78', '#8a6fa8', '#f2a7a0', '#ffd9a8'], b: ['#7fb2dd', '#b9d8ee', '#f6e3dc', '#f3c6cf'], c: ['#0d1537', '#1d2a63', '#4a4f93', '#9b7fb6'], d: ['#5b4a8a', '#e58a8f', '#ffc48a', '#ffe2b0'] })[kind].forEach((k, i) => g.addColorStop(i / 3, k));
  x.fillStyle = g; x.fillRect(0, 0, 900, 1200);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  if (kind === 'd') {   // 海と夕日
    x.fillStyle = '#fff3d6'; x.beginPath(); x.arc(450, 760, 120, 0, 7); x.fill();
    const w = x.createLinearGradient(0, 780, 0, 1200); w.addColorStop(0, '#c9768c'); w.addColorStop(1, '#3a3a78'); x.fillStyle = w; x.fillRect(0, 780, 900, 420);
    for (let i = 0; i < 46; i++) { const y = 790 + i * 9, wd = 60 + r() * 190; x.fillStyle = `rgba(255,236,200,${.5 - i * .009})`; x.fillRect(450 - wd / 2 + (r() - .5) * 90, y, wd, 4); }
    return c.toDataURL('image/jpeg', .92);
  }
  x.filter = 'blur(26px)';
  for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(255,${230 - i},${225 - i * 2},.20)`; x.beginPath(); x.ellipse(r() * 900, 620 + r() * 480, 90 + r() * 200, 18 + r() * 38, 0, 0, 7); x.fill(); }
  x.filter = 'blur(3px)'; x.lineCap = 'round';
  for (const o of [0, 74]) {
    const l = x.createLinearGradient(60, 1000, 780, 220); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,255,255,.95)');
    x.strokeStyle = l; x.lineWidth = 13; x.beginPath(); x.moveTo(60 + o, 1000 + o * .4); x.quadraticCurveTo(430 + o, 640 + o * .4, 780 + o * .6, 220 + o * .7); x.stroke();
  }
  return c.toDataURL('image/jpeg', .9);
};

const START = Date.parse('2024-06-28T10:00:00+09:00');   // お試しモードの「付き合いはじめた日」（store.js の見本の値）
async function capture(browser) {
  rmSync(CAP, { recursive: true, force: true }); mkdirSync(CAP, { recursive: true });
  const p0 = await browser.newPage(); const pics = {};
  for (const k of ['a', 'b', 'c', 'd']) { pics[k] = await p0.evaluate(sky, k); writeFileSync(join(CAP, `p${k}.jpg`), Buffer.from(pics[k].split(',')[1], 'base64')); }
  const { a: A, b: B } = pics; await p0.close();
  const E = (i, section, o) => ({ id: 'e' + i, section, author: i % 2 ? 'a' : 'b', created_at: '2026-10-01T03:00:00.000Z', category: null, title: '', body: '', date: null, lat: null, lng: null, photo: null, ...o });
  const demo = JSON.stringify({ me: 'a', profiles: [{ id: 'a', display_name: 'あお' }, { id: 'b', display_name: 'はる' }], moods: [], comments: [], entries: [
    E(1, 'hero', { category: 'a', photo: A }), E(2, 'hero', { category: 'b', photo: B }),
    E(3, 'place', { title: '海まで夕焼けを見に', date: '2024-08-11', photo: A }), E(4, 'gift', { title: '手編みのマフラー', date: '2024-12-24' }),
    E(5, 'anniversary', { title: 'はじめて旅行した日', date: '2025-03-02' }), E(6, 'place', { title: '飛行機を見た丘', date: '2025-10-19', photo: B })] });
  const open = async (day, hue) => {
    const c = await browser.newContext({ viewport: { width: 443, height: 960 }, deviceScaleFactor: 2.44, isMobile: true, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', reducedMotion: 'reduce' });
    const p = await c.newPage(); await p.clock.setFixedTime(new Date(START + day * 864e5));
    await p.addInitScript(([d, h]) => { localStorage.setItem('paratrail-demo', d); localStorage.setItem('paratrail-tour', 'done'); if (h != null) localStorage.setItem('paratrail-theme', JSON.stringify({ hue: h, ink: false })); }, [demo, hue]);
    await p.goto(`${URL0}/index.html`);
    await p.waitForFunction(() => !document.getElementById('splash') && document.querySelector('.big.first'), null, { timeout: 20000 });
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
    // 「お試しモード」の案内は、本物のアプリの画面には出ないので隠す
    await p.evaluate(() => { for (const e of document.querySelectorAll('#app *')) if (!e.children.length && e.textContent.startsWith('お試しモード')) e.style.display = 'none'; });
    return { c, p };
  };
  const shot = (p, k) => p.screenshot({ path: join(CAP, `${k}.jpg`), type: 'jpeg', quality: 92 });
  const jobs = [
    ...range(40).map((i) => async () => { const { c, p } = await open(Math.max(1, Math.round(912 * (1 - (1 - i / 39) ** 2.4)))); await shot(p, `d${pad(i)}`); await c.close(); }),
    ...THEMES.map(([, hue], i) => async () => { const { c, p } = await open(912, i ? hue : null); await shot(p, `c${i}`); await c.close(); }),
    async () => {
      const { c, p } = await open(912); const max = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      for (const i of range(60)) { const t = i / 59, e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; await p.evaluate((y) => scrollTo(0, y), Math.min(max, 1500) * e); await p.waitForTimeout(50); await shot(p, `s${pad(i)}`); }
      await c.close();
    },
  ].reverse();   // 長いスクロールを先に
  await Promise.all(range(WORK).map(async () => { for (let j; (j = jobs.shift());) await j(); }));
}

const WORK = Math.max(2, Math.min(4, cpus().length));
async function render(browser, name) {
  const v = VIDEOS[name], file = join(OUT, `paratrail-${name}.mp4`), frames = new Map(); let next = 0, wrote = 0;
  const fps = v.fps || 30, wav = v.music && join(OUT, `${name}.wav`);
  if (wav) { const m = spawnSync('python3', [join(HERE, v.music), wav], { stdio: 'inherit' }); if (m.status) throw new Error('曲を作れませんでした'); }
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(fps), '-i', '-', ...(wav ? ['-i', wav, '-af', 'volume=-2.6dB', '-ar', '48000', '-c:a', 'aac', '-b:a', '256k', '-shortest'] : []), '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-crf', '17', '-preset', 'fast', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((ok, ng) => ff.on('close', (c) => (c ? ng(new Error(`ffmpeg ${c}`)) : ok())));
  await Promise.all(range(WORK).map(async () => {
    const p = await (await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 })).newPage();
    await p.goto(`${URL0}/${v.page || 'comp.html'}`); await p.evaluate(async (x) => { await load(x); await render(0); await document.fonts.ready; }, v);
    for (let f; (f = next++) < v.len;) {
      await p.evaluate((n) => render(n), f); frames.set(f, await p.screenshot({ type: 'jpeg', quality: 94 }));
      while (frames.has(wrote)) { ff.stdin.write(frames.get(wrote)); frames.delete(wrote++); }
    }
  }));
  ff.stdin.end(); await done; console.log(`${name}: ${(v.len / fps).toFixed(1)}秒 → ${file}`);
}

// --frames=10,200：動画にせず、そのコマだけを out/<名前>-<コマ>.jpg に出す（見た目を直すとき）
const only = process.argv.find((a) => a.startsWith('--frames='))?.slice(9).split(',').map(Number);
const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (names.some((n) => !VIDEOS[n])) { console.error(`ない名前です。えらべるもの：${Object.keys(VIDEOS).join('・')}`); process.exit(1); }
const browser = await chromium.launch();
if (process.argv.includes('--capture') || !existsSync(join(CAP, 's59.jpg'))) await capture(browser);
if (process.env.MEMO) copyFileSync(process.env.MEMO, join(CAP, 'memo.jpg'));
for (const n of names) {
  if (n === 'memo' && !existsSync(join(CAP, 'memo.jpg'))) { console.error('memo には MEMO=<メモの画像> が要ります'); process.exitCode = 1; continue; }
  if (only) {
    const p = await (await browser.newContext({ viewport: { width: 540, height: 960 } })).newPage(); p.on('pageerror', (e) => console.error(e.message));
    await p.goto(`${URL0}/${VIDEOS[n].page || 'comp.html'}`); await p.evaluate(async (x) => { await load(x); await render(0); await document.fonts.ready; }, VIDEOS[n]);
    for (const f of only) { await p.evaluate((k) => render(k), f); await p.screenshot({ path: join(OUT, `${n}-${String(f).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 90 }); }
  } else await render(browser, n);
}
await browser.close(); server.close();
