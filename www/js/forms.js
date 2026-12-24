// ダイアログと入力フォーム（日付の帯、写真の欄、地図の欄など）。
import { h, reduceMotion } from './dom.js';
import { T } from './i18n.js';
import { why } from './errors.js';
import { monthShort, weekdayShort, pad, ymd, parse, today, utc, md, lastDay } from './dates.js';
import { store } from './state.js';
import { ask, notice, btnLabel } from './ask.js';
import { editPhoto } from './photo-editor.js';
import { photoImg, pickFile, pickFiles, maxSide, fitImage, morePhotos } from './photos.js';
import { geoField, placePhoto, namePhotos, photoCredit, smallThumb } from './places.js';
import { songPhotos, songPicker, songRow } from './songs.js';
import { SONG_CAT, catLabel } from './cats.js';
import { refresh } from './shell.js';
import { scopeTag } from './scope.js';
import { haptic } from './native.js';
import { roomFor, readQuota } from './quota.js';

// ほかの写真の欄に入れられる枚数（表紙の1枚は別）
const MAX_MORE = 12;
const BOOKMARK = '<svg viewBox="0 0 10 13" aria-hidden="true"><path d="M0 0h10v13L5 9.5 0 13z" fill="currentColor"/></svg>';

/* ---------- ダイアログ（入力・メニュー共通） ---------- */
function showDialog(dlg) {
  document.body.append(dlg);
  const root = document.documentElement;
  root.classList.add('locked');
  dlg.addEventListener('close', () => { dlg.remove(); if (!document.querySelector('dialog[open]')) root.classList.remove('locked'); });
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) closeDialog(dlg); });
  dlg.addEventListener('cancel', (ev) => { ev.preventDefault(); closeDialog(dlg); });
  dlg.showModal();
}
async function closeDialog(dlg, force = false) {
  if (!dlg.open || dlg.classList.contains('closing') || dlg.asking) return;
  if (!force && dlg.guard) {
    dlg.asking = true;
    const ok = await dlg.guard();
    dlg.asking = false;
    if (!ok || !dlg.open) return;
  }
  dlg.classList.add('closing');
  setTimeout(() => dlg.close(), reduceMotion() ? 0 : 170);
}

/* ---------- 日付をえらぶ帯（横にスクロールする日のカード） ---------- */
function dayStrip({ value, onChange, marks = new Set(), max = null, allowNone = false }) {
  let sel = value || null;
  let { y, m } = parse(sel || today());
  const label = h('span', { class: 'pill-text' });
  const native = h('input', { type: 'date', class: 'month-native', 'aria-label': T('forms.pickADateFromThe'), max: max || null,
    onclick: () => { try { native.showPicker(); } catch { /* 未対応のブラウザはそのまま */ } },
    onchange: (ev) => { if (ev.target.value) pick(ev.target.value); } });
  const strip = h('div', { class: 'strip' });
  const center = (smooth) => {
    const c = strip.querySelector('.on') || strip.querySelector('.today');
    const left = c ? c.offsetLeft - (strip.clientWidth - c.offsetWidth) / 2 : 0;
    strip.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
  };
  const bm = () => { const i = h('i', { class: 'bm' }); i.innerHTML = BOOKMARK; return i; };
  const noneBtn = allowNone ? h('button', { type: 'button', class: 'chip', onclick: () => { sel = null; render(); onChange(null); } }, T('forms.noDate')) : null;
  const next = h('button', { type: 'button', class: 'mnav', 'aria-label': T('forms.nextMonth'), onclick: () => shift(1) }, '›');
  function render() {
    label.textContent = `${monthShort(m)}  ${y}`;
    native.value = sel || '';
    next.disabled = !!max && ymd(y, m, lastDay(y, m)) >= max;
    const t = today();
    strip.replaceChildren(...Array.from({ length: lastDay(y, m) }, (_, i) => {
      const d = ymd(y, m, i + 1);
      const cls = ['day', d === sel && 'on', d === t && 'today', marks.has(d) && 'marked'].filter(Boolean).join(' ');
      return h('button', { type: 'button', class: cls, disabled: !!max && d > max, 'aria-pressed': String(d === sel),
        'aria-label': marks.has(d) ? T('forms.dayRecorded', { date: md(d) }) : md(d), onclick: () => pick(d) },
      bm(), h('span', { class: 'wd' }, weekdayShort(new Date(utc(d)).getUTCDay())), h('span', { class: 'dn' }, pad(i + 1)));
    }));
    if (noneBtn) noneBtn.classList.toggle('on', !sel);
  }
  function pick(d) { sel = d; ({ y, m } = parse(d)); render(); onChange(d); requestAnimationFrame(() => center(true)); }
  function shift(k) {
    m += k;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    render(); requestAnimationFrame(() => center(false));
  }
  render();
  const ro = new ResizeObserver(() => { if (strip.clientWidth) { center(false); ro.disconnect(); } });
  ro.observe(strip);
  const root = h('div', { class: 'daypick' },
    h('div', { class: 'month' },
      h('button', { type: 'button', class: 'mnav', 'aria-label': T('forms.previousMonth'), onclick: () => shift(-1) }, '‹'),
      h('span', { class: 'pill' }, label, native), next),
    strip,
    h('div', { class: 'row daypick-foot' },
      h('button', { type: 'button', class: 'chip', onclick: () => pick(max && today() > max ? max : today()) }, T('forms.today')), noneBtn,
      h('span', { class: 'muted' }, T('forms.tapTheMonthForA'))));
  root.pick = pick;
  return root;
}

/* ---------- 入力のモーダル ---------- */
// 入力欄の中身。モーダルでも、ページの下に置く入力欄でも使う。
function formParts({ fields, initial = {}, onSubmit, after, submitLabel = T('forms.save') }) {
  const v = { ...initial };
  let newPhoto = null;
  let draft = null; // 保存前の写真は、元の写真と編集の内容を持っておく（何度でもやり直せる）
  let extras = null; // ほかの写真の欄があるとき：並び順の { path }（保存ずみ）か { blob }（まだ送っていない）
  let promoted = null; // 表紙がないので、ほかの写真の先頭を表紙にしたときの写真
  let extrasLoading = null; // まとめてえらんだ写真を読みこんでいるあいだ
  let dirty = false;
  let onGeo = () => {};   // 地図の場所が決まったとき（写真の欄が自動で写真を入れるのに使う）
  let geoProblem = () => ''; // 場所がえらびかけのままなら、そのわけ
  let onTitle = () => {}; // 名前が変わったとき（写真の欄が名前から写真をさがすのに使う）
  let onSongQuery = () => {}; // 名前が変わったとき（曲の欄が、その名前で曲をさがし直すのに使う）
  let onSong = () => {};  // 曲をえらんだとき（写真の欄がジャケット写真を入れるのに使う）
  let onCat = () => {};   // 種類が変わったとき（曲の欄は「曲」のときだけ出す）
  let titleEl = null;
  const touch = () => { dirty = true; };
  const err = h('p', { class: 'err', role: 'alert' });
  const field = (f, inner, tag = 'div', extra = null) => h(tag, { class: 'field' },
    f.label && h('span', { class: 'flabel' }, f.label, f.required && !f.readonly && h('span', { class: 'req' }, T('forms.required')), extra),
    inner, f.hint && h('span', { class: 'hint' }, f.hint));
  const control = (f) => {
    if (f.type === 'geo') { const geo = geoField(v, (info) => onGeo(info)); geoProblem = geo.problem; return field(f, geo.el); }
    if (f.type === 'date') {
      return field(f, dayStrip({ value: v[f.name], allowNone: !f.required, onChange: (d) => { v[f.name] = d; touch(); } }));
    }
    if (f.type === 'photo') {
      const img = v.photo ? photoImg(v.photo, 'drop-img') : h('img', { class: 'drop-img', alt: '', hidden: true });
      const txt = h('span', { class: 'drop-txt', hidden: !!v.photo }, T('forms.addPhoto'), h('small', {}, T('forms.tapToChooseFromYour')));
      const show = (blob, d) => {
        newPhoto = blob; draft = d;
        img.src = URL.createObjectURL(blob); img.hidden = false; txt.hidden = true; rm.hidden = false; ed.hidden = false; drop.classList.remove('is-empty'); touch();
      };
      const clearPhoto = () => {
        newPhoto = null; draft = null; v.photo = null; v.photo_credit = null; img.hidden = true; img.removeAttribute('src'); txt.hidden = false; rm.hidden = true; ed.hidden = true; drop.classList.add('is-empty');
      };
      // 拾ってきた写真の候補。地図の場所から見つけたもの（いちばん確か）を先頭に、名前で探したものを後ろに並べる
      // 自分で写真をえらんだら（mine）、自動では置きかえない。候補の列はそのまま出しておくので、あとから選べる
      let mine = !!v.photo, auto = false, seq = 0, picked = -1;
      let geoCand = null, textCands = [], cands = [];
      // えらんだ曲のジャケット写真は、いつも候補の先頭にする
      let songCand = v.song?.art ? { url: v.song.art, title: `${v.song.name} / ${v.song.artist}`, from: v.song.from } : null;
      const withSong = (list) => (songCand ? [songCand, ...list.filter((c) => c.url !== songCand.url)] : list);
      const credit = h('span', { class: 'hint photo-credit', hidden: true });
      const strip = h('div', { class: 'cands', hidden: true });
      const fromDevice = h('button', { type: 'button', class: 'cand dev', onclick: () => choose() }, h('span', {}, '+'), h('small', {}, T('forms.device')));
      const say = (t) => { credit.hidden = !t; credit.textContent = t || ''; };
      const paintStrip = () => {
        strip.hidden = !cands.length;
        strip.replaceChildren(...cands.map((c, i) => h('button', { type: 'button', class: `cand${i === picked ? ' on' : ''}`, title: c.title,
          'aria-label': T('forms.option', { num: i + 1, title: c.title }), 'aria-pressed': String(i === picked), onclick: () => pick(i, true) },
          h('img', { src: smallThumb(c.url), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }))), fromDevice);
      };
      const pickedNote = (c) => T('forms.addedAPhotoFromYou', { from: c.from, title: c.title });
      async function pick(i, byHand) {
        const c = cands[i]; if (!c) return;
        const my = ++seq;
        picked = i; paintStrip(); say(T('forms.loadingPhoto'));
        let blob = null, by = null;
        // Wikipedia などの写真は、作者とライセンスがわかったものだけ使う
        try { [blob, by] = await Promise.all([fetch(c.url).then((r) => r.blob()).then(fitImage), c.file ? photoCredit(c) : null]); } catch { blob = null; }
        if (c.file && !by) blob = null;
        if (my !== seq) return;
        if (!blob) {   // 読めなかった候補は外して、次へ
          cands.splice(i, 1); picked = -1; paintStrip();
          if (cands.length && (byHand || !mine)) return pick(Math.min(i, cands.length - 1), byHand);
          if (auto) { clearPhoto(); auto = false; }
          say(cands.length ? '' : T('forms.noPhotoFound'));
          return;
        }
        show(blob, { file: blob }); v.photo_credit = by; auto = true; mine = false;
        say(pickedNote(c));
      }
      const refresh = () => {
        const seen = new Set();
        cands = [geoCand, ...withSong(textCands)].filter((c) => c && !seen.has(c.url) && seen.add(c.url)).slice(0, 10);
        picked = -1; paintStrip();
        if (mine) { say(cands.length ? T('forms.otherPhotosYouCanUse') : ''); return; }
        if (cands.length) pick(0, false);
        else { if (auto) { clearPhoto(); auto = false; } say(''); }
      };
      // 自分だけの写真（manual）は、名前や場所から写真をさがさない（書いた内容を外に送らない）
      if (!f.manual) onGeo = async (info) => {
        const my = ++seq;
        if (!info) { geoCand = null; refresh(); return; }
        say(T('forms.lookingForAPhotoOf'));
        const t = await placePhoto({ ...info, name: v.title });
        if (my !== seq) return;
        geoCand = t && { ...t, from: 'Wikipedia' };
        refresh();
      };
      let timer = 0;
      if (!f.manual) onTitle = (text) => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          const q = text.trim();
          const my = ++seq;
          if (q.length < 2) { textCands = []; refresh(); return; }
          if (!mine && !geoCand) say(T('forms.lookingForPhotos'));
          // 曲なら、まずジャケット写真を候補にする
          const found = v.category === SONG_CAT ? [...await songPhotos(q), ...await namePhotos(q)] : await namePhotos(q);
          if (my !== seq || q !== (v.title || '').trim()) return;
          textCands = found; refresh();
        }, 900);
      };
      if (!f.manual) onSong = (t) => {
        seq++;
        songCand = t?.art ? { url: t.art, title: `${t.name} / ${t.artist}`, from: t.from } : null;
        refresh();
      };
      async function choose() {
        if (!(await roomFor(1))) return;   // 写真の上限（設計書 D1）：えらぶ前に知らせる
        const file = await pickFile(); if (!file) return;
        const out = await editPhoto(file, { maxSide: maxSide(), withState: true });
        if (out) { seq++; show(out.blob, { file, state: out.state }); v.photo_credit = null; mine = true; auto = false; picked = -1; paintStrip(); say(''); }
      }
      // 今の写真をもう一度ひらいて直す
      const reedit = async () => {
        let src = draft?.file, state = draft?.state;
        if (!src && v.photo) {
          try { src = await (await fetch(await store.photoUrl(v.photo))).blob(); } catch { notice(T('forms.couldntLoadThePhoto')); return; }
        }
        if (!src) return;
        const out = await editPhoto(src, { maxSide: maxSide(), withState: true, state });
        if (out) { show(out.blob, { file: src, state: out.state }); if (v.photo_credit) v.photo_credit = { ...v.photo_credit, edited: true }; mine = true; auto = false; }
      };
      const rm = h('button', { type: 'button', class: 'link', hidden: !v.photo, onclick: () => {
        seq++; clearPhoto(); touch(); mine = false; auto = false; picked = -1; paintStrip(); say('');
      } }, T('forms.removePhotoButton'));
      const ed = h('button', { type: 'button', class: 'btn ghost small', hidden: !v.photo, onclick: reedit }, T('forms.editPhoto'));
      const drop = h('button', { type: 'button', class: v.photo ? 'drop' : 'drop is-empty', onclick: choose }, img, txt);
      // 写真の上限の残りが少ないときだけ「あと◯枚」（設計書 D1）
      const left = h('span', { class: 'hint quota-left', hidden: true });
      readQuota().then((q) => { if (q && q.left <= 10) { left.hidden = false; left.textContent = T('quota.left', { left: q.left }); } }).catch(() => {});
      return field(f, h('div', { class: 'photo-field' }, drop, credit, left, strip, h('div', { class: 'row' }, ed, rm)));
    }
    if (f.type === 'photos') {
      // ほかの写真（何枚でも）。上の「写真」が表紙で、ここはその後ろに並ぶ写真。消すのは保存したときに決まる
      extras = morePhotos(v).map((path) => ({ path }));
      const grid = h('div', { class: 'mphotos' });
      const count = h('span', { class: 'hint' });
      const add = h('button', { type: 'button', class: 'mph-add', onclick: async () => {
        if (!(await roomFor(1 + extras.filter((it) => !it.path).length))) return;   // 写真の上限（設計書 D1）
        const files = (await pickFiles()).slice(0, MAX_MORE - extras.length);
        if (!files.length) return;
        // 1枚なら編集画面を通す（表紙と同じ）。何枚かまとめてえらんだら、大きさだけそろえて並べる
        // （スマホのメモリを使いすぎないように、1枚ずつ順に読む）
        if (files.length === 1) {
          const blob = await editPhoto(files[0], { maxSide: maxSide() });
          if (!blob) return;
          extras.push({ blob });
        } else {
          // 読みこみ中に SAVE を押されても、終わるのを待ってから保存する（handle が extrasLoading を待つ）
          let bad = 0;
          extrasLoading = (async () => {
            for (const x of files) {
              const blob = await fitImage(x).catch(() => null);
              if (blob) { extras.push({ blob }); paint(); } else bad++;
            }
          })();
          try { await extrasLoading; } finally { extrasLoading = null; }
          if (bad) notice(T('forms.photosLoadFailed', { n: bad }));
        }
        touch(); paint();
      } }, h('span', {}, '+'), h('small', {}, T('forms.addPhotos')));
      const thumb = (it, i) => h('div', { class: 'mph' },
        it.blob ? h('img', { src: (it.url ??= URL.createObjectURL(it.blob)), alt: '' }) : photoImg(it.path, ''),
        h('button', { type: 'button', class: 'mph-x', 'aria-label': T('forms.removePhoto', { num: i + 1 }), onclick: () => { extras.splice(i, 1); touch(); paint(); } }, '×'));
      function paint() {
        grid.replaceChildren(...extras.map(thumb), extras.length < MAX_MORE ? add : '');
        count.textContent = extras.length ? T('forms.morePhotosCount', { n: extras.length, left: MAX_MORE - extras.length, max: MAX_MORE })
          : T('forms.pickUpToAtOnce', { max: MAX_MORE });
      }
      paint();
      return field(f, h('div', { class: 'photo-field' }, grid, count));
    }
    const common = { value: v[f.name] ?? '', required: f.required, readonly: f.readonly, placeholder: f.ph,
      oninput: (ev) => { v[f.name] = ev.target.value; touch(); if (f.name === 'title') { onTitle(ev.target.value); onSongQuery(ev.target.value); } } };
    if (f.type === 'textarea') return field(f, h('textarea', common), 'label');
    if (f.type === 'category') {
      // 種類はえらぶだけ。決まった種類は日本語のまま保存し、表示だけ言語に合わせる
      const chips = h('div', { class: 'chips' }, f.options.map((o) => h('button', { type: 'button', class: `chip${v[f.name] === o ? ' on' : ''}`,
        onclick: (ev) => { v[f.name] = o; touch(); [...chips.children].forEach((c) => c.classList.toggle('on', c === ev.currentTarget)); onCat(); } }, f.optLabel ? f.optLabel(o) : catLabel(o))));
      return field(f, h('div', { class: 'cat' }, chips));
    }
    if (f.type === 'song') {
      // 曲をえらんでおくと、ふたりとも同じ曲を聴ける。名前が空なら、えらんだ曲名を入れる
      const picker = songPicker({ value: v.song, query: v.category === SONG_CAT ? v.title || '' : '', onPick: (t) => {
        v.song = songRow(t); touch();
        if (t && titleEl && !String(v.title ?? '').trim()) { titleEl.value = t.name; v.title = t.name; }
        onSong(t);
      } });
      const box = field(f, picker);
      // 曲をさがすのは、種類が「曲」のときだけ
      onSongQuery = (text) => { if (v.category === SONG_CAT) picker.setQuery(text.trim()); };
      const showBox = () => { box.hidden = v.category !== SONG_CAT; };
      onCat = () => { showBox(); onSong(box.hidden ? null : v.song); if (!box.hidden) picker.setQuery(String(v.title ?? '').trim()); };
      showBox();
      return box;
    }
    const input = h('input', { type: f.type, ...common });
    if (f.name === 'title') titleEl = input;
    if (f.examples?.length && !f.readonly) {
      // 例からえらぶ：ラベルの横のボタンで例を並べ、タップした例を欄に入れる
      // （ラベルの中にボタンがあると、ラベルをタップしたときにボタンが押されるので、外側は div にする）
      const setOpen = (open) => { list.hidden = !open; btn.classList.toggle('on', open); btn.setAttribute('aria-expanded', String(open)); };
      const list = h('div', { class: 'chips examples', hidden: true }, f.examples.map((t) => h('button', { type: 'button', class: 'chip', onclick: () => {
        input.value = t; v[f.name] = t; touch(); setOpen(false); if (f.name === 'title') { onTitle(t); onSongQuery(t); }
      } }, t)));
      const btn = h('button', { type: 'button', class: 'chip ex-btn', 'aria-expanded': 'false', onclick: () => setOpen(list.hidden) }, T('forms.examples'));
      input.setAttribute('aria-label', f.label);
      return field(f, h('div', { class: 'ex-field' }, input, list), 'div', btn);
    }
    return field(f, input, 'label');
  };
  const submit = h('button', { class: 'btn', type: 'submit' }, submitLabel);
  const handle = async (ev) => {
    ev.preventDefault(); err.textContent = '';
    for (const f of fields) {
      const missing = f.required && (f.type === 'photo' ? !newPhoto && !v.photo : f.name && !String(v[f.name] ?? '').trim());
      if (missing) {
        const pick = ['date', 'category', 'photo'].includes(f.type);
        err.textContent = T(pick ? 'forms.pleaseChoose' : 'forms.pleaseFillIn', { label: f.label });
        return;
      }
    }
    if (geoProblem()) { err.textContent = geoProblem(); return; }
    submit.disabled = true;
    // 写真の上限（設計書 D1）：足す写真が入りきらなければ、知らせて保存しない（フォームはそのまま）
    if (extras) await extrasLoading;
    const need = (newPhoto ? 1 : 0) + (extras ? extras.filter((it) => !it.path).length : 0);
    if (need && !(await roomFor(need))) { submit.disabled = false; return; }
    try {
      if (newPhoto) { v.photo = await store.uploadPhoto(newPhoto, { secret: fields.some((f) => f.type === 'photo' && f.secret) }); newPhoto = null; }
      if (extras) {
        await extrasLoading;
        // 送った写真は path を覚えておく（保存に失敗してやり直しても、同じ写真を2回送らない）
        for (const it of extras) if (!it.path) it.path = await store.uploadPhoto(it.blob);
        v.more_photos = extras.map((it) => it.path);
        // 表紙を外して、ほかの写真が残っているときは、先頭を表紙にする（地図のピンや一覧の写真が空にならないように）。
        // 前にためして保存に失敗していたら、そのときの入れかえをいったんもどしてからやり直す
        if (promoted && v.photo === promoted) v.photo = null;
        promoted = null;
        if (!v.photo && v.more_photos.length) { [v.photo, ...v.more_photos] = v.more_photos; promoted = v.photo; v.photo_credit = null; }
      }
      for (const f of fields) if (f.type === 'date' && !v[f.name]) v[f.name] = null;
      await onSubmit(v);
      haptic('done');   // 端末にあずけた（まだ送っていなくても）ところで「できた」
      // 外した写真は、保存できてから消す
      const keep = new Set([v.photo, ...morePhotos(v)]);
      for (const p of [initial.photo, ...morePhotos(initial)]) if (p && !keep.has(p)) store.removePhoto(p).catch(() => {});
      await after();
    } catch (e) { console.warn('save:', e?.message || e); haptic('fail'); err.textContent = why(e); submit.disabled = false; }
  };
  return { controls: fields.map(control), err, submit, handle, isDirty: () => dirty };
}
function openForm({ title, en, scope, lead, fields, initial, onSubmit }) {
  const dlg = h('dialog', { class: 'modal', 'aria-label': title });
  const fp = formParts({ fields, initial, onSubmit, after: async () => { closeDialog(dlg, true); await refresh(); } });
  dlg.guard = async () => !fp.isDirty() || ask(T('forms.discardWhatYouWrote'),
    { text: T('forms.ifYouCloseNowYour'), ok: btnLabel(T('forms.discard'), T('forms.discardSub')), cancel: btnLabel(T('forms.keepWriting'), T('forms.keepWritingSub')), danger: true });
  dlg.append(h('form', { class: 'sheet', novalidate: true, onsubmit: fp.handle },
    h('div', { class: 'mhead' },
      h('div', {}, en && h('div', { class: 'tag' }, en), scope && scopeTag(scope), h('h2', {}, title), lead && h('p', { class: 'lead' }, lead)),
      h('button', { type: 'button', class: 'x', 'aria-label': T('ui.close'), onclick: () => closeDialog(dlg) }, '×')),
    h('div', { class: 'mbody' }, fp.controls),
    h('div', { class: 'mfoot' }, fp.err, h('div', { class: 'row' }, fp.submit,
      h('button', { class: 'btn ghost', type: 'button', onclick: () => closeDialog(dlg) }, T('forms.cancel'))))));
  showDialog(dlg);
}
function inlineForm({ fields, onSubmit }) {
  const fp = formParts({ fields, onSubmit, after: refresh, submitLabel: T('forms.add') });
  const form = h('form', { class: 'inline-form', novalidate: true, onsubmit: fp.handle }, fp.controls, fp.err, h('div', { class: 'row' }, fp.submit));
  form.isDirty = fp.isDirty;
  return form;
}

/* ---------- 各欄 ---------- */
const F = {
  title: (label, ph) => ({ name: 'title', type: 'text', label, required: true, ph }),
  date: (label = T('forms.date')) => ({ name: 'date', type: 'date', label }),
  get body() { return { name: 'body', type: 'textarea', label: T('forms.note'), ph: T('forms.whatHappenedHowYouFelt') }; },
  get geo() { return { type: 'geo', label: T('forms.location'), hint: T('forms.addsAPinToThe') }; },
  get photo() { return { type: 'photo', label: T('forms.photo') }; },
  get morePhotos() { return { type: 'photos', label: T('forms.morePhotos') }; },
};

export { showDialog, closeDialog, dayStrip, openForm, inlineForm, F };
