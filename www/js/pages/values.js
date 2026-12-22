// VALUES：同じお題に、ふたりそれぞれの答えを並べる。
import { h } from '../dom.js';
import { T } from '../i18n.js';
import { said } from '../errors.js';
import { store, data, me, nameOf, partner, byCreated } from '../state.js';
import { openForm, F } from '../forms.js';
import { removeEntry } from '../entries.js';
import { ask, btnLabel } from '../ask.js';
import { act, backFrom, pageNav, pageHead } from '../shell.js';

// お題の例（EXAMPLES からえらべる）。えらんだときの言語のまま保存する
const EXAMPLES = [
  'values.example1',
  'values.example2',
  'values.example3',
  'values.example4',
  'values.example5',
  'values.example6',
  'values.example7',
  'values.example8',
  'values.example9',
  'values.example10',
  'values.example11',
  'values.example12',
  'values.example13',
  'values.example14',
  'values.example15',
  'values.example16',
  'values.example17',
  'values.example18',
  'values.example19',
  'values.example20',
  'values.example21',
  'values.example22',
  'values.example23',
  'values.example24',
  'values.example25',
  'values.example26',
  'values.example27',
  'values.example28',
  'values.example29',
  'values.example30',
  'values.example31',
  'values.example32',
];

function writeValue(topic, mine) {
  const all = data.entries.filter((e) => e.section === 'value');
  // もうあるお題は例に出さない
  const used = new Set(all.map((e) => e.title));
  const examples = EXAMPLES.map((k) => T(k)).filter((t) => !used.has(t));
  openForm({ title: topic ? T('values.myAnswerTitle') : T('values.newTopicTitle'), en: T('name.values'),
    lead: topic ? T('values.whatYouThinkAboutThis') : T('values.aTopicForBothOf'),
    fields: [{ ...F.title(T('values.topic'), T('values.eGOurIdealDay')), readonly: !!topic, examples },
      { name: 'body', type: 'textarea', label: T('values.yourAnswer'), required: true, ph: T('values.justSayWhatYouThink') }],
    initial: mine || { title: topic || '' },
    onSubmit: (v) => (mine ? store.saveEntry({ id: mine.id, body: v.body }) : store.saveEntry({ section: 'value', title: v.title.trim(), body: v.body })) });
}

// お題の名前をなおす・お題ごと消すのは、ふたりどちらでもできる（supabase/values.sql）。
// 相手の答えを先に変える：相手の分が通らなければ（values.sql をまだ実行していないなど）、自分の分も変えずに止まる
const topicRows = (topic) => data.entries.filter((e) => e.section === 'value' && e.title === topic)
  .sort((a, b) => (a.author === me()) - (b.author === me()));
const needOnline = () => {
  // つながっていないと、片方だけ変わって残ることがあるので止める
  if (store.mode !== 'demo' && !navigator.onLine) throw said(T('values.cantChangeThisWhileOffline'));
};
function renameTopic(topic) {
  const used = new Set(data.entries.filter((e) => e.section === 'value').map((e) => e.title));
  openForm({ title: T('values.renameTitle'), en: T('name.values'), lead: T('values.renameThisTopicBothAnswers'),
    fields: [F.title(T('values.topic'), topic)], initial: { title: topic },
    onSubmit: async (v) => {
      const title = v.title.trim();
      if (title === topic) return;
      // ほかのお題と同じ名前にすると2つが混ざるので、止める
      if (used.has(title)) throw said(T('values.thatTopicAlreadyExistsPlease'));
      needOnline();
      for (const e of topicRows(topic)) await store.saveEntry({ id: e.id, title });
    } });
}
async function deleteTopic(topic) {
  const rows = topicRows(topic);
  const both = rows.some((e) => e.author !== me());
  if (!(await ask(T('values.deleteThisTopic'), { ok: btnLabel(T('values.deleteConfirm'), T('values.deleteConfirmSub')), danger: true,
    text: both ? T('values.bothOfYourAnswersWill') : T('values.thisCantBeUndone') }))) return;
  act(async () => { needOnline(); for (const e of rows) await store.removeEntry(e.id); });
}
function valuesPage() {
  const all = data.entries.filter((e) => e.section === 'value').sort(byCreated);
  const topics = [...new Set(all.map((e) => e.title))];
  const p = partner();
  const side = (who, e, topic, isMe) => h('div', {},
    h('div', { class: 'who' }, who),
    e ? h('p', {}, e.body) : h('p', { class: 'muted' }, isMe ? T('values.notWrittenYet') : T('values.noAnswerYet')),
    isMe && (e
      ? h('div', { class: 'row' }, h('button', { class: 'link', onclick: () => writeValue(topic, e) }, T('values.edit')),
        h('button', { class: 'link', onclick: () => removeEntry(e) }, T('values.delete')))
      : h('button', { class: 'btn small', onclick: () => writeValue(topic) }, T('values.write'))));
  return h('div', {}, pageNav(backFrom('values')),
    pageHead(T('name.values'), h('button', { class: 'btn', onclick: () => writeValue() }, T('values.addTopic'))),
    topics.length ? h('div', { class: 'cards' }, topics.map((t) => {
      const mine = all.find((e) => e.title === t && e.author === me());
      const theirs = all.find((e) => e.title === t && e.author !== me());
      return h('article', { class: 'card' },
        h('div', { class: 'topic-head' }, h('h2', {}, t),
          h('div', { class: 'row' }, h('button', { class: 'link', onclick: () => renameTopic(t) }, T('values.rename')),
            h('button', { class: 'link', onclick: () => deleteTopic(t) }, T('values.deleteTopic')))),
        h('div', { class: 'pair' }, side(nameOf(me()), mine, t, true), side(p ? nameOf(p.id) : T('values.partner'), theirs, t, false)));
    })) : h('p', { class: 'empty' }, T('values.addATopicAndLine')));
}

export { valuesPage, writeValue };
