// www/vendor/ に、アプリに入れるライブラリとフォントを置く（外の CDN から読まないように。設計書 §3.2・§8.6）。
// 使い方：cd scripts/vendor && npm install && node vendor.mjs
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

// ライセンスのファイルを vendor/licenses/<パッケージ>.txt に写す（アプリのライセンスの画面の元にもする）
const licensed = new Set();
function copyLicense(name) {
  if (licensed.has(name)) return;
  const dir = path.join(nm, name);
  const file = fs.readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f));
  if (!file) throw new Error(`ライセンスのファイルがない：${name}`);
  fs.copyFileSync(path.join(dir, file), path.join(out, 'licenses', `${name.replace('/', '__')}.txt`));
  licensed.add(name);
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
  pkgs.forEach(copyLicense);
  lines.push(`| \`${b.file}\` | ${b.name} ${pkgVersion(b.name)}（esbuild でまとめた。中身：${pkgs.join('・')}） |`);
}

// 2) Leaflet（ふつうの script で読む。CSS の中の画像も）
fs.mkdirSync(path.join(out, 'leaflet/images'), { recursive: true });
for (const f of ['leaflet.js', 'leaflet.css']) fs.copyFileSync(path.join(nm, 'leaflet/dist', f), path.join(out, 'leaflet', f));
for (const f of fs.readdirSync(path.join(nm, 'leaflet/dist/images'))) fs.copyFileSync(path.join(nm, 'leaflet/dist/images', f), path.join(out, 'leaflet/images', f));
copyLicense('leaflet');
lines.push(`| \`leaflet/\` | leaflet ${pkgVersion('leaflet')}（dist をそのまま） |`);

// 3) フォント（今と同じ Anton 400・M PLUS 1p 500 と 800）。woff2 だけ使い、1つの fonts.css にまとめる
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

fs.writeFileSync(path.join(out, 'README.md'), `# vendor

アプリに入れるライブラリとフォント。\`scripts/vendor/vendor.mjs\` が作る（手で直さない。版は \`scripts/vendor/package.json\`）。ライセンスは \`licenses/\`。

| ファイル | 元 |
|---|---|
${lines.join('\n')}
`);
console.log(lines.join('\n'));
