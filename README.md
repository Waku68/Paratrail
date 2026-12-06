# Paratrail

ふたりの思い出と記念日を残す iPhone アプリ（作っているところ）。

- 画面：`www/` の HTML・CSS・JS（ビルドなし）。Capacitor でアプリに入れて配る
- iOS：`ios/App/`（Xcode のプロジェクトは XcodeGen の設計図 `project.yml` から作る）。iOS 17 以上・iPhone だけ・縦向きだけ
- ビルド：GitHub Actions の Mac（Xcode 27）。Mac がなくても作れるようにしてある

いまは **Phase 2**（何組が使っても、となりの組のものが見えない作りにする）です。`docs/phase2.md` を見てください（Phase 1 は `docs/phase1.md`、Phase 0 は `docs/phase0.md`）。

## つくり

| 場所 | 中身 |
|---|---|
| `www/` | 画面（Our Odyssey から持ってきたもの）。確かめ用の画面は `check.html` |
| `ios/App/project.yml` | Xcode のプロジェクトの設計図（XcodeGen） |
| `ios/App/App/` | アプリ本体（Swift。Capacitor の画面と、自作のプラグイン） |
| `ios/App/ShareExtension/` | 共有シートの「Paratrail」。受け取ったものを受け取り箱に入れる |
| `ios/App/Shared/` | アプリと共有シートの両方で使うもの（受け取り箱） |
| `ios/App/CapApp-SPM/` | Capacitor のプラグインの入れ物（`npx cap sync` が書きかえる） |
| `supabase/` | データベース（Phase 2 から）：設定・マイグレーション・テスト。`supabase/README.md` |
| `scripts/` | CI で使う小さな道具（トークン作り、通知のテスト、Apple Music の確かめ、文法チェック、TestFlight のビルドで本物の Supabase の値を入れる `set-config.mjs`） |
| `.github/workflows/` | `check.yml`（毎回）、`testflight.yml`・`apns-test.yml`・`music-check.yml`（手で動かす） |
| `docs/` | `phase0.md`〜`phase2.md`（段階ごとのやることと結果）、`apple-setup.md`（Apple 側の準備）、`supabase-setup.md`（Supabase の準備） |

## ビルドのしかた（CI の中でしていること）

```sh
npm ci
cd ios/App
mkdir -p App/public && xcodegen generate   # 1回目（npx cap sync がプロジェクトを読むので）
(cd ../.. && npx cap sync ios)             # 画面のファイルとプラグインを入れる
xcodegen generate                          # 2回目
xcodebuild -project App.xcodeproj -scheme App ...
```

- Capacitor 9 は Node 24 以上が要ります。iOS のビルドは Mac が要るので、手元（Windows）では画面の確かめだけをします。
- 鍵・証明書は GitHub の Secrets にだけ入れます（`docs/apple-setup.md`）。リポジトリには入れません。

## ライセンス

なし（All rights reserved）。このリポジトリのコードを使うことは許可していません。
