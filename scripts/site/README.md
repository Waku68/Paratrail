# 紹介ページ

`docs/site/ja/`・`en/`・`ko/` の `index.html`（https://waku68.github.io/Paratrail/ ）を作ります。入口の `docs/site/index.html` は、ブラウザの言語のページへ送るだけです。

| 直すもの | 場所 | そのあと |
|---|---|---|
| 文（3つの言語） | `text.mjs`（見出しと機能の文は `docs/store-listing.md` にそろえる） | `node scripts/site/build.mjs`。日本語の字が増えたら、フォントも作りなおす |
| 見た目・動き | `docs/site/landing.css`・`landing.js` | なし |
| 並び | `build.mjs` | `node scripts/site/build.mjs` |

アプリが App Store に出たら、`text.mjs` の `soon`・`follow` を、App Store へのリンクに変えます。

## フォント

日本語のページで使っている字だけを入れています（1つ約 35 KB）。ない字は端末のフォントで出ます。韓国語は端末のフォントです。

```sh
npm pack @fontsource/m-plus-1p@5.3.0 && tar xzf fontsource-m-plus-1p-5.3.0.tgz   # リポジトリの外で
python scripts/site/assets.py fonts <開いた所>/package/files
```

## 画像

アプリの画面が変わったら撮りなおします（サンプルの記録。`scripts/store-shots/` の README も見る）。

```sh
RAW=1 KR_FONTS=<noto-sans-kr の files> node scripts/store-shots/shots.mjs <出す所>
python scripts/site/assets.py images <出す所>/raw <地図の置き場所>
CHROME=<Chrome の場所> node scripts/site/og.mjs   # X などに出る画像
```

- 地図の置き場所には、Actions の「Music check」（`only` に `store`）で作った `ja-3-map.jpg`・`en-3-map.jpg`・`ko-3-map.jpg` を置きます。Apple のロゴは切りません。
- 韓国語の画面の字は、iPhone のものではなく代わりの字（Noto Sans KR）です。iPhone で撮れたらさしかえます。
