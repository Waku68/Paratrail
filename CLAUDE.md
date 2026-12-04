# Paratrail — 作業メモ

- App Store で公開する iPhone アプリ。画面は `www/`（ビルドなしの ES モジュール）を Capacitor 9 で同梱する。設計は Our Odyssey の作業用ブランチの `docs/paratrail-design.md`（ここにはまだ写していない）。
- **公開リポジトリ。** ふたりの個人的なこと（付き合った日・名前・写真など）、鍵・証明書・トークンは、コードにもコミットにもドキュメントにも入れない。鍵は GitHub / Supabase の Secrets だけ。Claude は鍵の中身を扱わない（登録はユーザーがする）。
- iOS のプロジェクト（`App.xcodeproj`）はリポジトリに入れない。`ios/App/project.yml`（XcodeGen）を直して、CI の Mac で作る。ターゲットを足すときもここに書く。
- `ios/App/CapApp-SPM/Package.swift` は `npx cap sync` が書きかえるので、手で直さない。
- entitlements は2つ：`App/App.entitlements`（Debug、通知は development）と `App/App.Release.entitlements`（Release＝TestFlight・App Store、通知は production）。中身を変えるときは両方そろえる。
- Actions のログ本体はサインインしないと読めない。Claude は注釈（API でサインインなしで読める）で結果を読む：Check は失敗したらエラーの行とログの最後、通ったら Xcode の版など。TestFlight の注釈はエラーの行だけで、証明書の持ち主の名前と Team ID は消して出す（ログの最後は出さない）。
- 手元は Windows（Node 22）。Capacitor 9 の CLI は Node 24 以上なので、`npx cap` は CI で動かす。iOS のビルドと署名も CI（`.github/workflows/`）。
- 変更したら `node scripts/check-www.mjs`（文法と、鍵・本物の Supabase の値が入っていないか）。iOS の部分を変えたら、push して Actions の **Check** が通るのを見る。
- 画面を変えたら `tests/` の確認を流す（`cd tests && npm install && npm test`。Windows では `CHROME` に Chrome の場所を入れる。使い方は `tests/README.md`）。画面を変えないはずの変更は、前後を `cmp.sh` でくらべる。
- `www/` は Our Odyssey の `main` の 9603fae から持ってきた（Phase 1、`docs/phase1.md`）。Our Odyssey から変更を移すときも、ふたりの値（付き合った日・今の Supabase の URL と鍵・ログイン名のドメイン・通知の鍵・ふたりの名前）を入れない。`js/config.js` の Supabase 欄は空のまま（お試しモード）。
- 画面の文言はキーで書く（`T('settings.language')`、差しこみは `T('anniv.daysUntilDate', { date, days })`、要素をはさむときは `Tn`。キーはコードにそのまま書く（組み立てない）。Our Odyssey の `tr('日本語', 'English')` は使わない。`check-www.mjs` が止める）。訳は `www/i18n/<言語>.json`、キーごとの説明（どの画面の、何をする文言か）と言語ごとの方針メモ（口調・相手の呼び方・決まった訳語）は `locales/`。キーを足したら説明も書く。訳は LLM で、訳したのとはちがうモデルに新しい会話で読みなおさせる。くわしくは設計書 §3.7。
- 操作ボタンは「ふだんは英語、大事なものは訳す」。短くてよく見かける戻せる操作とタブは英語、戻せない操作・確認・許可のお願い・エラーはその言語。「ふだんは英語」のキーは `locales/keys.json` に `english: true` をつけ、`en.json` にだけ置く（ほかの言語は英語が出る）。確認の画面のボタンは英語の下にその言語を小さく添える（`btnLabel`、キーは `*Sub`）。読み上げの名前（`aria-label`）はどれも訳す。
- 文言を変えたら `node scripts/i18n-check.mjs`（Check でも流れる）。キーの説明・差しこみの説明がない、キーがそろっていない、訳が古い（日本語を変えた）と止まる。英語を書いた・見なおしたら `node scripts/i18n-check.mjs --record en <キー …>` で控えをとる。手順は `locales/README.md`。
- 言語ごとのフォントはユーザーが見ながら決める。Claude は勝手に決めず、候補を並べた見くらべ用のページを作って見てもらう（決まるまでは端末のフォント）。
- Phase 0 の確かめ用の画面は `www/check.html`（日本語だけ、キーにもしていない）。アプリを開くと `www/index.html`（今の画面）が出る。
- 保存用のキー（`our-odyssey-*` の localStorage・IndexedDB・チャンネル名）とバックアップの中のファイル名 `our-odyssey.json` は変えない（移すときに古いデータとバックアップを読むため）。画面に出る名前は Paratrail（Phase 1 の 9 で書きかえた。バックアップの外のファイル名も `paratrail-日付.zip`）。
- ライブラリとフォントは外の CDN から読まない。`scripts/vendor/`（`package.json` で版を決めて `node vendor.mjs`）で `www/vendor/` に置き、ライセンスも `www/vendor/licenses/` に写す。`www/vendor/` は手で直さない。拡張子は `.js`（`.mjs` は iOS で読めるか未確認）。
- `.js` `.css` に `?v=` の番号は付けない（アプリに同梱するので要らない）。`modulepreload` も書かない。
