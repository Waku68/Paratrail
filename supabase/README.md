# supabase/

Paratrail のデータベース（Phase 2 から。`docs/phase2.md`）。

| 場所 | 中身 |
|---|---|
| `config.jsonc` | 手元（CI の中）の Supabase の設定。`supabase init`（CLI 3.5.0）で作って、名前と seed だけ変えた |
| `migrations/` | データベースの変更。番号順の SQL。SQL Editor に貼らない |
| `tests/` | データベースのテスト（`node --test`、ライブラリなし）。`env.mjs` が URL と鍵を読む。`client.test.mjs` だけは、アプリに入れた supabase-js（`www/vendor/supabase.js`）とアプリの約束ごと（`www/js/server.js`）をそのまま使う |
| `functions/` | Edge Functions（`purge`・`notify`・`delete-account`・`verify-purchase`・`appstore-notify`・`maps`・`maps-token`・`music`）。`supabase start` がそのまま出す |

## 確かめ方

ふだんは push して、Actions の **Check** の `db` を見る（Supabase をその場で立てて、マイグレーションを流し、`tests/*.test.mjs` を流す。結果は注釈）。

手元で流すときは Docker Desktop が要る（今は入れていない）：

```sh
npx supabase@3.5.0 start -x studio,imgproxy,mailpit,logflare,vector,supavisor,postgres-meta
npx supabase@3.5.0 status -o env > .sb.env
SB_ENV=.sb.env node --test "supabase/tests/*.test.mjs"
```

- CLI の版は `.github/workflows/check.yml` と同じにする（上げるときは両方）。
- 毎日の片づけの時計のテスト（`closing.test.mjs` の最後）は `psql` でデータベースに直接つなぐ。`psql` がなければ手元では飛ばす（CI では必ず流す）。
- 手元用の URL と鍵は、決まった値でもリポジトリに書かない（`.sb.env` も入れない）。
