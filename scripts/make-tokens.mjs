// Phase 0 の TestFlight 用のビルドに入れる、短い期限（7日）のトークンを作る。
// できたものは www/js/phase0-config.js（.gitignore に入っている。リポジトリには入れない）。
// 鍵がそろっていないトークンは作らない（画面には「トークンなし」と出る）。
import { writeFileSync } from 'node:fs';
import { appleJwt, envKey } from './jwt.mjs';

const WEEK = 7 * 24 * 3600;
const out = { builtAt: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC' };

const maps = envKey('MAPKIT');
if (maps) out.mapkitToken = appleJwt({ ...maps, ttlSec: WEEK });
const music = envKey('MUSICKIT');
if (music) out.musicToken = appleJwt({ ...music, ttlSec: WEEK });

writeFileSync(new URL('../www/js/phase0-config.js', import.meta.url),
  `// ビルドのときに scripts/make-tokens.mjs が作ったもの。リポジトリには入れない\nexport default ${JSON.stringify(out)};\n`);
console.log(`phase0-config.js: mapkit=${!!out.mapkitToken} musickit=${!!out.musicToken}`);
