// ストアのスクリーンショットの案を作る（使い方は README.md）。アプリの本物の画面を、サンプルの記録で撮って、上に文句をのせる。
// node shots.mjs <出す所> [ja,en,ko]
// 環境変数：CHROME（Chrome の場所）、ONLY=3-map,7-widget（その番号だけ）、WIDGETS（ウィジェットの画像の置き場所。あれば 7 も作る）、
//          MAPKIT_KEY_*（なければ APPLE_KEY_*）・APPLE_TEAM_ID（あれば 3 も作る。本物の Apple の地図。鍵とトークンは出さない）
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../../www');
const { chromium } = createRequire(path.join(here, '../../tests/'))('playwright');
const [dest, only = 'ja,en,ko'] = process.argv.slice(2);
const pick = process.env.ONLY ? process.env.ONLY.split(',') : null, WIDGETS = process.env.WIDGETS;
let mapToken = '';
if (process.env.APPLE_TEAM_ID && (!pick || pick.includes('3-map'))) {
  const { envKey } = await import('../jwt.mjs'), { mapkitToken } = await import('../../supabase/functions/_shared/apple-maps.js');
  const keys = envKey('MAPKIT'); if (keys) mapToken = await mapkitToken({ keys });
}
if (!dest) { console.error('出す所を書いてください：node shots.mjs <出す所> [ja,en,ko]'); process.exit(1); }
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html';
  fs.readFile(p, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[path.extname(p)] || 'application/octet-stream', 'access-control-allow-origin': '*' }); 
    // お試しモードにはトークンがないので、地図を撮るときだけ入れて渡す
    if (mapToken && p.endsWith(path.join('js', 'mapkit.js'))) { const t = String(b).replace("store.mode === 'demo' ? ''", `store.mode === 'demo' ? '${mapToken}'`); if (!t.includes(mapToken)) throw new Error('mapkit.js の形が変わった：トークンを入れられない'); return r.end(t); }
    r.end(b); });
}).listen(8150);
// 韓国語は、iPhone では端末のフォント。ここにはないので、KR_FONTS（@fontsource/noto-sans-kr の files）があれば、その字で代わりにする
const KR = process.env.KR_FONTS ? [500, 800].map((w) => `@font-face{font-family:'Apple SD Gothic Neo';font-weight:${w === 500 ? '100 600' : '700 900'};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(process.env.KR_FONTS, `noto-sans-kr-korean-${w}-normal.woff2`)).toString('base64')})}`).join('') : '';
const FONTS = fs.readFileSync(path.join(root, 'vendor/fonts/fonts.css'), 'utf8').replace(/url\((['"]?)(?!data)([^)'"]+)\1\)/g, (_, q, u) => `url(http://localhost:8150/vendor/fonts/${u.replace(/^\.\//, '')})`);
const photo = (n) => `data:image/jpeg;base64,${fs.readFileSync(path.join(here, `photos/${n}.jpg`)).toString('base64')}`;
const P = { aq: photo('spotted-jelly'), aq2: photo('jellyfish'), cafe: photo('cafe'), market: photo('market'), berry: photo('strawberries') };

// サンプルの記録（作った名前と中身。本物の人のものは入れない）
const W = {
  ja: { me: 'あおい', you: 'はる', cafe: ['角の喫茶店', 'はじめて行ったお店'], aq: ['海辺の水族館', '閉館までクラゲを見ていた'], market: ['朝の市場', 'いちごを買って帰った'], w1: ['露天風呂のある温泉', '冬のうちに'], w2: ['オーロラを見る', 'いつか'], likes: [['食べ物', 'ラーメン', '細めん、かため'], ['飲み物', '抹茶ラテ', '甘さひかえめ'], ['仕草', '笑うときに目を細める', ''], ['食べ物', 'いちご', '']], gift: [['手編みのマフラー', '三週間かかった'], ['コーヒーミル', '']], ann: 'はじめて旅行した日', cm: ['また来年も行こう', '次はイルカショーも'], mood: ['朝のコーヒーがおいしかった', '長い一日だった', 'ひさしぶりに会えた'], dis: ['満員電車', 'パクチー'] },
  en: { me: 'Mia', you: 'Alex', cafe: ['Corner café', 'Our first coffee together'], aq: ['Seaside aquarium', 'We watched the jellyfish until closing'], market: ['Morning market', 'Strawberries for breakfast'], w1: ['Hot spring trip', 'Before winter ends'], w2: ['See the northern lights', 'Someday'], likes: [['食べ物', 'Ramen', 'Thin noodles, extra firm'], ['飲み物', 'Matcha latte', 'Not too sweet'], ['仕草', 'Squints when laughing', ''], ['食べ物', 'Strawberries', '']], gift: [['Hand-knit scarf', 'It took three weeks'], ['Coffee grinder', '']], ann: 'Our first trip', cm: ["Let's go again next year!", 'Dolphin show next time'], mood: ['Good coffee this morning', 'A long day', 'Finally saw each other'], dis: ['Packed trains', 'Cilantro'] },
  ko: { me: '하늘', you: '지우', cafe: ['골목 카페', '처음 같이 간 곳'], aq: ['바닷가 아쿠아리움', '문 닫을 때까지 해파리를 봤다'], market: ['아침 시장', '딸기를 사 왔다'], w1: ['노천탕이 있는 온천', '겨울이 가기 전에'], w2: ['오로라 보기', '언젠가'], likes: [['食べ物', '라멘', '가는 면으로'], ['飲み物', '말차 라테', '너무 달지 않게'], ['仕草', '웃을 때 눈이 작아지는 것', ''], ['食べ物', '딸기', '']], gift: [['직접 뜬 목도리', '3주나 걸렸다'], ['커피 그라인더', '']], ann: '첫 여행', cm: ['내년에도 또 가자', '다음엔 돌고래 쇼도'], mood: ['아침 커피가 맛있었다', '긴 하루였다', '오랜만에 만났다'], dis: ['만원 지하철', '고수'] },
};
function data(l) {
  const w = W[l]; let n = 0; const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  const E = (section, author, o) => ({ id: id(), section, author, created_at: `2026-11-${String(1 + n).padStart(2, '0')}T03:00:00.000Z`, category: null, title: '', body: '', date: null, lat: null, lng: null, photo: null, ...o });
  const en = [
    E('place', 'b', { title: w.cafe[0], body: w.cafe[1], date: '2026-01-04', lat: 35.9251, lng: 139.4858, photo: P.cafe }),
    E('place', 'a', { title: w.aq[0], body: w.aq[1], date: '2026-11-14', lat: 35.3094, lng: 139.4801, photo: P.aq }),
    E('place', 'b', { title: w.market[0], body: w.market[1], date: '2026-12-12', lat: 35.6654, lng: 139.7707, photo: P.market }),
    E('wish', 'b', { title: w.w1[0], body: w.w1[1], lat: 36.8054, lng: 139.4249 }), E('wish', 'a', { title: w.w2[0], body: w.w2[1] }),
    ...w.likes.map(([c, t, b], i) => E('like', i % 2 ? 'a' : 'b', { category: c, title: t, body: b, photo: i === 3 ? P.berry : i === 1 ? P.cafe : null })),
    E('gift', 'b', { category: 'given', title: w.gift[0][0], body: w.gift[0][1], date: '2026-08-31' }), E('gift', 'a', { category: 'given', title: w.gift[1][0], date: '2026-06-28' }),
    ...w.dis.map((t, i) => E('dislike', i ? 'a' : 'b', { title: t })),
    E('anniversary', 'a', { title: w.ann, date: '2025-02-01' }), E('hero', 'a', { category: 'a', photo: P.aq2 }), E('hero', 'b', { category: 'b', photo: P.berry })];
  const M = (u, date, level, note = '') => ({ id: id(), user_id: u, date, level, note, shared: true, created_at: `${date}T12:00:00.000Z` });
  const lv = [3, 4, 4, 5, 3, 2, 3, 4, 5, 4, 4, 3, 5, 4], moods = [];
  lv.forEach((v, i) => { const d = `2026-12-${String(15 + i).padStart(2, '0')}`; moods.push(M('a', d, v, i === 13 ? w.mood[0] : i === 5 ? w.mood[1] : i === 12 ? w.mood[2] : '')); if (i % 3 !== 1) moods.push(M('b', d, Math.max(1, Math.min(5, v + (i % 2 ? 1 : -1) * (i % 4 ? 1 : 0))))); });
  const C = (e, a, b) => ({ id: id(), entry_id: e.id, author: a, body: b, created_at: '2026-11-15T03:00:00.000Z' });
  return { me: 'a', profiles: [{ id: 'a', display_name: w.me, notify: false }, { id: 'b', display_name: w.you, notify: false }], entries: en, moods, comments: [C(en[1], 'b', w.cm[0]), C(en[1], 'a', w.cm[1])] };
}

// 画面・文句・小さい文（docs/store-listing.md の表と同じにする）
const C = {
  ja: [['1-home', '付き合って何日？が\nひと目でわかる', '好きな写真とならべて'], ['2-home2', '行った場所も贈りものも\n1本の年表に', '日付の順に、並んでいく'], ['3-map', 'ふたりの地図が、\nひろがっていく', '行った場所と、行きたいところ'], ['4-like', '好きなもの、\nもう忘れない', '食べ物も、仕草も、曲も'], ['5-anniv', '記念日の朝に\nお知らせ', '毎月も、毎年も、100日ごとも'], ['6-mood', '今日の気分を\nグラフで見返す', '見えるのは、自分だけ'], ['7-widget', 'ホーム画面に、\nふたりの日数', '次の記念日も、思い出の写真も']],
  en: [['1-home', 'Every day together,\ncounted', 'Next to your favorite photos'], ['2-home2', 'Your story\non one timeline', 'Places, gifts and anniversaries, in order'], ['3-map', 'Watch your map\nfill up', 'Places you’ve been, places to go'], ['4-like', 'Remember\nwhat they love', 'Food, little habits, songs'], ['5-anniv', 'Reminders for the\ndays that matter', 'Every month, every year, every 100 days'], ['6-mood', 'See how you’ve\nbeen feeling', 'Only you can see it'], ['7-widget', 'Your day count on\nyour Home Screen', 'With your next anniversary and photos']],
  ko: [['1-home', '함께한 날을\n한눈에', '좋아하는 사진과 나란히'], ['2-home2', '둘의 이야기를\n하나의 타임라인으로', '다녀온 곳, 선물, 기념일을 날짜순으로'], ['3-map', '둘의 지도가\n점점 채워져요', '다녀온 곳과 가고 싶은 곳'], ['4-like', '좋아하는 것,\n이제 잊지 않게', '음식, 사소한 버릇, 노래까지'], ['5-anniv', '기념일 아침에\n알려 드려요', '매달, 매년, 100일마다'], ['6-mood', '그날의 기분을\n그래프로 돌아봐요', '나에게만 보여요'], ['7-widget', '홈 화면에\n함께한 날수를', '다음 기념일도, 추억 사진도']],
};
const BG = [['#16204F', '#F2C4CE'], ['#FBF1EF', '#16204F']];

// 実際に使われた字（韓国語が、iPhone と同じ Apple SD Gothic Neo で出ているかを見る）
async function usedFonts(page, sel) {
  const c = await page.context().newCDPSession(page); await c.send('DOM.enable'); await c.send('CSS.enable');
  const { root: doc } = await c.send('DOM.getDocument', { depth: -1 }), got = new Map();
  const { nodeId } = await c.send('DOM.querySelector', { nodeId: doc.nodeId, selector: sel }), { nodeIds } = await c.send('DOM.querySelectorAll', { nodeId: doc.nodeId, selector: `${sel} *` });
  for (const id of [nodeId, ...nodeIds].filter(Boolean)) for (const f of (await c.send('CSS.getPlatformFontsForNode', { nodeId: id })).fonts) got.set(`${f.familyName}（${f.postScriptName}${f.isCustomFont ? '、同梱' : ''}）`, 1);
  await c.detach(); return [...got.keys()].join('・');
}

const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--enable-unsafe-swiftshader'] });
await Promise.all(only.split(',').map(async (l) => {
  const want = C[l].filter(([n]) => (!pick || pick.includes(n)) && (n !== '3-map' || mapToken) && (n !== '7-widget' || WIDGETS));
  const raw = {};
  const ctx = await b.newContext({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, timezoneId: 'Asia/Tokyo', locale: { ja: 'ja-JP', en: 'en-US', ko: 'ko-KR' }[l], serviceWorkers: 'block' });
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date('2026-12-28T09:41:00+09:00'));
  page.on('pageerror', (e) => console.log(l, 'ERR', e.message));
  await ctx.addInitScript(({ d, l }) => { localStorage.setItem('paratrail-lang', l); localStorage.setItem('paratrail-demo', JSON.stringify(d)); localStorage.setItem('paratrail-tour', 'done'); }, { d: data(l), l });
  await ctx.route((u) => u.port !== '8150' && !(mapToken && /\.(apple-mapkit|apple)\.com$/.test(u.hostname)), (r) => r.abort());
  await page.goto('http://localhost:8150/'); if (l === 'ko' && KR) await page.addStyleTag({ content: KR }); await page.waitForTimeout(2500);
  const shot = async (n) => { await page.waitForTimeout(900); raw[n] = `data:image/png;base64,${(await page.screenshot()).toString('base64')}`; };
  await shot('home');
  if (l === 'ko') console.log('画面の字：', await usedFonts(page, 'main'));
  await page.evaluate(() => { const t=[...document.querySelectorAll('main *, body *')].filter((e)=>/^\s*TIMELINE\s*$/i.test(e.textContent)).pop(); window.scrollTo(0, t.getBoundingClientRect().top + scrollY - 40); }); await page.waitForTimeout(1200); await shot('home2');
  for (const [n, h] of [['mood', '#/mood'], ['like', '#/more/like'], ['anniv', '#/more/anniv']]) { await page.evaluate((h) => { location.hash = h; }, h); await shot(n); }
  // 地図は、時計を止めない別のページで（止めた時計では、地図が動かないことがある）
  if (want.some(([n]) => n === '3-map')) {
    const m = await ctx.newPage(); m.on('pageerror', (e) => console.log(l, 'ERR', e.message));
    await m.goto('http://localhost:8150/#/map'); if (l === 'ko' && KR) await m.addStyleTag({ content: KR });
    await m.waitForSelector('.big-map .pin-box', { timeout: 30000 }); await m.waitForTimeout(7000);
    raw.map = `data:image/png;base64,${(await m.screenshot()).toString('base64')}`;
  }
  // ウィジェット：本物のコードで作った画像（Check の widget-shots の store-<言語>-◯◯.jpg）を、440pt の画面での大きさでならべる
  if (want.some(([n]) => n === '7-widget')) {
    const w = (n) => `data:image/jpeg;base64,${fs.readFileSync(path.join(WIDGETS, `store-${l}-${n}.jpg`)).toString('base64')}`;
    const m = await ctx.newPage();
    await m.setContent(`<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;width:440px;height:956px;background:linear-gradient(#F6DDE2,#CFE0EE)}img{position:absolute;border-radius:24px;box-shadow:0 6px 18px #16204f26}</style>
      <img src="${w('days')}" style="left:38px;top:64px;width:170px"><img src="${w('four')}" style="left:232px;top:64px;width:170px"><img src="${w('pass')}" style="left:38px;top:258px;width:364px"><img src="${w('large')}" style="left:38px;top:452px;width:364px">`);
    await m.waitForTimeout(300); raw.widget = `data:image/png;base64,${(await m.screenshot()).toString('base64')}`;
  }
  await ctx.close();
  const out = path.join(dest, l); fs.mkdirSync(out, { recursive: true });
  const sheet = await b.newPage({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 3 });
  for (const [n, t, sub] of want) {
    const i = Number(n[0]) - 1, [bg, fg] = BG[i % 2], src = raw[n.slice(2)];
    await sheet.setContent(`<html lang="${l}"><style>${FONTS}${l === 'ko' ? KR : ''}body{margin:0;width:440px;height:956px;overflow:hidden;background:${bg};color:${fg};font-family:${l === 'ko' ? "'Apple SD Gothic Neo'" : "'M PLUS 1p'"},sans-serif;text-align:center}h1{margin:58px 16px 0;font-size:${l === 'en' ? 36 : 34}px;line-height:1.28;font-weight:800;white-space:pre-line;letter-spacing:.01em;word-break:keep-all}p{margin:12px 20px 0;font-size:16px;font-weight:600;opacity:.85}img{position:absolute;left:44px;top:232px;width:352px;border-radius:38px;box-shadow:0 0 0 6px ${i % 2 ? '#16204F' : '#FBF1EF'},0 18px 40px #0004}</style><h1>${t}</h1><p>${sub}</p><img src="${src}">`);
    await sheet.evaluate(() => document.fonts.ready); await sheet.waitForTimeout(400);
    await sheet.screenshot({ path: path.join(out, `${n}.png`) });
    if (l === 'ko' && n === want[0][0]) console.log('文句の字：', await usedFonts(sheet, 'h1'));
    // Actions からは、ログに JPEG で出す（写っているのはサンプルだけ）
    if (process.env.GITHUB_ACTIONS) console.log(`SHOT ${l}-${n}.jpg\n${(await sheet.screenshot({ type: 'jpeg', quality: 92 })).toString('base64').replace(/.{2000}/g, '$&\n')}\nEND`);
  }
}));
await b.close(); srv.close();
