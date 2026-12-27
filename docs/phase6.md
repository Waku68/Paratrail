# Phase 6：公開の準備

設計書 §11 の Phase 6。App Store に出すまでにすることの一覧と、はじめるときの引きつぎ。**始めた**（2026-12-27。#3 と #4 を今の `main` に合わせた）。

## いまの様子（2026-12-27）

- TestFlight はビルド 22（`main` の b8463c5）。Phase 3・5 は済み。
- **Phase 4（記念日の通知）**：残りは、朝 8 時ごろに本当に届くかだけ（`docs/phase4.md` の 5）。届かなかったら、Supabase の SQL Editor で `select created, status_code, content from net._http_response order by id desc limit 5;` を見る。
- **Phase 5b（ウィジェット）**：残りは、次の日の朝に日数が進むかだけ（`docs/phase5b.md` の 6）。

## 前に作った下書き（今の `main` に合わせた。2026-12-27）

どちらも 2026-12-12 の draft のプルリクエストを、今の `main` に合わせた。

| 下書き | 中身 | 直したこと |
|---|---|---|
| [#3](https://github.com/Waku68/Paratrail/pull/3) `claude/keen-banach-148a10` | サポート・プライバシーポリシー・利用規約のページ（日本語・英語・韓国語。`docs/site/`）、GitHub Pages に出す `pages.yml`、アプリからのリンク、`docs/legal.md` | 設定のリンクは、いちばん下の `LICENSES →` の上に置いた。ポリシー・規約・サポート・App Privacy の答え・`PrivacyInfo.xcprivacy` を今のアプリに合わせた（通知・買い切り・Apple の地図と曲・共有シート・ウィジェット）。残り：仮の印 `{{CONTACT_EMAIL}}`・`{{OPERATOR_NAME}}`、足した文を別のモデルに読ませること |
| [#4](https://github.com/Waku68/Paratrail/pull/4) `claude/loving-rosalind-3889e0` | 審査用のコード（設計書 §5.3）のマイグレーション・テスト・手順、`docs/app-store-connect.md`（審査メモなどの下書き） | マイグレーションの番号を `20261227120000` にした。ペアの関数は 12-05 から変わっていなかった。手順書は `docs/supabase-setup.md` の 13（10 は地図が使っていたので）。審査メモに、課金・通知・Apple Music・解除と報告の場所を足した |

`claude/widget-styles-4785a9`（2026-12-09 の別のウィジェットの案）は、Phase 5b で作ったものとは別。使っていない。

`main` に入っていない文書のブランチが、ほかに2つある（どちらも 2026-12-27。入れるかはユーザーが決める）：

- `claude/sweet-noether-d1hocn`：通知の1通めの記録と、朝を待たずに確かめる手順（`docs/phase4.md`・`docs/supabase-setup.md` の 12）。
- `claude/beautiful-ritchie-nxxv5f`：サービスを終えるときの方針の案（設計書の D8・§12.1）。利用規約の 8.（今は「少なくとも30日前に知らせる」）と、終了を知らせるしくみに関わる。

## すること

| # | すること | だれが |
|---|---|---|
| 1 | 問い合わせ用のメール（このアプリ専用の Gmail。D3）と、ページにのせる運営者の名前を決める | ユーザー |
| 2 | #3 を今の `main` に合わせる（**済み**） → 文を見てもらう → GitHub Pages に出す（`docs/legal.md` の「出す手順」） | Claude → ユーザー |
| 3 | #4 を今の `main` に合わせる（**済み**） → データベースの変更を出す → 審査用の相手とサンプルを入れる（`docs/supabase-setup.md` の 13） | Claude → ユーザー |
| 4 | プライバシーの表示（App Privacy）と `PrivacyInfo.xcprivacy` を、今のアプリに合わせる（**済み**。答えは `docs/legal.md` の 3） | Claude（入力はユーザー） |
| 5 | 韓国語（D6）：方針メモ `locales/ko.md`、訳 `www/i18n/ko.json`、別のモデルの読みなおし。フォントは見くらべのページでユーザーがえらぶ | Claude → ユーザー |
| 6 | 「訳がおかしい」の知らせ（`translation_reports`。設計書 §3.7） | Claude |
| 7 | 電気通信事業の届出が要るか、総合通信局に聞く（D4）。課金があるので特定商取引法の表示も見る | ユーザー（聞く文は Claude） |
| 8 | ストアの説明文・スクリーンショット（日本語・英語・韓国語）。EU では配らない（D7） | Claude → ユーザー |
| 9 | TestFlight の外部テスト | ユーザー |
| 10 | 審査に出す。写真の買い切りも、同じ版と一緒に出す（`docs/purchase.md`） | ユーザー |

## 出す前に確かめること

- **契約している人に、曲が全部流れるか**（`docs/phase3.md`。無料のおためしでもよい）。
- Apple Music の表示の決まり（Identity Guidelines）：いまは文字のボタン。バッジにするか決める。
- `CHECK PAGE` を、公開する版に残すか。
- Phase 1 から持ちこした iPhone での確かめ（`docs/phase2.md` の 16）のうち、まだのもの：送っていない書きこみ・写真の控え・3 MB をこえるバックアップなど。
- Wikimedia に名乗る名前に、問い合わせ先を足す（1 が決まったら）。
