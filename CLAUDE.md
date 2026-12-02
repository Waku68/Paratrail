# Paratrail — 作業メモ

- App Store で公開する iPhone アプリ。画面は `www/`（ビルドなしの ES モジュール）を Capacitor 9 で同梱する。設計は Our Odyssey の作業用ブランチの `docs/paratrail-design.md`（ここにはまだ写していない）。
- **公開リポジトリ。** ふたりの個人的なこと（付き合った日・名前・写真など）、鍵・証明書・トークンは、コードにもコミットにもドキュメントにも入れない。鍵は GitHub / Supabase の Secrets だけ。Claude は鍵の中身を扱わない（登録はユーザーがする）。
- iOS のプロジェクト（`App.xcodeproj`）はリポジトリに入れない。`ios/App/project.yml`（XcodeGen）を直して、CI の Mac で作る。ターゲットを足すときもここに書く。
- `ios/App/CapApp-SPM/Package.swift` は `npx cap sync` が書きかえるので、手で直さない。
- entitlements は2つ：`App/App.entitlements`（Debug、通知は development）と `App/App.Release.entitlements`（Release＝TestFlight・App Store、通知は production）。中身を変えるときは両方そろえる。
- Actions のログ本体はサインインしないと読めない。Claude は注釈（API でサインインなしで読める）で結果を読む：Check は失敗したらエラーの行とログの最後、通ったら Xcode の版など。TestFlight の注釈はエラーの行だけで、証明書の持ち主の名前と Team ID は消して出す（ログの最後は出さない）。
- 手元は Windows（Node 22）。Capacitor 9 の CLI は Node 24 以上なので、`npx cap` は CI で動かす。iOS のビルドと署名も CI（`.github/workflows/`）。
- 変更したら `node scripts/check-www.mjs`（文法と、鍵が入っていないか）。iOS の部分を変えたら、push して Actions の **Check** が通るのを見る。
- 画面の文言はキーで書く（`t('home.saveDays.label')`。Our Odyssey の `tr('日本語', 'English')` は Phase 1 で持ってくるときにやめる）。訳は `www/i18n/<言語>.json`、キーごとの説明（どの画面の、何をする文言か）と言語ごとの方針メモ（口調・相手の呼び方・決まった訳語）は `locales/`。キーを足したら説明も書く。訳は LLM で、訳したのとはちがうモデルに新しい会話で読みなおさせる。くわしくは設計書 §3.7。
- 操作ボタンは「ふだんは英語、大事なものは訳す」。短くてよく見かける戻せる操作とタブは英語、戻せない操作・確認・許可のお願い・エラーはその言語。どちらかは `locales/keys.json` の説明に印をつける。読み上げの名前（`aria-label`）はどれも訳す。
- 言語ごとのフォントはユーザーが見ながら決める。Claude は勝手に決めず、候補を並べた見くらべ用のページを作って見てもらう（決まるまでは端末のフォント）。
- いまの Phase 0 の確かめ用の画面は日本語だけ（キーにもしていない。Phase 1 で入れかえる）。
- `.js` `.css` に `?v=` の番号は付けない（アプリに同梱するので要らない）。
