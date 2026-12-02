// アプリの中のログ。console の出力とエラーを覚えておき、画面に出したりコピーしたりできるようにする。
// （iPhone のアプリの中は、Mac の Safari がないと見られないため）
// ※ トークンや鍵はログに出さないこと。
const KEY = 'paratrail-log';
const MAX = 300;
let lines = [];
try { lines = JSON.parse(localStorage.getItem(KEY)) || []; } catch { lines = []; }
const subs = new Set();

const fmt = (v) => {
  if (v instanceof Error) return `${v.name}: ${v.message}`;
  if (typeof v === 'string') return v;
  try { return JSON.stringify(v); } catch { return String(v); }
};
function add(level, args) {
  const t = new Date().toISOString().slice(11, 19);
  lines.push(`${t} ${level} ${args.map(fmt).join(' ')}`);
  if (lines.length > MAX) lines = lines.slice(-MAX);
  try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch { /* 入らなくても画面には出す */ }
  subs.forEach((f) => f());
}
for (const level of ['log', 'info', 'warn', 'error']) {
  const orig = console[level].bind(console);
  console[level] = (...args) => { orig(...args); add(level.toUpperCase(), args); };
}
window.addEventListener('error', (e) => add('ERROR', [e.message, `${e.filename || ''}:${e.lineno || ''}`]));
window.addEventListener('unhandledrejection', (e) => add('ERROR', ['unhandled', e.reason]));

const logText = () => lines.join('\n');
const onLog = (f) => { subs.add(f); };
function clearLog() {
  lines = [];
  try { localStorage.removeItem(KEY); } catch { /* なくてもいい */ }
  subs.forEach((f) => f());
}

export { logText, onLog, clearLog };
