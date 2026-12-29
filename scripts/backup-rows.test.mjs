// バックアップの行の確かめ（www/js/backup-rows.js）。中身は作りもの。
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanBackup } from '../www/js/backup-rows.js';

const HTML = '"><img src=x onerror="zqx()">';
const E = (o) => ({ id: 'eeeeeeee-0000-4000-8000-000000000001', section: 'place', category: null, title: 'zqx', body: 'メモ', date: '2026-10-02', lat: 35.1, lng: 139.2, place_id: null,
  photo: 'photos/a.jpg', more_photos: ['photos/a-1.jpg'], song: null, photo_credit: null, author: 'a', created_at: '2026-10-01T00:00:00.123456+00:00', couple_id: 'c', ...o });
const M = (o) => ({ id: 'm1', user_id: 'a', date: '2026-10-02', level: 3, note: 'メモ', shared: false, created_at: '2026-10-02T00:00:00.000Z', ...o });
const C = (o) => ({ id: 'c1', entry_id: 'e1', body: 'ひとこと', author: 'a', created_at: '2026-10-03T00:00:00.000Z', ...o });
const one = (o) => cleanBackup({ entries: [E(o)] }).entries[0];

test('ふつうのバックアップは、何も変えない', () => {
  const b = { entries: [E(), E({ id: 'e2', section: 'like', category: '曲', date: null, lat: null, lng: null, place_id: 'PZQX_1-a',
    song: { id: 2, name: 'n', artist: 'a', from: 'Apple Music', url: 'https://music.apple.com/x' }, photo_credit: { by: 'z', license: 'CC BY 4.0', edited: true } })], moods: [M()], comments: [C()] };
  assert.deepEqual(cleanBackup(structuredClone(b)), { ...b, dropped: 0 });
});
test('ない欄は足さない（前の形のバックアップ）', () => {
  const { place_id: _, more_photos: __, song: ___, ...old } = E();
  assert.deepEqual(cleanBackup({ entries: [old] }), { entries: [old], moods: [], comments: [], dropped: 0 });
});
test('記録：おかしな日付は空にして、文は残す', () => {
  for (const date of [`2026-10-02${HTML}`, HTML, '2026-02-31', '2026-13-01', '2026-1-1', '0000-01-01', '2026-10-02\n', 20261002, {}, ['2026-10-02']]) {
    const e = one({ date });
    assert.equal(e.date, null, JSON.stringify(date));
    assert.equal(e.title, 'zqx');
  }
  assert.equal(one({ date: '2024-02-29' }).date, '2024-02-29');
});
test('記録：ほかの欄の形', () => {
  const e = one({ title: { a: 1 }, body: 5, category: [], lat: '35', place_id: HTML, photo: {}, more_photos: ['ok', 3], song: 'x', photo_credit: [1], created_at: HTML });
  assert.deepEqual([e.title, e.body, e.category, e.lat, e.lng, e.place_id, e.photo, e.more_photos, e.song, e.photo_credit], ['', '', null, null, null, null, null, ['ok'], null, null]);
  assert.ok(!Number.isNaN(Date.parse(e.created_at)));
  assert.equal(one({ lat: 91 }).lng, null);
  assert.deepEqual(one({ song: { id: '1', name: { x: 1 } } }).song, { id: '1' });
});
test('成り立たない行は入れない', () => {
  const r = cleanBackup({ entries: [E(), E({ id: HTML }), E({ section: 'zqx' }), E({ author: null }), null, 'x'],
    moods: [M(), M({ date: `2026-10-02${HTML}` }), M({ date: null }), M({ level: 0 }), M({ level: 6 }), M({ level: '3' }), M({ level: 2.5 })],
    comments: [C(), C({ body: null }), C({ entry_id: HTML })] });
  assert.deepEqual([r.entries.length, r.moods.length, r.comments.length, r.dropped], [1, 1, 1, 13]);
});
test('読めないファイルは止める。空のバックアップは通す', () => {
  for (const b of [null, {}, { entries: {} }, { entries: [], moods: [M({ date: HTML })] }]) assert.throws(() => cleanBackup(b));
  assert.equal(cleanBackup({ entries: [] }).dropped, 0);
});
