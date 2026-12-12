# Supabase の準備（Phase 2 の 15）

アプリを本物のデータベースにつなぐための準備です。`docs/phase2.md` の表の 15 にあたります。

- **始める前に、Claude に「15 を始める」と伝えてください。** この手順書と今のコードがずれていないかを、Claude が見なおしてから進めます。Supabase の Pro にすると、そこから毎月の支払いがはじまります。
- **鍵・パスワード・トークンの中身は、Claude に見せたり送ったりしないでください。** Claude が受けとってよいのは「できた」「このエラーが出た」だけです。エラーの文に鍵が入っていたら、そこは消してから渡してください。
- 鍵は、Supabase の画面（Vault・Edge Functions の Secrets）と、GitHub の Secrets にだけ入れます。リポジトリのフォルダ（`C:\Paratrail`）の中のファイルには書きません。
- 下の `<project-ref>` は、プロジェクトの URL（`https://<project-ref>.supabase.co`）の、英小文字と数字の部分です。コマンドに入れるときは、`<` と `>` も消して置きかえてください。
- 書いてある画面の名前は、2026年12月時点の英語の画面のものです。変わっていたら、近い名前のところを探してください。

---

## 1. 組織とプロジェクトを作る

1. [supabase.com/dashboard](https://supabase.com/dashboard) で **New organization**：
   - Name：`Paratrail`、Type：Personal、Plan：**Pro**（ここから支払いがはじまります）
   - **Spend Cap**（使いすぎの上限）は**オンのまま**にします（Pro では最初からオン）。プランに含まれる量をこえたときに、追加の料金がかかるかわりに、使える量が次の月まで止まります。ただし、コンピュート（プロジェクトの大きさ）などは上限の外で、えらんだ分だけかかります。
   - 支払いは月 $25 から（前払い）。Compute credits（$10 ぶん）で、最初のプロジェクトの **Micro** の大きさがまかなわれます。プロジェクトを2つ以上作る・大きさを上げると、その分が足されます（2026-12-12 に料金のページで確かめた）。
2. その組織で **New project**：
   - Name：`paratrail`
   - Database Password：**Generate a password** で作って、パスワード管理（iPhone のパスワードなど）に保存します。5 で使います。
   - Region：**Northeast Asia (Tokyo)**（2026-12-06 に決めた。あとから変えられません）
   - Compute size（大きさ）が出たら、**Micro** のままにします。
   - Data API などの細かい設定が出たら：
     - **Data API は使う**（「Only Connection String」のような、Data API を使わない方はえらばない）。
     - API に出す場所は **public**（「Use public schema」のような方。「dedicated API schema」のような別の場所はえらばない）。表と関数は `public` に作るので、別の場所にするとアプリから読めません。
     - **Automatically expose new tables**（新しい表を自動で API に出す）のような欄は、どちらでもかまいません（マイグレーションが表ごとに権限をはっきり書いているため）。
     - ほかは最初のままにします。
3. できたら、プロジェクトの URL（`https://<project-ref>.supabase.co`）を控えます。**Project Settings → General** の **Project ID** が `<project-ref>` です。

## 2. 鍵を確かめる（Settings → API Keys）

新しい形の鍵を使います（昔の形の `anon`・`service_role` の鍵は、2027年のはじめに廃止の予定です）。

| 鍵 | 形 | 使うところ |
|---|---|---|
| **Publishable key** | `sb_publishable_…` | アプリ（4 で GitHub の Secrets に入れる）。アプリの中身はだれでも取り出せますが、この鍵は見られてよい鍵です |
| **Secret key** | `sb_secret_…` | 毎日の片づけ（7。Vault に入れる）だけ。**何でもできる鍵なので、GitHub にもアプリにも入れません** |

- 新しい形の鍵が出ていなければ、そのページで作ります（Create new API keys など）。
- **Legacy API keys（昔の形の鍵）は、7 と 8 が済むまで止めないでください（Disable しない）。** 止めてよくなったら、7 の最後に書いてあります。

## 3. ログインの設定（Authentication → Sign In / Providers）

アプリのログインは「Apple でサインイン」だけです。

1. **Email**：**Enable Email provider をオフ**にして保存します（メールとパスワードのログインを切る）。
2. **Apple**：
   - **Enable Sign in with Apple**：オン
   - **Client IDs**：`com.waku68.paratrail`（アプリのバンドル ID。これだけ）
   - **Secret Key (for OAuth)**：**空のまま**（iPhone のアプリの中だけでサインインするので、要りません。半年ごとの作り直しも要りません）
   - **Allow users without an email**（メールのない人を受けいれる）のような欄があれば、**オン**にします。アプリは名前だけをもらって、メールはもらいません。
   - 保存します。
3. 同じ画面の上のほう（または **Authentication → Settings**）で：
   - **Allow new users to sign up**：オンのまま（はじめてサインインした人のアカウントを作るため）
   - **Allow anonymous sign-ins**：オフのまま
4. **URL Configuration** などは、そのままでかまいません。

## 4. GitHub の Secrets に登録する

リポジトリの **Settings → Secrets and variables → Actions → New repository secret**（`docs/apple-setup.md` の 6 と同じところ）。

| Secret の名前 | 入れるもの |
|---|---|
| `SUPABASE_URL` | `https://<project-ref>.supabase.co`（最後の `/` はなくてよい） |
| `SUPABASE_PUBLISHABLE_KEY` | 2 の Publishable key（`sb_publishable_…`） |

- TestFlight のビルドのときに、`scripts/set-config.mjs` がこの2つをアプリの `config.js` に入れます（リポジトリの `config.js` は空のまま）。
- まちがえて Secret key（`sb_secret_…`）を入れると、ビルドが止まります（アプリに入れないため）。そのときは入れなおしてください。
- この2つがないあいだは、今までどおりお試しモードのアプリになります。

## 5. データベースを作る（マイグレーションを流す）

PowerShell で、1行ずつ実行します。Docker は要りません。

> **`db push` には必ず `--remote` をつけます。** CLI 3.5.0 の `db push` は、つけないと手元（このパソコン）のデータベースに流そうとします（`--help` で確かめた。2026-12-12）。

**5-1.** Supabase の CLI にログインします（ブラウザが開きます。トークンはこのパソコンの中に保存され、リポジトリには入りません）。

```powershell
npx supabase@3.5.0 login
```

**5-2.** リポジトリのフォルダで、本物のプロジェクトとつなぎます。データベースのパスワード（1-2）を聞かれたら入れます（5-1 のログインで足りて、聞かれないこともあります）。

```powershell
Set-Location C:\Paratrail
```

```powershell
npx supabase@3.5.0 link --project-ref <project-ref>
```

> つなぐと `supabase\.temp\` にファイルができますが、`.gitignore` ではじいてあるので、リポジトリには入りません。
> 「設定（config）がちがう」と出ても、**`supabase config push` はしないでください**（`supabase/config.jsonc` は、テスト用の手元の設定です。本物の設定は 3 で画面からしました）。

**5-3.** 何が流れるかを先に見ます（まだ何も変えません）。`supabase/migrations/` の8つのファイル（`20261205120000_couples.sql` から `20261210120000_photo_quota.sql` まで）の名前が出れば正しいです。

```powershell
npx supabase@3.5.0 db push --remote --dry-run
```

**5-4.** 流します。「本当に流すか」と聞かれたら `y` で答えます。

```powershell
npx supabase@3.5.0 db push --remote
```

**5-5.** 画面の **Table Editor** に `couples`・`couple_members`・`invites`・`profiles`・`entries`・`moods`・`comments`・`purchases` などが出ていれば、できています。写真の上限（1組 100 枚。買い切りで 5,000 枚。`docs/purchase.md`）も、このときから効きます。**Storage** に `photos` と `secret` の2つの置き場ができていることも見ます。相手の更新の知らせ（Realtime）の決まりも、このとき入ります（届くかは 16 で確かめます）。

**5-6.** **Realtime** の **Settings** で **Allow public access**（だれでも入れるチャンネルを許す）を**オフ**にして保存します。アプリは、ふたりだけが入れる非公開のチャンネルしか使いません（Supabase のドキュメントも、非公開のチャンネルだけにするにはこれを切る、と書いています）。

## 6. Edge Functions を出す

4つあります。1行ずつ実行します。`--use-api` は、Docker を使わずに Supabase の側で組み立てるためのものです（このパソコンには Docker がないので、はじめからつけます）。

```powershell
npx supabase@3.5.0 functions deploy delete-account --use-api
```

```powershell
npx supabase@3.5.0 functions deploy purge --use-api
```

```powershell
npx supabase@3.5.0 functions deploy verify-purchase --use-api
```

```powershell
npx supabase@3.5.0 functions deploy appstore-notify --use-api
```

- 画面の **Edge Functions** に4つ出ていれば、できています。
- それぞれの設定（Details など）の **Verify JWT（Enforce JWT verification）** を見ます（`supabase/config.jsonc` のとおりに出ます）：

| 関数 | Verify JWT | わけ |
|---|---|---|
| `delete-account` | オン | ログインした本人が呼ぶ |
| `verify-purchase` | オン | ログインした本人が呼ぶ（買ったことを記録する。`docs/purchase.md`） |
| `purge` | **オフ** | 毎日の時計が JWT ではない Secret key で呼ぶ。鍵は関数の中でくらべる |
| `appstore-notify` | **オフ** | 返金の知らせを Apple が呼ぶ。関数の中で Apple の署名を確かめる |

- `verify-purchase` と `appstore-notify` は鍵を使いません。App Store Connect の準備（`docs/purchase.md` の 1・2・4）は、あとでかまいません（それまでは、買うボタンに値段が出ないだけです）。
- 毎日の時計は、7 で Vault に鍵を入れるまで、`purge` を呼ばずに止まります（何も消しません）。

## 7. 毎日の片づけ

解除から30日すぎたふたりの記録と写真を、毎日消すしくみです。Supabase のすすめる方法で、データベースの中の時計（`pg_cron`）が毎日 3 時（日本時間）に `purge` を呼びます。時計と呼び方は、5 のマイグレーション（`20261206130000_purge_daily.sql`）でもう入っています。

ユーザーがすることは、URL と鍵を Vault に入れて、1回呼んで確かめることだけです。

**7-1.** **Integrations → Vault**（または **Project Settings → Vault**）→ **Add new secret** のようなボタンで、次の2つを作ります（名前は、この字のとおりに）：

| Name | Secret（中身） |
|---|---|
| `project_url` | `https://<project-ref>.supabase.co` |
| `purge_key` | 2 の Secret key（`sb_secret_…`） |

- **SQL Editor に鍵を書かないでください。** SQL Editor は書いたものを保存します。Vault の画面から入れます。
- 時計が `purge` を呼ぶとき、鍵は Supabase のプロジェクトの中だけを通ります（データベースの送り待ちの表 `net.http_request_queue` に一度書かれてから、https で `purge` に送られます）。

**7-2.** 1回呼んで確かめます。**SQL Editor** で次を実行します（鍵は書いていません。Vault から読みます）：

```sql
select private.purge_now();
```

数字（送った頼みの番号）が1つ出ます。数秒待ってから、次を実行します：

```sql
select status_code, content from net._http_response order by id desc limit 1;
```

- `status_code` が `200`、`content` が `{"purged":[],"photos":0}` のようなら、できています（まだ消すものがないので空です）。
- `purge_not_configured` と出たら、7-1 の名前（`project_url`・`purge_key`）がちがいます。
- `403` なら、`purge_key` の中身が 2 の Secret key とちがいます。`500` で `not_configured` なら、Claude に伝えてください。
- 何も出ないときは、もう少し待ってから2つめをもう一度実行します。
- 毎日の予定は **Integrations → Cron**（または **Database → Cron Jobs**）に `paratrail-purge`（`0 18 * * *`。時刻は UTC で、日本時間の 3:00）として見えます。

**7-3.** 8 のサインインまで確かめられたら、**Settings → API Keys** の **Legacy API Keys** で、昔の形の鍵を止めて（**Disable**）かまいません。アプリは Publishable key、Edge Functions は Secret key だけを使います。止めたあとで、もう一度 7-2 とアプリのサインインを確かめます。

## 8. サインインを確かめる（TestFlight）

1. GitHub の **Actions → TestFlight → Run workflow**。ログに「本物の Supabase につなぐ値を入れた」と出ます（値は出ません）。
2. iPhone の TestFlight から入れて、**Apple でサインイン**します。
3. うまくいけば、名前の画面になります。Supabase の画面の **Authentication → Users** に、メールのない人が1人できています（Apple から受けとった確かめの値 nonce のくらべ方も、これで本物で確かめられたことになります）。
4. **サインインできなかったら**、アプリの「ログ」の **COPY** を Claude に渡してください。メールなしの Apple のトークンを Supabase が受けつけないときは、Apple からメール（非公開のリレーのアドレス）を受けとるように Claude が直します（そのときは、プライバシーの表示に「メール」が入ります）。

ふたりでペアになる・書く・解除する・退会するなどの確かめは、表の 16 でします。

## 9. Apple のトークンの取り消し（公開の前に必ず。Phase 6 より前）

アカウントを削除したときに、Apple の「Apple でサインイン」の結びつきも消す（Apple の決まり）ためのものです。今の `delete-account` は、まだ取り消しをしていません（いつも「iPhone の設定から外してください」と案内が出ます）。

**9-1.**（ユーザー）Apple の **Certificates, Identifiers & Profiles → Keys → ＋**：
   - 名前：`Paratrail Sign in with Apple`
   - **Sign in with Apple** だけにチェック → **Configure** で Primary App ID に `com.waku68.paratrail`
   - **Download** で `.p8` を `$HOME\Documents\paratrail-keys` に保存します（1回だけ）。**Key ID** を控えます。
   - `docs/apple-setup.md` の 2 の鍵（通知・地図・音楽）とは**別の鍵**にします。Supabase に入れる鍵で、通知などができないようにするためです。

**9-2.**（Claude）`delete-account` に取り消しを作ります。

**9-3.**（ユーザー）Supabase の **Edge Functions → Secrets**（Edge Function Secrets。Key と Value を入れて Save）で、取り消しに使う値を入れます。名前は 9-2 で Claude が決めて、ここに書きます（予定：`APPLE_TEAM_ID`・`APPLE_SIWA_KEY_ID`・`APPLE_SIWA_KEY_P8`）。

**9-4.** TestFlight で、アカウントを削除して「ご利用ありがとうございました」と出ること、iPhone の **設定 → Apple アカウント → サインインとセキュリティ → Apple でサインイン** から Paratrail が消えていることを確かめます。

## 公開リポジトリなので気をつけること

- `<project-ref>`・URL・鍵・データベースのパスワードを、リポジトリのファイルにも、コミットにも、Issue にも書かないでください。URL と Publishable key はアプリに入るので知られてかまわない値ですが、決まりとして GitHub の Secrets にだけ置きます。
- Secret key と Apple の `.p8` は、Supabase の中（Vault・Edge Functions の Secrets）にだけ置きます。漏れたかもしれないときは、Supabase の **API Keys** で作りなおし（古いものを消す）、Apple の鍵は Revoke して作りなおします。Secret key を作りなおしたら、Vault の `purge_key` も入れかえて、7-2 をもう一度します。
- Actions のログはだれでも見られます。`set-config.mjs` は値を出しません。
