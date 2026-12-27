// MOOD：気分の記録（本人だけに見える）。グラフと、日ごとの入力。
import { h, reduceMotion } from '../dom.js';
import { T } from '../i18n.js';
import { today, md } from '../dates.js';
import { store, data, me } from '../state.js';
import { markSeenNow, moodSig } from '../seen.js';
import { ask, btnLabel } from '../ask.js';
import { scopeTag } from '../scope.js';
import { dayStrip } from '../forms.js';
import { levels, moodChart } from '../mood-chart.js';
import { act, draw, backFrom, pageNav, pageHead } from '../shell.js';
import { haptic } from '../native.js';

let moodSel = null;

function moodPage() {
  const t = today();
  markSeenNow(data.moods.filter((m) => m.user_id !== me()).map((m) => [`m:${m.id}`, moodSig(m)]));
  // 同じ日に何件かあっても（保存を2回押したときなど）、いちばん新しい1件だけを使う
  const own = data.moods.filter((m) => m.user_id === me());
  const latest = new Map();
  for (const m of own) { const p = latest.get(m.date); if (!p || (m.created_at || '') >= (p.created_at || '')) latest.set(m.date, m); }
  const mine = [...latest.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  const byDay = new Map(mine.map((m) => [m.date, m]));
  // その日のほかの（かくれている）記録
  const extras = (d, keep) => own.filter((m) => m.date === d && m.id !== keep).map((m) => m.id);
  if (!moodSel || moodSel > t) moodSel = t;

  const v = {};
  const err = h('p', { class: 'err', role: 'alert' });
  const status = h('p', { class: 'mstatus' });
  const levelBtns = levels().map((label, i) => h('button', { type: 'button', onclick: () => { if (v.level !== i + 1) haptic('select'); v.level = i + 1; paint(); } }, label));
  const paint = () => levelBtns.forEach((b, i) => { b.classList.toggle('on', v.level === i + 1); b.setAttribute('aria-pressed', String(v.level === i + 1)); });
  const note = h('textarea', { placeholder: T('mood.whatHappenedOptional'), oninput: (ev) => { v.note = ev.target.value; } });
  const saveBtn = h('button', { class: 'btn', type: 'submit' });
  const del = h('button', { type: 'button', class: 'link', onclick: async () => { if (await ask(T('mood.deleteTheEntryForThis'), { ok: btnLabel(T('mood.deleteConfirm'), T('mood.deleteConfirmSub')), danger: true })) act(async () => { for (const id of [v.id, ...extras(moodSel, v.id)]) await store.removeMood(id); }); } }, T('mood.deleteDay'));
  const loadDay = (d) => {
    const m = byDay.get(d);
    v.id = m?.id; v.level = m?.level; v.note = m?.note || '';
    note.value = v.note; paint(); err.textContent = '';
    status.textContent = m ? T('mood.youLoggedYouCanUpdate', { date: md(d) }) : T('mood.howDidYouFeelOn', { date: md(d) });
    saveBtn.textContent = m ? T('mood.update') : T('mood.save');
    del.hidden = !m;
  };
  const form = h('form', { class: 'madd', id: 'mood-add', onsubmit: (ev) => {
    ev.preventDefault();
    if (!v.level) { err.textContent = T('mood.pleaseChooseAMood'); return; }
    if (saveBtn.disabled) return;
    saveBtn.disabled = true;
    const d = moodSel, row = { date: d, level: v.level, note: v.note || '', shared: false };
    act(async () => {
      await store.saveMood(v.id ? { id: v.id, ...row } : row);
      if (v.id) for (const id of extras(d, v.id)) await store.removeMood(id);
    }).then((ok) => ok && haptic('done')).finally(() => { saveBtn.disabled = false; });
  } });
  const strip = dayStrip({ value: moodSel, max: t, marks: new Set(byDay.keys()), onChange: (d) => { moodSel = d; loadDay(d); } });
  const editFromChart = (d) => {
    moodSel = d; draw();
    requestAnimationFrame(() => document.getElementById('mood-add')?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' }));
  };
  form.append(
    h('h2', { class: 'en madd-title' }, T('mood.addTitle')), h('p', { class: 'jp' }, T('mood.logAMood')),
    h('div', { class: 'mcard' },
      strip, status,
      h('div', { class: 'levels' }, levelBtns),
      h('label', { class: 'field' }, h('span', { class: 'flabel' }, T('mood.note')), note),
      err, h('div', { class: 'row' }, saveBtn, del)));
  loadDay(moodSel);

  return h('div', {}, pageNav(backFrom('mood')),
    h('div', { class: 'mood-top' }, pageHead(T('name.mood'), scopeTag('me')), moodChart(mine, editFromChart)),
    h('p', { class: 'muted mhint' }, T('mood.tapADotToSee')),
    h('button', { class: 'down', type: 'button', onclick: () => form.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, T('mood.addMood'), h('span', { 'aria-hidden': 'true' }, '↓')),
    form);
}

export { moodPage };
