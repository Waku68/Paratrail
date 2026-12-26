// 受け取ったもの（共有シートで届いた・アプリの中で貼った）を読み分ける：何か・どこに入れるか・フォームに何を入れておくか（設計書 §7.2）。
// 画面もネットも使わない（ためすのは scripts/sort-item.test.mjs）。リンクは開かない（読むのは、リンクの字と題名だけ）。
// 受け取った中身は、ログに出さない。

// 種類ごとの、入れ先（先頭がおすすめ）
const TO = {
  song: ['like', 'wish', 'gift'],     // Apple Music の曲。曲もえらんでおく
  music: ['like', 'wish', 'gift'],    // ほかの音楽のリンク（アルバム・Spotify など）
  place: ['wish', 'place', 'like'],   // Apple マップの場所
  gmaps: ['wish', 'place', 'like'],   // Google マップのリンク（名前は来ない）
  page: ['wish', 'place', 'like', 'gift'],
  text: ['wish', 'place', 'like', 'gift'],
  photo: ['place', 'wish', 'like', 'gift'],
  photos: ['place', 'wish'],          // 何枚もあるとき。写真が1枚だけの入れ先は出さない（残りが消えてしまう）
};
const urlOf = (s) => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; } };
const isHost = (host, ...names) => names.some((n) => host === n || host.endsWith(`.${n}`));
const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const decode = (s) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return ''; } };
const isCoords = (s) => /^[-\d.,\s]+$/.test(s);
const TITLE_MAX = 80;

// 文の中のリンク。日本語の文では、リンクのすぐ後ろに字が続くことがあるので、URL に使える字だけを読む
const LINK = /https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/g;
const linksIn = (text) => (text.match(LINK) || []).map((s) => s.replace(/[.,;:!?)\]']+$/, ''));

// maps.apple.com の場所のリンク：名前と Place ID だけを取り出す（座標・住所は保存できない。Apple の規約）。
// ios/App/ShareExtension/ShareReader.swift の applePlace とそろえる
function applePlace(u) {
  if (u?.hostname !== 'maps.apple.com' || u.pathname.startsWith('/guides')) return null;
  const name = [u.searchParams.get('name'), u.searchParams.get('q')].map(oneLine).find((s) => s && !isCoords(s)) || '';
  return { name, placeId: u.searchParams.get('place-id') || null };
}
// Google マップの長いリンクには、場所の名前が入っている（座標も入っているが、読まない）
function googleMap(u) {
  const h = u.hostname;
  const google = /^(www\.|maps\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(h);
  if (!(h === 'maps.app.goo.gl' || (h === 'goo.gl' && u.pathname.startsWith('/maps')) || (google && (h.startsWith('maps.') || u.pathname.startsWith('/maps'))))) return null;
  const seg = /\/maps\/place\/([^/@]+)/.exec(u.pathname)?.[1];
  const name = [seg ? decode(seg) : '', u.searchParams.get('q')].map(oneLine).find((s) => s && !isCoords(s)) || '';
  return { name };
}
// Apple Music：曲なら id。アルバムのリンクは ?i= に曲の ID が付く
function appleMusic(u) {
  if (!isHost(u.hostname, 'music.apple.com')) return null;
  const id = u.searchParams.get('i') || /\/song\/(?:[^/]+\/)?(\d+)\/?$/.exec(u.pathname)?.[1] || '';
  return { id: /^\d{1,20}$/.test(id) ? id : null };
}
const otherMusic = (u) => isHost(u.hostname, 'open.spotify.com', 'spotify.link', 'music.youtube.com', 'music.line.me', 'music.amazon.co.jp', 'music.amazon.com', 'soundcloud.com');

// ページの題名から、名前に使えそうなところ。直すのはフォームでできるので、はっきりわかるものだけ削る
function pageName(title, u) {
  let s = oneLine(title);
  if (u && isHost(u.hostname, 'tabelog.com')) {   // 「店の名前 （よみ） - 駅/ジャンル | 食べログ」
    s = s.replace(/^【[^】]*】\s*/, '').replace(/\s*[|｜]\s*食べログ.*$/, '').replace(/\s*\[食べログ\]\s*$/, '');
    s = s.replace(/\s+-\s+[^-]*$/, '').replace(/\s*[（(][^（()）]*[)）]\s*$/, '');
  } else if (u && isHost(u.hostname, 'music.apple.com')) {   // 「Apple Music で…を聴く」の形は言語ごとにちがうので、記号だけ
    s = s.replace(/^\u200e/, '').replace(/\s*[|｜-]\s*Apple\s*Music.*$/i, '');
  } else {
    s = s.replace(/\s+[|｜]\s+[^|｜]+$/, '').replace(/([^\s])[|｜][^|｜]+$/, '$1');   // 終わりの「 | サイトの名前」
  }
  return (s || oneLine(title)).slice(0, TITLE_MAX);
}
// 写真の撮った日時（EXIF の「2026:05:03 14:20:11」）→ 2026-05-03
function takenDay(s) {
  const m = /^(\d{4}):(\d{2}):(\d{2})/.exec(s || '');
  if (!m) return null;
  const d = `${m[1]}-${m[2]}-${m[3]}`, t = Date.parse(`${d}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().startsWith(d) && +m[1] > 1900 ? d : null;
}
const onEarth = (im) => Number.isFinite(im.latitude) && Number.isFinite(im.longitude) && Math.abs(im.latitude) <= 90 && Math.abs(im.longitude) <= 180
  && !(im.latitude === 0 && im.longitude === 0);   // 0,0 は、位置を消したカメラが書く値

// item：{ urls, texts, title, places: [{ name, placeId }], images: [{ takenAt, latitude, longitude }] }
// 答え：{ kind, to: [入れ先（先頭がおすすめ）], title, body, link, host, songId, placeId, date, at: { lat, lng } | null }
export function sortItem(item) {
  const texts = (item.texts || []).map((t) => String(t).trim()).filter(Boolean);
  const images = item.images || [];
  const out = { kind: 'text', title: '', body: '', link: '', host: '', songId: null, placeId: null, date: null, at: null };
  const done = (kind, more = {}) => ({ ...out, ...more, kind, to: TO[kind] });

  if (images.length) {
    // 行った日は、いちばん早い写真の日。場所は、位置のある最初の写真（自分の写真の位置なので、そのまま保存できる）
    const date = images.map((im) => takenDay(im.takenAt)).filter(Boolean).sort()[0] || null;
    const pos = images.find(onEarth);
    return done(images.length > 1 ? 'photos' : 'photo', { date, at: pos ? { lat: pos.latitude, lng: pos.longitude } : null });
  }
  if (item.places?.length) {
    const p = item.places[0];
    return done('place', { title: oneLine(p.name).slice(0, TITLE_MAX), placeId: p.placeId || null });
  }
  const u = [...(item.urls || []), ...texts.flatMap(linksIn)].map(urlOf).find(Boolean) || null;
  // リンクをのぞいた文。LINE などの「店の名前＋リンク」の形なら、これが名前になる
  const words = texts.map((t) => t.replace(LINK, ' ').replace(/[ \t]+/g, ' ').trim()).filter(Boolean).join('\n');
  const first = oneLine(words.split('\n').find((l) => l.trim()) || '');
  const rest = words.length > first.length ? words : '';
  if (!u) return done('text', first.length <= TITLE_MAX && first ? { title: first, body: rest } : { body: words });

  const host = u.hostname.replace(/^www\./, '');
  const ap = applePlace(u);
  if (ap) return done('place', { title: (ap.name || first).slice(0, TITLE_MAX), placeId: ap.placeId });
  const link = out.link = u.href;
  const name = pageName(item.title || first, u);
  const body = [rest, link].filter(Boolean).join('\n');
  const am = appleMusic(u);
  if (am?.id) return done('song', { title: '', songId: am.id, host });   // 曲名とリンクは、曲を引いたときに入る
  if (am || otherMusic(u)) return done('music', { title: name, body, host });
  const g = googleMap(u);
  if (g) return done('gmaps', { title: (g.name || name).slice(0, TITLE_MAX), body, host });
  return done('page', { title: name, body, host });
}
