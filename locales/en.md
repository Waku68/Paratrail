# 英語の方針メモ

日本語のない国では英語が出る（App Store Connect の主な言語も English）。「ふだんは英語」のキー（`keys.json` の `english: true`）は、どの言語の画面でもこの英語が出る。

## 口調

- 短く、やさしく。説明は普通の文（文頭だけ大文字、終わりにピリオド）。お知らせの見出しはピリオドなし。
  - 例：`Nothing here yet.`、`Couldn't read the backup`、`Can't change this while offline. Try again once you're connected.`
- 短縮形を使う（`can't`、`don't`、`you're`）。
- 日本語の直訳にしない。意味が同じなら、英語として自然な短い言い方にする（`まとめて{max}枚までえらべます` → `Pick up to {max} at once`）。

## 大文字

- ボタン・タブ・印（`SAVE`、`ADD`、`NEW!`、`DAYS`）は全部大文字で書く。画面のデザイン（Anton の太い字）の一部。
- 文の中でボタンを指すときは、ボタンの字のまま：`Start with ADD MOOD below.`、`Tap "+ ADD" to start.`

## 人の呼び方

- 使っている人：`you`／`your`。
- 相手：`your partner`、名前のかわりは `Partner`。
- ふたり：`both of you`、`the two of us`、`us`（自分たちのことを言う文では `we`／`our`：`Places we want to go`）。

## 決まった訳語

日本語の方針メモ（`ja.md`）の表を見る。

## 数

`{n}` で形が変わる文は `{ "one": …, "other": … }` にする（`unit.days`：`{n} day`／`{n} days`）。2つ以上と決まっているところ（写真の並びの枚数など）は、ただの文字でよい。
