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
   - **Spend Cap**（使いすぎの上限）は**オンのまま**にします。プランに含まれる量をこえたときに、追加の料金がかかるかわりに、使える量が制限されます。
2. その組織で **New project**：
   - Name：`paratrail`
   - Database Password：**Generate a password** で作って、パスワード管理（iPhone のパスワードなど）に保存します。5 で使います。
   - Region：**Northeast Asia (Tokyo)**（2026-12-06 に決めた。あとから変えられません）
   - Data API などの細かい設定が出たら、最初のままにします（アプリは Data API を使います）。
3. できたら、プロジェクトの URL（`https://<project-ref>.supabase.co`）を控えます。**Project Settings → General** の **Project ID** が `<project-ref>` です。

## 2. 鍵を確かめる（Project Settings → API Keys）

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

**5-1.** Supabase の CLI にログインします（ブラウザが開きます。トークンはこのパソコンの中に保存され、リポジトリには入りません）。

```powershell
npx supabase@3.5.0 login
```

**5-2.** リポジトリのフォルダで、本物のプロジェクトとつなぎます。データベースのパスワード（1-2）を聞かれます。

```powershell
Set-Location C:\Paratrail
```

```powershell
npx supabase@3.5.0 link --project-ref <project-ref>
```

> つなぐと `supabase\.temp\` にファイルができますが、`.gitignore` ではじいてあるので、リポジトリには入りません。
> 「設定（config）がちがう」と出ても、**`supabase config push` はしないでください**（`supabase/config.jsonc` は、テスト用の手元の設定です。本物の設定は 3 で画面からしました）。

**5-3.** 何が流れるかを先に見ます（まだ何も変えません）。`supabase/migrations/` の7つのファイル（`20261205120000_couples.sql` から `20261206130000_purge_daily.sql` まで）の名前が出れば正しいです。

```powershell
npx supabase@3.5.0 db push --dry-run
```

**5-4.** 流します。

```powershell
npx supabase@3.5.0 db push
```

**5-5.** 画面の **Table Editor** に `couples`・`couple_members`・`invites`・`profiles`・`entries`・`moods`・`comments` などが出ていれば、できています。**Storage** に `photos` と `secret` の2つの置き場ができていることも見ます。相手の更新の知らせ（Realtime）の決まりも、このとき入ります（届くかは 16 で確かめます）。

**5-6.** **Realtime → Settings** に **Allow public access**（だれでも入れるチャンネルを許す）があれば、**オフ**にして保存します。アプリは、ふたりだけが入れる非公開のチャンネルしか使いません。

## 6. Edge Functions を出す

```powershell
npx supabase@3.5.0 functions deploy delete-account
```

```powershell
npx supabase@3.5.0 functions deploy purge
```

- 「Docker がない」と出たら、それぞれの最後に ` --use-api` をつけて、もう一度実行します。
- 画面の **Edge Functions** に2つ出ていれば、できています。
- 画面の **Edge Functions → purge** の設定（Details など）で **Verify JWT（Enforce JWT verification）がオフ**、**delete-account ではオン**になっていることを見ます（`supabase/config.jsonc` のとおりに出ます）。`purge` は JWT ではない Secret key で呼ばれるので、鍵は関数の中でくらべます。
- 毎日の時計は、7 で Vault に鍵を入れるまで、`purge` を呼ばずに止まります（何も消しません）。

## 7. 毎日の片づけ

解除から30日すぎたふたりの記録と写真を、毎日消すしくみです。Supabase のすすめる方法で、データベースの中の時計（`pg_cron`）が毎日 3 時（日本時間）に `purge` を呼びます。時計と呼び方は、5 のマイグレーション（`20261206130000_purge_daily.sql`）でもう入っています。

ユーザーがすることは、URL と鍵を Vault に入れて、1回呼んで確かめることだけです。

**7-1.** **Project Settings → Vault**（または **Integrations → Vault**）→ **Add new secret** で、次の2つを作ります（名前は、この字のとおりに）：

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

**7-3.** 8 のサインインまで確かめられたら、**Project Settings → API Keys → Legacy API Keys** で、昔の形の鍵を止めて（**Disable**）かまいません。アプリは Publishable key、Edge Functions は Secret key だけを使います。止めたあとで、もう一度 7-2 とアプリのサインインを確かめます。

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

**9-3.**（ユーザー）Supabase の **Edge Functions → Secrets**（Manage secrets）で、取り消しに使う値を入れます。名前は 9-2 で Claude が決めて、ここに書きます（予定：`APPLE_TEAM_ID`・`APPLE_SIWA_KEY_ID`・`APPLE_SIWA_KEY_P8`）。

**9-4.** TestFlight で、アカウントを削除して「ご利用ありがとうございました」と出ること、iPhone の **設定 → Apple アカウント → サインインとセキュリティ → Apple でサインイン** から Paratrail が消えていることを確かめます。

## 10. 審査用のコード（TestFlight の外部テスト・App Store の審査）

Apple の審査の人が「ふたり」の画面を見られるようにするためのものです（設計書 §5.3）。しくみは `20261210130000_review.sql` で入っています。8 のサインインまで確かめてから進めます。

- 審査の人は自分の Apple ID でサインインし、「招待コードを入れる」に**審査用のコード**（12文字。`XXXX-XXXX-XXXX`）を入れます。入れるたびに新しいふたりができて、**審査用の相手**とサンプルの記録が入っています。何人・何回でも使えます。
- コードの値・サンプルの中身・相手の ID は Supabase の中にだけ置きます。**リポジトリにも Claude にも渡さないでください。** コードは App Store Connect の審査メモにだけ書きます（下書きは `docs/app-store-connect.md`）。
- 下の SQL は、**SQL Editor** で実行します。どの関数も、アプリからは呼べません。

**10-1. 審査用の相手を作る。** **Authentication → Users → Add user → Create new user**：
- Email：受け取れなくてよいアドレス（例：`review-partner@example.invalid`）。Password：長いでたらめな文字（控えなくてよい）。**Auto Confirm User** にチェック。
- アプリのログインは Apple でサインインだけなので、このアカウントではだれも入れません（3 でメールのログインを切ってあること）。
- できた人の **User UID** をコピーします。作れなかったときは、出たエラーを Claude に伝えてください（鍵が入っていたら消して）。

**10-2. 相手を決める。** 名前は審査の人の画面に「◯◯さんとペアになりますか？」と出ます（審査の人の端末はたいてい英語なので、英語の名前がおすすめ）。最後の数字は、付き合いはじめた日を何日前にするかです：

```sql
select public.review_setup('<10-1 の User UID>', 'Alex', 400);
```

**10-3. サンプルの写真を置く。** **Storage → photos** に `review` というフォルダを作り、JPEG を 3〜6 枚上げます（長い辺 1600px くらい・10MB まで）。ファイルの名前は、英数字と `-`・`_` だけで 64 字まで、拡張子は小文字の `.jpg` にします（例：`aquarium.jpg`）。`review` の中にさらにフォルダは作りません。ほかの名前は、次の 10-4 で記録に書くときに止まります。
- 権利の心配のないものだけにします：自分で撮った、人の顔・車のナンバー・家の番地が写っていない風景や食べものの写真か、CC0（パブリックドメイン）の写真（どこから取ったかを控えておく）。ふたりの写真は使いません。
- 自分で撮った写真は、位置情報を消してから上げます（iPhone の共有の「オプション」で「位置情報」を切る、など）。
- このフォルダの写真は、審査用のふたりの人だけが読めます。審査の人は消せません。片づけ（10-7）でも消えません。

**10-4. サンプルの記録を入れる。** `data` は記録の中身です。`section` は `place`（過ごした場所）・`wish`（行きたいところ）・`like`（好きなもの。`category` は `食べ物`・`飲み物`・`仕草`・`場所`・`曲`・`その他`）・`gift`（`category` は `given`・`received`）・`dislike`・`anniversary`・`hero` など。`photo` は 10-3 の `review/<ファイル名>`。`days_ago` を入れると、日付が「その日数前」になります。`by_partner` が `true` なら相手が書いたもの、`false` なら審査の人が書いたものになります（文は例です。書きかえてください）：

```sql
insert into public.review_entries (by_partner, days_ago, data) values
  (true,  45, '{"section":"place","title":"Seaside aquarium","body":"The jellyfish were beautiful.","lat":35.3094,"lng":139.4801,"photo":"review/aquarium.jpg"}'),
  (false, 20, '{"section":"place","title":"Morning market","body":"Fresh strawberries.","photo":"review/market.jpg"}'),
  (true,  null, '{"section":"wish","title":"Hot spring trip","body":"Somewhere with an outdoor bath."}'),
  (true,  null, '{"section":"like","category":"飲み物","title":"Matcha latte"}'),
  (false, null, '{"section":"like","category":"食べ物","title":"Ramen"}');

-- ひとこと（entry は上の行の id。select id, data->>'title' from public.review_entries; で見る）
insert into public.review_comments (entry, by_partner, body) values (1, false, 'Let''s go again next summer!');

-- 気分（相手の分は shared が true なら見える）
insert into public.review_moods (by_partner, days_ago, level, note, shared) values (true, 1, 4, '', true), (true, 3, 5, '', true);
```

あとから直すときは、表を直すだけです（次に作るふたりから変わります。今あるふたりは変わりません）。

**10-5. コードを作る。** 審査に出すたびに作るのがおすすめです。かっこの中はメモ（何の審査か）です：

```sql
select public.review_code_new('TestFlight 1.0 (1) external');
```

- `XXXX-XXXX-XXXX` が1回だけ出ます（データベースには、元に戻せない形でしか残りません。なくしたら作りなおします）。App Store Connect の審査メモに貼ります。
- 期限をつけるときは `select public.review_code_new('メモ', interval '60 days');`。
- 使われた回数は `select note, enabled, uses, last_used_at, expires_at, created_at from public.review_codes;` で見られます（コードの値は出ません）。
- 自分のアカウントは今のふたりにいるので、自分では試せません（`already_in_couple`）。試すなら、ふたりのいない別の Apple ID で。

**10-6. 止める。** 審査が通ったら止めます（審査に出しているあいだは止めない。外部テストの新しいビルドも審査があるので、そのたびに 10-5 で作る）：

```sql
select public.review_code_stop();                    -- 全部止める
select public.review_code_stop('XXXX-XXXX-XXXX');    -- そのコードだけ
```

止めたコードは、ふつうのまちがったコードと同じに断られます。

**10-7. 片づける。** 審査で作られたふたりを、審査の人が上げた写真ごと消します。**審査中のふたりも消えるので、審査が終わってから**：

```sql
select public.review_close();        -- 片づけたふたりの数が出る（ふたりは「すぐ消してよい」になる）
select private.purge_now();          -- すぐ消す（しなくても、毎日 3 時の片づけで消える）
```

- `select count(*) from public.couple_members where review_partner and left_at is null;` が `0` なら、使っている審査用のふたりはもうありません。
- 審査の人のアカウント（Apple ID でサインインした人）は、ふたりのいない人として残ります。気になるときは **Authentication → Users** から消してかまいません。
- 審査用の相手のアカウントと、サンプル（表・`review` の写真）は残るので、次の審査でもそのまま使えます。

## 公開リポジトリなので気をつけること

- `<project-ref>`・URL・鍵・データベースのパスワードを、リポジトリのファイルにも、コミットにも、Issue にも書かないでください。URL と Publishable key はアプリに入るので知られてかまわない値ですが、決まりとして GitHub の Secrets にだけ置きます。
- Secret key と Apple の `.p8` は、Supabase の中（Vault・Edge Functions の Secrets）にだけ置きます。漏れたかもしれないときは、Supabase の **API Keys** で作りなおし（古いものを消す）、Apple の鍵は Revoke して作りなおします。Secret key を作りなおしたら、Vault の `purge_key` も入れかえて、7-2 をもう一度します。
- Actions のログはだれでも見られます。`set-config.mjs` は値を出しません。
