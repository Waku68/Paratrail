# 動作確認

ヘッドレス Chrome でサイトを開き、全画面と主な操作（追加・編集・削除・写真の編集・地図・気分・設定・バックアップと復元・Apple でサインイン（代役）・NEW!・ログの画面）を順に流します。本物の Supabase には一切つながりません（お試しモードと、`fake-supabase.js` の代役で動かします）。

GitHub Actions の Check（`.github/workflows/check.yml` の `screens`）でも、push のたびに `EXTRA=1` で流れる（Linux の Chrome。エラーがあれば落ちて、書き出しが Actions の画面に7日残る）。前後のくらべ（下）は手元でする。

最後に、アプリの代役（`run.mjs` の `fakeCapacitor`。`window.Capacitor` と Preferences・Filesystem・Share・App をページの中だけで動かす）で、アプリの中でしか通らない道（`js/native.js`：消えない保存場所・共有・前に出た／裏に回った・見た写真の控え・まだ送っていない写真を読めなかったとき）も流します（書き出しは `native-*`）。振動（`haptic`）は `hapticsFlow`（書き出しは `haptics-*`）：代役の Haptics は呼ばれた型を `window.__native.haptics` に覚え、決めた場所で決めた型が出るか・設定の OFF で止まるか・ブラウザでは設定に出ないか・`check.html` の「9. 振動」のボタンを見る。代役の Filesystem のエラーは、本物と同じ番号つき（ない＝`OS-PLUG-FILE-0008`、読み書きの失敗＝`0013`。`window.__native.failRead` で、ある写真だけ読めなくできる）。本物の iPhone での動きは TestFlight で見ます。

```sh
cd tests
npm ci                 # 初回だけ（package-lock.json の版を入れる）。Chrome は入っているものを使う（場所は CHROME=/path/to/chrome で指定できる）
npm test               # ../www を流して out/ に各画面の中身（HTML）を書き出す。最後の行が「0 errors」なら通っている（エラーがあると終わりのコードが 1）
npm run lint           # 未定義の名前や、使っていない import がないか
```

## 変更の前後をくらべる

画面を変えないはずの変更（整理・分割など）は、前後の書き出しが同じになることを確かめます。

```sh
git worktree add /tmp/pt-main origin/main
node run.mjs /tmp/pt-main/www out-base # 変更前
node run.mjs ../www out-new            # 変更後
./cmp.sh out-base out-new              # ちがう画面だけが出る。何も出なければ同じ
```

- live（ログインありの画面）は、テストの中で `js/config.js` を差しかえて代役につなぐ（リポジトリの config.js の Supabase 欄は空のまま）。代役は本物と同じところで止まる（今のふたりの分だけ見える・`couple_id` がないと足せない・写真は今のふたりの自分のフォルダだけ・知らせは今のふたりの非公開チャンネルだけ・`www/js/server.js` の一覧にない関数は止まる・表にない欄や、空にできない欄を空で送ると止まる。欄は `run.mjs` が `supabase/migrations` から読む）。ふたりが変わったとき（解除・別のふたり・どこにもいない）は `live-couple-*`。ログインしていないときの LOG（ログインの画面の `LOG →`・`check.html` から戻る・サインインできなかった理由・受けとったトークンや名前がログに出ないこと）と、LOG の枠の送り（描きなおしても読んでいた場所のまま）は `liveLogFlow`（書き出しは `live-log-*`）。
- ログインは Apple でサインインだけ。live では、Apple の代役（`run.mjs` の `appleStandIn`）を `window.Capacitor.Plugins.AppleSignIn` に入れて、ログインの画面のボタンを押す（`signIn(page, だれ, ok／cancel／fail／swap, 名前)`）。代役は本物の Apple と同じく、渡された nonce をそのまま ID トークンに入れる。Supabase の代役の `signInWithIdToken` は、本物と同じく nonce をハッシュにしてくらべる。アプリの外（代役なし）・はじめての人の名前・2回目に名前を変えないことは `appleFlow`（`live-apple-*`）。
- どのふたりにもいない人の最初の画面（名前 → ふたりの場所を作る・招待コードを入れる）は `welcomeFlow`（`live-welcome-*`）。代役の Supabase のペアの関数（`create_couple`・`make_invite`・`peek_invite`・`join_couple`）は、`supabase/migrations` の pairing.sql と同じところで断る。招待コードは本物ではランダムだが、代役では作った回数から決める（書き出しを毎回同じにするため）。共有シートは `navigator.share` の代役で、送ろうとした文を `window.__shared` に覚える。アプリの中の共有シート（`Share.share`）は `nativeWelcomeFlow`（書き出しなし）。返事が届かなかったときは、代役の `window.__fake.failOnce`（届かなかった）・`loseOnce`（動いたのに返事が届かなかった）に関数の名前の Set を入れると、1回だけそうなる（`failOnce` は Edge Functions にも効く）。プライバシーポリシー・利用規約・問題を報告のリンク（`www/js/links.js`）が、その言語のページ（`docs/site`）を指すかは `legalLinks`：日本語のログインの画面は `welcomeFlow`、英語のログインの画面・最初の画面・設定は `welcomeEnFlow`（ページは開かない。GitHub Pages に出るまでは 404）。
- 審査用のコード（設計書 §5.3）は `reviewFlow`（`live-review-*`）。代役の `window.__fake.review`（コード・相手・サンプル）にテストが入れたときだけ、`peek_invite`・`join_couple` が審査用の道を通る（review.sql と同じ：入るたびに新しいふたりと相手・サンプル、サンプルの写真 `review/…` は審査用のふたりだけ読める、止めたらふつうのまちがい）。コードは本物の値ではない。
- 設定の「ふたり」と「アカウント」（相手・招待コード・付き合いはじめた日をなおす・前の日付に戻す・相手がなおしたら知らせる・解除・元に戻す・自分の分を保存・相手のコードで入る・アカウントを削除）は `pairFlow`（`live-pair-*`）、英語は `pairEnFlow`（`live-pair-en-*`）。代役の Supabase の付き合った日・解除・元に戻す・自分の分を保存の関数は pairing.sql・closing.sql と、退会（`delete-account`）は Edge Function と `close_for_deletion` と同じ順に動く（相手がいれば解除中・1人だけならふたりごと消す・前に解除したふたりも元に戻せなくする。Apple の取り消しは、本物と同じく `skipped`）。退会すると Apple の代役の対応も消えるので、同じ人でサインインすると新しい空のアカウントになる。解除したふたり（30日のあいだ）の自分のフォルダの写真は読める（closing.sql の `left_recently`）。相手として動かすときは、テストの中の `rpcAs`（関数）・`fnAs`（Edge Function）で、代役のデータベースのログインをその場だけ入れかえる。テストの時計は止めてあるので、代役は付き合った日をなおした日時・解除の日時を1ミリ秒ずつずらす（「相手がなおした」を前の知らせと分けるため）。
- Wikipedia・Commons の写真の作者とライセンス（保存・詳細の表示・「加工あり」・自分の写真にかえたら消える・ライセンスのわからない写真は使わない）は `creditFlow`（`credit-ja-*`・`credit-en-*`）。Wikimedia の代役はこの流れだけにある（ほかの流れでは、写真は見つからない）。
- 一覧のカードは `cardsFlow`（`live` の組。`cards-*`）：よけいなボタンがない・どこを押してもひらく・曲の再生ではひらかない、ひとことの数、相手の記録は直せない、名前のない SECRET、消すと閉じる。
- HOME の写真を大きく見る画面は `heroFlow`（`live` の組。`hero-ja-*`・`hero-en-*`）：押しても写真選びにならない・変える・消す、相手の写真は消せず、変えても残る、自分のを消すと相手のがまた出る、小さい画面にも入りきる、空の枠はすぐ写真選び。
- HOME の写真の入れかえが遅いとき・送れないときは `heroSlowFlow`（`live` の組。書き出しなし）：送りおわる前に切りかわる・続けて入れかえても最後の写真になる・上限で断られたら知らせて前の写真に戻る・編集の画面の `ANOTHER PHOTO`。代役の `window.__fake.beforeUpload` で、送るのを待たせたり断ったりする
- PLACES と場所えらびは `mapFlow`（`live` の組。`places-*`）：地図は Apple の MapKit JS の代役（`fake-mapkit.js`）、場所さがしは代役の `maps`（`window.__places`）。Place ID だけを保存すること・座標が端末に残らないこと・まとめて引くこと・吹き出しがピンについてくること・見ていたところに戻ること・トークンがとれないときや上限のときの文。`realMapFlow`（`ONLY=map`）は、同じ画面を本物の Apple の地図で動かすためのもので、GitHub Actions の「Music check」から `MAPKIT_TOKEN` をつけて流す（手元ではつけずに代役で流せる）
- ボードに足したカードは `corkFlow`（`ja` の組。`cork-*`）：動かしたことのあるボードでも、足したカードが前からあるカードに隠れない・前からのカードは動かない・開きなおしても同じ場所
- 受け取ったもの（共有シート）は `inboxFlow`（`native` の組。`inbox-*`）：代役の `InboxPlugin`（`window.__native.inbox.put(…)` で届く）。帯・一覧・入れる場所ごとに入っている値・保存したら箱から消える・捨てる・読めない写真・貼ったリンク。リンクの読み分けは `scripts/sort-item.test.mjs`。Swift の部品はここでは動かない（ビルドは Check、動きは iPhone で）
- 韓国語は `ko` の組：`demoFlow`（全部の画面）と `koFlow`（最初の画面・設定のシート・確認の窓。はみ出し・日本語の残り・ポリシーのリンクを見る。`live-ko-*`）
- 「訳がおかしい」の知らせは `reportFlow`（`live` の組。`report-*`）
- 運営者からのお知らせは `announceFlow`（`live` の組。`announce-*`）：一度だけ・古い順に1つずつ・書きかけや期間の外は出ない・シートやツアーのあいだは待つ・長い文でも画面に入る・設定から読みなおせる・お試しモードでは出ない
- ウィジェットに渡すものは `widgetFlow`（`native` の組。`widget-*`）：代役の `WidgetsPlugin`（`window.__native.widgets` の `summary`・`files`）。1日ごとの数字と文・えらぶ写真（Secret と作者の表示が要る写真が入らない）・固定用と「出さない」・写真を置けないとき・サインアウトと解除で消える。ウィジェットそのものの見た目は iPhone で見る（`docs/phase5b.md`）。
- 記念日の通知のスイッチは `notifyFlow`（`native` の組。`notify-*`）：許可の窓・あずける中身（言語・時間帯）・オフ・サインアウト。通知そのものは `supabase/tests/notify.test.mjs` と `notify-text.test.mjs`
- 曲は `songFlow`（`live` の組。`song-*`）：曲は代役の `music`（`window.__songs`）、流すのは代役の `MusicPlugin`（`fakeCapacitor` の `Music`。`window.__native.music` で契約・許可・失敗を変える）。まとめて1回で引くこと、試聴・全曲・止める・終わる、保存する中身に試聴とジャケットの URL が入らないこと、この国にない曲、ブラウザでは流せないこと
- ライセンスの画面は `licenseFlow`（`licenses-*`）、はじめの言語・地図のはじめの場所・お試しモードの名前（端末に合わせる）は `deviceFlow`（`newPage` の `locale`・`zone`）
- 下のタブをえらぶ設定は `tabsFlow`（`tabs-*`）：設定で変えるとその場で変わる・書きかけの名前が消えない・Preferences に入る・開きなおしても残る、タブにないものが MORE に入る、LIKES・VALUES のボードの画面と戻るリンク、ツアーの手順の数、おかしな控えのときははじめのタブ、NEW の点の場所。
- 画面が出ないまま止まったとき（`index.html` の読みこみ前のスクリプト）は `bootFlow`（`boot-*`）：ふつうに開いたら何も出ない、文法のまちがい・読めないファイルで止まったらエラーと `CHECK PAGE →`、遅れて画面が出たら消える。8 秒待つのを何回かするので 40 秒ほどかかる。

- フォントをアプリに入れる前の版（Phase 1 の 5 より前）とくらべるときは `NOFONTS=1` をつける（前はテストでフォントが読めず、文字の幅がちがうため）。
- `EXTRA=1` をつけると、復元と HOME の写真の入れかえも流す（結果はログに出る。前後をくらべるときは、どちらも同じつけ方で流す）。`SHOTS=1` で画像も残す。`ONLY=ja`（`en` / `live` / `native` / `boot`）で一部だけ。`FLOWS=pairFlow,welcomeFlow` で、名前の流れだけ（`ONLY` のなかで。わざと壊したコードで1つだけ流すときに）。
- `*-15-timeline-detail.html` はタイミングしだいで出たり出なかったりする（スクロール直後のふわっと出す演出）。気にしなくてよい。
