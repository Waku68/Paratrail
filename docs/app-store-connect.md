# App Store Connect に書くもの（下書き）

TestFlight の外部テスト（Beta App Review）と、あとの App Store の審査で、App Store Connect の欄に貼る文の下書きです。日本語は意味の確認用で、**審査の人が読むのは英語**です（日本語の欄があるところは日本語も貼れます）。

- **審査用のコードは、ここに書かないでください（公開リポジトリです）。** `[REVIEW CODE]` のところに、`docs/supabase-setup.md` の 13-5 で作ったコード（`XXXX-XXXX-XXXX`）を、App Store Connect の画面で入れます。
- 連絡先（名前・電話・メール）も、ここには書かず画面で入れます。
- 画面の名前（ボタンの文言）は英語の画面のものです（2026-12-30 に今の画面とくらべて、合っていた）。変えたら、ここも直します。
- 欄の長さはどれも 4000 文字まで。

---

## 0. 外部テストの進めかた

**はじめる前に**：総合通信局の答え（`docs/legal.md` の 4）を聞く。外部の人に渡す段階から届出が要ると言われたら、届出が先。

1. **新しいビルドを自分たちの iPhone で確かめる**（内部のグループ）。
2. App Store Connect → Paratrail → **TestFlight → Test Information**：下の 1 と 3 を入れる（連絡先・フィードバックのメールは画面で入れる）。Privacy Policy URL の欄があれば `https://waku68.github.io/Paratrail/en/privacy.html`。
3. 審査用のコードを作る（`docs/supabase-setup.md` の 13-5。使うのは審査の人だけ。テスターには渡さない）→ 4 の `[REVIEW CODE]` に入れて貼る。
4. **External Testing の ＋** でグループを作る（例：`Friends`）→ ビルドを足す → 2 の「What to Test」を貼る → 審査に出す。グループに渡す最初のビルドは Apple の審査がある。
5. 通ったら、テスターをメールで招くか、公開リンクを作る。**ふたりで1組**なので、相手も一緒に招く。はじめは知り合いの2〜3組がよい。公開リンクにするなら人数の上限をつける。
6. 届いた感想は TestFlight → **Feedback** で見る。サポートのメールと「訳がおかしい」の知らせ（`docs/supabase-setup.md` の 15）も見る。

招くときの文（日本語の例）：

> ふたりで使う記録帳アプリ「Paratrail」を作っています。よければ、相手の方と一緒に試してもらえませんか。
> iPhone に Apple の「TestFlight」アプリを入れて、届いた招待から Paratrail を入れてください。ふたりとも iPhone が要ります。お金はかかりません。
> 気になったところは、どんな小さなことでも教えてください。書いた記録や写真が、ほかの利用者に見えることはありません。

---

## 1. TestFlight → テスト情報（Test Information）

### Beta App Description（テストの説明）

English:

> Paratrail is a private shared journal for two people who are already a couple. Together you keep a record of the places you have been, the places you want to go, each other's likes and dislikes, gifts, and anniversaries. What you share is visible only to your partner. Your mood log and the photos you put in SECRET stay visible only to you. Paratrail is not a dating or matchmaking app: there is no way to find or contact strangers.
>
> Both partners need an iPhone. Sign in with Apple, then one of you creates a shared space and sends the other an invite code.

日本語（確認用）：

> Paratrail は、すでに付き合っているふたりのための、ふたりだけの記録帳です。行った場所・行きたい場所・おたがいの好きなもの／苦手なもの・贈りもの・記念日を、ふたりで書きためます。共有したものは相手にだけ見えます。気分の記録と、SECRET に入れた写真は、自分にしか見えません。出会い系ではなく、知らない人を探したり連絡したりする機能はありません。
>
> ふたりとも iPhone が要ります。Apple でサインインして、どちらかがふたりの場所を作り、相手に招待コードを送ります。

### Feedback Email

（画面で入れる）

---

## 2. TestFlight → ビルドごとの「What to Test」（何を試してほしいか）

ビルドごとに書きかえます。最初の外部テストの例：

English:

> Thank you for testing Paratrail!
>
> Please try:
> - Signing in with Apple and pairing with your partner (one of you taps CREATE A SHARED SPACE and shares the invite code; the other taps ENTER AN INVITE CODE).
> - Adding places with photos and a map pin, wishes, likes, and gifts, and commenting on your partner's entries.
> - Recording your mood and looking back at the graph (your moods are visible only to you).
> - Seeing your partner's changes appear on your iPhone.
> - Settings: changing the day you started dating, turning on anniversary reminders, saving a backup, unpairing and restoring the pair within 30 days.
> - Adding a song to a "like" and playing it, adding a widget to your Home Screen, and sending a link or photo to Paratrail from another app's share button.
> - Making it yours in Settings: language (Japanese, English or Korean), color theme, app icon, the two middle tabs, and how days are counted (this one changes for both of you).
> - If a translation looks odd, tell us from "Report a translation problem" at the bottom of Settings.
>
> Good to know:
> - In TestFlight, "Remove the limit" (Settings → Photos) shows a price, but you are not charged.
> - Anniversary reminders arrive in the morning, only on the day of an anniversary, so you may not see one right away.
> - Full songs need an Apple Music subscription. Everyone else hears a preview.
> - Please keep your own copies of important photos while we are testing.
>
> If something goes wrong, open Settings → LOG and tap COPY, then paste it into your feedback. The log does not include what you wrote.

日本語（確認用）：

> Paratrail を試してくださってありがとうございます。
>
> 試してほしいこと：
> - Apple でサインインして、相手とペアになる（片方が CREATE A SHARED SPACE で招待コードを送り、もう片方が ENTER AN INVITE CODE で入れる）。
> - 写真と地図のピンつきの「過ごした場所」、行きたいところ、好きなもの、贈りものを書く。相手の記録にひとことをつける。
> - 気分を記録して、グラフで見返す（気分は自分にしか見えない）。
> - 相手の変更が自分の iPhone に出ること。
> - 設定：付き合いはじめた日をなおす、記念日の通知をオンにする、バックアップを保存する、ペアを解除して 30 日のあいだに元に戻す。
> - 「好きなもの」に曲をつけて流す、ホーム画面にウィジェットを置く、ほかのアプリの共有ボタンからリンクや写真を Paratrail に送る。
> - 設定で自分たちに合わせる：言語（日本語・英語・韓国語）、色のテーマ、アプリのアイコン、まんなかの2つのタブ、日数の数え方（これはふたりとも変わる）。
> - 訳がおかしいと思ったら、設定のいちばん下の「訳がおかしいところを知らせる」から教えてください。
>
> 知っておいてほしいこと：
> - TestFlight では、「上限を外す」（設定 → 写真の枚数）に値段が出ますが、お金はかかりません。
> - 記念日の通知は、記念日の朝だけに届きます。すぐには届かないことがあります。
> - 曲を全部流すには Apple Music の契約が要ります。ほかの人は試聴です。
> - テストのあいだは、大事な写真は自分でも残しておいてください。
>
> うまくいかないときは、設定 → LOG の COPY をフィードバックに貼ってください。ログに書いた中身は入りません。

---

## 3. TestFlight → Beta App Review Information（審査の情報）

- **Contact Information**：画面で入れる。
- **Sign-in required**：チェックを**外す**（ユーザー名とパスワードのログインがないため。Apple でサインインは審査の人の Apple ID で入れる。下の Review Notes で説明する）。
  - 画面がチェックを求めてきたときは、User name に `Sign in with Apple`、Password に `See Review Notes` と入れる。
- **Review Notes**：下の 4 を貼る（`[REVIEW CODE]` を入れかえて）。

---

## 4. Review Notes（審査メモ。TestFlight と App Store の審査で同じもの）

English:

> Paratrail is a private journal shared between two partners. Sign-in is only with Sign in with Apple, and the main screens appear after you pair with a partner. To let you see the app in its paired state, we prepared a review code. Each time it is used, it creates a new shared space with a sample partner ("Alex") and sample entries and photos, so it can be used by any number of reviewers and any number of times.
>
> Steps:
> 1. Tap "Sign in with Apple" and sign in with your own Apple ID.
> 2. Enter any name and tap NEXT.
> 3. Tap ENTER AN INVITE CODE.
> 4. Enter this review code: [REVIEW CODE]
>    (The screen mentions an 8-character code; the review code has 12 characters. Hyphens and lowercase are fine.)
> 5. On "Pair up with Alex?", tap PAIR UP.
>
> You are now paired with the sample partner. You can browse and edit the sample entries (Days, Places, Mood, More), add your own entries and photos, and comment. The sample partner is a demo account that does not respond.
>
> In-app purchase: More → Settings → Photos → "Remove the limit" (com.waku68.paratrail.photos, non-consumable). The couple can keep 100 photos for free; the purchase raises this to 5,000 for both partners. "Restore purchase" is on the same screen.
>
> Permissions, each requested only when the feature is used:
> - Notifications: More → Settings → Anniversary reminders. Sends one reminder at about 8 a.m. local time on the couple's anniversaries. Nothing promotional.
> - Apple Music: More → Likes → a song → FULL SONG. Subscribers hear the full song; everyone else hears Apple's preview.
> The app never requests the device's location.
>
> User-generated content (Guideline 1.2): content is visible only to the two partners. Unpairing (More → Settings → Unpair) blocks the other person immediately, and "Report a problem" at the bottom of Settings opens our contact page.
>
> Account deletion (Guideline 5.1.1(v)): More → Settings → Delete account (bottom of the screen) → DELETE ACCOUNT. You will be asked to sign in with Apple once more to confirm; the account is deleted even if you cancel that step.
>
> Notes:
> - If your Apple ID was already paired with the sample partner in a previous review, the app opens directly in the paired state. To start over with fresh samples, delete the account (above), sign in again, and enter the code.
> - "Restore pair" after unpairing needs the partner's confirmation, so it does not complete with the sample partner.
> - Paratrail is not a dating app. There is no search, no public profile, and no way to contact anyone other than the one partner you pair with by sharing a code directly.

日本語（確認用）：

> Paratrail はふたりで共有する記録帳です。サインインは Apple でサインインだけで、相手とペアになってから主な画面が出ます。ペアの状態を見ていただくために、審査用のコードを用意しました。使うたびに、サンプルの相手（「Alex」）とサンプルの記録・写真のある新しいふたりの場所ができるので、何人でも何回でも使えます。
>
> 手順：
> 1. 「Sign in with Apple」を押して、ご自身の Apple ID でサインイン。
> 2. 好きな名前を入れて NEXT。
> 3. ENTER AN INVITE CODE を押す。
> 4. 審査用のコードを入れる：[REVIEW CODE]
>    （画面には 8 文字とありますが、審査用のコードは 12 文字です。ハイフンや小文字でもかまいません。）
> 5. 「Pair up with Alex?」で PAIR UP。
>
> これでサンプルの相手とペアになります。サンプルの記録を見たりなおしたり（Days・Places・Mood・More）、自分の記録や写真を足したり、ひとことをつけたりできます。サンプルの相手はデモ用のアカウントで、返事はしません。
>
> アプリ内課金：More → Settings → Photos → 「Remove the limit」（`com.waku68.paratrail.photos`、非消耗型）。ふたりで 100 枚まで無料、買うとふたりとも 5,000 枚まで。同じ画面に「Restore purchase」。
>
> 許可は、その機能を使うときだけ聞きます：
> - 通知：More → Settings → Anniversary reminders。記念日の朝 8 時ごろ（端末の時間）に1通だけ。宣伝は送りません。
> - Apple Music：More → Likes → 曲 → FULL SONG。契約している人は全曲、ほかの人は Apple の試聴。
> 端末の位置情報は求めません。
>
> 利用者が書くもの（1.2）：見えるのはふたりだけ。解除（More → Settings → Unpair）で相手をすぐに止められ、設定のいちばん下の「Report a problem」から連絡先のページが開きます。
>
> アカウントの削除（5.1.1(v)）：More → Settings → Delete account（いちばん下）→ DELETE ACCOUNT。確かめのためにもう一度 Apple でサインインしますが、そこでやめても削除は最後まで行います。
>
> 補足：
> - 前の審査でサンプルの相手とペアになった Apple ID なら、はじめからペアの画面が出ます。新しいサンプルでやりなおすときは、アカウントを削除して（上）サインインしなおし、コードを入れます。
> - 解除のあとの「元に戻す」は相手の確認が要るので、サンプルの相手とは完了しません。
> - 出会い系ではありません。検索・公開のプロフィールはなく、コードを直接渡した1人の相手としかつながれません。

---

## 5. App Store の審査（App Review Information）

- **Sign-in information**：3 と同じ（チェックを外す。求められたら同じ書き方）。
- **Notes**：4 と同じものを貼る。審査に出すたびに、新しいコード（`docs/supabase-setup.md` の 13-5）を作って入れかえる。
- 審査が通ったら、コードを止めて（13-6）、審査で作られたふたりを片づける（13-7）。

---

## 6. 出す前に確かめること

- 名前「Alex」は `docs/supabase-setup.md` の 13-2 で決めた名前と同じにする（変えたら 4 の文も）。
- サンプルの記録・写真を 13-3・13-4 で入れてあること。
- 13-5 のコードが止まっていない・期限が切れていないこと（`select note, enabled, expires_at from public.review_codes;`）。
- 設定の場所（More → Settings）と、ボタンの文言が今の画面と同じこと。Likes は下のタブに入れていなければ More の中（はじめのタブは Places と Mood）。
- 写真の買い切り（`docs/purchase.md`）を、同じ版と一緒に審査に出すこと。
- サポート・プライバシーポリシー・利用規約のページ（`docs/legal.md`）が出ていること（「Report a problem」の先）。
- 曲を1つサンプルに入れておくと、審査の人が Apple Music を確かめやすい（`docs/supabase-setup.md` の 13-4）。

---

## 7. 審査に出す日の手順（上から順に）

ほかの文書に分かれているものを、順番だけここにまとめた（2026-12-30。Apple のヘルプで確かめた）。

**その前に済ませる**：総合通信局の答え（`docs/legal.md` の 4）、外部テスト（上の 0）、有料の契約が「有効」（`docs/purchase.md` の 1）。

1. **App 情報（App Information）**：カテゴリ・年齢の質問（下の 8）。「デジタル商品とサービス（Digital Goods and Services）」の質問が出ていれば、「使える：はい」「Apple のアプリ内購入だけ：はい」（出ていなければ何もしなくてよい）。
2. **App のプライバシー**：`docs/legal.md` の 3 の表のとおり。プライバシーポリシーの URL は言語ごと。
3. **価格および配信状況**：無料。EU の27か国をはずす（設計書 D7）。
4. **版の画面（1.0）**：日本語・英語・韓国語それぞれに、`docs/store-listing.md` の文とスクリーンショット。サポート URL も言語ごと。
5. **ビルド**：外部テストで確かめたビルドをえらぶ。
6. **アプリ内購入**：版の画面の In-App Purchases and Subscriptions で「Remove photo limit」をえらぶ（はじめての課金は、版と一緒に出す決まり）。
7. **審査の情報**：新しい審査用のコードを作り（`docs/supabase-setup.md` の 13-5）、上の 4 の文に入れて貼る。連絡先は画面で入れる。
8. **公開のしかた**：「手動でリリース」がおすすめ（通ったあと、自分のえらんだ日に出せる）。
9. **Add for Review → Submit for Review**。
10. 通ったら公開し、審査用のコードを止めて片づける（13-6・13-7）。

## 8. 年齢の質問の答え（案。決めるのはユーザー）

2026年11月から「位置の共有」と「出会いと交際」の質問が足された（Apple の「Age ratings values and definitions」を 2026-12-30 に読んだ）。**「出会いと交際」に「はい」と答えると 18歳以上（韓国は 19歳以上）になる。**

| 質問 | 案 | 理由 |
|---|---|---|
| Dating and Relationships | **いいえ** | Apple の説明は「交際のつながりを作る機能」（プロフィール・マッチング・紹介など）と、恋愛の相手をする AI。Paratrail は、もう付き合っているふたりが自分たちでコードを渡すだけで、さがす・紹介する機能がない。審査の人の見方がちがうことはありうるので、審査メモ（4）に、出会い系でないことを書いてある |
| Shared Location | **いいえ**（迷うところ） | 例は「今いる場所・動いている場所を、相手に送り続ける」。Paratrail は端末の位置を使わず、行った場所をあとから書くだけ。ただし「実際の場所をほかの人と共有する」と広く読めば「はい」にもなる。「はい」でも、ほとんどの国の年齢は変わらない（ブラジルだけ 16歳以上） |
| Messaging and Chat | **はい** | 相手の記録に「ひとこと」を書ける。チャットではないが、ふたりのあいだで文をやりとりするので正直に。年齢は 4+ のまま（ブラジルは 12歳以上） |
| User-Generated Content | **いいえ** | 説明は「広く配られる投稿」。見えるのはふたりだけ |
| Social Media | **いいえ** | 多くの人に広がる場がない |
| Health or Wellness Topics・Medical | **いいえ** | 気分は書きとめるだけで、健康の助言をしない |
| Advertising・Unrestricted Web Access・Loot Boxes・ギャンブル・暴力・性的な内容など | **いいえ** | ない |
| Parental Controls・Age Assurance | **いいえ** | ない |

- この答えなら、ふつうは **4+** になる。ポリシーには「14歳未満の方に向けたものではない」と書いているので、**年齢を手で 13+ に上げておく**のがおすすめ（画面で、出た年齢より高いものをえらべる。次の段は 16+）。
- 「ひとこと」を「メッセージ」とする答えは、総合通信局の答え（D4）とは別の決まり。向こうの答えで変えなくてよい。
