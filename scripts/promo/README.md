# 広報の縦動画

アプリの本物の画面（お試しモード・見本の中身だけ）から、1080×1920・30fps・約10〜17秒の動画を作る。TikTok・Instagram のリール・YouTube Shorts に同じものを出す。

```bash
node scripts/promo/make.mjs --capture days color
```

- `beat`（曲に合わせる型。60fps・17秒・音あり）は、絵が `beat.html`、曲が `music.py`（自作。素材は読まない。Python と numpy が要る）。120 BPM で、1拍がちょうど30コマ。絵はすべて「何拍目か」だけで決まるので、曲の構成を変えたら両方の拍の番号をそろえる。
- 見た目を直すときは `node scripts/promo/make.mjs beat --frames=100,255` で、そのコマだけを画像で見る。
- 名前は `make.mjs` の `VIDEOS`。`days`（問いかけ）・`memo`（作った話）・`color`（えらんでもらう）。文と長さもそこで変える。
- `--capture` は画面を撮りなおす（`www/` の見た目を変えたあと）。なければ前に撮ったものを使う。
- `memo` は、最初のメモの画像が要る：`MEMO=<画像の場所>` をつける。画像はこのリポジトリに入れない（付き合った日が写っているものは使わない）。
- 書き出しは `scripts/promo/out/`（リポジトリには入れない）。Playwright と ffmpeg が要る。
- 字幕は上に置く（下と右は、各アプリの説明文とボタンが重なる）。
- `beat` のほかは音なし。音は、出すときに各アプリの中でえらぶ。ほかの人の曲を動画に入れて書き出さない。
- 写真は、その場で描いた空だけ。ふたりの写真・名前・日付は入れない。
- `docs/site/img/` の2枚（Pairy のページ）も、ここで撮った `d39`・`s59` を幅600の WebP にしたもの。
- 解説ふうの3Dの動画（英語の `captain`・`howmany`、日本語の `traffic`・`wife`・`puffer`・`lock`）は `explainer/`（使い方は `explainer/README.md`）。
