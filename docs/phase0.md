# Phase 0：Mac なしで iPhone に入るまで ＋ 確かめ

設計（Our Odyssey の作業用ブランチにある設計書）で「未確認」だったことを、本物の iPhone で1つずつ確かめる段階です。
結果はこの表に書き、だめだったものは設計を直してから Phase 1 へ進みます。

## 確かめること

| # | こと | どうやって | 結果 |
|---|---|---|---|
| 1 | 署名なしで、共有シートの部品ごとビルドできる（XcodeGen ＋ Capacitor 9 ＋ Xcode 27） | push するたびに Actions の **Check** | **できた**（2026-12-02）。[Check #1](https://github.com/Waku68/Paratrail/actions/runs/46795879849)：シミュレーター用・Debug。[Check #5](https://github.com/Waku68/Paratrail/actions/runs/46799121969)：TestFlight と同じ Release・iPhone 本体用のアーカイブも（署名だけなし）。Xcode 27.1（27A9275）・macOS 27.0.1・Capacitor 9.0.0。アーカイブはアプリ1つで共有の部品はその中・版とビルド番号がそろう・iPhone だけ・画面のファイルと capacitor.config.json も入っている |
| 2 | Mac なしで署名して TestFlight に出せる | Actions の **TestFlight** | **できた**（2026-12-03。手動の署名・API キーでの upload が通り、iPhone に TestFlight で入った。地図・通知・曲の鍵は1つにまとめられた） |
| 3 | アプリの中で `crypto.randomUUID`・IndexedDB・Cache API などが使える | アプリの「1. 環境」 | **できた**（2026-12-03、TestFlight。randomUUID・localStorage・IndexedDB の Blob・Cache API・`overflow: clip`・structuredClone・`<dialog>`・createImageBitmap の向き・Wikipedia への CORS が全部 OK） |
| 4 | 消えない保存場所（Preferences・Filesystem） | 「2. 消えない保存場所」 | **できた**（2026-12-03。Preferences と Filesystem の Library に書いて読めた） |
| 5 | 共有シートで画像を保存できる | 「3. 共有」 | **できた**（2026-12-03。最初は「画像を保存」が出なかった。共有シートは出るが「画像を保存」が出なかった。写真に保存する許可の説明 `NSPhotoLibraryAddUsageDescription` がなかったため。足したので、直したビルドで出た） |
| 6 | 外のリンクがアプリの外で開く | 「4. 外のリンク」 | **できた**（2026-12-03、ユーザーが目で確認） |
| 7 | 通知（APNs）が届く | 「5. 通知」で宛先を写し、Actions の **APNs test** | **できた**（2026-12-03。宛先 64 文字をもらえ、APNs test（production）が 200、アプリを開いているときにも届いた） |
| 8 | 共有シートで受け取れる（どのアプリが何を渡すか） | 地図・Google マップ・食べログ・Apple Music・写真から「共有 → Paratrail」→「6. 受け取り」 | **済み**（2026-12-04。写真・Apple マップ・Google マップ・Apple Music から受け取れた。Apple マップは名前・住所・座標まで読める。Google マップはリンク（`maps.app.goo.gl`）だけで名前は来ない。食べログのアプリは共有シートを出さない。途中で、確かめ用の画面が受け取り箱を読んでいなかったのと、リンクを地図の場所とまちがえて捨てていたのを直した。直したあとの Apple マップのリンクと、Apple Music のホスト名は、まだ見ていない） |
| 9 | MapKit JS がアプリの中（`capacitor://localhost`）で動く・場所さがしができる | 「7. 地図」 | **できた**（2026-12-03。地図が出て、場所さがしで「新江ノ島水族館」が見つかった。origin を書かないトークンなので MapKit が警告を出す。本番は Edge Function の短いトークンにする） |
| 10 | Apple Music：契約なしでカタログをさがせる・iTunes の ID と同じか | Actions の **Music check** | **できた**（2026-12-04、Music check #1。jp の「マリーゴールド」「夜に駆ける」、us の「Viva la Vida」が 200 でさがせて、どれも試聴の URL とリンクがあった。いちばん上の曲の Apple Music の ID は、3曲とも iTunes Search の trackId と同じ番号） |
| 11 | MusicKit JS がアプリの中で動く・契約なしで試聴が流れるか | 「8. 曲」 | **できた**（2026-12-04。ログインしないまま、MusicKit JS の再生（`setQueue`、Apple の作りどおりの再生で、自前の `<audio>` ではない）で、アプリの中で試聴が流れた。何秒で止まったかは記録していない。流してよいかの規約の確認は別に残る） |

## 8. 共有シートで受け取ったものの記録

| アプリ | 届いた種類（types） | URL | 文字 | vCard | 写真の日時・場所 |
|---|---|---|---|---|---|
| Apple マップ | `com.apple.mapkit.map-item`・`public.url`・`public.plain-text`（2回とも同じ） | 1 | 1（20 文字ほど） | なし | — |
| Google マップ | `public.plain-text`・`public.url`（リンクは `maps.app.goo.gl`、2026-12-04 に確認） | 1 | **0**（文字の添付は、中身が空の文字列 `""`。String としては読めず、そのまま読むと 0 文字。2026-12-04 に3回とも同じ） | なし | — |
| 食べログ | アプリの「共有」は LINE とメールだけで、iOS の共有シートが出ない | | | | |
| Apple Music（たぶん） | `public.url` | 1 | 0 | なし | — |
| 写真 | `public.png`（スクリーンショット 600×600。ファイルで受け取れた） | 0 | 0 | なし | 記録していない |
| （何からか未確認・14:12） | `public.url` | 1 | 0 | なし | — |

- 2026-12-03 の記録。ログに「何から送ったか」が出ないので、Google マップと Apple Music は送った順からの推定。次の版から、リンクのホスト名（`maps.app.goo.gl` など）を記録に出す。
- 2026-12-04：Apple マップの `com.apple.mapkit.map-item` は MKMapItem として読めて、名前・住所・座標が入っていた（2回）。
- vCard はどのアプリからも来なかった（設計書の「Apple Maps の vCard」は、いまの iOS ではちがう）。

## わかったこと・設計に書き戻すこと

- （#1）GitHub の `xcode-27` の Mac で、XcodeGen → `npx cap sync ios`（Swift Package Manager）→ `xcodebuild` が、最初の push で通った。Mac がなくても、共有シートの部品（2つ目のターゲット）を足したプロジェクトを作れる。設計書 §13 の 2 は「署名なしでは確認済み」。
- （#1）Capacitor 9 の Swift Package Manager は、Capacitor 本体とプラグインをソースからビルドして、アプリに直接入れる（アプリの Frameworks は空）。署名するのは、アプリと共有の部品の2つだけ。
- （#1）XcodeGen の iOS の既定は、ターゲットに `TARGETED_DEVICE_FAMILY` 1,2（iPad も）を入れる。そのため、プロジェクト全体に書いた 1 が効いていなかった（Check #2 の「All interface orientations must be supported」という警告で気づいた）。ターゲットごとに 1 を書き、Check でも確かめるようにした。設計では iPhone だけ（A4）。iPad も入ったままだと、iPad での審査や画面写真が要り、縦だけのアプリは上げるときの確認で止まるおそれもある（未確認）。
- （#2 の準備）Release（TestFlight）は App Store のプロファイルで署名する。そこで、通知の設定（aps-environment）を production にした entitlements を分けた。development のままだと、署名のときに「プロファイルと合わない」で止まるはず（未確認）。
- （#8）ビルドなしの画面には `Capacitor.registerPlugin` がない（`@capacitor/core` の JS が入れる関数）。自作のプラグインは、ネイティブ側が入れる `Capacitor.Plugins.<名前>` か `Capacitor.nativePromise` で呼ぶ。Phase 1 で `@capacitor/core` をアプリに入れるなら `registerPlugin` も使える。
- （#5）写真に保存する許可の説明（`NSPhotoLibraryAddUsageDescription`）がないと、共有シートに「画像を保存」が出ない（エラーにもならない）。
- （#8）Apple マップは vCard ではなく、`com.apple.mapkit.map-item`（MKMapItem）とリンクと文字を渡す。MKMapItem を読めば、リンクを開かずに名前・住所・座標が取れる（2026-12-04 に確認。設計書 §7.2 に反映）。ただし `canLoadObject(ofClass: MKMapItem.self)` は、ふつうのリンク（`public.url`）でも true になる。それで振り分けると、Google マップや Apple マップのリンクまで MKMapItem として読もうとして失敗し、捨ててしまう。種類（`com.apple.mapkit.map-item`）で振り分ける。
- （#8）Google マップは文字の添付があるのに、String として読むと空だった。設計では Google の短いリンクは開かず、名前で場所さがしをするので、名前（文字）が取れないと困る。2026-12-04 にわかった：中身が空の文字列（`""`）が入っているだけだった（ほかのアプリに渡すときだけ中身を入れる作りらしい）。Google マップからは短いリンクだけが届く。設計では短いリンクは開かないので、名前は自分で入れてもらう（設計書 §7.2 に反映）。
- （#8）食べログのアプリは共有シートを出さない（自前の共有で LINE とメールだけ）。食べログは「Safari で開いて共有」か「リンクをコピーしてアプリに貼る」の道がいる。設計書 §7 に、アプリの中の「リンクを貼る」入口を足す。
- 警告は Capacitor とプラグインの中のもの（使っていない変数など）だけで、自分たちのコードからは出ていない。
- 公開リポジトリでも、Actions のログ本体はサインインしないと読めない（API も 403）。注釈はサインインなしで読めるので、Check は失敗したらエラーの行とログの最後を注釈に出し、通ったら使った Xcode を注釈に出す。
- TestFlight の署名つきアーカイブで、Swift Package（Capacitor やプラグイン）のターゲットについてエラーが出たら、まずこれを疑う：`testflight.yml` がコマンドラインで渡す `CODE_SIGN_STYLE` と `CODE_SIGN_IDENTITY` は、ソースからビルドされる Capacitor とプラグインのターゲットにも効く。そのときは、プロファイルの名前と同じように、`project.yml` のターゲットごとの Release の設定に移す。
- TestFlight で上げるところ（`-exportArchive` の upload）が API キーだけで通らなかったときの代わり：IPA に書き出して（ExportOptions の destination を export に）、別の道具（altool か Transporter）で上げる（未確認）。
