# Phase 6：公開の準備

設計書 §11 の Phase 6。App Store に出すまでにすることの一覧と、はじめるときの引きつぎ。**まだ始めていない**（2026-12-27 に書いた）。

## いまの様子（2026-12-27）

- TestFlight はビルド 22（`main` の b8463c5）。Phase 3・5 は済み。
- **Phase 4（記念日の通知）**：残りは、朝 8 時ごろに本当に届くかだけ（`docs/phase4.md` の 5）。届かなかったら、Supabase の SQL Editor で `select created, status_code, content from net._http_response order by id desc limit 5;` を見る。
- **Phase 5b（ウィジェット）**：残りは、次の日の朝に日数が進むかだけ（`docs/phase5b.md` の 6）。

## 前に作った下書き（まだ `main` に入っていない。はじめに見る）

どちらも 2026-12-12 の draft のプルリクエスト。新しく作らずに、これを今の `main` に合わせて使う。

| 下書き | 中身 | 使う前に直すこと |
|---|---|---|
| [#3](https://github.com/Waku68/Paratrail/pull/3) `claude/keen-banach-148a10` | サポート・プライバシーポリシー・利用規約のページ（日本語・英語・韓国語。`docs/site/`）、GitHub Pages に出す `pages.yml`、アプリからのリンク、`docs/legal.md`（App Privacy の答えの下書き・届出のまとめ） | `CLAUDE.md`・`tests/run.mjs`・`settings.js`・`welcome.js` がぶつかる。設定は 2026-12-22 に行とシートの形に変わったので、リンクの置き場所も合わせる。12-12 より後に入ったもの（下の「プライバシーに足すもの」）が書かれているかを見る。仮の印 `{{CONTACT_EMAIL}}`・`{{OPERATOR_NAME}}` |
| [#4](https://github.com/Waku68/Paratrail/pull/4) `claude/loving-rosalind-3889e0` | 審査用のコード（設計書 §5.3）のマイグレーション・テスト・手順、`docs/app-store-connect.md`（審査メモなどの下書き） | `CLAUDE.md` がぶつかる。マイグレーションの番号 `20261210130000` が、もう出したもの（いちばん新しいのは `20261226120000_notify.sql`）より古いので、新しい番号にする。ペアの関数（`peek_invite`・`join_couple`）が、そのあと変わっていないかを見る |

`claude/widget-styles-4785a9`（2026-12-09 の別のウィジェットの案）は、Phase 5b で作ったものとは別。使っていない。

## すること

| # | すること | だれが |
|---|---|---|
| 1 | 問い合わせ用のメール（このアプリ専用の Gmail。D3）と、ページにのせる運営者の名前を決める | ユーザー |
| 2 | #3 を今の `main` に合わせる → 文を見てもらう → GitHub Pages に出す | Claude → ユーザー |
| 3 | #4 を今の `main` に合わせる → データベースの変更を出す → 審査用の相手とサンプルを入れる | Claude → ユーザー |
| 4 | プライバシーの表示（App Privacy）と `PrivacyInfo.xcprivacy` を、今のアプリに合わせる | Claude（入力はユーザー） |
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

## プライバシーに足すもの（2026-12-12 より後に入ったもの）

- 記念日の通知：通知の宛先（端末の番号）・時間帯・言語。記念日の名前が、Apple を通って送られる。
- 地図と曲：さがす言葉が、Supabase の関数を通って Apple に送られる。
- 共有シートとウィジェット：端末の中だけ（App Group）。外には送らない。
