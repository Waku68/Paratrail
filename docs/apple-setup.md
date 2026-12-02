# Apple 側の準備（Apple Developer Program の登録が終わったら）

TestFlight で iPhone に入れるための準備です。**鍵や証明書の中身は Claude に見せたり送ったりしないでください。** GitHub の Secrets への登録も、ご自身でします。

鍵などは、リポジトリの外の決まったフォルダ（例：`ドキュメント\paratrail-keys`）にまとめて置き、別の安全な場所にも控えておきます。`.p8` の鍵は、作ったときに1回しかダウンロードできません。

書いてある画面の名前は、2026年12月時点の英語の画面のものです。

---

## 0. Team ID を控える

[developer.apple.com/account](https://developer.apple.com/account) → **Membership details** → **Team ID**（10文字の英数字）。

## 1. ID を作る（Certificates, Identifiers & Profiles → Identifiers → ＋）

| 順 | 種類 | 入れるもの | 機能（Capabilities など） |
|---|---|---|---|
| 1-1 | **App Groups** | Description：`Paratrail`、Identifier：`group.com.waku68.paratrail` | — |
| 1-2 | **App IDs** → App | Description：`Paratrail`、Bundle ID（Explicit）：`com.waku68.paratrail` | **App Groups**（Configure で 1-1 をえらぶ）、**Push Notifications**、**Sign In with Apple**（Phase 2 で使う。今オンにしておくと、あとでプロファイルを作り直さなくてすむ） |
| 1-3 | **App IDs** → App | Description：`Paratrail Share`、Bundle ID（Explicit）：`com.waku68.paratrail.share` | **App Groups**（1-1 と同じ） |
| 1-4 | **Maps IDs** | Description：`Paratrail`、Identifier：`maps.com.waku68.paratrail` | — |
| 1-5 | **Media IDs** | Description：`Paratrail`、Identifier：`media.com.waku68.paratrail` | MusicKit |

## 2. 鍵（.p8）を作る（Keys → ＋）

名前は `Paratrail` など。次の3つにチェックを入れて、1つの鍵で作れればそれでかまいません。

- **Apple Push Notifications service (APNs)**：Environment は **Sandbox & Production**、Key Restriction は **Team Scoped (All Topics)**
- **MapKit JS**：Configure で 1-4 の Maps ID
- **Media Services (MusicKit, ShazamKit, Apple Music Feed)**：Configure で 1-5 の Media ID

1つにまとめられないときは、別々の鍵にします（Secrets の名前が変わります。6 を参照）。

**Download** で `AuthKey_XXXXXXXXXX.p8` を保存します。**Key ID**（10文字）を控えます。

## 3. 配布用の証明書（Apple Distribution）を作る

Mac がないので、Windows に入っている Git の OpenSSL で作ります。PowerShell で、1行ずつ実行します。

鍵などを置くフォルダを作って、そこへ移ります。

```powershell
New-Item -ItemType Directory -Force "$HOME\Documents\paratrail-keys" | Out-Null; Set-Location "$HOME\Documents\paratrail-keys"
```

秘密鍵（`dist.key`）と、証明書の申請ファイル（`dist.csr`）を作ります。

```powershell
& "C:\Program Files\Git\usr\bin\openssl.exe" req -new -newkey rsa:2048 -nodes -keyout dist.key -out dist.csr -subj "/CN=Paratrail Distribution/C=JP"
```

**Certificates → ＋ → Apple Distribution** で `dist.csr` を上げ、できた証明書（`distribution.cer`）を同じフォルダに保存します。続けて、次の2行を実行します。

```powershell
& "C:\Program Files\Git\usr\bin\openssl.exe" x509 -inform DER -in distribution.cer -out dist.pem
```

```powershell
& "C:\Program Files\Git\usr\bin\openssl.exe" pkcs12 -export -inkey dist.key -in dist.pem -out dist.p12 -keypbe PBE-SHA1-3DES -certpbe PBE-SHA1-3DES -macalg sha1
```

2行目ではパスワードを2回聞かれます。自分で決めたパスワードを入れてください。これが `DIST_P12_PASSWORD` になります。

## 4. プロファイル（App Store 用）を2つ作る（Profiles → ＋）

**Distribution → App Store Connect** をえらびます。

| 順 | App ID | 証明書 | 名前（Provisioning Profile Name） |
|---|---|---|---|
| 4-1 | `com.waku68.paratrail` | 3 で作ったもの | `Paratrail App Store` |
| 4-2 | `com.waku68.paratrail.share` | 3 で作ったもの | `Paratrail Share App Store` |

それぞれ **Download** して、同じフォルダに保存します。App ID の機能をあとで変えたら、プロファイルも作り直します（Edit → Save → Download し、Secrets を入れかえる）。

## 5. App Store Connect

1. [App Store Connect](https://appstoreconnect.apple.com) → **Apps → ＋ → New App**
   - Platform：iOS、Name：`Paratrail`、Primary Language：Japanese、Bundle ID：`com.waku68.paratrail`、SKU：`paratrail`、User Access：Full Access
2. **Users and Access → Integrations → App Store Connect API → Team Keys → ＋**
   - Name：`GitHub Actions`、Access：**App Manager**
   - `AuthKey_YYYYYYYYYY.p8` をダウンロードします（1回だけ）。**Key ID** と、ページの上にある **Issuer ID** を控えます。
3. **TestFlight → Internal Testing の ＋**：グループ（例：`Us`）を作って、自分を入れます。

## 6. GitHub の Secrets に登録する

リポジトリの **Settings → Secrets and variables → Actions → New repository secret** で登録します。

ファイルを base64 にしてクリップボードに入れる（例：`dist.p12`）：

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Documents\paratrail-keys\dist.p12")) | Set-Clipboard
```

.p8 の中身をクリップボードに入れる（例）：

```powershell
Get-Content -Raw "$HOME\Documents\paratrail-keys\AuthKey_YYYYYYYYYY.p8" | Set-Clipboard
```

| Secret の名前 | 入れるもの |
|---|---|
| `APPLE_TEAM_ID` | 0 の Team ID |
| `ASC_KEY_ID` | 5-2 の Key ID |
| `ASC_ISSUER_ID` | 5-2 の Issuer ID |
| `ASC_KEY_P8` | 5-2 の .p8 の中身（`-----BEGIN PRIVATE KEY-----` から最後まで） |
| `DIST_P12_BASE64` | 3 の `dist.p12` を base64 にしたもの |
| `DIST_P12_PASSWORD` | 3 で決めたパスワード |
| `APP_PROFILE_BASE64` | 4-1 のプロファイルを base64 にしたもの |
| `SHARE_PROFILE_BASE64` | 4-2 のプロファイルを base64 にしたもの |
| `APPLE_KEY_ID` | 2 の Key ID（鍵を1つにまとめた場合） |
| `APPLE_KEY_P8` | 2 の .p8 の中身（鍵を1つにまとめた場合） |

2 で鍵を別々にした場合は、`APPLE_KEY_*` のかわりに、`APNS_KEY_ID` / `APNS_KEY_P8`、`MAPKIT_KEY_ID` / `MAPKIT_KEY_P8`、`MUSICKIT_KEY_ID` / `MUSICKIT_KEY_P8` を登録します。

## 7. ビルドして iPhone に入れる

1. GitHub の **Actions → TestFlight → Run workflow**（20〜30分）。
2. 緑になったら、App Store Connect の処理が終わるのを待ちます（10〜30分。終わるとメールが来ることもあります）。
3. iPhone に **TestFlight** アプリ（App Store にある Apple のアプリ）を入れ、Paratrail を入れます。
4. 確かめることは `docs/phase0.md`。終わったら、アプリの「9. ログ」の **COPY** を Claude に渡してください。

## 公開リポジトリなので気をつけること

- Actions のログはだれでも見られます。ログに出るのは、署名の名前（本名）、Team ID、ビルド番号くらいです。鍵とトークンは出しません。
- 鍵・証明書・プロファイルのファイルを、リポジトリのフォルダ（`C:\Paratrail`）に置かないでください（`.gitignore` でもはじいてあります）。
