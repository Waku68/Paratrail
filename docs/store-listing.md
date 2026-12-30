# ストアの説明文とスクリーンショット（下書き）

App Store のアプリのページに出す文です（設計書 §11 の Phase 6、`docs/phase6.md` の 10）。App Store Connect の言語ごとの欄に貼ります。審査の人に見せる文は `docs/app-store-connect.md`。

- **決めるのはユーザー。** ここは案（2026-12-29）。英語・韓国語は、書いたのとは別のモデルに読みなおさせた。余裕があればネイティブに見てもらう（設計書 §3.7）。
- いまのアプリにあることだけを書く。機能を変えたら、ここも直す（気分はいつも自分だけ。相手に見せる操作はない）。
- 値段の数字は書かない（国でちがう。App Store の決まり 2.3.7 でも、名前・サブタイトル・画像に値段を入れない）。画像には「無料」も入れない。
- 似たアプリの名前は、キーワードにも説明にも入れない（2.3.7）。Apple Music と地図は、つながる機能の説明としてだけ書く。
- 出会い系に見える言い方（出会い・マッチング・相手をさがす）はしない。

## 欄の長さ

| 欄 | 上限 | 変えられるとき |
|---|---|---|
| 名前・サブタイトル | 30文字 | 新しい版を出すとき |
| プロモーション用テキスト | 170文字 | いつでも（審査なし） |
| 説明 | 4000文字 | 新しい版を出すとき |
| キーワード | 100（Apple のページによって「文字」と「バイト」の両方の書き方がある） | 新しい版を出すとき |

日本語と韓国語のキーワードは、100文字に収めてある。欄に入りきらないと言われたら（バイトで数えているとき）、**うしろから**けずる。前ほど大事な順に並べてある。

## 日本語

**名前**

```text
Paratrail
```

**サブタイトル**

```text
ふたりの日数・記念日・思い出の記録
```

**プロモーション用テキスト**

```text
付き合って何日？がひと目でわかる、ふたりだけの記録帳。行った場所、好きなもの、贈りもの、記念日を、ふたりで書きためます。広告も月額もありません。
```

**キーワード**

```text
カップル,恋人,付き合って,何日,彼氏,彼女,デート,日記,共有,アルバム,ウィジェット,夫婦,カウント,プレゼント,地図,年表,気分,通知
```

**説明**

```text
Paratrail は、付き合っているふたりのための、ふたりだけの記録帳です。

付き合って何日か。はじめて行ったお店。何が好きで、何が苦手か。
忘れたくないことを、ふたりで書きためていけます。

◆ 付き合って何日？がすぐわかる
開くと、いちばん大きく出るのはふたりの日数。好きな写真を2枚ならべて飾れます。はじめの日を「1日め」と数えるかも、えらべます。

◆ ふたりの年表
行った場所、贈りもの、記念日が、日付の順に1本の年表になります。

◆ 地図に残す
過ごした場所と、いつか行きたいところを地図に。行けたら「行った」に変えられます。

◆ 好きなもの・苦手なもの
食べ物、仕草、曲。会話のなかで知ったことを、そっと書いておけます。プレゼントやお店えらびに迷ったときにも。

◆ 記念日の朝にお知らせ
月ごと、年ごと、100日ごとの記念日を、その日の朝に知らせます（オンにした人だけ）。

◆ ウィジェット
ホーム画面とロック画面に、ふたりの日数や次の記念日、思い出の写真を置けます。

◆ 自分だけの場所も
その日の気分のグラフと、「SECRET」に入れた写真は、自分にしか見えません。

◆ ほかのアプリから送る
地図のお店、Apple Music の曲、写真を、共有ボタンから Paratrail に送れます。

◆ ふたりだけのもの
見えるのは、招待コードでつながった相手だけ。公開のプロフィールも、知らない人とつながる機能もありません。広告は出しません。記録と写真は、いつでも1つのファイルに書き出せます。

【料金】
月額はありません。写真はふたりで合わせて100枚まで無料です。もっと残したいときは、1回だけの買い切りで5,000枚まで増やせます。どちらかが買えば、ふたりとも使えます。

【はじめかた】
Apple でサインインして、どちらかがふたりの場所を作り、相手に招待コードを送ります。相手が入るまでは、1人で書き始められます。
ふたりとも iPhone（iOS 17 以上）が必要です。

プライバシーポリシー：https://waku68.github.io/Paratrail/ja/privacy.html
利用規約：https://waku68.github.io/Paratrail/ja/terms.html
```

## English

**Name**

```text
Paratrail
```

**Subtitle**

```text
A private journal for couples
```

**Promotional text**

```text
See how many days you've been together, and keep the places, gifts, favorites and anniversaries that make up your story. Just the two of you. No ads, no subscription.
```

**Keywords**

```text
relationship,anniversary,counter,days,love,partner,boyfriend,girlfriend,diary,widget,memories,map
```

**Description**

```text
Paratrail is a private journal for couples, made for just the two of you.

How many days you've been together. The first café you went to. What they love, and what they can't stand.
Write down the things you don't want to forget, together.

◆ Every day, counted
Open the app and the biggest thing on the screen is your day count. Add two favorite photos side by side. You choose whether the day you started dating counts as day 1.

◆ Your timeline
Places, gifts and anniversaries line up by date on a single timeline.

◆ Your map
Pin the places you've been and the ones you want to go to someday. Once you've been, mark a wish as “Been there”.

◆ Likes and dislikes
Food, little habits, songs. Note what you learn about each other, and look back when you're choosing a gift or a restaurant.

◆ Anniversary reminders
Turn them on to get a reminder on the morning of your monthly, yearly and 100-day anniversaries.

◆ Widgets
Put your day count, next anniversary and favorite memories on your Home Screen and Lock Screen.

◆ Room for yourself
Your mood graph and the photos you put in SECRET are visible only to you.

◆ Send things from other apps
Share a place from Maps, a song from Apple Music or your photos straight to Paratrail.

◆ Just the two of you
Only the partner you connect with by invite code can see what you share. There are no public profiles, and nothing that connects you with strangers. No ads. You can save your entries and photos to a single file at any time.

PRICING
There is no subscription. You can keep up to 100 photos for free, counted for the two of you together. If you need more room, a one-time purchase raises the limit to 5,000, and it covers both of you.

GETTING STARTED
Sign in with Apple. One of you creates a shared space and sends the other an invite code. You can start writing on your own until your partner joins.
Both of you need an iPhone with iOS 17 or later.

Privacy Policy: https://waku68.github.io/Paratrail/en/privacy.html
Terms of Use: https://waku68.github.io/Paratrail/en/terms.html
```

## 한국어

**이름**

```text
Paratrail
```

**부제**

```text
둘만의 기념일과 추억 기록
```

**프로모션 텍스트**

```text
사귄 지 며칠인지 한눈에 보이는, 둘만의 기록장. 다녀온 곳, 좋아하는 것, 선물, 기념일을 둘이서 차곡차곡 남겨요. 광고도 월 구독도 없어요.
```

**키워드**

```text
커플,디데이,연애,일기,다이어리,데이트,며칠,남자친구,여자친구,공유,위젯,사진,앨범,부부,선물,지도,타임라인,기분,알림
```

**설명**

```text
Paratrail은 사귀고 있는 두 사람을 위한, 둘만의 기록장이에요.

사귄 지 며칠인지, 처음 같이 간 카페는 어디인지, 무엇을 좋아하고 싫어하는지.
잊고 싶지 않은 것을 둘이서 차곡차곡 적어 둘 수 있어요.

◆ 사귄 지 며칠인지 바로 확인
앱을 열면 가장 크게 보이는 것은 둘이 함께한 날수예요. 좋아하는 사진 두 장을 나란히 놓고 꾸밀 수 있어요. 사귀기 시작한 날을 1일로 계산할지도 고를 수 있어요.

◆ 둘의 타임라인
다녀온 곳, 선물, 기념일이 날짜순으로 하나의 타임라인이 돼요.

◆ 지도에 남기기
다녀온 곳과 언젠가 가고 싶은 곳을 지도에 남겨요. 다녀온 뒤에는 “다녀온 곳”으로 바꿀 수 있어요.

◆ 좋아하는 것과 싫어하는 것
음식, 사소한 버릇, 노래. 이야기하다 알게 된 것을 적어 두면 선물이나 식당을 고를 때도 도움이 돼요.

◆ 기념일 아침 알림
매달, 매년, 100일마다 돌아오는 기념일을 그날 아침에 알려 드려요(알림을 켠 경우에만).

◆ 위젯
홈 화면과 잠금 화면에 함께한 날수, 다음 기념일, 추억 사진을 둘 수 있어요.

◆ 나만의 공간
그날의 기분 그래프와 “SECRET”에 넣은 사진은 나에게만 보여요.

◆ 다른 앱에서 보내기
지도 앱에서 찾은 가게, Apple Music의 노래, 사진을 공유 버튼으로 Paratrail에 보낼 수 있어요.

◆ 오직 둘만
공유한 기록은 초대 코드로 연결된 상대방만 볼 수 있어요. 공개 프로필도, 모르는 사람과 이어지는 기능도 없어요. 광고도 없어요. 기록과 사진은 언제든지 파일 하나로 저장할 수 있어요.

[요금]
월 구독은 없어요. 사진은 둘이 합쳐 100장까지 무료예요. 더 남기고 싶을 때는 한 번만 구매하면 5,000장까지 늘릴 수 있어요. 한 사람이 구매하면 둘 다 쓸 수 있어요.

[시작하기]
Apple로 로그인한 뒤, 한 사람이 둘의 공간을 만들고 상대방에게 초대 코드를 보내요. 상대방이 들어오기 전에도 혼자 먼저 쓸 수 있어요.
두 사람 모두 iPhone(iOS 17 이상)이 필요해요.

개인정보 처리방침: https://waku68.github.io/Paratrail/ko/privacy.html
이용약관: https://waku68.github.io/Paratrail/ko/terms.html
```

## ほかの欄（案）

| 欄 | 入れるもの |
|---|---|
| カテゴリ | ライフスタイル（第1）。第2は入れない（ソーシャルネットワーキングにすると出会い系に見えやすい） |
| サポート URL・プライバシーポリシー URL | `docs/legal.md` の 1（言語ごと） |
| 著作権 | ページにのせた運営者の名前と同じにする |
| 配信する国 | EU の27か国をはずす（設計書 D7） |
| 値段 | 無料（買い切りはアプリ内購入。`docs/purchase.md`） |
| 年齢制限 | App Store Connect の質問に答えて決まる。答えは `docs/app-store-connect.md` の 8。年齢は 13+ に上げる（「出会いと交際」に「はい」だと 18歳以上になるので注意） |

## スクリーンショット

- 大きさは **1320×2868**（6.9インチ）。JPEG か PNG、透明なし。Apple の案内では、中くらいの画面（1206×2622 など）が必須だが、なければ大きい画面の画像を縮めて使う（2026-12-30 に読んだ）。画面で求められたら、同じ画像を 1206×2622 に縮めて上げる。2027年4月からは iPhone Duo の画像も要る（iOS 27.1 の SDK で作ったアプリ）。
- 画面は本物のアプリのもの。写真はサンプル（ふたりの写真・名前は使わない）。
- 見出し・並び・見た目は、ユーザーがこの形に決めた（2026-12-29。3 と 7 は、できた画像を見てから）。3つの言語とも同じ：

| # | 画面 | 日本語 | English | 한국어 |
|---|---|---|---|---|
| 1 | HOME | 付き合って何日？がひと目でわかる | Every day together, counted | 함께한 날을 한눈에 |
| 2 | 年表 | 行った場所も贈りものも1本の年表に | Your story on one timeline | 둘의 이야기를 하나의 타임라인으로 |
| 3 | PLACES | ふたりの地図が、ひろがっていく | Watch your map fill up | 둘의 지도가 점점 채워져요 |
| 4 | LIKES | 好きなもの、もう忘れない | Remember what they love | 좋아하는 것, 이제 잊지 않게 |
| 5 | DAYS | 記念日の朝にお知らせ | Reminders for the days that matter | 기념일 아침에 알려 드려요 |
| 6 | MOOD | 今日の気分をグラフで見返す | See how you've been feeling | 그날의 기분을 그래프로 돌아봐요 |
| 7 | ウィジェット | ホーム画面に、ふたりの日数 | Your day count on your Home Screen | 홈 화면에 함께한 날수를 |

- 3 は本物の Apple の地図を Actions の Chrome で、7 は本物のウィジェットのコードを Actions の Mac で画像にする。韓国語は、iPhone と同じ字の入った Mac で全部撮る（`store-ko`。2026-12-30）。
- 案の画像は `scripts/store-shots/` で作る（使い方はそこの README）。
