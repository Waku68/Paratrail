# ストアのスクリーンショットの案

`docs/store-listing.md` のスクリーンショットを作ります（ふつうに流すと 1・2・4・5・6。3 と 7 は下）。アプリの本物の画面（お試しモード）を、サンプルの記録で撮って、上に文句をのせます。大きさは 1320×2868。

```sh
cd scripts/store-shots
CHROME=/path/to/chrome node shots.mjs /tmp/shots         # 3つの言語
CHROME=/path/to/chrome node shots.mjs /tmp/shots ja      # 日本語だけ
```

- 先に `tests/` で `npm ci`（Playwright をそこから借ります）。できた画像はリポジトリに入れません。
- 韓国語は、iPhone では端末のフォントで出ます。**ストアに出すものは Mac で作ります**：「Music check」を `only` に `store-ko`、`widget_run` に `widget-shots` を作った Check の番号と書いて動かすと、7枚とも iPhone と同じ字（Apple SD Gothic Neo）でログに出ます。手元で見るだけなら `npm pack @fontsource/noto-sans-kr` を開いた `package/files` を `KR_FONTS` に書きます（代わりの字）。
- 地図（3）は、鍵が要るので Actions で作ります：「Music check」を `only` に `store` と書いて動かすと、ログに画像が出ます（`SHOT <名前>` から `END` までが base64 の JPEG）。
- ウィジェット（7）は、Check を `only` に `widget` と書いて動かし、`widget-shots` の `store-◯◯.jpg` を1つのフォルダに置いて、`WIDGETS=<そのフォルダ> ONLY=7-widget` で作ります。
- 文句を変えたら、`docs/store-listing.md` の表もそろえます。

## 写真（`photos/`）

どれも CC0（パブリックドメイン）。Wikimedia Commons から、縮めて使っています。ふたりの写真は入れません。

| ファイル | 作者 | 配布元 |
|---|---|---|
| `jellyfish.jpg` | Ferdinand Stöhr fellowferdi | https://commons.wikimedia.org/wiki/File:Jellyfish_1_(Unsplash).jpg |
| `spotted-jelly.jpg` | Elisha Terada elishaterada | https://commons.wikimedia.org/wiki/File:Jellyfish_in_the_Aquarium_(Unsplash).jpg |
| `cafe.jpg` | Punker1999 | https://commons.wikimedia.org/wiki/File:Latte_matcha_and_danish.jpg |
| `market.jpg` | Daderot | https://commons.wikimedia.org/wiki/File:Strawberries_for_sale_-_Copenhagen_-_DSC08461.JPG |
| `strawberries.jpg` | Artur Rutkowski alienowicz | https://commons.wikimedia.org/wiki/File:Fresh_strawberries_(Unsplash).jpg |
