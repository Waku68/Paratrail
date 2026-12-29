// 解説ふうの縦動画（英語・1080×1920・30fps・音あり）。3D のコマ・アプリの画面・字幕・音を重ねて mp4 にする
// 使い方：README.md。node make.mjs <captain|howmany> --work=<作業用のフォルダ> [--frames=1,2.5（秒。その場面だけ画像で見る）] [--screens（アプリの画面を撮りなおす）]
import { createServer } from 'node:http'; import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'; import { dirname, extname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'); const HERE = dirname(fileURLToPath(import.meta.url)), WWW = join(HERE, '../../../www');
const A = process.argv.slice(2), v = A.find((a) => !a.startsWith('--')), opt = (k) => A.find((a) => a.startsWith(`--${k}=`))?.split('=')[1], WORK = opt('work'); if (!v || !WORK) throw new Error('使い方は README.md');
const LEN = { captain: 25, howmany: 16 }[v], CAP = join(WORK, 'cap'), pad = (n, k) => String(n).padStart(k, '0'); mkdirSync(CAP, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = p === '/ad.html' ? join(HERE, 'ad.html') : p === '/words.json' ? join(WORK, 'snd', `${v}.wav.json`) : p.startsWith('/cap/') ? join(CAP, p.slice(5)) : p.startsWith('/fr/') ? join(WORK, 'up', p.slice(4)) : join(WWW, p);
  if (p.includes('..') || !existsSync(f) || p.endsWith('/')) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }).end(readFileSync(f)); });
await new Promise((k) => server.listen(0, '127.0.0.1', k)); const U = `http://127.0.0.1:${server.address().port}`; const browser = await chromium.launch();

// アプリの画面（お試しモード・見本の中身だけ。写真は make.mjs が描いた空）
async function screens() {
  const pic = (k) => 'data:image/jpeg;base64,' + readFileSync(join(HERE, '../out/cap', `p${k}.jpg`)).toString('base64'); let n = 0; const P = { a: pic('a'), b: pic('b'), d: pic('d') };
  const E = (section, o) => ({ id: 'e' + ++n, section, author: n % 2 ? 'a' : 'b', created_at: `2026-10-0${1 + n % 8}T03:00:00.000Z`, category: null, title: '', body: '', date: null, lat: null, lng: null, photo: null, ...o });
  const demo = JSON.stringify({ me: 'a', profiles: [{ id: 'a', display_name: 'Sky' }, { id: 'b', display_name: 'June' }], moods: [], comments: [], entries: [E('hero', { category: 'a', photo: P.a }), E('hero', { category: 'b', photo: P.b }), E('place', { title: 'Sunset at the beach', date: '2024-08-11', photo: P.d }), E('anniversary', { title: 'First trip', date: '2025-03-02' }), E('anniversary', { title: 'Turbulence (the dishwasher)', date: '2025-06-03' }), E('place', { title: 'Plane spotting hill', date: '2025-10-19', photo: P.b })] });
  const open = async (day, h = 768) => { const c = await browser.newContext({ viewport: { width: 432, height: h }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, locale: 'en-US', timezoneId: 'Asia/Tokyo', reducedMotion: 'reduce' }); const p = await c.newPage(); await p.clock.setFixedTime(new Date(Date.parse('2024-06-28T10:00:00+09:00') + day * 864e5));
    await p.addInitScript((d) => { localStorage.setItem('paratrail-demo', d); localStorage.setItem('paratrail-tour', 'done'); }, demo); await p.goto(U + '/index.html'); await p.waitForFunction(() => !document.getElementById('splash') && document.querySelector('.big.first'), null, { timeout: 20000 }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
    await p.evaluate(() => { for (const e of document.querySelectorAll('#app *')) if (!e.children.length && /^(お試しモード|Demo|Trial|Try)/i.test(e.textContent)) e.style.display = 'none'; }); return { c, p }; };
  const days = [...Array(40).keys()].map((i) => Math.round(1 + 911 * (i / 39) ** 1.15)); const jobs = days.map((d, i) => async () => { const { c, p } = await open(d); await p.screenshot({ path: join(CAP, `n${pad(i, 2)}.jpg`), type: 'jpeg', quality: 93 }); await c.close(); });
  jobs.push(async () => { const { c, p } = await open(912, 768); await p.addStyleTag({ content: 'nav,.tabs{display:none!important}' });
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 300) { scrollTo(0, y); await new Promise((k) => setTimeout(k, 120)); } scrollTo(0, 0); }); await p.waitForTimeout(500);
    const y = await p.evaluate(() => { const f = (re) => { const e = [...document.querySelectorAll('#app *')].filter((x) => !x.children.length && re.test(x.textContent)).pop(); const r = e.getBoundingClientRect(); return r.top + scrollY + r.height / 2; }; return { y: f(/^Turbulence/) * 2.5, top: (f(/^TIMELINE$/i) - 180) * 2.5 }; });
    await p.screenshot({ path: join(CAP, 'timeline.jpg'), type: 'jpeg', quality: 92, fullPage: true }); writeFileSync(join(CAP, 'timeline.json'), JSON.stringify(y)); await c.close(); });
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()(); })); }
if (A.includes('--screens') || !existsSync(join(CAP, 'timeline.json'))) await screens();

// 3D のコマを仕上げる：1つおきのコマの間を補い、1080×1920 に広げて、光のにじみと細かい粒を足す
function grade() {
  const up = join(WORK, 'up'), S = { captain: ['d1', 'd2', 'd3', 'd4', 'd5'], howmany: ['a1', 'a2', 'a3', 'a4', 'a5'] }[v]; mkdirSync(up, { recursive: true });
  return Promise.all(S.map((k) => { const fr = readdirSync(join(WORK, 'fr')).filter((f) => f.startsWith(k + '-')).sort(); if (!fr.length || existsSync(join(up, fr.at(-1)))) return; const half = !fr.some((f) => f.endsWith('0001.jpg'));
    const vf = `${half ? 'tpad=stop_mode=clone:stop=2,minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:vsbmc=1:scd=none,' : ''}scale=1080:1920:flags=lanczos,split[a][b];[b]curves=all='0/0 .55/0 1/1',gblur=sigma=26[g];[a][g]blend=all_mode=screen:all_opacity=.5,unsharp=5:5:.5,noise=alls=5:allf=t`;
    return new Promise((ok, ng) => spawn('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', half ? '15' : '30', '-pattern_type', 'glob', '-i', join(WORK, 'fr', `${k}-*.jpg`), '-filter_complex', vf, '-q:v', '3', '-start_number', '0', join(up, `${k}-%04d.jpg`)], { stdio: 'inherit' }).on('close', (c) => (c ? ng(new Error(k)) : ok()))); })); }
await grade();

const open = async () => { const p = await browser.newPage({ viewport: { width: 1080, height: 1920 } }); p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); await p.goto(`${U}/ad.html?v=${v}`); await p.evaluate(() => window.ready); return p; };
if (opt('frames')) { const p = await open(); for (const s of opt('frames').split(',')) { await p.evaluate((f) => window.render(f), Math.round(s * 30)); await p.screenshot({ path: join(WORK, `f-${v}-${s}.jpg`), type: 'jpeg', quality: 88 }); } }
else { // 3つのページで分けて撮り、順番どおり ffmpeg へ流す
  const N = LEN * 30, K = 3, pages = await Promise.all([...Array(K)].map(open)), out = join(WORK, `paratrail-${v}.mp4`), ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-i', join(WORK, 'snd', `${v}.wav`), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-af', 'loudnorm=I=-14:TP=-1.2:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-t', String(LEN), '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((k) => ff.on('close', k));
  for (let i = 0; i < N; i += K) for (const b of await Promise.all(pages.map(async (p, j) => { if (i + j >= N) return null; await p.evaluate((f) => window.render(f), i + j); return p.screenshot({ type: 'jpeg', quality: 95 }); }))) if (b && !ff.stdin.write(b)) await new Promise((k) => ff.stdin.once('drain', k));
  ff.stdin.end(); console.log(out, 'ffmpeg', await done); }
await browser.close(); server.close();
