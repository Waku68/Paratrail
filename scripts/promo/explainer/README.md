# 解説ふうの縦動画（3D・声つき。英語2本・日本語1本）

まじめな解説で始まり、とちゅうで急にアプリの話になる型。暗い3D → 明るいピンクの画面、で切りかわる。1080×1920・30fps・音あり。

- `captain`（25秒）：What if a plane never landed? → 燃料切れ → 64日の記録 → 「This is your captain speaking」。
- `howmany`（16秒）：「何日目？」と聞かれた頭の中 → からの引き出し → 叫ぶ → `912 DAYS`。
- `traffic`（35秒・日本語）：交通量調査のいいところ・悪いところ → 数え忘れて怖いのは車ではない → 頭を下げつづける → 日数・記念日の朝の通知・場所・気分。口調は最後まで解説のまま。**せりふの一言ごとに1カット**（26カット、平均1.4秒）で、言葉をそのまま大げさな絵にする（暑い → とける、寒い → 氷づけ、わからない → 頭から車があふれる、怒った彼女 → ビルより大きい）。

作り方（作業用のフォルダ `W` に全部できる。リポジトリには入れない）：

```bash
python3 -m venv $W/bl && $W/bl/bin/pip install bpy numpy   # Blender の Python 版。アプリの Blender は要らない
$W/bl/bin/python air.py $W/fr d1,d2,d3,d4,d5              # 3D のコマ（brain.py は a1〜a5）。コマ番号を足すと、そのコマだけ
python3 sound.py captain $W/voice $W/snd/captain.wav      # 効果音・曲と、声・字幕の時間をまとめる
node make.mjs captain --work=$W                            # 重ねて mp4 に。--frames=1,9.5（秒）でその場面だけ見る。--screens で画面を撮りなおす
```

- `$W/fr` の3Dは、4コアの CPU だけで1コマ4〜6秒。途中で止めても、描けたコマは飛ばして続きから描く。
- 声は `$W/voice/<番号>.wav`（せりふは `sound.py` の `vo(...)`。1ch・16bit）。今は Kokoro-82M（Apache-2.0）の合成の声。自分の声に替えるときは、同じ名前の wav を置いて `sound.py` から流しなおす。
- 日本語の声は VOICEVOX（解説は青山龍星、彼女は四国めたん・ツンツン。ユーザーが聞きくらべて決めた、2026-12-29）。**投稿の説明文に「VOICEVOX:青山龍星」「VOICEVOX:四国めたん」と書く**（どちらも個人なら商用もよい。青山龍星は、企業が関わるときは事前の確認が要る。決まりはエンジンの中の `resources/character_info/*/policy.md`）。
- 日本語の動画の作り方：VOICEVOX のエンジンを手元で動かす → `python3 voice.py 13 6 $W/vo`（声と、字幕・カットの時刻の `plan.json`）→ `$W/bl/bin/python road.py $W/fr $W/vo/plan.json all`（3D。コマの多い動画なので40分ほど）→ `python3 sound.py traffic $W/vo $W/snd/traffic.wav` → `node make.mjs traffic --work=$W`。カットの順番とせりふは `voice.py` の `SHOTS`・`LINES`、アプリの場面と字幕は `traffic.html`。声や速さを替えると、カット・字幕・音の時刻は自動でついてくる（3D は長さが変わったカットだけ描きなおす）。
- 交通量調査の数字の元：日給1万円前後・交代の休憩・暑さと寒さと眠気は、求人サイトの説明と経験者の体験談（2026年12月に検索の要約で確認）。働いている人は笑わない。
- 効果音・叫び声・曲は `sound.py` がその場で作る。ほかの人の録音や曲は使わない。
- 字幕は、画面の文字に重ねない（タイムラインの場面は、うしろを無地にしている）。下と右の端は、各アプリのボタンが重なるので空ける。
- 数字の元：64日はギネスの記録（1958年12月4日〜1959年2月7日、セスナ172「Hacienda」）。日数・記録・名前は見本で、本物のふたりのものは使わない。
- アプリの画面の写真は `../make.mjs` が描いた空（先に `node ../make.mjs --capture days` を1度）。
