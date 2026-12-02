# Paratrail — 作業メモ

- App Store で公開する iPhone アプリ。画面は `www/`（ビルドなしの ES モジュール）を Capacitor 9 で同梱する。設計は Our Odyssey の作業用ブランチの `docs/paratrail-design.md`（ここにはまだ写していない）。
- **公開リポジトリ。** ふたりの個人的なこと（付き合った日・名前・写真など）、鍵・証明書・トークンは、コードにもコミットにもドキュメントにも入れない。鍵は GitHub / Supabase の Secrets だけ。Claude は鍵の中身を扱わない（登録はユーザーがする）。
- iOS のプロジェクト（`App.xcodeproj`）はリポジトリに入れない。`ios/App/project.yml`（XcodeGen）を直して、CI の Mac で作る。ターゲットを足すときもここに書く。
- `ios/App/CapApp-SPM/Package.swift` は `npx cap sync` が書きかえるので、手で直さない。
- 手元は Windows（Node 22）。Capacitor 9 の CLI は Node 24 以上なので、`npx cap` は CI で動かす。iOS のビルドと署名も CI（`.github/workflows/`）。
- 変更したら `node scripts/check-www.mjs`（文法と、鍵が入っていないか）。iOS の部分を変えたら、push して Actions の **Check** が通るのを見る。
- 画面の文言は `tr('日本語', 'English')`、操作ボタンは英語（Phase 1 で Our Odyssey から引き継ぐ）。いまの Phase 0 の確かめ用の画面は日本語だけ。
- `.js` `.css` に `?v=` の番号は付けない（アプリに同梱するので要らない）。
