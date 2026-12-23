// www/vendor/ に、アプリに入れるライブラリとフォントを置く（外の CDN から読まないように。設計書 §3.2・§8.6）。
// 使い方：リポジトリの根元で npm ci してから、cd scripts/vendor && npm install && node vendor.mjs
// 版はこのフォルダの package.json で決める（上げるときはそこを変えて、もう一度流す）。できたものはリポジトリに入れる。
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const nm = path.join(here, 'node_modules');
const out = path.resolve(here, '../../www/vendor');
const pkgVersion = (name) => JSON.parse(fs.readFileSync(path.join(nm, name, 'package.json'), 'utf8')).version;

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'licenses'), { recursive: true });

// ライセンスのファイルを vendor/licenses/<パッケージ>.txt に写し、一覧を licenses/index.json に書く（アプリの「ライセンス」の画面が読む）
const licensed = new Map();
function addLicense(name, version, license, text) {
  const file = `${name.replace('/', '__')}.txt`;
  fs.writeFileSync(path.join(out, 'licenses', file), text.replace(/\r\n/g, '\n'));
  licensed.set(name, { name: name.replace('@fontsource/', ''), version, license, file });
}
function copyLicense(name, from = nm) {
  if (licensed.has(name)) return;
  const dir = path.join(from, name);
  const file = fs.readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f));
  if (!file) throw new Error(`ライセンスのファイルがない：${name}`);
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  let text = fs.readFileSync(path.join(dir, file), 'utf8'), license = pkg.license;
  // JSZip は MIT か GPLv3 をえらべる。MIT をえらぶので、MIT のところだけを載せる（設計書 §8.6）
  if (name === 'jszip') { const [mit, gpl] = text.split(/^GPL version 3$/m); if (!gpl) throw new Error('jszip のライセンスの形が変わった'); text = mit.slice(mit.indexOf('The MIT License')).trimEnd() + '\n'; license = 'MIT'; }
  addLicense(name, pkg.version, license, text);
}
// esbuild がまとめたファイルの元のパッケージを、すべて拾う
const packagesOf = (metafile) => [...new Set(Object.keys(metafile.inputs)
  .map((p) => p.replace(/\\/g, '/').match(/node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1])
  .filter(Boolean))];

// 1) ES モジュールにまとめるもの（import() で読む）
const bundles = [
  { name: '@supabase/supabase-js', file: 'supabase.js' },
  // CommonJS なので、esbuild が export default にしてくれる。中で使う pako は、jszip の配布ファイルに最初から入っている
  { name: 'jszip', file: 'jszip.js', inside: ['pako'] },
];
const lines = [];
for (const b of bundles) {
  const r = await build({
    entryPoints: [b.name], absWorkingDir: here, bundle: true, format: 'esm', platform: 'browser', target: 'es2022',
    minify: true, legalComments: 'eof', metafile: true, outfile: path.join(out, b.file), logLevel: 'warning',
  });
  const pkgs = [...packagesOf(r.metafile), ...(b.inside || [])];
  pkgs.forEach((p) => copyLicense(p));
  lines.push(`| \`${b.file}\` | ${b.name} ${pkgVersion(b.name)}（esbuild でまとめた。中身：${pkgs.join('・')}） |`);
}

// 2) フォント（今と同じ Anton 400・M PLUS 1p 500 と 800）。woff2 だけ使い、1つの fonts.css にまとめる
const fonts = [['@fontsource/anton', ['400']], ['@fontsource/m-plus-1p', ['500', '800']]];
fs.mkdirSync(path.join(out, 'fonts/files'), { recursive: true });
let css = '/* vendor.mjs が作ったもの。手で直さない */\n';
for (const [name, weights] of fonts) {
  for (const w of weights) {
    const src = fs.readFileSync(path.join(nm, name, `${w}.css`), 'utf8')
      // woff の予備は外す（iOS 17 の WebView は woff2 を読める）
      .replace(/,\s*url\(\.\/files\/[^)]+\.woff\) format\('woff'\)/g, '')
      .replace(/url\(\.\/files\//g, 'url(files/');
    for (const m of src.matchAll(/url\(files\/([^)]+\.woff2)\)/g)) fs.copyFileSync(path.join(nm, name, 'files', m[1]), path.join(out, 'fonts/files', m[1]));
    css += src + '\n';
  }
  copyLicense(name);
  lines.push(`| \`fonts/\` | ${name} ${pkgVersion(name)}（${weights.join('・')}、woff2） |`);
}
fs.writeFileSync(path.join(out, 'fonts/fonts.css'), css);

// 3) アプリ（iOS）に入る Capacitor と公式プラグイン。ファイルは npx cap sync が入れるので、ここではライセンスだけ。リポジトリの根元で npm ci してから
const rootDir = path.resolve(here, '../..');
for (const name of Object.keys(JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')).dependencies)) copyLicense(name, path.join(rootDir, 'node_modules'));
// @capacitor/filesystem が使う Swift の部品（npm にはない）。版が変わったら、extra/ のファイルも https://github.com/ionic-team/ion-ios-filesystem から写しなおす
const ion = fs.readFileSync(path.join(rootDir, 'node_modules/@capacitor/filesystem/Package.swift'), 'utf8').match(/ion-ios-filesystem\.git", exact: "([\d.]+)"/)?.[1];
if (ion !== '2.0.1') throw new Error(`ion-ios-filesystem の版が変わった：${ion}`);
addLicense('ion-ios-filesystem', ion, 'MIT', fs.readFileSync(path.join(here, 'extra/ion-ios-filesystem.txt'), 'utf8'));
fs.writeFileSync(path.join(out, 'licenses/index.json'), JSON.stringify([...licensed.values()].sort((a, b) => a.name.localeCompare(b.name)), null, 1) + '\n');

fs.writeFileSync(path.join(out, 'README.md'), `# vendor

アプリに入れるライブラリとフォント。\`scripts/vendor/vendor.mjs\` が作る（手で直さない。版は \`scripts/vendor/package.json\`）。ライセンスは \`licenses/\`。

| ファイル | 元 |
|---|---|
${lines.join('\n')}
`);
console.log(lines.join('\n'));
