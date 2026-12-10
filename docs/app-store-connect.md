# App Store Connect に書くもの（下書き）

TestFlight の外部テスト（Beta App Review）と、あとの App Store の審査で、App Store Connect の欄に貼る文の下書きです。日本語は意味の確認用で、**審査の人が読むのは英語**です（日本語の欄があるところは日本語も貼れます）。

- **審査用のコードは、ここに書かないでください（公開リポジトリです）。** `[REVIEW CODE]` のところに、`docs/supabase-setup.md` の 10-5 で作ったコード（`XXXX-XXXX-XXXX`）を、App Store Connect の画面で入れます。
- 連絡先（名前・電話・メール）も、ここには書かず画面で入れます。
- 画面の名前（ボタンの文言）は 2026-12-10 の英語の画面のものです。変えたら、ここも直します。
- 欄の長さはどれも 4000 文字まで。

---

## 1. TestFlight → テスト情報（Test Information）

### Beta App Description（テストの説明）

English:

> Paratrail is a private shared journal for two people who are already a couple. Together you keep a record of the places you have been, the places you want to go, each other's likes and dislikes, gifts, anniversaries, and how you are feeling day to day. Everything you write is shared only with your partner. Paratrail is not a dating or matchmaking app: there is no way to find or contact strangers.
>
> Both partners need an iPhone. Sign in with Apple, then one of you creates a shared space and sends the other an invite code.

日本語（確認用）：

> Paratrail は、すでに付き合っているふたりのための、ふたりだけの記録帳です。行った場所・行きたい場所・おたがいの好きなもの／苦手なもの・贈りもの・記念日・その日の気分を、ふたりで書きためます。書いたものは相手にだけ共有されます。出会い系ではなく、知らない人を探したり連絡したりする機能はありません。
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
> - Recording your mood and choosing whether to share it.
> - Seeing your partner's changes appear on your iPhone.
> - Settings: changing the day you started dating, saving a backup, unpairing and restoring the pair within 30 days.
>
> Known limits in this build: (ここに今のビルドで未完成のことを書く)
>
> If something goes wrong, open Settings → LOG and tap COPY, then paste it into your feedback. The log does not include what you wrote.

日本語（確認用）：

> Paratrail を試してくださってありがとうございます。
>
> 試してほしいこと：
> - Apple でサインインして、相手とペアになる（片方が CREATE A SHARED SPACE で招待コードを送り、もう片方が ENTER AN INVITE CODE で入れる）。
> - 写真と地図のピンつきの「過ごした場所」、行きたいところ、好きなもの、贈りものを書く。相手の記録にひとことをつける。
> - 気分を記録して、共有するかをえらぶ。
> - 相手の変更が自分の iPhone に出ること。
> - 設定：付き合いはじめた日をなおす、バックアップを保存する、ペアを解除して 30 日のあいだに元に戻す。
>
> このビルドでまだできないこと：（書く）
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
> Account deletion (Guideline 5.1.1(v)): More → Settings → DELETE ACCOUNT. You will be asked to sign in with Apple once more to confirm; the account is deleted even if you cancel that step.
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
> アカウントの削除（5.1.1(v)）：More → Settings → DELETE ACCOUNT。確かめのためにもう一度 Apple でサインインしますが、そこでやめても削除は最後まで行います。
>
> 補足：
> - 前の審査でサンプルの相手とペアになった Apple ID なら、はじめからペアの画面が出ます。新しいサンプルでやりなおすときは、アカウントを削除して（上）サインインしなおし、コードを入れます。
> - 解除のあとの「元に戻す」は相手の確認が要るので、サンプルの相手とは完了しません。
> - 出会い系ではありません。検索・公開のプロフィールはなく、コードを直接渡した1人の相手としかつながれません。

---

## 5. App Store の審査（App Review Information）

- **Sign-in information**：3 と同じ（チェックを外す。求められたら同じ書き方）。
- **Notes**：4 と同じものを貼る。審査に出すたびに、新しいコード（`docs/supabase-setup.md` の 10-5）を作って入れかえる。
- 審査が通ったら、コードを止めて（10-6）、審査で作られたふたりを片づける（10-7）。

---

## 6. 出す前に確かめること

- 名前「Alex」は `docs/supabase-setup.md` の 10-2 で決めた名前と同じにする（変えたら 4 の文も）。
- サンプルの記録・写真を 10-3・10-4 で入れてあること。
- 10-5 のコードが止まっていない・期限が切れていないこと（`select note, enabled, expires_at from public.review_codes;`）。
- 設定の場所（More → Settings）と、ボタンの文言が今の画面と同じこと。
