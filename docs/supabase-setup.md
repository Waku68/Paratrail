# Supabase の準備（Phase 2 の 15）

アプリを本物のデータベースにつなぐための準備です。`docs/phase2.md` の表の 15 にあたります。

- **始める前に、Claude に「15 を始める」と伝えてください。** この手順書と今のコードがずれていないかを、Claude が見なおしてから進めます。Supabase の Pro にすると、そこから毎月の支払いがはじまります。
- **鍵・パスワード・トークンの中身は、Claude に見せたり送ったりしないでください。** Claude が受けとってよいのは「できた」「このエラーが出た」だけです。エラーの文に鍵が入っていたら、そこは消してから渡してください。
- 鍵は、Supabase の画面（Vault・Edge Functions の Secrets）と、GitHub の Secrets にだけ入れます。リポジトリのフォルダ（`C:\dev\Paratrail`）の中のファイルには書きません。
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
   - GitHub (optional)：**つながない**（空のまま）。データベースの変更は 5 で CLI から流します。つなぐと push のたびに Supabase も変更を流して、道が2つになります
   - Compute size：**MICRO のまま**（Pro についてくる毎月のコンピュートの割引の中に収まります）
   - Database Password：**Generate a password** で作って、パスワード管理（iPhone のパスワードなど）に保存します。5 で使います。
   - Region：**Northeast Asia (Tokyo)**（2026-12-06 に決めた。あとから変えられません）
   - Data access：**最初のまま**（Enable Data API：オン、Grant API access to new tables automatically：オン、Enable RLS on new tables automatically：オフ）。画面は「自動で権限をつけない」ほうをすすめていますが、マイグレーションが表ごとに権限を外してからつけなおし、RLS も自分でオンにしているので、どちらでも同じです。CI の手元の Supabase と同じ条件にするため、最初のままにします（2026-12-21 に確かめた）
     - Data API を使わない方（「Only Connection String」のような）や、API に出す場所を `public` 以外（「dedicated API schema」のような）にする欄が出たら、えらばないでください。表と関数は `public` に作るので、アプリから読めなくなります。
   - ADVANCED CONFIGURATION：開かない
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
   - **Client IDs**：`com.waku68.paratrail`（アプリのバンドル ID。これだけ。前後に空白などを入れない。ちがうと、サインインで `Unacceptable audience in id_token` と出ます）
   - **Secret Key (for OAuth)**：**空のまま**（iPhone のアプリの中だけでサインインするので、要りません。半年ごとの作り直しも要りません）。何か入っていると「Secret key should be a JWT」と出て保存できないので、Ctrl+A → Delete で完全に空にします
   - **Allow users without an email**（メールのない人を受けいれる）：**オン**にします（最初はオフです）。アプリは名前だけをもらって、メールはもらいません。
   - 保存したら、一覧で Apple が **Enabled** になっているかを見ます（なっていないと、サインインで `Provider (issuer "https://appleid.apple.com") is not enabled` と出ます）。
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
Set-Location C:\dev\Paratrail
```

```powershell
npx supabase@3.5.0 link --project-ref <project-ref>
```

> つなぐと `supabase\.temp\` にファイルができますが、`.gitignore` ではじいてあるので、リポジトリには入りません。
> 「設定（config）がちがう」と出ても、**`supabase config push` はしないでください**（`supabase/config.jsonc` は、テスト用の手元の設定です。本物の設定は 3 で画面からしました）。

**5-3.** 何が流れるかを先に見ます（まだ何も変えません）。`supabase/migrations/` の10のファイル（`20261205120000_couples.sql` から `20261222130000_places.sql` まで）の名前が出れば正しいです。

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

はじめの4つです（地図の `maps`・`maps-token` は 10、曲の `music` は 11、通知の `notify` は 12）。1行ずつ実行します。`--use-api` は、Docker を使わずに Supabase の側で組み立てるためのものです（このパソコンには Docker がないので、はじめからつけます）。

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

- 画面の **Edge Functions** に4つ（10 のあとは6つ）出ていれば、できています。
- それぞれの設定（Details など）の **Verify JWT（Enforce JWT verification）** を見ます（`supabase/config.jsonc` のとおりに出ます）：

  | 関数 | Verify JWT | だれが呼ぶか |
  |---|---|---|
  | `delete-account` | オン | ログインした本人（アプリ） |
  | `purge` | **オフ** | データベースの時計（7）。JWT ではない Secret key で呼ぶので、鍵は関数の中でくらべます |
  | `notify` | **オフ** | データベースの時計（12）。`purge` と同じ |
  | `verify-purchase` | オン | ログインした本人（アプリで買ったとき） |
  | `appstore-notify` | **オフ** | Apple（返金の知らせ）。関数の中で Apple の署名を確かめます |

- `verify-purchase` と `appstore-notify` は鍵を使いません。App Store Connect の準備（`docs/purchase.md` の 1・2・4）は、あとでかまいません（それまでは、買うボタンに値段が出ないだけです）。
- 毎日の時計は、7 で Vault に鍵を入れるまで、`purge` を呼ばずに止まります（何も消しません）。

## 7. 毎日の片づけ

解除から30日すぎたふたりの記録と写真を、毎日消すしくみです。Supabase のすすめる方法で、データベースの中の時計（`pg_cron`）が毎日 3 時（日本時間）に `purge` を呼びます。時計と呼び方は、5 のマイグレーション（`20261206130000_purge_daily.sql`）でもう入っています。

ユーザーがすることは、URL と鍵を Vault に入れて、1回呼んで確かめることだけです。

**7-1.** **Integrations → Vault**（または **Project Settings → Vault**）→ **Add new secret** のようなボタンで、次の2つを作ります（名前は、この字のとおりに）：

| Name | Secret（中身） |
|---|---|
| `project_url` | `https://<project-ref>.supabase.co`（`<project-ref>` は 1-3 の Project ID に置きかえる。`<` `>` も消す。`Bad hostname` と出たらここ） |
| `purge_key` | 2 の Secret key（`sb_secret_…`） |

- **SQL Editor に鍵を書かないでください。** SQL Editor は書いたものを保存します。Vault の画面から入れます。
- 入れまちがえたとき：Vault の画面に編集のボタンが見当たらないことがあります（2026-12-21）。`project_url` は秘密ではないので、SQL Editor で直してかまいません：`select vault.update_secret((select id from vault.secrets where name = 'project_url'), 'https://<project-ref>.supabase.co');`（`<project-ref>` を置きかえる）。`purge_key` はこのやり方で直さず、Secret key を作りなおして入れなおします。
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

アカウントを削除したときに、Apple の「Apple でサインイン」の結びつきも消す（Apple の決まり）ためのものです。退会のときにもう一度 Apple でサインインしてもらい、そのとき受けとったコードを `delete-account` が Apple のトークンに引きかえて、すぐ取り消します（トークンはどこにも保存しません）。中身は `supabase/functions/_shared/apple-revoke.js`、テストは `supabase/tests/apple-revoke.test.mjs`。

鍵が入るまでは、取り消しをせずに削除だけします（いつも「iPhone の設定から外してください」と案内が出ます）。

**9-1.**（ユーザー）Apple の **Certificates, Identifiers & Profiles → Keys → ＋**：
   - 名前：`Paratrail Sign in with Apple`
   - **Sign in with Apple** だけにチェック → **Configure** で Primary App ID に `com.waku68.paratrail`
   - **Download** で `.p8` を `$HOME\Documents\paratrail-keys` に保存します（1回だけ）。**Key ID** を控えます。
   - `docs/apple-setup.md` の 2 の鍵（通知・地図・音楽）とは**別の鍵**にします。Supabase に入れる鍵で、通知などができないようにするためです。

**9-2.**（Claude）`delete-account` に取り消しを作った（2026-12-21）。

（9-3〜9-5 は 2026-12-22 に済み。退会で「ご利用ありがとうございました」と出た）

**9-3.**（ユーザー）Supabase の **Edge Functions → Secrets**（Edge Function Secrets。Key と Value を入れて Save）で、次の3つを入れます（名前はこの字のとおり）：

| Name | 中身 |
|---|---|
| `APPLE_TEAM_ID` | Apple の Team ID（10文字。Apple Developer の **Membership details** にあります） |
| `APPLE_SIWA_KEY_ID` | 9-1 の Key ID（10文字） |
| `APPLE_SIWA_KEY_P8` | 9-1 の `.p8` をメモ帳で開いた中身を全部（`-----BEGIN PRIVATE KEY-----` から `-----END PRIVATE KEY-----` まで。改行ごと貼ってかまいません） |

- `.p8` は、Supabase の画面にだけ貼ります。GitHub・リポジトリのフォルダ・Claude には入れません。
- 入れたら、すぐ効きます（関数を出しなおす必要はありません）。

**9-4.**（ユーザー）取り消しの入った `delete-account` を出しなおします（PowerShell で、リポジトリのフォルダから。先に `git pull` で今のコードにします）：

```powershell
npx supabase@3.5.0 functions deploy delete-account --use-api
```

**9-5.** TestFlight で確かめます。**このアカウントは本当に消えます**（もう一度 Apple でサインインすれば、新しいアカウントとして始められます）。
1. 設定 → アカウントを削除 → もう一度の Apple でサインイン → 削除
2. 「ご利用ありがとうございました」と出れば、取り消しができています。「iPhone の設定から外してください」と出たら、取り消しはできていません（削除はできています）。Supabase の **Edge Functions → delete-account → Logs** に `delete-account apple failed …` の行が出ているので、`failed` のあとの理由（`token 400 invalid_client` など。鍵の値は出ません）を Claude に伝えてください。
3. iPhone の **設定 → Apple アカウント → サインインとセキュリティ → Apple でサインイン** から Paratrail が消えていることを見ます（消えるまで少しかかることがあります）。

## 10. Apple の地図（Phase 3）

場所さがしと地図を Apple に置きかえるためのものです。関数は `maps`（さがす・Place ID から引く）と `maps-token`（画面の地図のトークン）の2つ。新しい地図の画面は、次の TestFlight から入ります。**それまでに、この 10 を全部すませてください**（入れていないと、地図が出ません）。今のビルドの見た目は変わりません。

**10-1.** Apple の **Certificates, Identifiers & Profiles → Keys → ＋**：
   - 名前：`Paratrail Maps`
   - **MapKit JS** だけにチェック → **Configure** で Maps ID に `maps.com.waku68.paratrail`
   - **Download** で `.p8` を `$HOME\Documents\paratrail-keys` に保存します（1回だけ）。**Key ID** を控えます。
   - `docs/apple-setup.md` の 2 の鍵とは**別の鍵**にします（9-1 と同じ理由）。

**10-2.** Supabase の **Edge Functions → Secrets** で、次の2つを足します（`APPLE_TEAM_ID` は 9-3 で入れたものを使います）：

| Name | 中身 |
|---|---|
| `APPLE_MAPS_KEY_ID` | 10-1 の Key ID（10文字） |
| `APPLE_MAPS_KEY_P8` | 10-1 の `.p8` をメモ帳で開いた中身を全部（改行ごと貼ってかまいません） |

**10-3.** データベースの変更を流します（5-3・5-4 と同じ。先に `--dry-run` で `20261222130000_places.sql` と `20261222140000_went_place.sql` の2つだけが出るのを見ます）。

```powershell
npx supabase@3.5.0 db push --remote --dry-run
```

```powershell
npx supabase@3.5.0 db push --remote
```

**10-4.** 関数を2つ出します。

```powershell
npx supabase@3.5.0 functions deploy maps --use-api
```

```powershell
npx supabase@3.5.0 functions deploy maps-token --use-api
```

**Edge Functions** の画面に `maps` と `maps-token` が出て、どちらも **Verify JWT** がオンなら、できています。本当に地図が出るかは、地図の画面が新しくなった TestFlight で見ます。

## 11. Apple Music の曲（Phase 3）

曲をさがして流すためのものです。関数は `music` の1つ。**曲が新しくなった TestFlight を入れる前に、この 11 を全部すませてください**（入れていないと、曲をさがせません）。

**11-1.** Apple の **Certificates, Identifiers & Profiles → Identifiers → `com.waku68.paratrail`** をひらき、**App Services** のタブで **MusicKit** にチェック → **Save**。契約している人に全曲を流すのに要ります。そのあと **Profiles** を見て、`Invalid` になったものがあれば、`docs/apple-setup.md` の 4 のとおりに作りなおします（なければ何もしません）。

**11-2.** **Keys → ＋**：
   - 名前：`Paratrail Music`
   - **Media Services (MusicKit, ShazamKit, Apple Music Feed)** だけにチェック → **Configure** で Media ID に `media.com.waku68.paratrail`
   - **Download** で `.p8` を `$HOME\Documents\paratrail-keys` に保存します（1回だけ）。**Key ID** を控えます。
   - 地図の鍵（10-1）とは**別の鍵**にします。

**11-3.** Supabase の **Edge Functions → Secrets** で、次の2つを足します（`APPLE_TEAM_ID` は 9-3 で入れたものを使います）：

| Name | 中身 |
|---|---|
| `APPLE_MUSIC_KEY_ID` | 11-2 の Key ID（10文字） |
| `APPLE_MUSIC_KEY_P8` | 11-2 の `.p8` をメモ帳で開いた中身を全部（改行ごと貼ってかまいません） |

**11-4.** `git pull` してから、データベースの変更を流します（先に `--dry-run` で `20261225120000_music.sql` だけが出るのを見ます）。

```powershell
npx supabase@3.5.0 db push --remote --dry-run
```

```powershell
npx supabase@3.5.0 db push --remote
```

**11-5.** 関数を出します。

```powershell
npx supabase@3.5.0 functions deploy music --use-api
```

**Edge Functions** の画面に `music` が出て、**Verify JWT** がオンなら、できています。

## 12. 記念日の通知（Phase 4）

記念日の朝に通知を送るためのものです。関数は `notify` の1つ。データベースの時計が1時間ごとに呼びます（7 で Vault に入れた `project_url` と `purge_key` をそのまま使うので、Vault には何も足しません）。

**12-1.** Apple の **Certificates, Identifiers & Profiles → Keys → ＋**：
   - 名前：`Paratrail Push`
   - **Apple Push Notifications service (APNs)** だけにチェック → **Configure** で、Environment は **Production**、Key Restriction は **Team Scoped (All Topics)**（`notify` は本番の Apple にだけ送ります。**Sandbox だけの鍵では、TestFlight にも App Store にも届きません**）
   - **Download** で `.p8` を `$HOME\Documents\paratrail-keys` に保存します（1回だけ）。**Key ID** を控えます。
   - 前に作ったほかの鍵とは**別の鍵**にします。APNs の鍵（Team Scoped）は、Sandbox・Production のそれぞれで2つまでです。`＋` で APNs をえらべないときは、消さずに Claude に伝えてください。

**12-2.** Supabase の **Edge Functions → Secrets** で、次の2つを足します（`APPLE_TEAM_ID` は 9-3 で入れたものを使います）：

| Name | 中身 |
|---|---|
| `APPLE_APNS_KEY_ID` | 12-1 の Key ID（10文字） |
| `APPLE_APNS_KEY_P8` | 12-1 の `.p8` をメモ帳で開いた中身を全部（改行ごと貼ってかまいません） |

**12-3.** `git pull` してから、関数を出します（時計が動きだす前に、関数を先に出します）。

```powershell
npx supabase@3.5.0 functions deploy notify --use-api
```

**Edge Functions** の画面に `notify` が出て、**Verify JWT** が**オフ**なら、できています（`purge` と同じく、鍵は関数の中でくらべます）。

**12-4.** データベースの変更を流します（先に `--dry-run` で `20261226120000_notify.sql` だけが出るのを見ます）。

```powershell
npx supabase@3.5.0 db push --remote --dry-run
```

```powershell
npx supabase@3.5.0 db push --remote
```

**12-5.** 1回呼んで確かめます。**SQL Editor** で次を実行します（鍵は書いていません）：

```sql
select private.notify_now();
```

数秒待ってから、次を実行します：

```sql
select status_code, content from net._http_response order by id desc limit 1;
```

- `200` と `{"devices":0,"sent":0,"gone":0,"again":0}` のようなら、関数は動いています（まだだれもオンにしていないので 0 です）。**鍵が Apple に通るかは、まだ分かりません**（送るものがないと、Apple に話しかけないため）。12-6 で確かめます。
- `503` で `apns_not_configured` なら、12-2 の名前か、`APPLE_TEAM_ID` がちがいます。
- `502` で `apns_refused` なら、鍵の中身が合っていません。`reason` の字を Claude に伝えてください（鍵の中身は送らないでください）。

**12-6.** 本当に届くかを、朝を待たずに確かめます。TestFlight のアプリで「記念日の通知」をオンにして、今日の日付の記念日を足してから、**SQL Editor** で次を実行します。端末の時間帯を、今が朝 9 時の地域に一時的に変えて送ります（登録のある端末が全部変わるので、使っているのが自分たちだけのあいだに限ります）：

```sql
update public.device_tokens set sent_on = null, tz = (
  select name from pg_timezone_names
  where extract(hour from now() at time zone name) = 9
    and (now() at time zone name)::date = (now() at time zone 'Asia/Tokyo')::date
    and name like '%/%' and name not like 'posix/%'
  limit 1);
select private.notify_now();
```

数秒で届きます。届いたら、アプリを一度終了して開きなおします（時間帯が元に戻ります）。届かないときは、次の結果を Claude に伝えてください（記録は6時間ほどで消えます）：

```sql
select created at time zone 'Asia/Tokyo' as jst, status_code, content from net._http_response order by id desc limit 5;
```

`502` で `reason` が `BadEnvironmentKey…` なら、鍵の Environment に Production が入っていません。12-1 から作りなおして、12-2 の2つを両方入れかえます（関数の出しなおしは要りません）。

## 13. 審査用のコード（TestFlight の外部テスト・App Store の審査）

Apple の審査の人が「ふたり」の画面を見られるようにするためのものです（設計書 §5.3）。しくみは `20261227120000_review.sql` です。

- 審査の人は自分の Apple ID でサインインし、「招待コードを入れる」に**審査用のコード**（12文字。`XXXX-XXXX-XXXX`）を入れます。入れるたびに新しいふたりができて、**審査用の相手**とサンプルの記録が入っています。何人・何回でも使えます。
- コードの値・サンプルの中身・相手の ID は Supabase の中にだけ置きます。**リポジトリにも Claude にも渡さないでください。** コードは App Store Connect の審査メモにだけ書きます（下書きは `docs/app-store-connect.md`）。
- 下の SQL は、**SQL Editor** で実行します。どの関数も、アプリからは呼べません。

**13-0. データベースの変更を流す。** `git pull` してから、先に `--dry-run` で、まだ流していないファイルだけが出るのを見ます（関数の出しなおしは要りません）。

```powershell
npx supabase@3.5.0 db push --remote --dry-run
```

```powershell
npx supabase@3.5.0 db push --remote
```

**13-1. 審査用の相手を作る。** **Authentication → Users → Add user → Create new user**：
- Email：受け取れなくてよいアドレス（例：`review-partner@example.invalid`）。Password：長いでたらめな文字（控えなくてよい）。**Auto Confirm User** にチェック。
- アプリのログインは Apple でサインインだけなので、このアカウントではだれも入れません（3 でメールのログインを切ってあること）。
- できた人の **User UID** をコピーします。作れなかったときは、出たエラーを Claude に伝えてください（鍵が入っていたら消して）。

**13-2. 相手を決める。** 名前は審査の人の画面に「◯◯さんとペアになりますか？」と出ます（審査の人の端末はたいてい英語なので、英語の名前がおすすめ）。最後の数字は、付き合いはじめた日を何日前にするかです：

```sql
select public.review_setup('<13-1 の User UID>', 'Alex', 400);
```

**13-3. サンプルの写真を置く。** **Storage → photos** に `review` というフォルダを作り、JPEG を 3〜6 枚上げます（長い辺 1600px くらい・10MB まで）。ファイルの名前は、英数字と `-`・`_` だけで 64 字まで、拡張子は小文字の `.jpg` にします（例：`aquarium.jpg`）。`review` の中にさらにフォルダは作りません。ほかの名前は、次の 13-4 で記録に書くときに止まります。
- 権利の心配のないものだけにします：自分で撮った、人の顔・車のナンバー・家の番地が写っていない風景や食べものの写真か、CC0（パブリックドメイン）の写真（どこから取ったかを控えておく）。ふたりの写真は使いません。
- 自分で撮った写真は、位置情報を消してから上げます（iPhone の共有の「オプション」で「位置情報」を切る、など）。
- このフォルダの写真は、審査用のふたりの人だけが読めます。審査の人は消せません。片づけ（13-7）でも消えません。

**13-4. サンプルの記録を入れる。** `data` は記録の中身です。`section` は `place`（過ごした場所）・`wish`（行きたいところ）・`like`（好きなもの。`category` は `食べ物`・`飲み物`・`仕草`・`場所`・`曲`・`その他`）・`gift`（`category` は `given`・`received`）・`dislike`・`anniversary`・`hero` など。`photo` は 13-3 の `review/<ファイル名>`。`days_ago` を入れると、日付が「その日数前」になります。`by_partner` が `true` なら相手が書いたもの、`false` なら審査の人が書いたものになります（文は例です。書きかえてください）：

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

**13-5. コードを作る。** 審査に出すたびに作るのがおすすめです。かっこの中はメモ（何の審査か）です：

```sql
select public.review_code_new('TestFlight 1.0 (1) external');
```

- `XXXX-XXXX-XXXX` が1回だけ出ます（データベースには、元に戻せない形でしか残りません。なくしたら作りなおします）。App Store Connect の審査メモに貼ります。
- 期限をつけるときは `select public.review_code_new('メモ', interval '60 days');`。
- 使われた回数は `select note, enabled, uses, last_used_at, expires_at, created_at from public.review_codes;` で見られます（コードの値は出ません）。
- 自分のアカウントは今のふたりにいるので、自分では試せません（`already_in_couple`）。試すなら、ふたりのいない別の Apple ID で。

**13-6. 止める。** 審査が通ったら止めます（審査に出しているあいだは止めない。外部テストの新しいビルドも審査があるので、そのたびに 13-5 で作る）：

```sql
select public.review_code_stop();                    -- 全部止める
select public.review_code_stop('XXXX-XXXX-XXXX');    -- そのコードだけ
```

止めたコードは、ふつうのまちがったコードと同じに断られます。

**13-7. 片づける。** 審査で作られたふたりを、審査の人が上げた写真ごと消します。**審査中のふたりも消えるので、審査が終わってから**：

```sql
select public.review_close();        -- 片づけたふたりの数が出る（ふたりは「すぐ消してよい」になる）
select private.purge_now();          -- すぐ消す（しなくても、毎日 3 時の片づけで消える）
```

- `select count(*) from public.couple_members where review_partner and left_at is null;` が `0` なら、使っている審査用のふたりはもうありません。
- 審査の人のアカウント（Apple ID でサインインした人）は、ふたりのいない人として残ります。気になるときは **Authentication → Users** から消してかまいません。
- 審査用の相手のアカウントと、サンプル（表・`review` の写真）は残るので、次の審査でもそのまま使えます。

## 14. 運営者からのお知らせ（サービスの終了・大きな不具合など）

アプリを開いた人に、お知らせを1回だけ出せます（設計書 §4.10）。しくみは `20261227130000_announcements.sql` です。

**14-0. データベースの変更を流す（1回だけ）。** `git pull` してから、先に `--dry-run` で、まだ流していないファイルだけが出るのを見ます（13-0 といっしょに流してかまいません。関数の出しなおしは要りません）。

```powershell
npx supabase@3.5.0 db push --remote --dry-run
```

```powershell
npx supabase@3.5.0 db push --remote
```

**14-1. お知らせを書く。** **Table Editor → announcements → Insert row**：
- `title_ja`・`body_ja`・`title_en`・`body_en`：日本語と英語の題と文（どちらも要ります。英語は Claude に頼めます）。`title_ko`・`body_ko` は韓国語（空なら英語が出ます）。改行と、`https://` ではじまるリンクが使えます。
- `starts_at`：出しはじめる日時（そのままなら、すぐ）。`ends_at`：出すのをやめる日時（空なら、ずっと）。
- `published`：**はじめは false のまま**保存して、文を見なおします。

**14-2. 出す。** 見なおしたら `published` を `true` にします。アプリを開いたとき・戻ったときに出ます（開いたままの人には、10 分くらいあと）。

- **公開している版を使っている全員に出ます。** 試すときは、公開の前に、TestFlight の自分の端末で見てください。
- 出したあとで文を直しても、もう見た人には出ません（設定の「運営者からのお知らせ」では、新しい文が読めます）。もう一度出したいときは、行を新しく足します。
- やめるときは `published` を `false` にするか、`ends_at` を入れます。

## 15. 「訳がおかしい」の知らせ

設定のいちばん下の「訳がおかしいところを知らせる」から届いたものを読みます（設計書 §3.7）。しくみは `20261229120000_translation_reports.sql` です。

**15-0. データベースの変更を流す（1回だけ）。** `git pull` してから、先に `--dry-run` で、まだ流していないファイルだけが出るのを見ます（関数の出しなおしは要りません）。**このデータベースの変更を流してから**、新しいビルドを TestFlight に上げます（流す前のアプリからは送れず、「もう一度ためしてください」と出ます）。

```powershell
npx supabase@3.5.0 db push --remote --dry-run
```

```powershell
npx supabase@3.5.0 db push --remote
```

**15-1. 読む。** **SQL Editor** で（だれが送ったかは出しません）：

```sql
select id, created_at at time zone 'Asia/Tokyo' as jst, lang, version, screens, wrong, better
from public.translation_reports where not done order by created_at;
```

- 出た行を Claude に渡せば、訳と方針メモを直します（名前や記録の中身が書かれていたら、消してから渡す）。
- 直したら、その行の `done` を `true` にします（**Table Editor → translation_reports**）。1年たった知らせは、毎日の時計が消します。

## 公開リポジトリなので気をつけること

- `<project-ref>`・URL・鍵・データベースのパスワードを、リポジトリのファイルにも、コミットにも、Issue にも書かないでください。URL と Publishable key はアプリに入るので知られてかまわない値ですが、決まりとして GitHub の Secrets にだけ置きます。
- Secret key と Apple の `.p8` は、Supabase の中（Vault・Edge Functions の Secrets）にだけ置きます。漏れたかもしれないときは、Supabase の **API Keys** で作りなおし（古いものを消す）、Apple の鍵は Revoke して作りなおします。Secret key を作りなおしたら、Vault の `purge_key` も入れかえて、7-2 をもう一度します。
- Actions のログはだれでも見られます。`set-config.mjs` は値を出しません。
