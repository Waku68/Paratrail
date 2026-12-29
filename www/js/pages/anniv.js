// DAYS：記念日。付き合った日と、足した記念日のカウント。
import { h } from '../dom.js';
import { T } from '../i18n.js';
import { today, daysBetween, nextMonthly, nextYearly, spanLabel, dots, md } from '../dates.js';
import { store, data, startDate, dayCount } from '../state.js';
import { openForm, F } from '../forms.js';
import { canEdit, removeEntry } from '../entries.js';
import { pageNav, pageHead } from '../shell.js';
import { canNotify, notifyOn } from '../push.js';

// つぎに来る記念日を、近い順に並べる（MORE のコルクボード用）
function annivLines() {
  const t = today();
  const sd = startDate(), nm = sd && nextMonthly(sd, t);
  const lines = nm ? [{ title: T('anniv.anniversary', { span: spanLabel(nm.months) }), left: daysBetween(t, nm.date), date: nm.date }] : [];
  for (const e of data.entries.filter((x) => x.section === 'anniversary' && x.date)) {
    const n = daysBetween(t, e.date);
    if (n >= 0) lines.push({ title: e.title, left: n, date: e.date, entry: e });
    else { const ny = nextYearly(e.date, t); lines.push({ title: T('anniv.titleYears', { title: e.title, years: T('unit.years', { n: ny.years }) }), left: daysBetween(t, ny.date), date: ny.date, entry: e }); }
  }
  return lines.sort((a, b) => a.left - b.left);
}

function addAnniv() {
  openForm({ title: T('anniv.newDayTitle'), en: T('name.anniv'), lead: T('anniv.countedEveryYearWithA'), fields: annivFields(),
    onSubmit: (v) => store.saveEntry({ section: 'anniversary', title: v.title, date: v.date, body: v.body || '' }) });
}
function annivPage() {
  const t = today();
  const custom = data.entries.filter((e) => e.section === 'anniversary' && e.date).sort((a, b) => (a.date < b.date ? -1 : 1));
  const block = (title, date, e) => {
    const n = e ? daysBetween(date, t) : dayCount(t);   // 付き合いはじめた日だけ、ふたりの数え方（はじめの日が 1 日めか）に合わせる
    const ny = nextYearly(date, t);
    const lines = [];
    const hund = (Math.floor(n / 100) + 1) * 100;
    if (n < 0) lines.push(T('anniv.daysUntilDate', { date: md(date), days: T('unit.days', { n: -n }) }));
    else {
      if (!e) {
        const nm = nextMonthly(date, t), left = daysBetween(t, nm.date);
        lines.push(nm.date === t ? T('anniv.todayIsOurAnniversary', { span: spanLabel(nm.months) })
          : T('anniv.nextMonthly', { span: spanLabel(nm.months), date: md(nm.date), days: T('unit.days', { n: left }) }));
      } else {
        const left = daysBetween(t, ny.date);
        lines.push(ny.date === t && ny.years > 0 ? T('anniv.exactlyYears', { years: T('unit.years', { n: ny.years }) })
          : T('anniv.nextYearly', { years: T('unit.years', { n: ny.years }), date: md(ny.date), days: T('unit.days', { n: left }) }));
      }
      lines.push(T('anniv.daysUntilHundred', { hund, days: T('unit.days', { n: hund - n }) }));
    }
    return h('article', { class: 'card' },
      h('h2', {}, title), h('div', { class: 'meta' }, dots(date)),
      e?.body && h('p', { class: 'dbody' }, e.body),
      n >= 0 && h('div', { class: 'count' }, String(n), h('small', {}, T('anniv.days'))),
      lines.map((l) => h('p', {}, l)),
      canEdit(e) && h('div', { class: 'row' },
        h('button', { class: 'link', onclick: () => openForm({ title: T('anniv.editTitle'), en: T('name.anniv'), fields: annivFields(), initial: e,
          onSubmit: (v) => store.saveEntry({ id: e.id, title: v.title, date: v.date, body: v.body || '' }) }) }, T('anniv.edit')),
        h('button', { class: 'link', onclick: () => removeEntry(e) }, T('anniv.delete'))));
  };
  return h('div', {}, pageNav(true),
    pageHead(T('name.anniv'), h('button', { class: 'btn', onclick: addAnniv }, T('anniv.addDay'))),
    // 付き合いはじめた日がまだないあいだは、その記念日（月ごと・100日ごと）を出さずに、1行だけ案内する
    !startDate() && h('p', { class: 'muted anniv-nodate' }, T('anniv.noStartDate')),
    // 朝の通知（アプリの中だけ）がオフなら、できることを1行で知らせる。スイッチは設定にある
    canNotify && store.mode === 'supabase' && !notifyOn(store.user()?.id) && h('p', { class: 'muted anniv-notify' }, T('anniv.notifyOff'), ' ',
      h('a', { class: 'link', href: '#/more/settings' }, T('anniv.openNotify'))),
    h('div', { class: 'cards' }, startDate() && block(T('anniv.theDayWeStartedDating'), startDate()), custom.map((e) => block(e.title, e.date, e))));
}
function annivFields() {
  return [F.title(T('anniv.whatDay'), T('anniv.eGOurFirstTrip')), { ...F.date(), required: true }, F.body];
}

export { annivLines, addAnniv, annivPage };
