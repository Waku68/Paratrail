// コルクボードのポラロイド：タップでえらぶ（S / M / L / DONE の帯が出る）→ えらんだカードはそのまま指で動かせる（重ねてもいい）。
// 長押しで詳細を開く。大きさは帯の S / M / L で変える（つまんで変えるのはやめた）。
// 並びと大きさはこの端末だけに残す（相手の画面は変わらない）。何も動かしていないボードは、新しい順の並び。
// 1枚でも動かしたら、ぜんぶその場所で覚える。あとから足したカードは、空いているところに、いちばん前で置く（settle）。
import { h } from './dom.js';
import { localKey } from './store.js';
import { prefs as kv, haptic } from './native.js';
import { T } from './i18n.js';

const KEY = localKey('paratrail-cork');
const SIZES = { S: 0.72, M: 1, L: 1.45 };
const HOLD = 400, SLOP = 8, EDGE = 80, MIN_K = 0.55, MAX_K = 2.5;

let saved = null;
function boards() {
  saved ??= kv.getJSON(KEY) || {};
  return saved;
}
function save() { kv.setJSON(KEY, saved); }   // 入らなくても、この画面の間は動く

// ボードの見た目（設定画面・ぜんぶ共通）と大きさ（ボードごと・MORE の SIZE）。この端末だけ
//  look：cork（コルクと画鋲）/ white（ホワイトボードと磁石）
//  sizes[ボード]：{ w：横幅（画面の 1〜3 倍）, rows：高さ（段の数 1〜8。0 は自動＝カードに合わせて下へのびる）}
//  前の、ボードぜんぶ共通の大きさ（w / rows、もっと前の shape: 'wide'＝1倍・2段）は、自分の大きさをまだ決めていないボードに使う
const PREF_KEY = localKey('paratrail-board');
const W_MAX = 3, ROWS_MAX = 8;
function prefs() {
  return kv.getJSON(PREF_KEY) || {};
}
function savePrefs(v) { kv.setJSON(PREF_KEY, v); }   // 入らなければ今回だけ
const cleanSize = (v = {}) => ({
  w: Number.isFinite(v.w) ? Math.min(W_MAX, Math.max(1, v.w)) : 1,
  rows: Number.isInteger(v.rows) ? Math.min(ROWS_MAX, Math.max(0, v.rows)) : v.shape === 'wide' ? 2 : 0,
});
const boardLook = () => (prefs().look === 'white' ? 'white' : 'cork');
function setBoardLook(look) { savePrefs({ ...prefs(), look }); }
function boardSize(board) { const p = prefs(); return cleanSize(p.sizes?.[board] || p); }
function setBoardSize(board, size) { const p = prefs(); savePrefs({ ...p, sizes: { ...p.sizes, [board]: cleanSize({ ...boardSize(board), ...size }) } }); }
// 列の数：横幅1倍で3列。段を決めていて入りきらないときだけ、列をふやして右へのばす
function boardCols(board, n) {
  const { w, rows } = boardSize(board);
  return Math.max(3, Math.round(w * 3), rows ? Math.ceil(n / rows) : 0);
}
// 並びは大きさごとに別々に覚えておく（ちがう大きさで動かした並びは持ちこまない）。いつもの大きさと、前の「横長」は前と同じ名前
const layoutKey = (board) => {
  const { w, rows } = boardSize(board);
  return w === 1 && rows === 0 ? board : w === 1 && rows === 2 ? `${board}:wide` : `${board}:${w}x${rows}`;
};
const hasLayout = (board) => Object.keys(boards()[layoutKey(board)] || {}).length > 0;
function resetLayout(board) { delete boards()[layoutKey(board)]; save(); }

/* board：'like' など。grid：.cork-grid。cards：[{ el, seed, s（もとの傾き用の大きさ） }]。
   置き場所は「ボードの左上から、横幅1倍のときのボードの中の幅を1とした x, y」で持つ（画面の幅が変わっても同じ見た目に）。
   いちばん外側（.cork-board）が横にスクロールし、枠つきのボードは中で枠ごと動く（枠はボードの本当の端にだけ出る）。
   段の数を決めたボードは右へ伸ばし、自動のボードは下へ伸ばす。
   SIZE で大きさを変えたら rekey() を呼ぶ（その大きさで覚えている並びに入れかえる） */
function movable(name, grid, cards, onChange) {
  const fixed = () => boardSize(name).rows > 0;
  const all = boards();
  const seeds = new Set(cards.map((c) => c.seed));
  let board, lay;
  function load() {
    board = layoutKey(name);
    lay = all[board] || {};
    let pruned = false;
    for (const k of Object.keys(lay)) if (!seeds.has(k)) { delete lay[k]; pruned = true; }
    if (pruned) { if (Object.keys(lay).length) all[board] = lay; else delete all[board]; save(); }
  }
  load();
  // 動かしたら、ほかのカードも今の場所で覚える（足したときに、ずれて重ならないように）
  const keep = () => { cards.forEach(pin); all[board] = lay; save(); onChange?.(); };
  // 動かす前の、もとの置き方（並びのない大きさに切りかえたときに戻す）
  for (const c of cards) c.orig = { x: c.el.style.getPropertyValue('--x'), y: c.el.style.getPropertyValue('--y'), s: c.el.style.getPropertyValue('--s') };

  const scroller = () => grid.closest('.cork-board');
  // 位置の目もり：横幅1倍のときの grid の幅（＝見えている幅から、外側の余白・枠・ボードの内側の余白をひいたもの）
  const W = () => {
    const sc = scroller(), f = grid.closest('.cork-frame');
    if (!sc || !f) return grid.clientWidth || 1;
    const cs = getComputedStyle(sc), inner = getComputedStyle(grid.parentElement);
    return (sc.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - (f.offsetWidth - f.clientWidth)
      - parseFloat(inner.paddingLeft) - parseFloat(inner.paddingRight)) || 1;
  };
  const BW = () => grid.clientWidth || 1;   // ボードの中の幅（右の端まで）
  const kOf = (c) => { const k = lay[c.seed]?.k; return typeof k === 'number' ? k : SIZES[k] || 1; };
  const scale = (c) => c.s * kOf(c);
  const px = (el, name) => parseFloat(el.style.getPropertyValue(name)) || 0;
  // いま見えている位置（傾ける前の箱の左上）を、置き場所として書きとめる
  function pin(c) {
    const L = lay[c.seed] ||= {};
    if (L.x == null) { L.x = (c.el.offsetLeft + px(c.el, '--x')) / W(); L.y = (c.el.offsetTop + px(c.el, '--y')) / W(); }
    return L;
  }
  const raise = (c) => { pin(c).z = 1 + Math.max(0, ...Object.values(lay).map((v) => v.z || 0)); };
  // ボードからはみ出さないように（大きくするのは真ん中から。下へはボードを伸ばす）
  function clamp(c, x, y) {
    const w = c.el.offsetWidth, hh = c.el.offsetHeight, s = scale(c);
    const minX = (w * s - w) / 2, minY = (hh * s - hh) / 2;
    if (fixed()) return [Math.max(minX, x), Math.max(minY, Math.min(grid.clientHeight - (hh + hh * s) / 2, y))];
    const maxX = BW() - (w + w * s) / 2;
    return [Math.max(minX, Math.min(maxX, x)), Math.max(minY, y)];
  }
  function place(c) {
    const L = lay[c.seed];
    if (!L) return;
    c.el.style.setProperty('--s', scale(c).toFixed(3));
    if (L.x != null) {
      c.el.style.setProperty('--x', `${(L.x * W() - c.el.offsetLeft).toFixed(1)}px`);
      c.el.style.setProperty('--y', `${(L.y * W() - c.el.offsetTop).toFixed(1)}px`);
    }
    c.el.style.zIndex = L.z ? String(2 + L.z) : '';
  }
  // 下へ動かしたぶん、ボードを伸ばす
  function fit() {
    if (fixed()) {
      grid.style.minHeight = '';
      let need = 0;
      for (const c of cards) {
        const L = lay[c.seed];
        if (L?.x != null) need = Math.max(need, L.x * W() + (c.el.offsetWidth + c.el.offsetWidth * scale(c)) / 2 + 12);
      }
      const natural = Math.max(0, ...cards.map((c) => c.el.offsetLeft + c.el.offsetWidth));
      grid.style.minWidth = need > natural ? `${Math.ceil(need)}px` : '';
      return;
    }
    let need = 0;
    for (const c of cards) {
      const L = lay[c.seed];
      if (!L || L.x == null) continue;
      const hh = c.el.offsetHeight;
      need = Math.max(need, L.y * W() + (hh + hh * scale(c)) / 2 + 6);
    }
    const natural = Math.max(0, ...cards.map((c) => c.el.offsetTop + c.el.offsetHeight));
    grid.style.minWidth = '';
    grid.style.minHeight = need > natural ? `${Math.ceil(need)}px` : '';
  }
  // 見えている箱（傾きは入れない）
  const boxAt = (c, x, y) => { const w = c.el.offsetWidth, hh = c.el.offsetHeight, s = scale(c); return { l: x + (w - w * s) / 2, t: y + (hh - hh * s) / 2, r: x + (w + w * s) / 2, b: y + (hh + hh * s) / 2 }; };
  // 並びを覚えているボードに、場所の決まっていないカードがあれば、ほかのカードと重ならないところに置く：
  // もとの並びの場所が空いていればそこ、なければ上から順にさがす（下・右へはボードが伸びるので、かならず見つかる）
  function settle() {
    const fresh = cards.filter((c) => lay[c.seed]?.x == null);
    if (!fresh.length || !Object.values(lay).some((L) => L.x != null) || grid.clientWidth < 1 || fresh.some((c) => !c.el.offsetHeight)) return;
    const taken = cards.filter((c) => !fresh.includes(c)).map((c) => boxAt(c, lay[c.seed].x * W(), lay[c.seed].y * W()));
    // over：ここまでの重なりは気にしない。もとの並びの場所は、角が少し重なってよい（12）。さがすときは、画鋲の分もふくめてすきまを空ける（-10）
    const free = (b, over = -10) => taken.every((t) => Math.min(b.r, t.r) - Math.max(b.l, t.l) <= (over < 0 ? -2 : over) || Math.min(b.b, t.b) - Math.max(b.t, t.t) <= over);
    const step = W() / 24;
    const spot = (c) => {
      const home = [c.el.offsetLeft + px(c.el, '--x'), c.el.offsetTop + px(c.el, '--y')];
      if (free(boxAt(c, ...home), 12)) return home;
      const right = Math.max(BW(), ...taken.map((t) => t.r + c.el.offsetWidth * 2)), below = Math.max(0, ...taken.map((t) => t.b)) + step * 2;
      const tall = c.el.offsetHeight, [x0, y0] = clamp(c, 0, 0);
      const xs = [], ys = [];
      for (let x = x0; x <= (fixed() ? right : clamp(c, Infinity, 0)[0]) + 0.5; x += step) xs.push(x);
      for (let y = y0; y <= (fixed() ? grid.clientHeight - tall : below) + 0.5; y += step) ys.push(y);
      // 段を決めたボードは左から（右へ伸びる）、自動のボードは上から（下へ伸びる）
      if (fixed()) { for (const x of xs) for (const y of ys) if (free(boxAt(c, x, y))) return [x, y]; } else for (const y of ys) for (const x of xs) if (free(boxAt(c, x, y))) return [x, y];
      return home;
    };
    for (const c of fresh) {
      const [x, y] = spot(c);
      taken.push(boxAt(c, x, y));
      lay[c.seed] = { ...lay[c.seed], x: x / W(), y: y / W() };
    }
    fresh.reverse().forEach(raise);   // 新しいものほど前
    save();
  }
  const relayout = () => { settle(); cards.forEach(place); fit(); aimBar(); };
  // 大きさを変えたとき：その大きさの並びを読みなおして、並びのないカードはもとの置き方に戻す
  function rekey() {
    unpick();
    load();
    for (const c of cards) {
      if (lay[c.seed]) continue;
      c.el.style.setProperty('--x', c.orig.x); c.el.style.setProperty('--y', c.orig.y); c.el.style.setProperty('--s', c.orig.s); c.el.style.zIndex = '';
    }
    relayout();
  }
  // 横長のボードを横にスクロールしたら、大きさの帯もついていく（ボードは描いた直後はまだ画面に入っていないので、次の描画で）
  requestAnimationFrame(() => scroller()?.addEventListener('scroll', aimBar, { passive: true }));
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(relayout);
    ro.observe(grid);
    cards.forEach((c) => ro.observe(c.el));
  } else requestAnimationFrame(relayout);

  // 大きさを変える（真ん中から。ボードの幅より大きくはしない）
  function resize(c, k) {
    const L = pin(c);
    L.k = Math.max(MIN_K, Math.min(MAX_K, W() / (c.el.offsetWidth * c.s), k));
    if (Math.abs(L.k - 1) < 0.04) delete L.k;
    [L.x, L.y] = clamp(c, L.x * W(), L.y * W()).map((v) => v / W());
    place(c); fit(); aimBar();
  }

  /* ---------- えらんだカードと、大きさの帯（S / M / L / DONE） ---------- */
  let picked = null, bar = null;
  function aimBar() {
    if (!bar) return;
    if (!picked?.el.isConnected) { unpick(); return; }
    const g = grid.getBoundingClientRect(), r = picked.el.getBoundingClientRect();
    const bw = bar.offsetWidth, bh = bar.offsetHeight;
    let top = r.top - g.top - bh - 12;
    if (top < -8) top = r.bottom - g.top + 12;
    bar.style.top = `${top}px`;
    // 横長のボードは、いま見えている範囲の中に置く（はみ出すと切れて見えない）
    const sr = scroller()?.getBoundingClientRect();
    const lo = sr ? sr.left - g.left + 2 : -6, hi = sr ? sr.right - g.left - bw - 2 : BW() - bw + 6;
    bar.style.left = `${Math.max(lo, Math.min(hi, r.left - g.left + r.width / 2 - bw / 2))}px`;
    const k = kOf(picked);
    bar.querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('on', Math.abs(SIZES[b.dataset.k] - k) < 0.02));
  }
  // えらんだカードの上だけ、指を動かしてもページ（ボード）をスクロールさせない。
  // ほかのカードにはこのしかけを付けない（付けると、ブラウザがスクロールを始める前に毎回 JS を待つので、すべりが遅れる）
  const noScroll = (ev) => { if (ev.cancelable) ev.preventDefault(); };
  function unpick() {
    picked?.el.removeEventListener('touchmove', noScroll);
    bar?.remove(); picked?.el.classList.remove('picked');
    bar = null; picked = null;
    document.removeEventListener('pointerdown', outside, true);
  }
  function outside(ev) { if (ev.isPrimary && bar && !bar.contains(ev.target) && !picked?.el.contains(ev.target)) unpick(); }
  function pick(c) {
    if (picked === c) return;
    unpick();
    picked = c;
    bar = h('div', { class: 'cork-bar', role: 'group', 'aria-label': T('cork.sizeGroup') },
      Object.keys(SIZES).map((k) => h('button', { type: 'button', 'data-k': k, onclick: () => { raise(c); resize(c, SIZES[k]); keep(); } }, k)),
      h('button', { type: 'button', class: 'done', onclick: unpick }, T('cork.done')));
    c.el.classList.add('picked');
    c.el.addEventListener('touchmove', noScroll, { passive: false });
    grid.append(bar);
    aimBar();
    document.addEventListener('pointerdown', outside, true);
  }

  /* ---------- 指の動き ----------
     どのカードでも：長押しで詳細。えらんだカードだけ：指を動かすとついてくる（ページはスクロールしない） */
  let press = null, swallow = null, raf = 0;
  const isInner = (t, el) => { const b = t.closest('button, a, [role=button]'); return b && b !== el; }; // 曲の再生ボタンなど
  function follow() {
    const { c, gx, gy } = press;
    const g = grid.getBoundingClientRect();
    const [x, y] = clamp(c, press.px - g.left - gx, press.py - g.top - gy);
    const L = lay[c.seed];
    L.x = x / W(); L.y = y / W();
    place(c); fit(); aimBar();
  }
  // 画面の上下の端に寄せると、そのまま流れる（横長のボードは、ボードの左右の端に寄せると横にも流れる）
  function scrollLoop() {
    if (!press?.moving) return;
    const bottom = innerHeight - EDGE - 40;
    const v = press.py < EDGE ? -(EDGE - press.py) / 5 : press.py > bottom ? (press.py - bottom) / 5 : 0;
    if (v) { window.scrollBy(0, v); follow(); }
    const sc = scroller();
    if (sc) {
      const r = sc.getBoundingClientRect(), E = 48;
      const hx = press.px < r.left + E ? -(r.left + E - press.px) / 4 : press.px > r.right - E ? (press.px - r.right + E) / 4 : 0;
      if (hx) { sc.scrollLeft += hx; follow(); }
    }
    raf = requestAnimationFrame(scrollLoop);
  }
  function startMove() {
    const { c } = press;
    clearTimeout(press.timer);
    press.moving = true;
    raise(c);
    const L = pin(c);
    place(c);
    const g = grid.getBoundingClientRect();
    press.gx = press.sx - g.left - L.x * W();
    press.gy = press.sy - g.top - L.y * W();
    c.el.classList.add('lifted');
    haptic('lift');
    try { c.el.setPointerCapture(press.id); } catch { /* もう離れていたら、そのまま */ }
    follow();
    raf = requestAnimationFrame(scrollLoop);
  }
  function longPress() {
    const { c } = press;
    press.done = true;
    swallow = c.el;               // 指を離したときのタップは、えらぶのに使わない
    haptic('lift');
    unpick();
    c.el.click();                 // 詳細を開く（detail が 0 のクリックは、そのまま通す）
  }
  function release(ev) {
    if (!press || (ev?.pointerId != null && ev.pointerId !== press.id)) return;
    clearTimeout(press.timer);
    cancelAnimationFrame(raf);
    const { c, moving, done } = press;
    press = null;
    removeEventListener('pointerup', release);
    removeEventListener('pointercancel', release);
    // 長押しで詳細を開いたあと、指を離したときのクリックが開いた詳細（の外側）に当たって閉じないように
    if (done) {
      const eat = (e) => { e.preventDefault(); e.stopPropagation(); };
      addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', eat, { capture: true }), 500);
    }
    if (!moving) return;
    swallow = c.el;
    c.el.classList.remove('lifted');
    haptic('drop');
    fit(); keep(); aimBar();
  }
  for (const c of cards) {
    const el = c.el;
    el.addEventListener('pointerdown', (ev) => {
      if (ev.button > 0 || !ev.isPrimary || press || isInner(ev.target, el)) return;
      if (ev.pointerType === 'mouse') ev.preventDefault(); // 文字の選択や、画像の引きずりを出さない
      swallow = null;
      press = { c, id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, px: ev.clientX, py: ev.clientY, moving: false, done: false };
      press.timer = setTimeout(longPress, HOLD);
      // カードの外で指（ボタン）を離したときも、ここで終える
      addEventListener('pointerup', release);
      addEventListener('pointercancel', release);
    });
    el.addEventListener('pointermove', (ev) => {
      if (!press || press.c !== c || ev.pointerId !== press.id || press.done) return;
      press.px = ev.clientX; press.py = ev.clientY;
      if (press.moving) follow();
      else if (Math.hypot(ev.clientX - press.sx, ev.clientY - press.sy) > SLOP) {
        if (picked === c) startMove(); else release();
      }
    });
    // 中の文字などがつかんでいた指をカードがつかみ直したときの通知は、終わりではない
    el.addEventListener('lostpointercapture', (ev) => { if (ev.target === el && press?.moving && press.c === c) release(ev); });
    el.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }
  // タップ：詳細は開かずに、えらぶ。キーボード（Enter）と長押しのクリックは、今までどおり詳細を開く
  grid.addEventListener('click', (ev) => {
    const el = ev.target.closest('.pol');
    if (!el || isInner(ev.target, el) || ev.detail === 0) return;
    ev.preventDefault(); ev.stopPropagation();
    if (swallow === el) { swallow = null; return; }
    const c = cards.find((x) => x.el === el);
    if (c) pick(c);
  }, true);
  // PC：ダブルクリックでも詳細を開く
  grid.addEventListener('dblclick', (ev) => {
    const el = ev.target.closest('.pol');
    if (el && !isInner(ev.target, el)) { unpick(); el.click(); }
  });
  return { rekey };
}

/* 横長のボードの横スクロールは、指についていくだけにする（離したあとに、すべって流れない）。
   指が動きだした向きで決める：横なら、ブラウザのスクロールを止めて（touchmove の preventDefault）指の動いたぶんだけ scrollLeft を動かす。
   縦ならブラウザにまかせる（ページはいつもどおり縦にスクロールする）。touch-action は iPhone で効かない値があるので使わない。
   マウス（ホイール・トラックパッド）はいままでどおり。えらんだカードの上は、カードを動かすほうが使う */
function noGlide(sc) {
  let d = null;
  const eat = (e) => { e.preventDefault(); e.stopPropagation(); };
  sc.addEventListener('touchstart', (ev) => {
    d = null;
    if (ev.touches.length !== 1 || ev.target.closest('.pol.picked')) return;
    const t = ev.touches[0];
    d = { x: t.clientX, y: t.clientY, left: sc.scrollLeft, dir: '' };
  }, { passive: true });
  sc.addEventListener('touchmove', (ev) => {
    if (!d) return;
    if (ev.touches.length !== 1) { d = null; return; }   // 2本目の指（ピンチ）はブラウザにまかせる
    const t = ev.touches[0], dx = t.clientX - d.x, dy = t.clientY - d.y;
    if (!d.dir) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 3) return;   // ブラウザがスクロールを始める前に決める
      d.dir = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (d.dir !== 'x') return;
    if (ev.cancelable) ev.preventDefault();
    sc.scrollLeft = d.left - dx;
  }, { passive: false });
  sc.addEventListener('touchend', () => {
    // 横に動かしたあとのクリックで、カードをえらんだり開いたりしない
    if (d?.dir === 'x') { sc.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => sc.removeEventListener('click', eat, { capture: true }), 400); }
    d = null;
  });
  sc.addEventListener('touchcancel', () => { d = null; });
}

export { movable, noGlide, hasLayout, resetLayout, boardLook, setBoardLook, boardSize, setBoardSize, boardCols, W_MAX, ROWS_MAX };
