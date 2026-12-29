/* ---------- 曲（設計書 §8.4） ----------
   Likes の「曲」は、Apple Music から書いた人がえらぶ。流すのは native.js の musicPlayer（契約していて許可した人は全曲、ほかの人は試聴）。
   保存するのは曲の ID・曲名・アーティスト・国・リンクだけ。ジャケットと試聴の URL は保存せず、見るときに Edge Function の music から引いて、
   開いているあいだだけ覚える（Apple の規約。ジャケットは再生といっしょにだけ出し、写真としては使わない） */
import { h, svgIcon } from './dom.js';
import { T } from './i18n.js';
import { notice } from './ask.js';
import { store } from './state.js';
import { musicPlayer } from './native.js';
import { why } from './errors.js';

/* ---------- さがす・引く ---------- */
// 国：Apple Music の国（許可した人）か、端末の地域。わからなければサーバーが決める
let region = null, access = null;   // access：musicPlayer.status() の答え
async function readAccess() { access = musicPlayer ? await musicPlayer.status() : null; return access; }
const storefront = () => (region ??= (async () => {
  const r = (await readAccess())?.region || new Intl.Locale(navigator.language || 'en').region || '';
  return /^[a-z]{2}$/i.test(r) ? r.toLowerCase() : '';
})());
async function callMusic(body) {
  if (store.mode === 'demo') return [];   // お試しモードはサーバーにつながない
  const sf = await storefront();
  return (await store.fn('music', { ...body, ...(sf ? { sf } : {}) })).songs;
}
const ONCE = 50;            // 一度に引ける数（supabase/functions/_shared/apple-music.js の MAX_SONGS）
const known = new Map();    // 曲の ID → { id, name, artist, url, preview, art }。この国で配信していなければ null
const searches = new Map(); // さがした言葉 → 結果
function searchSongs(text) {
  const q = text.replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!q) return Promise.resolve([]);
  if (!searches.has(q)) {
    const p = callMusic({ q }).then((list) => { for (const s of list) known.set(s.id, s); return list; });
    searches.set(q, p);
    p.catch(() => searches.delete(q));
  }
  return searches.get(q);
}
// 同じときにたのまれた分を、まとめて1回で引く
let queue = null;
function lookup(id) {
  if (known.has(id)) return Promise.resolve(known.get(id));
  if (!queue) {
    const ids = new Set();
    const done = new Promise((ok) => setTimeout(ok, 30)).then(async () => {
      queue = null;
      const all = [...ids];
      for (let i = 0; i < all.length; i += ONCE) {
        const part = all.slice(i, i + ONCE), got = await callMusic({ ids: part });
        for (const x of part) known.set(x, got.find((s) => s.id === x) || null);
      }
    });
    queue = { ids, done };
  }
  queue.ids.add(id);
  return queue.done.then(() => known.get(id));
}
// 曲のリンクは Apple Music のものだけ（相手やバックアップから来た値なので、ほかのリンクは出さない）
const appleUrl = (u) => (/^https:\/\/([a-z]+\.)?(music|itunes)\.apple\.com\//i.test(u || '') ? u : null);
// えらんである曲。前の形（iTunes からえらんだもの）も、番号が Apple Music と同じなので読める（2026-12-04 に確かめた）
const savedSong = (s) => {
  const id = String(s?.id ?? '');
  return /^\d{1,20}$/.test(id) && (s.provider === 'apple' || s.from === 'Apple Music') ? { id, name: s.name || '', artist: s.artist || '', url: appleUrl(s.url) } : null;
};
// 保存する曲の中身
const songRow = (t) => (t ? { provider: 'apple', id: t.id, name: t.name, artist: t.artist, url: t.url, ...(t.sf ? { sf: t.sf } : {}) } : null);

/* ---------- 流す ---------- */
// 流す曲はひとつだけ。変わったら、出ているボタンの見た目を合わせる。key はどのボタンの曲か
const now = { key: null, playing: false, busy: false, time: 0, duration: 0, mode: null, subs: new Set(), turn: 0 };
const paintAll = () => now.subs.forEach((f) => f());
const isPlaying = (key) => now.key === key && now.playing;
// 画面から消えたボタンは見張りをやめる（gone：消えたとき）
function onPlay(node, f, gone) {
  let seen = false;
  now.subs.add(function sub() { if (node.isConnected) seen = true; else if (seen) { now.subs.delete(sub); gone?.(); return; } f(); });
}
musicPlayer?.onState((s) => {
  if (!now.key || now.busy) return;
  if (s.failed) notice(T('songs.couldntPlay'));
  Object.assign(now, { playing: !!s.playing, time: s.time || 0, duration: s.duration || 0 });
  if (s.ended) Object.assign(now, { key: null, mode: null });
  paintAll();
});
function stopSong() {
  if (!now.key) return;
  now.turn++;
  Object.assign(now, { key: null, playing: false, busy: false, time: 0, duration: 0, mode: null });
  musicPlayer?.stop(); paintAll();
}
async function toggle(key, id) {
  if (now.key === key && now.busy) return;
  const mine = ++now.turn;
  try {
    if (now.key === key && now.mode) {   // 同じ曲：止める・続きから
      const on = !now.playing;
      now.playing = on; paintAll();
      await (on ? musicPlayer.resume() : musicPlayer.pause());
      return;
    }
    Object.assign(now, { key, playing: false, busy: true, time: 0, duration: 0, mode: null }); paintAll();
    const song = await lookup(id);
    if (mine !== now.turn) return;
    if (!song) { stopSong(); notice(T('songs.notHere')); return; }
    const r = await musicPlayer.play(id, song.preview);
    if (mine !== now.turn || !r) return;
    Object.assign(now, { mode: r.mode, busy: false, playing: true }); paintAll();
  } catch (e) {
    if (mine !== now.turn) return;
    console.warn('music:', e?.code || e?.message || e);
    stopSong();
    notice(e?.code === 'NO_PREVIEW' ? T('songs.noPreview') : e?.message === 'too_many' ? T('songs.tooMany') : T('songs.couldntPlay'));
  }
}
// 全曲を聴けるようにする：iOS の許可の窓を出す
async function connect() {
  try { access = await musicPlayer.connect(); } catch (e) { console.warn('music connect:', e?.message || e); notice(T('songs.couldntConnect')); return; }
  console.log(`music: ${access.auth} full=${access.full}`);
  region = null; known.clear(); searches.clear();   // 国が変わることがある
  if (access.auth !== 'authorized') notice(T('songs.notAllowed'), { text: T('songs.allowInSettings') });
  else if (!access.full) notice(T('songs.needsSubscription'), { text: T('songs.previewStillPlays') });
  else stopSong();   // 次に ▶ を押したら全曲
  paintAll();
}

/* ---------- 画面 ---------- */
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/></svg>';
const paintBtn = (b, key) => { const on = isPlaying(key); svgIcon(b, on ? PAUSE : PLAY); b.classList.toggle('on', on); b.classList.toggle('busy', now.key === key && now.busy); };

// コルクボードのポラロイドに付ける小さな再生ボタン。曲をえらんでいない・ブラウザ（流せない）なら null
function songBadge(e) {
  const song = savedSong(e.song);
  if (!song || !musicPlayer) return null;
  const key = `like:${e.id}`;
  const b = h('span', { class: 'song-play', role: 'button', tabindex: '0', 'aria-label': T('songs.play', { title: e.title }) });
  const paint = () => paintBtn(b, key);
  onPlay(b, paint); paint();
  const go = (ev) => { ev.stopPropagation(); ev.preventDefault(); toggle(key, song.id); };
  b.addEventListener('click', go);
  b.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') go(ev); });
  return b;
}
const link = (href, text) => h('a', { class: 'chip', href, target: '_blank', rel: 'noopener' }, text);
// ほかのアプリの検索をひらくだけのリンク（API は使わない）
const searchLinks = (q) => [link(`https://open.spotify.com/search/${encodeURIComponent(q)}`, 'SPOTIFY'), link(`https://music.youtube.com/search?q=${encodeURIComponent(q)}`, 'YOUTUBE')];
const appleSearch = (q) => link(`https://music.apple.com/search?term=${encodeURIComponent(q)}`, 'APPLE MUSIC');
const artBox = (art, btn) => h('div', { class: 'song-art' }, art && h('img', { src: art, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }), btn);
const songText = (t, ...more) => h('div', { class: 'song-txt' }, h('b', {}, t.name), h('small', {}, t.artist), more);

// 詳細やカードに出すプレーヤー。choose：曲をえらんでいない記録で、書いた人に出す「曲をえらぶ」を押したとき（なければ出さない）
function songPlayer(e, { choose } = {}) {
  const box = h('div', { class: 'song' });
  const song = savedSong(e.song);
  if (!song) {   // 曲をえらんでいない（前からの記録）：さがすリンクだけ
    const name = e.song?.name ? `${e.song.name} ${e.song.artist || ''}`.trim() : e.title;
    box.append(h('div', { class: 'song-links' }, choose && h('button', { type: 'button', class: 'chip', onclick: choose }, T('songs.pickASong')),
      h('span', { class: 'muted' }, T('songs.fullSong')), appleSearch(name), searchLinks(name)));
    return box;
  }
  const key = `like:${e.id}`;
  const render = (t, art, playable) => {
    const btn = playable && h('button', { type: 'button', class: 'song-btn', 'aria-label': T('songs.play', { title: t.name }), onclick: () => toggle(key, song.id) });
    const bar = h('i', {}), note = h('small', { class: 'song-note' });
    const full = playable && h('button', { type: 'button', class: 'chip', 'aria-label': T('songs.fullSongLabel'), onclick: connect }, T('songs.full'));
    const paint = () => {
      const mine = now.key === key;
      if (btn) paintBtn(btn, key);
      bar.style.width = mine && now.duration ? `${Math.min(100, (now.time / now.duration) * 100)}%` : '0%';
      note.textContent = !playable ? T('songs.notHere') : (mine && now.mode ? now.mode === 'full' : access?.full) ? T('songs.fullOnAppleMusic') : T('songs.previewFromAppleMusic');
      if (full) full.hidden = !access || access.auth === 'authorized';
    };
    onPlay(box, paint);
    box.replaceChildren(
      h('div', { class: 'song-main' }, playable && artBox(art, btn), songText(t, playable && h('span', { class: 'song-bar' }, bar), (playable || musicPlayer) && note)),
      h('div', { class: 'song-links' }, full, appleUrl(t.url) && link(t.url, 'APPLE MUSIC'), searchLinks(`${t.name} ${t.artist}`)));
    paint();
  };
  render(song, null, !!musicPlayer);
  if (musicPlayer) {
    lookup(song.id).then((t) => render(t || song, t?.art, !!t), (err) => console.warn('music:', err?.message || err));
    if (!access) readAccess().then(paintAll);
  }
  return box;
}
// 足す・なおすときに、曲をえらぶ欄。さがした結果からタップでえらぶ（流して確かめられる）
// value：えらんである曲。query：はじめにさがす言葉（好きなもの の欄）。onPick(track | null)：えらんだ・外したとき
let pickers = 0;
function songPicker({ value, query = '', onPick }) {
  let sel = savedSong(value), list = [], seq = 0, timer = 0, typed = false;
  const input = h('input', { type: 'text', class: 'song-q', enterkeyhint: 'search', value: query,
    placeholder: T('songs.searchByTitleOrArtist'), 'aria-label': T('songs.searchForTheSong'),
    oninput: () => { typed = true; find(600); },
    onkeydown: (ev) => { if (ev.key === 'Enter' && !ev.isComposing && ev.keyCode !== 229) { ev.preventDefault(); find(0); } } });
  const status = h('p', { class: 'hint song-status', role: 'status' });
  const rows = h('div', { class: 'song-list' });
  const chosen = h('div', { class: 'song-chosen' });
  const root = h('div', { class: 'song-pick' }, chosen, input, status, rows);
  const mine = `pick${++pickers}:`;   // 前に閉じた曲えらびの後始末で、こちらの曲を止めないように、ひとつずつ分ける
  const keyOf = (t) => `${mine}${t.id}`;
  let btns = [];
  const art = (t) => {
    const btn = musicPlayer && h('button', { type: 'button', class: 'song-btn', 'aria-label': T('songs.play', { title: t.name }),
      onclick: (ev) => { ev.stopPropagation(); toggle(keyOf(t), t.id); } });
    if (!btn) return null;   // 流せないところでは、ジャケットも出さない
    btns.push([btn, keyOf(t)]);
    return artBox(known.get(t.id)?.art, btn);
  };
  const paint = () => btns.forEach(([b, key]) => paintBtn(b, key));
  const stop = () => { if (now.key?.startsWith(mine)) stopSong(); };
  onPlay(root, paint, stop);   // 画面を閉じたら、ためし聴きも止める（止めるボタンがなくなるので）
  const choose = async (t) => { stop(); sel = t; render(); onPick({ ...t, sf: await storefront() }); };
  function render() {
    btns = [];
    chosen.hidden = !sel; input.hidden = !!sel; status.hidden = !!sel; rows.hidden = !!sel;
    if (sel) {
      chosen.replaceChildren(h('div', { class: 'song-main' }, art(sel), songText(sel)),
        h('div', { class: 'song-links' },
          h('button', { type: 'button', class: 'chip', onclick: () => { stop(); sel = null; onPick(null); render(); if (input.value.trim()) find(0); input.focus(); } }, T('songs.change'))));
    } else {
      rows.replaceChildren(...list.map((t) => h('div', { class: 'song-row' }, art(t),
        h('button', { type: 'button', class: 'song-choose', onclick: () => choose(t) }, songText(t), h('span', { class: 'chip' }, T('songs.pick'))))));
    }
    paint();
  }
  const say = (t) => { status.textContent = t; };
  function find(ms) {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = input.value.trim(), my = ++seq;
      if (!q) { list = []; say(''); render(); return; }
      say(T('songs.searching'));
      let found = [], bad = '';
      try { found = await searchSongs(q); } catch (e) { console.warn('music:', e?.message || e); bad = e?.message === 'too_many' ? T('songs.tooMany') : why(e); }
      if (my !== seq || sel) return;
      list = found;
      say(bad || (!list.length ? T('songs.nothingFoundTryAddingThe') : musicPlayer ? T('songs.toPreviewPickToChoose') : ''));
      render();
    }, ms);
  }
  // 好きなもの の欄が変わったら、自分でさがす言葉を書きかえていないかぎり、それでさがし直す
  root.setQuery = (q) => { if (typed || sel || (q === input.value && list.length)) return; input.value = q; find(700); };
  render();
  if (sel && musicPlayer) lookup(sel.id).then((t) => { if (t && sel?.id === t.id) render(); }, (e) => console.warn('music:', e?.message || e));
  if (!sel && query.trim()) find(0);
  return root;
}

// 共有で届いた曲のリンク（ID）から、保存できる形の曲を引く。この国で配信していなければ null（pages/inbox.js）
async function findSong(id) {
  const t = await lookup(id);
  return t ? { ...t, sf: await storefront() } : null;
}

export { songBadge, songPlayer, songPicker, songRow, findSong };
