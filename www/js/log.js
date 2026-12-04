// アプリの中のログ。console の出力とエラーを覚えておき、画面に出したりコピーしたりできるようにする。
// （iPhone のアプリの中は、Mac の Safari がないと見られないため）
// app.js がいちばん初めに読みこむ（ほかのモジュールが動く前から覚える）。設定の LOG の画面と check.html で見る。
// ※ トークンや鍵、書いた中身（記録・ひとこと）はログに出さないこと。エラーは文（message）とコードだけを残す
//   （Supabase のエラーの details には、行の中身が入ることがある）。
const KEY = 'paratrail-log';
const MAX = 300;        // 行
const LINE = 500;       // 1行の字数（localStorage はお試しモードの写真と分け合うので、大きくしない）
let lines = [];
try { lines = JSON.parse(localStorage.getItem(KEY)) || []; } catch { lines = []; }
const subs = new Set();

const fmt = (v) => {
  if (v instanceof Error) return `${v.name}: ${v.message}`;
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object' && 'message' in v) return [v.code, v.message].filter(Boolean).join(' ');
  try { return JSON.stringify(v); } catch { return String(v); }
};
function add(level, args) {
  const t = new Date().toISOString().slice(5, 19).replace('T', ' ');   // 月-日 時:分:秒（世界時）
  const line = `${t} ${level} ${args.map(fmt).join(' ')}`;
  lines.push(line.length > LINE ? `${line.slice(0, LINE)}…` : line);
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
