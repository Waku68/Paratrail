# 写真の上限と買い切り（設計書 D1）

1組で写真 100 枚まで無料です。こえて足すには、**買い切り（¥1,000。アメリカでは $5.99）**で上限を外します。外したあとの上限は 5,000 枚です。決めたことと作りは設計書の D1 と §4.9 にあります。ここは、**ユーザーがする準備**と、**TestFlight で試すこと**の手順です。

- 製品 ID：`com.waku68.paratrail.photos`（非消耗型・Non-Consumable）。一度使うと、消しても同じ ID は二度と使えません。
- **鍵は要りません。** 買ったことは、Apple の署名つきの取引（JWS）を、サーバー（Edge Function）が Apple の公開のルート証明書までたどって確かめます。App Store Server API の鍵（.p8）は使いません。
- 書いてある画面の名前は、2026年12月時点の英語の画面のものです。

---

## 1. 有料の契約・税・口座（App Store Connect）

課金のアイテムは、この契約が「有効（Active）」になるまで、TestFlight でも読みこめません（値段が出ず、「上限を外す」のボタンに値段がつきません）。

日本語の画面では、**ビジネス → 契約** の表に「有料アプリ契約」が **新規** で出ています。

1. [App Store Connect](https://appstoreconnect.apple.com) → **ビジネス**（英語の画面では **Business**）
2. 先に、上の青いお知らせの **法人を編集** で、自分の情報（住所・電話など）をなおします。ここが済むまで、有料アプリ契約には署名できません。
3. **契約** の表の **有料アプリ契約**（Paid Apps）の行を開き、規約を読んで同意します（英語の画面では **View and Agree to Terms**）。
4. 続けて **口座**（Bank Accounts）と **税の書類**（Tax Forms。日本に住んでいる人も、アメリカの税の書類 W-8BEN をオンラインで書きます）を入れます。
5. ステータスが **有効**（Active）になるまで、少し（数時間〜1日ほど）かかることがあります。

## 2. 課金のアイテムを作る

1. App Store Connect → **アプリ → Paratrail → 配信** の左の **収益化 → アプリ内購入** → **＋**（英語の画面では Apps → Paratrail → Monetization → In-App Purchases）
   - すぐ上の **価格および配信状況** は、アプリそのものの値段です。Paratrail は **無料（¥0）** にします（買い切りはアプリ内購入で売る）。配信する国もここで決めます（EU の27か国ははずす。設計書の D7）。
2. **Type**：**Non-Consumable**（非消耗型）
3. **Reference Name**：`Remove photo limit`（自分用の名前。お客さんには見えません）
4. **Product ID**：`com.waku68.paratrail.photos`（1字もちがえないこと。アプリと Edge Function がこの ID で探します）
5. 作ったアイテムの画面で：
   - **Availability**：すべての国。
   - **Price Schedule**：基準の国は **United States**、値段を **$5.99** にします（日本は ¥1,000。ほかの国の値段は Apple が自動でつけます）。
   - **App Store Localization**：**Japanese**・**English (U.S.)**・**Korean** を足します（表示名は 30 文字、説明は 45 文字まで）。
     - 日本語：表示名 `写真の上限を外す`、説明 `ふたりで5,000枚まで写真を置けます（買い切り）`
     - 英語：表示名 `Remove photo limit`、説明 `Up to 5,000 photos for the two of you`
     - 韓国語：表示名 `사진 한도 해제`、説明 `둘이 합쳐 사진 5,000장까지(한 번만 결제)`
   - **Family Sharing**：**オフのまま**にします（一度オンにすると戻せません。家族共有の購入は、サーバーが受けつけません）。
   - **Review Information**：審査用のスクリーンショット（設定の「写真の枚数」の欄が写ったもの。TestFlight で撮れます）と、メモ `Removes the 100-photo limit for the couple (up to 5,000 photos). Settings → Photos → Remove the limit.` を入れます。
6. 状態が **Ready to Submit** になれば、TestFlight で買えます。**はじめての課金のアイテムは、アプリの版と一緒に審査に出します**（Phase 6。版の画面の **In-App Purchases and Subscriptions** で、このアイテムをえらんでから審査に出す）。

## 3. データベースと Edge Functions を出す

**`docs/supabase-setup.md` の 5・6 を済ませていれば、ここはもう済んでいます**（`db push` で上限と `purchases` が入り、6 で4つの関数を出しています）。下の確かめ（Verify JWT）だけ見てください。この節は、あとからマイグレーションや関数を変えたときに出しなおす手順です（PowerShell で、リポジトリのフォルダから）。

```powershell
npx supabase@3.5.0 db push --remote
```

```powershell
npx supabase@3.5.0 functions deploy verify-purchase --use-api
```

```powershell
npx supabase@3.5.0 functions deploy appstore-notify --use-api
```

- `db push` は `--remote` をつけないと手元に流そうとします。`--use-api` は Docker を使わずに出すためのものです。
- 画面の **Edge Functions** で、**verify-purchase は Verify JWT がオン**、**appstore-notify はオフ**になっていることを見ます（`supabase/config.jsonc` のとおりに出ます）。`appstore-notify` は Apple が呼ぶので、入口では確かめず、関数の中で Apple の署名を確かめます。
- `db push` で、写真の上限（100 枚・5,000 枚）と、買ったことの表（`purchases`）が入ります。**今あるふたりも、このときから上限が効きます。** 100 枚をこえているふたりは、前の写真はそのままで、足すところだけが止まります（試すときは TestFlight で上限を外してください。TestFlight の購入はお金がかかりません）。

## 4. 返金の知らせ（App Store Server Notifications）

返金されたら、そのふたりの上限を元に戻すためのものです。**入れないと、返金されても上限は外れたままになります**（それ以外は動きます）。

1. App Store Connect → **Apps → Paratrail → App Information** → **App Store Server Notifications**
2. **Production Server URL** と **Sandbox Server URL** の両方に、次を入れます（`<project-ref>` は Supabase のプロジェクトの ID。画面の Project Settings にあります）：

   ```
   https://<project-ref>.supabase.co/functions/v1/appstore-notify
   ```

3. **Version**：**Version 2** をえらんで保存します。
4. Apple は、返金（REFUND）・返金の取り消し（REFUND_REVERSED）などのたびに、署名つきの知らせを送ってきます。関数は、もう記録してある購入だけを書きかえます（今より新しい署名の中身でだけ）。本番では、届かなかったら Apple が何回か送りなおします。サンドボックスでは1回だけです。

## 5. サンドボックスのテスター（なくてもよい）

**TestFlight のビルドでは、ふだんの自分の Apple ID のまま、お金をかけずに買えます**（サンドボックスとして扱われます）。なので、TestFlight で試すだけなら、テスター用のアカウントは要りません。

まっさらな状態から何回も買いなおして試したいときだけ：

1. App Store Connect → **Users and Access → Sandbox → Test Accounts → ＋** で、ふだん使っていないメールアドレスでテスターを作ります。
2. iPhone の **設定 → App Store → サンドボックスアカウント**（一番下。開発用のビルドを入れたあとに出ることがある）でサインインします。
3. 買ったことを消すときは、App Store Connect のテスターの画面で **Clear Purchase History** を押します。

（TestFlight でテスター用のアカウントがどう使われるかは、Apple の案内が変わることがあり、確かめていません。うまくいかなければ、ふだんの Apple ID で試してください。）

## 6. TestFlight（サンドボックス）で試すこと

ふたりの iPhone（A＝買う人、B＝相手）で試します。サーバーの側の決まり（となりの組の買いものが効かない・解除したら買った人についていく・100 枚／5,000 枚で止まる・返金で外れる）は、CI の 2組テスト（`supabase/tests/quota.test.mjs`）で確かめてあります。ここでは、**本物の Apple と StoreKit でしか確かめられないこと**を見ます。

1. **値段が出る**：設定 → ふたりで共有 → 写真の枚数 に「◯ / 100 枚」と「上限を外す（¥1,000）」「購入を復元」が出る。値段が出ないときは、1 の契約と 2 のアイテムの状態を見ます。
2. **買う**：A が「上限を外す」→ Apple の購入のシート（「[Environment: Sandbox]」と出る）→ 買う → 「上限を外しました」→ 欄が「◯ / 5,000 枚・上限を外しました」になる。
3. **相手にも効く**：B の設定で「相手が上限を外しました」「◯ / 5,000 枚」と出る。
4. **やめる**：（まだ買っていない人で）購入のシートを閉じても、何も出ず、上限のまま。
5. **復元**：A がアプリを消して入れなおし、同じ Apple でサインイン → 設定は 5,000 枚のまま（サーバーに記録があるため）。続けて「購入を復元」も押せて、「上限を外しました」と出る（App Store のパスワードを聞かれることがあります）。
6. **別のアカウント**：B の iPhone の App Store に A の Apple ID でサインインしていない限り、ふつうは起きません。試すなら、A が自分の Paratrail をログアウトして B の Apple でサインインし（同じ端末・同じ App Store の Apple ID）、「購入を復元」→「この購入は、別のアカウントで使われています」。
7. **100 枚で止まる**（いちばん大事）：無料のふたりで、写真をえらぼうとしたら「写真がいっぱいです」と「上限を外す（¥1,000）」が出る。前の写真は見られて、文字だけの記録は足せる。バックアップから戻すときは、入りきらない写真があると先に知らせる。100 枚まで足すのは大変なので、テスト用にふたりを作って試すか、ここは CI のテストにまかせてもよいです。
8. **解除**：A と B を解除 → A が新しいふたりを作る → A の欄は 5,000 枚のまま、B が作ったふたりは 100 枚。
9. **返金の知らせ**（4 を入れたら）：サンドボックスでは返金をためすのがむずかしいので、届いた知らせは Supabase の **Edge Functions → appstore-notify → Logs** で見ます（`appstore-notify ONE_TIME_CHARGE … → unknown` のような行が出れば、署名の確かめは通っています）。
10. **開いたときの送りなおし**：機内モードで「上限を外す」→ 買えたけれど「購入を確かめられませんでした」→ 機内モードを切ってアプリを前に出しなおす → 上限が外れる。
11. **LOG**：設定 → LOG に、取引の中身（長い英数字の JWS）が出ていないこと。

## 公開リポジトリなので気をつけること

- Supabase の URL と鍵、App Store Connect の画面の中身（売上・口座）は、リポジトリにも Claude にも渡さないでください。この作業では鍵を使いません。
- 製品 ID と、Apple のルート証明書の値（だれでも見られる公開のもの）はコードに入っています。
