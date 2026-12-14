# 写真作品の一括管理：Sanity Free版 操作ガイド（Draft PR #50）

更新：2026-12-14（日本時間）

**目的：写真家本人が管理画面だけで作品・キャプション・ステートメント・プロジェクトを管理し、ページ全体の確認後に安全に公開できること。**

**現在は開発版です。本番サイトの写真・表示内容を一切変更していません。実際のSanity productionへの公開は所有者の別途最終承認があるまで無効です。**

## 最初に理解すること

現在のホームページ `masumishiohara.com` は**12シリーズ・178作品が静的なGitHubデータ**として配信されています。Sanity Free `production` には現時点で1シリーズ・1作品のみ登録されています。

SanityのFreeプランにはPrivateデータセットがありません。**未公開の画像・文章はSanityへアップロードせず、編集者のブラウザ内のIndexedDBだけに保存します。** IndexedDB自体は暗号化されていないため、Windowsアカウントとブラウザの保護も必要です。

編集画面（開発・所有者専用）：`/ja/kanri-demo/visual/batch`。GitHub OAuthの本人認証が必要で、一般のサイト閲覧者には公開されません。Vercel Previewも非公開です。開発端末のブラウザを使って動作確認した画面画像はGitHub Actionsに保存されます。

## ① 作品をまとめて変更する

管理画面で対象プロジェクトを選ぶと、**ページ全体のプレビューに写真が配置された状態で表示**されます。変更したい作品の写真を押して選択できます。

- ファイル名の作品IDで100点以上をまとめてアップロード・差し替え可能です。対応する作品IDがない場合は誤った場所へ勝手に差し替えません。
- 「10点選択」「50点選択」「100点選択」を使い、まとめて移動、複製、表示順変更、非公開設定ができます。
- 新しいプロジェクトを追加すると、既存のページデザインに沿って作品を構成できます。**実作品を生成画像に変えたり、写真を自動でクロップしません。**
- 写真原本のSHA-256を検証し、改変や取り違えを防止します。

## ② キャプション・ステートメントをまとめて変更する

表形式で日本語・英語を切り替えて編集できます。Excel等から以下5列のTSVを貼り付けると、作品IDを基準に一括変更できます。

```text
workId	titleJa	titleEn	captionJa	captionEn
MS-CS-001	作品の日本語名	English title	日本語の説明	English caption
```

ステートメントやAbout、Exhibitions、Contact等の本文は、管理画面のページ全体プレビューで文字をクリックして選択できます。**実サイトでの文章置換は承認済み公開版のみ**実行され、公開ページの元文章と編集時の文章が一致しなければ部分的な誤置換を行いません。

## ③ 「変更前後を比較」から必ずページ全体を見る

**写真1点だけでなく、実際のサイトと変更後サイトを左右に並べて比較します。**

- PC表示とスマートフォン表示を切り替える。
- 日本語ページと英語ページを確認する。
- 写真・キャプションの対応、作品の順序、レイアウト、画像のアスペクト比を確認する。
- 問題があれば「取り消す」または「履歴を復元」を使って元の状態へ戻す。

写真に許可していない色調補正、HDR加工、トリミング、二重マット等を加えてはいけません。

## ④ 保存・バックアップする

編集内容は約6.5秒後にブラウザ内IndexedDBへ自動保存されます。「一括保存」を押して明示的に保存することもできます。

**端末故障・ブラウザデータ消去・共有PCによる漏洩に注意してください。** 必ず別の保存先にバックアップを作ります。

1. 一括保存を完了する。
2. 画面の「非公開の暗号化バックアップと復元」を開く。
3. 12文字以上のパスフレーズと確認入力を行う。
4. 「写真原本と全履歴を暗号化して保存」を押す。
5. `.mscms`ファイルをダウンロードし、外付けストレージなどにも保管する。忘れたパスフレーズを復旧する手段はありません。

バックアップはPBKDF2-SHA-256とAES-256-GCMを使用します。既存写真の実原本、追加作品、日英キャプション、シリーズ、ページ文章、変更履歴を、原本を圧縮・再エンコードせずに保存します。

復元時は暗号化ファイルを選び、パスフレーズを入力して「ファイルを検証して復元」を使用します。検証が成功するまで現在のデータを上書きしません。復元直後は「バックアップ取込前の下書きに戻す」も使用できます。

**IndexedDBに自動保存された状態と、本番に正式公開した状態は別です。**

## ⑤ Sanity Freeの公開前確認

「Sanity Free：公開前の最終確認」から、作品・シリーズ・ページ内文章の変更前後差分を確認できます。公開済みSanityの作品数だけを読み取る機能もあります。

差分の確認を終えたら、ローカル用の審査JSONをダウンロードできます。このJSONはSanityの書き込みコマンドではありません。

**「公開・復元のリハーサル」** は、ブラウザ内だけのテスト公開機能です。すべての原本画像のSHA-256を確認し、単一の公開版を丸ごと切り替え、故障が起きても従来の版が保持されることを確認できます。

このリハーサルを実行しても、**Sanity productionや現在のホームページは更新されません。**

## ⑥ 正式公開は別の所有者承認の後だけ

開発ブランチには、**「正式公開・復元（所有者が最終承認した後のみ）」** というセクションを設けました。

現在は**本番公開は禁止**と表示されます。これは正常な安全措置です。

実際に公開する工程では、本人が以下をすべて確認する必要があります。

- 公開する写真が未発表作品を含めて正しく選ばれていること
- 既存178点のIDと写真原本を損なわないこと
- PCとスマホのページ全体の変更前後を見たこと
- 暗号化バックアップをパソコンに保存したこと
- Sanity Freeに画像をアップロードする時点で**その画像URLが公開状態になること**を了承したこと
- 公開候補のSHA-256を見て、最後の8文字を入力したこと

承認済みの追加写真は、元のJPEG/PNG/WebPをトリミングや圧縮せずSanityへ直接アップロードする設計です。Sanity側のSHA-1画像ID、元画像SHA-256、サイズとピクセル寸法を照合します。

ただし、**実際のSanity Studioログイン・Credentialed CORS・実写真のアップロード・Sanity productionへの実公開は、所有者の別途承認がないため未検証です。** これらは本番に進む直前に安全な方式で確認する必要があります。

## ⑦ 正式公開・復元の技術的な安全ゲート（開発者用）

現在の作業ブランチでは公開API `/api/owner/cms/release` はデフォルトで403を返し、書き込みを禁止しています。

**絶対に今は以下の環境設定を有効にしないでください。** 所有者が最終確認・許可し、実機・OAuth・CORS試験が完了した後に、専用のProduction環境へ限定して設定するものです。

| 環境変数 | 将来の承認後の目的 |
|---|---|
| `CMS_SANITY_RELEASE_WRITES` | `owner-approved-production` の場合のみ書込経路を許可 |
| `CMS_SITE_RELEASE_SOURCE` | `sanity-release-pointer` の場合のみ公開版を配信 |
| `SANITY_CMS_RELEASE_TOKEN` | **サーバー側だけ**に置くSanityの専用トークン |
| `NEXT_PUBLIC_CMS_SANITY_DIRECT_ASSETS` | 所有者承認後の写真原本のSanityへのブラウザ直接転送 |

さらに、本番オーナーOAuth・canonical Origin・承認対象SHA-256・現在の公開revision・デプロイcommit SHAを検証します。単なるチェックボックスでは公開できません。

Sanityの新しい公開版は`cmsRelease`という**不変の完全スナップショット**として保持し、`cmsLivePointer`の指示を1トランザクションで切り替えます。公開直前の版は保持され、問題が発生した場合に**直前の正常な版**へ戻せる仕組みです。

この仕組みの**モックによる公開/競合/故障/復元の試験は成功**しています。しかし、Sanity productionの実トランザクションと実公開後の反映試験は未実施です。**両者を混同して完成済みと報告してはいけません。**

## ⑧ 安全な開発・確認の再開

最初に `docs/cms-progress.md`、Issue #47、Draft PR #50を参照し、作業ブランチの最新SHAを確認します。古いPR #48や#49を別々にマージしないでください。

```bash
npm ci
npm install --no-save --no-package-lock @playwright/test@1.66.0
npx playwright install chromium
npx tsc --noEmit --incremental false
npx esbuild tests/cms_release.test.mjs --bundle --platform=node --format=esm --packages=external --outfile=tests/.cms-release-test-bundle.mjs
node --test tests/.cms-release-test-bundle.mjs
rm tests/.cms-release-test-bundle.mjs
npx playwright test -c playwright.cms.config.mjs --workers=1
```

`npm run build` と `next dev` を同時に同じ`.next`ディレクトリで実行してはいけません。小さな開発機でメモリ不足が起きる場合は、単一ワーカーと適切なNodeヒープ上限を利用してください。

Productionを読み取り専用で全ページ比較するスクリプト：

```bash
node --experimental-strip-types scripts/capture_cms_production_baseline.mjs
```

公開中の25ルートをPC/スマートフォンの50フルページとして記録し、画像読み込み失敗・表示幅・高さ・画像のSHA-256とスクリーンショットをmanifestへ保存します。

## ⑨ 全ページの実写表示とデザインの検証結果

2026年12月14日、開発チームは**現在の公開サイト25ページと開発ブランチのproductionビルドを、PC・スマートフォン各25画面の計50フルページ**で撮影・比較しました。

結果：**全50画面で有意な表示差分0件。ページ全体の表示高さはすべて一致し、画像の読み込み失敗もありません。**

検証対象はホーム、Works、全12シリーズ、About、Exhibitions、Contact、主要資料ページとそれぞれの日本語ページです。写真単体の画像差し替えの安全性と、サイト全体のレイアウト維持を別々に検証しています。

- 公開サイト原本のフルページ：`artifacts/cms-live-baseline/`
- ローカルproductionビルドのフルページ：`artifacts/cms-local-baseline/`
- 差分検査：`artifacts/cms-comparison/report.json`
- 再検証スクリプト：`scripts/compare_cms_baselines.mjs`

GitHub Actionsの最新版が成功した際は、該当ランのartifactからPC・スマートフォンのフルページ全体を確認できます。

**この50画面一致は「まだ本番公開の切替をしていない現在のサイトを壊していない」ことの証拠であり、Sanityへの実際の公開・復元が完了した証拠ではありません。**

**公開サイトに影響する変更を承認するまでは、PR #50をDraftのまま保持し、mainへのマージ、Vercel Productionデプロイ、Sanity production書き込みは行いません。**

## ⑩ Sandbox Desktopを使わずに実画面を確認する

**「Open sandbox desktop」を開けなかった場合も、確認画像を100枚から探し出す必要はありません。** GitHub Actionsの検証により生成した閲覧専用の`index.html`を使います。

[**PC・スマホ管理画面とページ全体比較（閲覧用ZIP）**](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49214393536/artifacts/16718008164)

このZIPの中の`artifacts/cms-review/index.html`をパソコンへ保存し、Chromeで開きます。画像はすべてHTMLに内蔵されているため、インターネット接続なしで閲覧できます。画面上の「① ページ全体を比較」「② 管理画面を見る」を押し、PC/スマホや対象ページを選択してください。「変更前後を比較した管理画面」も確認できます。

**ただしこのHTMLは写真とUIの確認専用です。** 実際の写真の追加・交換・公開をこのHTMLから行うことはできません。管理画面への本物の認証付きアクセスは、現在のセキュリティ制限を維持したまま別工程で完成させます。

旧Vercel Sandbox Desktopは一時的なセッションなので、停止した場合、同じURLが常に開けるとは限りません。新たな有料リソース契約や認証保護の解除によってこの問題を解決しないでください。

最新の確認用ビルドでのGitHub Actions：
- [CMS・画像バックアップ・公開リハーサル・全50画面比較：成功](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49214393536)
- [100点一括登録・スマホ・差し替え・取り消し：成功](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49214393507)


## ⑪ Windows Chromeから実際に写真を編集する（GitHub本人確認付き・無料）

**閲覧専用のHTMLとは別に、実際の写真管理画面を操作するWindows用の起動ファイルを作成しました。**

**[管理画面を起動するファイル：start-masumi-cms.cmd](https://github.com/masumishiohara/masumishiohara-site/blob/feat/issue47-unified-sanity-stage-20261214/start-masumi-cms.cmd)**

ダウンロードしたCMDファイルをダブルクリックすると、GitHubの本人認証を確認し、本人のWindowsパソコン内で作品管理室を起動する方式です。Git・Node.js LTS・GitHub CLIという無料ソフトが未導入の場合は公式インストールページを開き、安全のためそこでいったん終了します。導入済みの場合は、GitHub認証・最新版の開発ブランチ取得・Chromeで実際の編集画面を開く処理を行います。

**起動後のURL：`http://127.0.0.1:3015/ja/kanri-demo/visual/batch`**。このアドレスはそのパソコンでCMDを起動した場合だけ利用できます。Sandbox Desktopの期限やZIP内の画像には依存しません。ログアウトすると4時間以内の署名付きローカル認証が無効になります。

GitHub OAuthで本人の**数値アカウントID**を確認し、端末内で生成した短期間の署名付きCookieを使用します。Cookieの本体はHttpOnlyであり、GitHubのパスワードやアクセストークンをChatGPTに送る必要はありません。公開サイトの認証設定を緩めていません。

**仮想ブラウザでの実動作検証：** [Playwright実ブラウザ4/4・編集→保存→再読み込み→比較→ログアウト、誤認証拒否／成功](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49222025656)。（このテストではGitHub本人の実アカウントではなく、安全な**合成テスト資格**を使用しています。）

**未検証：実際の所有者Windows PCでのGitHub認証・CMD起動は、本人が最初に開くまで未実施です。** 実際にSanity productionへ書き込む公開処理は引き続き禁止のままです。iPhoneから同じローカル編集URLに直接アクセスすることもできません。

開発者・本人向けの詳細な説明は[Windowsで実際の作品管理室を使う手順](./owner-local-access-windows.md)に記載しています。

