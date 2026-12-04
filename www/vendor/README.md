# vendor

アプリに入れるライブラリとフォント。`scripts/vendor/vendor.mjs` が作る（手で直さない。版は `scripts/vendor/package.json`）。ライセンスは `licenses/`。

| ファイル | 元 |
|---|---|
| `supabase.js` | @supabase/supabase-js 2.119.0（esbuild でまとめた。中身：@supabase/supabase-js・tslib・@supabase/functions-js・@supabase/postgrest-js・@supabase/realtime-js・@supabase/phoenix・iceberg-js・@supabase/storage-js・@supabase/auth-js） |
| `jszip.js` | jszip 3.10.1（esbuild でまとめた。中身：jszip・pako） |
| `leaflet/` | leaflet 1.9.4（dist をそのまま） |
| `fonts/` | @fontsource/anton 5.3.0（400、woff2） |
| `fonts/` | @fontsource/m-plus-1p 5.3.0（500・800、woff2） |
