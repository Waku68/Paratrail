// 紹介ページ（docs/site/index.html と docs/site/<言語>/index.html）を作る。文は text.mjs、見た目は docs/site/landing.css、動きは landing.js。
// node scripts/site/build.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { TEXT, LINKS } from './text.mjs';

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../docs/site'), URL_ = 'https://waku68.github.io/Paratrail/';
const NAMES = { ja: '日本語', en: 'English', ko: '한국어' }, LOCALE = { ja: 'ja_JP', en: 'en_US', ko: 'ko_KR' };
const e = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const SIZE = { timeline: [720, 1564], places: [720, 1481], likes: [720, 1298], days: [720, 1113], mood: [720, 1162] };
const img = (n, l, alt, more = ' loading="lazy"') => `<img src="../img/${n}-${l}.webp" width="${SIZE[n][0]}" height="${SIZE[n][1]}" alt="${e(alt)}"${more}>`;
const meta = (l, t, url) => `<meta name="description" content="${e(t.desc)}">
<link rel="canonical" href="${url}">
${Object.keys(TEXT).map((k) => `<link rel="alternate" hreflang="${k}" href="${URL_}${k}/">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${URL_}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Paratrail">
<meta property="og:title" content="${e(t.title)}">
<meta property="og:description" content="${e(t.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="${LOCALE[l]}">
<meta property="og:image" content="${URL_}img/og-${l}.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">`;

const page = (l, t) => `<!doctype html>
<html lang="${l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<!-- scripts/site/build.mjs が作ったもの。手で直さない（文は scripts/site/text.mjs） -->
<title>${e(t.title)}</title>
${meta(l, t, `${URL_}${l}/`)}
<meta name="theme-color" content="#F2C4CE">
<link rel="icon" href="../img/icon-original.png">
<link rel="apple-touch-icon" href="../img/icon-original.png">
<link rel="preload" href="../fonts/anton.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="../landing.css">
</head>
<body>
<div class="hero">
<header>
  <nav class="jump" aria-label="${e(t.nav)}">${t.parts.map((p) => `<a href="#${p.id}" lang="en">${p.word}</a>`).join('')}</nav>
  <a class="logo" href="./" lang="en">Paratrail</a>
  <nav class="langs" aria-label="${e(t.lang)}">${Object.keys(TEXT).map((k) => `<a href="../${k}/" lang="${k}" hreflang="${k}"${k === l ? ' aria-current="true"' : ''}>${NAMES[k]}</a>`).join('')}</nav>
</header>
<main>
<div class="top">
  <label class="since" for="since"><span>${e(t.since)}</span><input id="since" type="date" value="2024-06-28" min="1940-01-01" required></label>
  <p class="count" lang="en"><span id="n">913</span> <span class="unit">Days</span></p>
  <p class="hint">${e(t.hint)} <label><input id="one" type="checkbox"> ${e(t.fromOne)}</label></p>
  <h1>${e(t.h1)}</h1>
  <p class="lead">${e(t.lead)}</p>
  <p class="soon">${e(t.soon)}<a href="${LINKS.X}">${e(t.follow)}</a></p>
</div>
<div class="stage">
  <img class="tulip far l" src="../img/tulip-pink.webp" width="536" height="900" alt=""><img class="tulip far r" src="../img/tulip-blue.webp" width="515" height="900" alt="">
  <div class="phones">${img('likes', l, '', '')}${img('mood', l, '', '')}</div>
  <img class="tulip l" src="../img/tulip-blue.webp" width="515" height="900" alt=""><img class="tulip r" src="../img/tulip-pink.webp" width="536" height="900" alt="">
  <p class="tape"><span id="next"></span><span class="again" aria-hidden="true"></span></p>
</div>
</div>

<div class="trail">
${t.parts.map((p) => `<section id="${p.id}">
  <div class="say"><p class="word" lang="en" aria-hidden="true">${p.word}</p><h2>${e(p.h)}</h2><p>${e(p.p)}</p></div>
  <div class="screen">${img(p.id, l, p.alt)}</div>
</section>`).join('\n')}
</div>

<section class="mood">
  <div class="say"><p class="word" lang="en" aria-hidden="true">${t.mood.word}</p><h2>${e(t.mood.h)}</h2><p>${e(t.mood.p)}</p></div>
  <div class="screen">${img('mood', l, t.mood.alt)}</div>
</section>

<section class="color">
  <div class="say"><h2>${e(t.color.h)}</h2><p>${e(t.color.p)}</p>
  <div class="tints" role="group" aria-label="${e(t.color.group)}">${Object.entries(t.color.names).map(([id, n]) => `<button type="button" data-tint="${id}" aria-pressed="${id === 'original'}"><img src="../img/icon-${id}.png" width="120" height="120" alt="" loading="lazy">${e(n)}</button>`).join('')}</div></div>
  <div class="screen"><img id="home" src="../img/home-original.webp" width="560" height="1217" alt="${e(t.color.alt)}" loading="lazy"></div>
</section>

<section class="only">
  <h2>${e(t.only.h)}</h2><p class="wide">${e(t.only.p)}</p>
  <div class="sums"><p><b>100</b><span>${e(t.only.free)}<small>${e(t.only.freeSub)}</small></span></p><p><b>5,000</b><span>${e(t.only.buy)}<small>${e(t.only.buySub)}</small></span></p></div>
  <dl>${t.only.list.map(([a, b]) => `<div><dt>${e(a)}</dt><dd>${e(b)}</dd></div>`).join('')}</dl>
</section>

<section class="start">
  <svg class="path" viewBox="0 0 1200 300" preserveAspectRatio="none" aria-hidden="true"><path d="M-20 270C240 290 420 250 560 170S900 20 1000 92"/></svg>
  <img class="plane" src="../img/plane.svg" width="140" height="60" alt="">
  <h2>${e(t.start.h)}</h2>
  <ol>${t.start.steps.map(([a, b]) => `<li><h3>${e(a)}</h3><p>${e(b)}</p></li>`).join('')}</ol>
  <p class="need">${e(t.start.need)}</p>
  <p class="soon">${e(t.soon)}<a href="${LINKS.X}">${e(t.follow)}</a></p>
</section>
</main>
<footer>
  <nav>${t.foot.map(([u, n]) => `<a href="${u}">${e(n)}</a>`).join('')}</nav>
  <p>${e(t.note)}</p><p>© Paratrail</p>
</footer>
<script type="application/json" id="text">${JSON.stringify(t.tape).replace(/</g, '\\u003c')}</script>
<script src="../landing.js"></script>
</body>
</html>
`;
for (const [l, t] of Object.entries(TEXT)) fs.writeFileSync(path.join(SITE, l, 'index.html'), page(l, t));

// 入口：ブラウザの言語のページへ送る（スクリプトが動かないときは、リンクからえらぶ）
fs.writeFileSync(path.join(SITE, 'index.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<!-- scripts/site/build.mjs が作ったもの。手で直さない -->
<title>Paratrail</title>
${meta('ja', TEXT.ja, URL_)}
<link rel="icon" href="img/icon-original.png">
<script>{ const l = (navigator.languages || [navigator.language]).map((x) => x.slice(0, 2)).find((x) => ['ja', 'en', 'ko'].includes(x)) || 'en'; location.replace(l + '/' + location.hash); }</script>
<link rel="stylesheet" href="style.css">
</head>
<body>
<div class="wrap">
<main>
<h1>Paratrail</h1>
<div class="cards">
${Object.entries(TEXT).map(([l, t]) => `  <a href="${l}/" lang="${l}"><strong>${NAMES[l]}</strong><span>${e(t.title.split(/[|｜]/)[1].trim())}</span></a>`).join('\n')}
</div>
</main>
<footer>© Paratrail</footer>
</div>
</body>
</html>
`);
