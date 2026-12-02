# Phase 0：Mac なしで iPhone に入るまで ＋ 確かめ

設計（Our Odyssey の作業用ブランチにある設計書）で「未確認」だったことを、本物の iPhone で1つずつ確かめる段階です。
結果はこの表に書き、だめだったものは設計を直してから Phase 1 へ進みます。

## 確かめること

| # | こと | どうやって | 結果 |
|---|---|---|---|
| 1 | 署名なしで、共有シートの部品ごとビルドできる（XcodeGen ＋ Capacitor 9 ＋ Xcode 27） | push するたびに Actions の **Check** | 未 |
| 2 | Mac なしで署名して TestFlight に出せる | Actions の **TestFlight** | 未（Apple の登録待ち） |
| 3 | アプリの中で `crypto.randomUUID`・IndexedDB・Cache API などが使える | アプリの「1. 環境」 | 未 |
| 4 | 消えない保存場所（Preferences・Filesystem） | 「2. 消えない保存場所」 | 未 |
| 5 | 共有シートで画像を保存できる | 「3. 共有」 | 未 |
| 6 | 外のリンクがアプリの外で開く | 「4. 外のリンク」 | 未 |
| 7 | 通知（APNs）が届く | 「5. 通知」で宛先を写し、Actions の **APNs test** | 未 |
| 8 | 共有シートで受け取れる（どのアプリが何を渡すか） | 地図・Google マップ・食べログ・Apple Music・写真から「共有 → Paratrail」→「6. 受け取り」 | 未 |
| 9 | MapKit JS がアプリの中（`capacitor://localhost`）で動く・場所さがしができる | 「7. 地図」 | 未 |
| 10 | Apple Music：契約なしでカタログをさがせる・iTunes の ID と同じか | Actions の **Music check** | 未 |
| 11 | MusicKit JS がアプリの中で動く・契約なしで試聴が流れるか | 「8. 曲」 | 未 |

## 8. 共有シートで受け取ったものの記録

| アプリ | 届いた種類（types） | URL | 文字 | vCard | 写真の日時・場所 |
|---|---|---|---|---|---|
| Apple マップ | | | | | |
| Google マップ | | | | | |
| 食べログ | | | | | |
| Apple Music | | | | | |
| 写真 | | | | | |

## わかったこと・設計に書き戻すこと

（ここに書く）
