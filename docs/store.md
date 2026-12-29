# ストアの文（下書き）

App Store のアプリのページに出る文です。**App Store Connect → Paratrail → 配信（Distribution）** で、言語ごとに枠の中をそのまま貼ります。審査の人だけが読む文は `docs/app-store-connect.md`、買い切りの設定は `docs/purchase.md`、プライバシーの答えは `docs/legal.md` の 3。

- 主な言語は English (U.S.)（説明のない国ではこれが出る。設計書 §3.7）。日本語と韓国語を足す。
- 字数は 2026-12-29 に Apple のページで見た上限。日本語・韓国語・英語とも、下の文は全部おさまっている。
- **気をつけたこと**：値段を書かない（国でちがう。Apple も説明に書かないようすすめている）。ほかのスマートフォンの名前・ほかのアプリの名前を書かない。出会い系に見える言い方をしない。「ずっと」と約束しない（設計書 §12.1）。試聴は国と曲によるので「聴けないことがある」と書く。気分は「自分だけ」（相手に見せる画面はない）。
- アプリの機能や数（100 枚・5,000 枚・iOS 17）を変えたら、3つの言語をそろえて直す。

| 欄 | 上限 | あとから変えるには |
|---|---|---|
| 名前（Name） | 30 文字 | 新しい版と一緒に |
| サブタイトル（Subtitle） | 30 文字 | 新しい版と一緒に |
| プロモーション用テキスト（Promotional Text） | 170 文字 | いつでも（審査なし） |
| 概要（Description） | 4,000 文字。飾りなしの文だけ | 新しい版と一緒に |
| キーワード（Keywords） | 100 バイトとも 100 文字とも書いてある（下） | 新しい版と一緒に |
| このバージョンの新機能（What's New） | 4,000 文字 | はじめての版にはない |

**キーワードの数え方**：App Store Connect のヘルプは「100 バイト」「1語は 3 文字以上」、アプリのページの手引きは「100 文字」と書いている。日本語と韓国語は 1 文字 3 バイトなので、大きくちがう。先に「100 文字まで」を貼り、断られたら（日本語は2文字の言葉も入っている）「100 バイトまで」を貼る。アプリの名前・「アプリ」・カテゴリの名前・ほかのアプリの名前は入れない。

---

## 1. English (U.S.)

Name

```text
Paratrail
```

Subtitle

```text
Shared journal for couples
```

Promotional Text

```text
Keep your places, gifts, songs and anniversaries in one private journal, just for the two of you. Add a widget to see how many days you've been together.
```

Description

```text
Paratrail is a private journal for two people who are already a couple.

Places you've been, places you want to go, gifts, favorite things, anniversaries. What you both write comes together as one timeline and one map.

WHAT YOU CAN DO

• Days together: see how many days it's been since you started dating and when your next anniversary is (monthly, yearly and every 100 days).
• Places: put the places you've been and the places you want to go on a map, with photos and notes.
• Boards: pin up likes, dislikes and gifts.
• Values: pick a topic or add your own, write what each of you thinks, and see your answers side by side.
• Songs: add a song from Apple Music and play a preview. Full songs need an Apple Music subscription, and some songs may not be available in your country or region.
• Comments: leave a comment on what your partner wrote. Anything your partner adds or changes gets a NEW! mark.
• Mood: log how you feel each day and look back on it in a chart. Only you can see your moods.
• Only for you: keep favorite photos on a board your partner can't see.

WIDGETS, REMINDERS AND MORE

• Home Screen and Lock Screen widgets for your days together, plus Home Screen widgets for your photos
• A notification on the morning of an anniversary, if you turn it on
• Send links, places, songs and photos to Paratrail from the Share button in other apps
• Write while you're offline. Your entries are sent when you're connected again
• Six color themes and matching app icons

JUST THE TWO OF YOU

• One of you creates a shared space and sends an invite code to the other. Only two people can be in it.
• Paratrail is not a dating app. There are no public profiles and no way to search for or contact other people.
• No ads and no tracking. The app never asks for your iPhone's location.
• Save your entries and photos to a file from Settings.
• Unpair or delete your account in the app at any time.

FREE TO USE, WITH ONE OPTIONAL PURCHASE

Paratrail is free for up to 100 photos, counted for the two of you together. A one-time in-app purchase raises that to 5,000 photos. If one of you buys it, it works for both. There is no subscription.

BEFORE YOU START

• Both of you need an iPhone with iOS 17 or later.
• You sign in using Sign in with Apple.
• You can start writing on your own before your partner joins.
• Paratrail is not intended for children under 14.
```

Keywords（どちらの数え方でも 100 まで）

```text
relationship,anniversary,love,diary,day counter,boyfriend,girlfriend,memories,widget,mood,travel map
```

---

## 2. 日本語

名前

```text
Paratrail
```

サブタイトル

```text
カップルの思い出と記念日を、ふたりで記録
```

プロモーション用テキスト

```text
行った場所、贈りもの、好きな曲、記念日。ふたりの毎日を、ふたりだけの記録帳に。付き合ってからの日数は、ホーム画面のウィジェットでも見られます。
```

概要

```text
Paratrail は、付き合っているふたりのための、ふたりだけの記録帳です。

行った場所、行きたいところ、贈りもの、好きなもの、記念日。ふたりで書いたものが、ひとつの年表と、ひとつの地図になっていきます。

【できること】

・日数と記念日：付き合いはじめた日からの日数と、次の記念日（月ごと・毎年・100日ごと）がすぐにわかります。
・場所：過ごした場所と行きたいところを、写真とひとことをつけて地図に残せます。
・ボード：好きなもの、嫌いなもの、贈りものを貼っていけます。
・価値観：お題をえらぶか自分で足して、ふたりの考えを並べて見られます。
・曲：Apple Music から曲をえらんで、試聴できます。全曲を聴くには Apple Music の契約が必要です。国や地域によって、聴けない曲があります。
・ひとこと：相手の記録にコメントをつけられます。相手が書いたもの・なおしたものには NEW! がつきます。
・気分：その日の気分を記録して、グラフで見返せます。気分は自分にしか見えません。
・自分だけの写真：お気に入りの写真を、相手には見えないボードに置けます。

【iPhone といっしょに】

・日数のウィジェットを、ホーム画面とロック画面に。写真のウィジェットを、ホーム画面に
・記念日の朝にお知らせ（オンにしたときだけ）
・ほかのアプリの共有ボタンから、リンク・場所・曲・写真を Paratrail へ
・電波がなくても書けます。つながったときに送ります
・6色のテーマと、同じ色のアプリアイコン

【ふたりだけの場所】

・どちらかがふたりの場所を作り、相手に招待コードを送ります。入れるのはふたりだけです。
・出会い系のアプリではありません。公開のプロフィールはなく、ほかの人を探したり、連絡したりする機能もありません。
・広告も、追跡もありません。iPhone の位置情報は求めません。
・設定から、記録と写真を1つのファイルに保存できます。
・ペアの解除とアカウントの削除は、いつでもアプリの中からできます。

【無料で使えます。買い切りは1つだけ】

写真は、ふたりで合わせて100枚まで無料です。アプリ内課金（1回だけの買い切り）で、5,000枚まで増やせます。どちらかが買えば、ふたりとも使えます。月ごとの料金はありません。

【はじめる前に】

・ふたりとも、iOS 17 以降の iPhone が必要です。
・Apple でサインインします。
・相手が入る前から、1人で書き始められます。
・14歳未満の方に向けたものではありません。
```

キーワード（100 文字まで）

```text
カップル日記,恋人,彼氏,彼女,デート記録,記念日カウント,交換日記,恋愛,日数,ウィジェット,アルバム,共有日記,同棲,夫婦,遠距離恋愛,プレゼント,行きたい場所,気分記録,旅行,地図,誕生日
```

キーワード（100 バイトまで。上が断られたとき）

```text
カップル日記,交換日記,記念日カウント,ウィジェット,遠距離恋愛
```

---

## 3. 한국어（韓国語）

이름（名前）

```text
Paratrail
```

부제（サブタイトル）

```text
추억과 기념일을 함께 남기는 커플 기록장
```

프로모션 텍스트（プロモーション用テキスト）

```text
다녀온 곳, 선물, 좋아하는 노래, 기념일. 둘의 하루하루를 둘만의 기록장에 남겨 보세요. 함께한 지 며칠인지는 홈 화면 위젯으로도 볼 수 있어요.
```

설명（概要）

```text
Paratrail은 사귀는 두 사람이 둘이서만 쓰는 기록장이에요.

다녀온 곳, 가고 싶은 곳, 선물, 좋아하는 것, 기념일. 둘이 쓴 기록이 타임라인과 지도에 차곡차곡 쌓여요.

[이런 걸 할 수 있어요]

• 날수와 기념일: 사귀기 시작한 날부터 며칠이 지났는지, 다음 기념일(매달, 매년, 100일 단위)이 언제인지 바로 알 수 있어요.
• 장소: 다녀온 곳과 가고 싶은 곳을 사진, 한마디와 함께 지도에 남길 수 있어요.
• 보드: 좋아하는 것, 싫어하는 것, 선물을 보드에 붙여 보세요.
• 가치관: 주제를 고르거나 직접 추가하고, 두 사람의 생각을 나란히 볼 수 있어요.
• 노래: Apple Music에서 노래를 골라 미리 들을 수 있어요. 전곡을 들으려면 Apple Music 구독이 필요해요. 국가나 지역에 따라 들을 수 없는 노래도 있어요.
• 댓글: 상대방의 기록에 댓글을 남길 수 있어요. 상대방이 쓰거나 고친 것에는 NEW! 표시가 붙어요.
• 기분: 그날의 기분을 기록하고 그래프로 돌아볼 수 있어요. 기분은 나에게만 보여요.
• 나만 보는 사진: 마음에 드는 사진을 상대방에게는 보이지 않는 보드에 모아 둘 수 있어요.

[iPhone에서 더 편하게]

• 홈 화면·잠금 화면에 날수 위젯, 홈 화면에 사진 위젯
• 기념일 아침에 알림(켰을 때만)
• 다른 앱의 공유 버튼으로 링크, 장소, 노래, 사진을 Paratrail에 보내기
• 오프라인에서도 쓸 수 있고, 다시 연결되면 전송돼요
• 여섯 가지 색상 테마와 같은 색의 앱 아이콘

[둘만의 공간]

• 한 사람이 둘의 공간을 만들고 상대방에게 초대 코드를 보내요. 두 사람만 들어올 수 있어요.
• 소개팅 앱이 아니에요. 공개 프로필이 없고, 다른 사람을 찾거나 연락하는 기능도 없어요.
• 광고도 추적도 없어요. iPhone의 위치 정보를 요청하지 않아요.
• 설정에서 기록과 사진을 파일 하나로 저장할 수 있어요.
• 페어 해제와 계정 삭제는 언제든지 앱에서 할 수 있어요.

[무료로 쓸 수 있고, 유료 항목은 하나뿐]

사진은 둘이 합쳐 100장까지 무료예요. 앱 내 구입(한 번만 결제)으로 5,000장까지 늘릴 수 있어요. 한 사람이 구입하면 두 사람 모두 쓸 수 있어요. 월 구독료는 없어요.

[시작하기 전에]

• 두 사람 모두 iOS 17 이상의 iPhone이 필요해요.
• Apple로 로그인해요.
• 상대방이 들어오기 전에도 혼자 먼저 쓸 수 있어요.
• 만 14세 미만 아동을 대상으로 하지 않아요.
```

키워드（100 文字まで）

```text
커플다이어리,커플일기,디데이,연애일기,날짜계산,커플앨범,기념일계산,커플위젯,교환일기,남자친구,여자친구,장거리연애,선물기록,기분기록,추억저장,커플지도,부부일기,커플기록
```

키워드（100 バイトまで。上が断られたとき）

```text
커플다이어리,디데이,커플일기,연애일기,커플위젯,교환일기,기념일계산
```

---

## 4. スクリーンショットの見出し（案）

画像を作るときに上に置く文。1枚目から順に。**画像はまだ作っていない**（サンプルの記録と写真が要る）。値段は書かない。サインインの画面やロゴだけの絵は使えない（ガイドライン 2.3.3。アプリを使っている画面を見せる）。

| # | 画面 | 日本語 | English | 한국어 |
|---|---|---|---|---|
| 1 | DAYS（日数と写真） | ふたりで過ごした日を、数える | Count your days together | 우리가 함께한 날, 한눈에 |
| 2 | PLACES（地図） | 行った場所も、行きたいところも | Places you've been, places to go | 다녀온 곳도, 가고 싶은 곳도 |
| 3 | DAYS の年表 | 思い出が、ひとつの年表に | Your memories on one timeline | 추억이 하나의 타임라인으로 |
| 4 | LIKES か GIFTS のボード | 好きなものを、貼っていく | Pin up the things you love | 좋아하는 것을 보드에 |
| 5 | VALUES | ふたりの考えを、並べてみる | See your answers side by side | 두 사람의 생각을 나란히 |
| 6 | ウィジェット | ホーム画面でも、ふたりの日数 | Your days on the Home Screen | 홈 화면에서 보는 함께한 날 |

---

## 5. ほかに入れるもの

- **カテゴリ**：ライフスタイル（Lifestyle）。2つ目は入れなくてよい（設計書 §9.1 の 4.3(b)。出会い系に見えないように、ソーシャルネットワーキングはえらばない）。
- **サポート URL・プライバシーポリシー URL**：`docs/legal.md` の 3 の下。言語ごとに入れる。マーケティング URL は空でよい。
- **著作権（Copyright）**：`公開する年 運営者の名前`。© は自動でつく。名前はここに書かず、画面で入れる。
- **価格**：アプリは無料。配信する国から EU の 27 か国をはずす（設計書の D7）。
- **買い切りの名前と説明**：`docs/purchase.md` の 2。韓国語も足す。
- **年齢制限の質問**：答えの下書きはまだない。
