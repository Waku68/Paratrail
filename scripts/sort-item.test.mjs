// 受け取ったものの読み分け（www/js/sort-item.js）。中身は作りもの。
import test from 'node:test';
import assert from 'node:assert/strict';
import { sortItem } from '../www/js/sort-item.js';

const of = (o) => sortItem({ urls: [], texts: [], images: [], places: [], ...o });
const pick = (r, ...ks) => Object.fromEntries(ks.map((k) => [k, r[k]]));

test('Apple Music の曲は、Likes の曲へ（ID を読む）', () => {
  for (const [url, id] of [['https://music.apple.com/jp/album/zqx/1440857781?i=1440857786', '1440857786'],
    ['https://music.apple.com/jp/song/zqx/1440857786', '1440857786'], ['https://music.apple.com/us/song/1440857786?l=en', '1440857786'],
    ['https://geo.music.apple.com/jp/album/_/123?i=456&mt=1', '456']]) {
    const r = of({ urls: [url] });
    assert.deepEqual(pick(r, 'kind', 'songId', 'body'), { kind: 'song', songId: id, body: '' }, url);
    assert.equal(r.to[0], 'like');
  }
});
test('曲でない音楽のリンクは、曲をえらばずに Likes へ', () => {
  for (const url of ['https://music.apple.com/jp/album/zqx/1440857781', 'https://open.spotify.com/track/abc', 'https://music.youtube.com/watch?v=1']) {
    const r = of({ urls: [url], title: 'zqxアルバム' });
    assert.deepEqual(pick(r, 'kind', 'songId', 'title', 'body'), { kind: 'music', songId: null, title: 'zqxアルバム', body: url }, url);
  }
  assert.equal(of({ urls: ['https://notmusic.apple.com.example.com/song/1'] }).kind, 'page');
});
test('Apple マップの場所は、名前と Place ID だけ（座標・住所・リンクは残さない）', () => {
  const r = of({ places: [{ name: ' zqx水族館 ', placeId: 'I123' }], urls: ['https://maps.apple.com/place?coordinate=35.3,139.4'] });
  assert.deepEqual(pick(r, 'kind', 'title', 'placeId', 'body', 'at'), { kind: 'place', title: 'zqx水族館', placeId: 'I123', body: '', at: null });
  const link = of({ texts: ['https://maps.apple.com/place?address=zqx%E5%B8%82&coordinate=35.309,139.480&name=zqx%E6%B0%B4%E6%97%8F%E9%A4%A8&place-id=I77&map=explore'] });
  assert.deepEqual(pick(link, 'kind', 'title', 'placeId', 'body'), { kind: 'place', title: 'zqx水族館', placeId: 'I77', body: '' });
  assert.ok(!/35\.3|139\.4|市/.test(JSON.stringify(link)));
  assert.deepEqual(pick(of({ urls: ['https://maps.apple.com/?ll=35.3,139.4&q=35.3,139.4'] }), 'kind', 'title', 'placeId'), { kind: 'place', title: '', placeId: null });
  assert.equal(of({ urls: ['https://maps.apple.com/guides?user=x'] }).kind, 'page');
});
test('Google マップ：短いリンクは名前なし、長いリンクは名前だけ読む', () => {
  const s = of({ urls: ['https://maps.app.goo.gl/AbCdEf?g_st=ic'], texts: [''] });
  assert.deepEqual(pick(s, 'kind', 'title', 'body'), { kind: 'gmaps', title: '', body: 'https://maps.app.goo.gl/AbCdEf?g_st=ic' });
  assert.equal(s.to[0], 'wish');
  const l = of({ urls: ['https://www.google.co.jp/maps/place/zqx+%E3%82%AB%E3%83%95%E3%82%A7/@35.1,139.2,17z/data=x'] });
  assert.deepEqual(pick(l, 'kind', 'title', 'at'), { kind: 'gmaps', title: 'zqx カフェ', at: null });
  assert.equal(of({ urls: ['https://www.google.com/search?q=zqx'] }).kind, 'page');
  assert.equal(of({ urls: ['https://maps.google.com/?q=35.1,139.2'] }).title, '');
});
test('ページ：題名が名前、リンクがメモ', () => {
  const t = of({ urls: ['https://tabelog.com/tokyo/A1301/13000000/'], title: 'zqx食堂 （ぜっとしょくどう） - 銀座/食堂 | 食べログ' });
  assert.deepEqual(pick(t, 'kind', 'title', 'body', 'host'), { kind: 'page', title: 'zqx食堂', body: 'https://tabelog.com/tokyo/A1301/13000000/', host: 'tabelog.com' });
  assert.equal(of({ urls: ['https://s.tabelog.com/x/'], title: '【移転】zqx-café - 新宿/カフェ | 食べログ' }).title, 'zqx-café');
  assert.equal(of({ urls: ['https://example.com/a'], title: 'zqx美術館 | 公式サイト' }).title, 'zqx美術館');
  assert.equal(of({ urls: ['https://example.com/a'], title: 'zqx - 山の上' }).title, 'zqx - 山の上');
  assert.equal(of({ urls: ['https://example.com/a'], texts: ['zqx題名'] }).title, 'zqx題名');   // Safari の入力の文
  assert.equal(of({ urls: ['https://example.com/a'] }).title, '');
});
test('貼った文：リンクの前後の字が名前になる', () => {
  const r = of({ texts: ['zqx食堂\nhttps://tabelog.com/tokyo/1/。よさそう'] });
  assert.deepEqual(pick(r, 'kind', 'title', 'host'), { kind: 'page', title: 'zqx食堂', host: 'tabelog.com' });
  assert.ok(r.body.includes('よさそう') && r.body.endsWith('https://tabelog.com/tokyo/1/'));
});
test('文字だけ・長い文・リンクでないもの', () => {
  assert.deepEqual(pick(of({ texts: ['zqxの灯台'] }), 'kind', 'title', 'body'), { kind: 'text', title: 'zqxの灯台', body: '' });
  const long = 'あ'.repeat(200);
  assert.deepEqual(pick(of({ texts: [long] }), 'title', 'body'), { title: '', body: long });
  assert.equal(of({ texts: ['javascript:alert(1)'] }).kind, 'text');
  assert.equal(of({ urls: ['file:///etc/x'], texts: ['zqx'] }).kind, 'text');
  assert.equal(of({}).kind, 'text');
});
test('写真：いちばん早い日・位置のある最初の写真。何枚もあれば、写真が1枚の入れ先は出さない', () => {
  const r = of({ images: [{ takenAt: '2026:05:04 01:00:00' }, { takenAt: '2026:05:03 23:59:59', latitude: 35.1, longitude: 139.2 }] });
  assert.deepEqual(pick(r, 'kind', 'date', 'at', 'to'), { kind: 'photos', date: '2026-05-03', at: { lat: 35.1, lng: 139.2 }, to: ['place', 'wish'] });
  const one = of({ images: [{ takenAt: '0000:00:00 00:00:00', latitude: 0, longitude: 0 }] });
  assert.deepEqual(pick(one, 'kind', 'date', 'at'), { kind: 'photo', date: null, at: null });
  assert.equal(one.to[0], 'place');
  assert.equal(of({ images: [{ takenAt: '2026:02:31 00:00:00' }] }).date, null);
});
