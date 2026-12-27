// その日の日数を1枚の画像にして保存する（ホームの SAVE）。
// 横 1080 で、縦はその端末の画面と同じ比率（iPhone なら 1080×2340 くらい。写真アプリで上下にすきまが出ないように）。並びはホームとだいたい同じで、タブ・SAVE・時計は入れない。記念日の日は、ホームと同じテープも入れる。
// iPhone では共有の画面の「画像を保存」で写真アプリに入る。共有が使えないブラウザではダウンロードになる。
import { h, reduceMotion } from './dom.js';
import { T } from './i18n.js';
import { why } from './errors.js';
import { today, daysBetween, nextMonthly, nextYearly, spanLabel, plural, dots } from './dates.js';
import { store, data, byCreated, startDate } from './state.js';
import { TH } from './theme.js';
import { showDialog, closeDialog } from './forms.js';
import { shareFile } from './native.js';

// 3 YEARS 10 MONTHS のような英語の長さ（テープの字。どの言語のときも英字で書く）
const enSpan = (months) => {
  const y = Math.floor(months / 12), m = months % 12;
  return [y && plural(y, 'year'), m && plural(m, 'month')].filter(Boolean).join(' ').toUpperCase();
};

// 今日の記念日。テープ1本に1つで、月ごとの記念日 → 100日ごと → MORE で足した記念日（◯年）の順。4つ目からは3本目にまとめる
//  text：長い字（いまは使っていない）　card：テープに書く短い字（ホームも画像も）　en：英字（Anton）で書くか　say：読み上げ用
function todaysTapes(t = today()) {
  const sd = startDate();
  const days = sd ? daysBetween(sd, t) : 0;
  const out = [];
  const nm = sd && nextMonthly(sd, t);
  if (nm && nm.months > 0 && nm.date === t) {
    const s = enSpan(nm.months);
    out.push({ en: true, text: `HAPPY ANNIVERSARY ✦ ${s} ✦`, card: `✦ HAPPY ${s} ✦`,
      say: T('keepsake.todayIsOurAnniversary', { span: spanLabel(nm.months) }) });
  }
  if (days > 0 && days % 100 === 0) out.push({ en: true, text: `HAPPY ${days} DAYS ✦`, card: `✦ HAPPY ${days} DAYS ✦`, say: T('keepsake.daysToday', { days }) });
  for (const e of data.entries.filter((x) => x.section === 'anniversary' && x.date)) {
    const ny = nextYearly(e.date, t);
    if (ny.date !== t || ny.years <= 0) continue;
    const s = T('keepsake.yearsSince', { title: e.title, years: T('unit.years', { n: ny.years }) });
    out.push({ en: false, text: `${s} ♡`, card: `♡ ${s} ♡`, say: T('keepsake.today', { s }) });
  }
  if (out.length > 3) {
    const rest = out.splice(2);
    out.push({ en: false, text: rest.map((x) => x.text).join('  '), card: rest.map((x) => x.card).join('  '), say: rest.map((x) => x.say).join(' ') });
  }
  return out;
}

/* ---------- 画像を描く ---------- */
const W = 1080, FILM = '#FBF9F4';
let H = 1920;
// 画面の縦横の比率（16:9 より細長くはしない・2.4 倍まで）。中身は iPhone の 1080×2340 で並べて、ちがう比率ならそれに合わせて縮める
const screenH = () => { const s = window.screen || {}; const r = Math.max(s.width || 0, s.height || 0) / (Math.min(s.width || 0, s.height || 0) || 1); return Math.round(W * Math.min(2.4, Math.max(16 / 9, r || 16 / 9))); };
const EN = (px) => `400 ${px}px Anton, "M PLUS 1p", sans-serif`;
const JA = (px) => `800 ${px}px "M PLUS 1p", sans-serif`;
const rgba = (hex, a) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return `rgba(${r},${g},${b},${a})`; };
const spacing = (ctx, px) => { if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`; };
const heroPhoto = (k) => data.entries.filter((e) => e.section === 'hero' && e.category === k).sort(byCreated).pop()?.photo;

// 画像を読む。読めなければ null（写真なしで描く）
async function loadImage(url) {
  if (!url) return null;
  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) throw new Error(String(res.status));
    return await createImageBitmap(await res.blob());
  } catch {
    // createImageBitmap が使えないときなど。よそのサイトの写真で CORS がなければ読めない（描くと画像を書き出せなくなるので、そのときは使わない）
    return new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; });
  }
}

// ポラロイド：白いフチ（下だけ少し広め）に、写真を cover で切りぬいて入れる
function polaroid(ctx, img, { x, y, w, h: ht, r }) {
  ctx.save();
  ctx.translate(x + w / 2, y + ht / 2); ctx.rotate((r * Math.PI) / 180);
  ctx.shadowColor = rgba(TH.navy, 0.22); ctx.shadowBlur = 34; ctx.shadowOffsetY = 14;
  ctx.fillStyle = FILM; ctx.fillRect(-w / 2, -ht / 2, w, ht);
  ctx.shadowColor = 'transparent';
  const iw = w - 40, ih = ht - 58, sw = img.width, sh = img.height, k = Math.max(iw / sw, ih / sh);
  ctx.drawImage(img, (sw - iw / k) / 2, (sh - ih / k) / 2, iw / k, ih / k, -w / 2 + 20, -ht / 2 + 20, iw, ih);
  ctx.restore();
}
// チューリップ：下の端から生やして、下のほうは消していく（ホームの mask と同じ）
function flower(ctx, img, x, w) {
  const ht = Math.round((w * img.height) / img.width);
  const o = document.createElement('canvas'); o.width = w; o.height = ht;
  const g = o.getContext('2d');
  g.drawImage(img, 0, 0, w, ht);
  g.globalCompositeOperation = 'destination-in';
  const fade = g.createLinearGradient(0, 0, 0, ht);
  fade.addColorStop(0, '#000'); fade.addColorStop(0.62, '#000'); fade.addColorStop(0.97, 'rgba(0,0,0,0)');
  g.fillStyle = fade; g.fillRect(0, 0, w, ht);
  ctx.drawImage(o, x, D - ht);
}
// 絵の形のまま、1色にぬる（飛行機の絵はピンクなので、テーマの紺に）
function tinted(img, w, ht, color) {
  const o = document.createElement('canvas'); o.width = w; o.height = ht;
  const g = o.getContext('2d');
  g.drawImage(img, 0, 0, w, ht);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, w, ht);
  return o;
}
// テープ：1本目・3本目は紙（ストライプ）、2本目は紺。字は流れないので、まんなかで読めるように置く
function tape(ctx, t, i, { cy, r, hgt, tx = 0 }) {
  const navy = i % 2 === 1;
  ctx.save();
  ctx.translate(W / 2, cy); ctx.rotate((r * Math.PI) / 180);
  ctx.shadowColor = rgba(TH.navy, 0.2); ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.fillStyle = navy ? TH.navy : rgba(TH.paper, 0.94);
  ctx.fillRect(-W, -hgt / 2, W * 2, hgt);
  ctx.shadowColor = 'transparent';
  if (!navy) {
    ctx.save();
    ctx.beginPath(); ctx.rect(-W, -hgt / 2, W * 2, hgt); ctx.clip();
    ctx.rotate(Math.PI / 4); ctx.fillStyle = rgba(TH.navy, 0.07);
    for (let s = -W * 2; s < W * 2; s += 36) ctx.fillRect(s, -W * 2, 18, W * 4);
    ctx.restore();
  }
  ctx.fillStyle = navy ? TH.pink : TH.navy;
  ctx.font = t.en ? EN(Math.round(hgt * 0.54)) : JA(Math.round(hgt * 0.44));
  spacing(ctx, t.en ? Math.round(hgt * 0.05) : 0);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText([t.card, t.card, t.card].join('    '), tx, hgt * 0.04);
  ctx.restore();
}
// テープの置き場所（写真の台の上から、テープのまんなかまで）・傾き・太さ・字をずらす量。本数ごと
// テープは重なるので、下になるテープの字は、上のテープと交わる側からよけて置く（1本目は左へ、3本目は右へ）
const CARD_TAPES = {
  1: [{ cy: 655, r: 8, hgt: 84 }],
  2: [{ cy: 605, r: 8, hgt: 84, tx: -130 }, { cy: 705, r: -7, hgt: 84 }],
  3: [{ cy: 555, r: 8, hgt: 72, tx: -190 }, { cy: 643, r: -7, hgt: 72 }, { cy: 731, r: 6, hgt: 72, tx: 190 }],
};
// 並べる大きさ（iPhone の画面の比率）
const D = 2340;

async function render(t) {
  const days = daysBetween(startDate(), t);
  const tapes = todaysTapes(t);
  // 字（Anton・M PLUS）が読みこまれるのを少しだけ待つ
  await Promise.race([
    Promise.all([document.fonts.load(EN(100), '0123456789DAYS'), document.fonts.load(JA(40), '記念日から年')]),
    new Promise((r) => setTimeout(r, 4000)),
  ]).catch(() => {});
  const [a, b, blue, pink, plane] = await Promise.all([
    ...['a', 'b'].map((k) => store.photoUrl(heroPhoto(k)).then(loadImage).catch(() => null)),
    loadImage('assets/tulip-blue.webp'), loadImage('assets/tulip-pink.webp'), loadImage('assets/plane.svg').catch(() => null)]);

  H = screenH();
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = TH.pink; ctx.fillRect(0, 0, W, H);
  // 1080×2340 で並べる。画面がそれより短ければ全体を縮めてまんなかへ、長ければ上を少し多めにあける
  const k = Math.min(1, H / D);
  ctx.translate((W - W * k) / 2, Math.max(0, H - D) * 0.6); ctx.scale(k, k);

  // チューリップ：ホームと同じく画面の幅の 6 割の大きさで、写真の両わきから生やす（字の後ろ）
  if (blue) flower(ctx, blue, -240, 670);
  if (pink) flower(ctx, pink, W + 240 - 670, 670);

  // はじめた日（紺地にピンク）
  const tagW = (text) => { ctx.font = EN(36); spacing(ctx, 4); return ctx.measureText(text).width + 64; };
  const tagAt = (text, y, filled, cx = W / 2) => {
    const tw = tagW(text);
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(cx - tw / 2, y, tw, 90, 9); else ctx.rect(cx - tw / 2, y, tw, 90);
    if (filled) { ctx.fillStyle = TH.navy; ctx.fill(); } else { ctx.lineWidth = 5; ctx.strokeStyle = TH.navy; ctx.stroke(); }
    ctx.fillStyle = filled ? TH.pink : TH.navy; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, cx + 2, y + 47);
    spacing(ctx, 0);
  };
  tagAt(`SINCE ${dots(startDate())}`, 200, true);

  // 日数：ホームと同じく縦に引きのばして、白いずらし影
  const num = String(days), F = 500;
  ctx.font = EN(F); ctx.textBaseline = 'alphabetic';
  const nm = ctx.measureText(num);
  const asc = nm.actualBoundingBoxAscent || F * 0.85;
  const fit = Math.min(1, 980 / (nm.width * 0.96));
  const sx = 0.96 * fit, sy = 1.32 * fit, top = 350;
  ctx.save(); ctx.translate(W / 2, top); ctx.scale(sx, sy);
  ctx.fillStyle = TH.paper; ctx.fillText(num, F * 0.06, asc + F * 0.03);
  ctx.fillStyle = TH.navy; ctx.fillText(num, 0, asc);
  ctx.restore();

  // DAYS と、その上の DAYS と同じ幅の線
  const unit = days === 1 ? 'DAY' : 'DAYS', UF = 340;
  ctx.font = EN(UF);
  const um = ctx.measureText(unit);
  const uw = um.width, uasc = um.actualBoundingBoxAscent || UF * 0.85;
  const barTop = top + asc * sy + 48, barH = 28;
  ctx.fillStyle = TH.paper; ctx.fillRect(W / 2 - uw / 2 + 17, barTop + 11, uw, barH);
  ctx.fillStyle = TH.navy; ctx.fillRect(W / 2 - uw / 2, barTop, uw, barH);
  const unitTop = barTop + barH + 60;
  ctx.fillText(unit, W / 2, unitTop + uasc);

  // 写真の台：写真2枚 → テープ。いちばん下に、保存した日とアプリの名前
  const stage = unitTop + uasc + 40;
  if (a) polaroid(ctx, a, { x: 136, y: stage + 35, w: 510, h: 656, r: -4 });
  if (b) polaroid(ctx, b, { x: 512, y: stage + 132, w: 472, h: 594, r: 5 });
  tapes.forEach((x, i) => { const p = CARD_TAPES[tapes.length][i]; tape(ctx, x, i, { ...p, cy: stage + p.cy }); });
  // アプリの名前（SNS に載せたときに、何のアプリかわかるように。ユーザーが決めた、2026-12-27）：日付の右に、飛行機と PARATRAIL を小さく。日付と合わせてまんなかにそろえる
  const footY = Math.min(D - 130, stage + 840), dw = tagW(dots(t)), GAP = 34, PW = 84, PH = 36;
  const mw = ctx.measureText('PARATRAIL').width, pw = plane ? PW + 14 : 0;
  const left = (W - (dw + GAP + pw + mw)) / 2;
  tagAt(dots(t), footY, false, left + dw / 2);
  if (plane) ctx.drawImage(tinted(plane, PW * 2, PH * 2, TH.navy), left + dw + GAP, footY + 45 - PH / 2, PW, PH);
  ctx.font = EN(36); spacing(ctx, 4); ctx.fillStyle = TH.navy; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('PARATRAIL', left + dw + GAP + pw, footY + 47);
  spacing(ctx, 0);
  [a, b, blue, pink, plane].forEach((im) => im?.close?.());

  return new Promise((ok, ng) => c.toBlob((blob) => (blob ? ok(blob) : ng(new Error('toBlob'))), 'image/png'));
}

/* ---------- SAVE：画像を作って見せる → 保存 ---------- */
// アプリでは共有シート（「画像を保存」）、ブラウザでは共有シートかダウンロード（native.js の shareFile）。
// ブラウザの共有の画面は、タップしてすぐに呼ばないと iPhone で断られるので、先に画像を作って見せてから SAVE で呼ぶ
async function saveDays() {
  const t = today();
  if (!startDate()) return;   // 付き合った日がまだないときは、ボタンも出していない
  const days = daysBetween(startDate(), t);
  const name = `paratrail-${days}days.png`;
  let png = null, url = '';
  const img = h('img', { class: 'keep-img', alt: T('keepsake.daysImage', { days }) });
  const box = h('div', { class: 'keep-box busy' }, img);
  const err = h('p', { class: 'err', role: 'alert' });
  // 共有シートが出るまでのあいだに、もう一度押せないようにする（アプリでは、2回目が1回目のファイルを消してしまう）
  const share = async () => {
    if (!png || save.disabled) return;
    err.textContent = ''; save.disabled = true;
    try { await shareFile(png, name, { webShare: true }); } catch (e) { console.warn('days image share:', e?.message || e); err.textContent = why(e); } finally { save.disabled = false; }
  };
  const save = h('button', { class: 'btn', type: 'button', disabled: true, onclick: share }, T('keepsake.save'));
  const dlg = h('dialog', { class: 'modal keep', 'aria-label': T('keepsake.saveAsImage') },
    h('div', { class: 'sheet' },
      h('div', { class: 'mhead' },
        h('div', {}, h('div', { class: 'tag' }, T('keepsake.saveTag')), h('h2', {}, `${days} ${T('keepsake.dayUnitTitle', { n: days })}`),
          h('p', { class: 'lead' }, T('keepsake.saveItToYourPhotos'))),
        h('button', { type: 'button', class: 'x', 'aria-label': T('ui.close'), onclick: () => closeDialog(dlg) }, '×')),
      h('div', { class: 'mbody' }, box),
      h('div', { class: 'mfoot' }, err, h('div', { class: 'row' }, save,
        h('button', { class: 'btn ghost', type: 'button', onclick: () => closeDialog(dlg) }, T('keepsake.close'))))));
  dlg.addEventListener('close', () => { if (url) URL.revokeObjectURL(url); });
  showDialog(dlg);
  try {
    png = await render(t);
    url = URL.createObjectURL(png);
    box.style.aspectRatio = `${W} / ${H}`; box.style.width = `min(100%, calc(52vh * ${W} / ${H}))`;
    img.src = url; box.classList.remove('busy'); save.disabled = false;
  } catch (e) {
    console.warn('days image:', e?.message || e);
    box.classList.remove('busy'); img.remove();
    err.textContent = T('keepsake.imageFailed');
  }
}

/* ---------- 記念日の紙ふぶき（画面の下の両すみからクラッカーのように） ---------- */
function cheer() {
  if (reduceMotion()) return;
  const w = innerWidth, ht = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
  const c = h('canvas', { class: 'cheer', 'aria-hidden': 'true' });
  c.width = w * dpr; c.height = ht * dpr;
  document.body.append(c);
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const colors = [TH.navy, TH.pinkD, TH.accent, TH.paper, '#F2C14E', '#8FB3E8'];
  const bits = [];
  for (const side of [0, 1]) {
    for (let i = 0; i < 80; i++) {
      const a = 0.12 + Math.random() * 0.62, v = (0.9 + Math.random() * 0.9) * Math.min(ht, 900) / 52;
      bits.push({ x: side ? w + 4 : -4, y: ht * 0.82, vx: (side ? -1 : 1) * v * Math.sin(a), vy: -v * Math.cos(a),
        r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.35, s: 5 + Math.random() * 6, kind: Math.random() < 0.25 ? 'dot' : Math.random() < 0.5 ? 'strip' : 'rect',
        color: colors[Math.floor(Math.random() * colors.length)], wob: Math.random() * 6.3 });
    }
  }
  // SLOW：動きの速さ（1 だと元の速さ）。落ちるのを少しゆっくりにしている
  const SLOW = 0.75, start = performance.now(), LIFE = 3200 / SLOW;
  const frame = (now) => {
    const age = now - start;
    g.clearRect(0, 0, w, ht);
    g.globalAlpha = Math.max(0, Math.min(1, (LIFE - age) / 600));
    for (const p of bits) {
      const drag = 0.985 ** SLOW;
      p.vy += 0.32 * SLOW; p.vx *= drag; p.vy *= drag; p.x += (p.vx + Math.sin((p.wob += 0.12 * SLOW)) * 0.6) * SLOW; p.y += p.vy * SLOW; p.r += p.vr * SLOW;
      if (p.y > ht + 20) continue;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.color;
      if (p.kind === 'dot') { g.beginPath(); g.arc(0, 0, p.s * 0.45, 0, Math.PI * 2); g.fill(); }
      else if (p.kind === 'strip') g.fillRect(-p.s * 0.2, -p.s, p.s * 0.4, p.s * 2);
      else g.fillRect(-p.s / 2, -p.s * 0.35 * Math.abs(Math.cos(p.wob)) - 1, p.s, p.s * 0.7 * Math.abs(Math.cos(p.wob)) + 2);
      g.restore();
    }
    if (age < LIFE) requestAnimationFrame(frame); else c.remove();
  };
  setTimeout(() => requestAnimationFrame(frame), 250);
}

export { todaysTapes, saveDays, cheer };
