# Issue #47 — Sanity Free 統合作品管理室 / 継続作業チェックポイント

## 2026-12-15　追加の公開・復元検査

- 526d679の[CMS CI](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49425566277)で通常ビルド・隔離JWT・管理室14件・ローカル認証5件・本番対ビルド50画面差分0件を確認。[Portfolio](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49425566299)も成功。Previewの管理室・CMS API・公開API・Authセッションは全て404。
- 4d19ba6で日本語作品ページがポインタ切替前に変わる問題を修正。実API・リポジトリ・公開読取・React出力を通す隔離試験を追加。Sanityの通信と本人認証のみ置換し、100点目の不足、278点の反映、静的版への復元を確認した。
- 6fc4252で承認とデプロイを画像ごとに再照合。未保存表示、並べ替え後の代表画像、公開画像を含むプレビューの参照制限を修正。追加した管理室試験、暗号化復元と100点のPC・スマホ表示が成功。最新HEADの通常ビルドと全体CI判定はPR #50とIssue #51の同一SHAのコメントを確認。
- Vercel確認時、Productionはmainの8522d47。認証4変数のProduction登録を確認。秘密値とOAuthコールバックの成否は未確認。承認A・Bは別途必要。次の確認項目は[工程表](cms-production-launch-roadmap.md)参照。

## 2026-12-15　公開工程のチェックポイント（PR #50 / Issue #51）

- [公開工程表](cms-production-launch-roadmap.md)と[操作ガイド](cms-owner-guide.md)を更新。開始時にGitHubと照合した731f06dはActions 3件成功。開発は既存ブランチのみで実施。
- 28a0cb6で所有者ログアウトとJWT期限の反映、バックアップ中の編集制限、長い履歴の復元、Sanity読取障害時の静的件数表示を追加。0ff60e7で同時公開と公開後の再読込失敗を再現し修正。8f2be86で100点差替・復元後のID再確認、競合、アップロード故障、PC/スマホの画像読込検査を追加。
- 開発端末で型検査、単体34件、ローカル認証5件、合成JWT、178原本の照合、300世代の暗号化・99点目の復元中断と再試行を確認した。初回CMSブラウザ試験は12/14。取得障害と再読込後の表示件数が原因。修正後の関連5件はすべて成功。最新CIはPR・Issueコメント参照。
- 次回の最初の操作は `gh pr view 50 --json headRefOid,statusCheckRollup` 。新しい失敗があればそのログから再開。承認A前に導入候補と旧デプロイのID、OAuth設定、公開停止を照合。実本人OAuth、Sanity CORS・実送信・作品復旧、実機Safari、自動端末同期は未確認または未実装。承認A・Bとも未取得。実作品転送、merge、Production反映なし。

## 2026-12-15：公開・復元・画像転送前のデプロイ版照合を統一

- **追加発見：** 前回の`siteCommit`チェックは正式「公開」には適用されていたが、正式「復元」では省略されていた。また画像原本をSanityの公開アセットへ送る直前には、画面が現デプロイと一致するかのチェックがなかった。
- **修正：** `lib/cms/release-write-policy.ts` に公開・復元両方に適用する`isReleaseMutationOnCurrentDeployment`を追加。`app/api/owner/cms/release/route.ts`は両操作でAPI書込み前に実デプロイSHA一致を強制。GETは秘密ではないデプロイSHAを所有者だけに返す。
- **画像転送の事故防止：** `ProductionReleasePanel.tsx`は公開モードが有効でも管理画面のSHAが異なる場合、送信・公開・復元の操作を表示せず、現行デプロイとの再照合で失敗時は中断する。復元要求に`siteCommit`を同梱する。
- **回帰試験：** `tests/cms_release_write_policy.test.mjs`に公開・復元の両方が欠損/異なるデプロイSHAを拒否するテストを追加。最新HEADのCI・TypeScript・Playwrightの結果が出るまでは完了扱いしない。
- **安全境界：** PR #50はDraft。main、Vercel Production、Sanity production、既存画像原本を変更しない。所有者が別途承認するまで実Sanityへの公開/復元は禁止。次は新HEADのGitHub Actions全件結果を検査する。


## 2026-12-15 — Eternal Mode PHASE FINAL 継続：本番公開APIをfail-closedに強化

### 発見した障害
`app/api/owner/cms/release/route.ts` の公開APIが、`VERCEL_GIT_COMMIT_SHA` の環境変数が欠損した場合、公開リクエストとデプロイのcommit同一性チェックを省略していた。Productionで別の設定が揃っている場合、古いブラウザ側CMSからの公開リクエストを許すリスクがあった。

### 実装修正（開発ブランチのみ）
- `lib/cms/release-write-policy.ts` に追加の純粋な閉鎖条件を実装。`NODE_ENV=production`, `VERCEL_ENV=production`, Owner承認のCMSフラグ2件、書込トークンの存在、および **40桁のデプロイcommit SHAの存在** をすべて要求する。
- 実際の公開APIは、サイト本番側のSHAが**未設定、無効、またはリクエストと不一致のとき必ず403/409で拒否**する。従来のOwner GitHub OAuth・canonical Origin・署名済みCookie・公開元画像検査・Sanity原子処理は維持。
- `tests/cms_release_write_policy.test.mjs` に未設定・Preview・設定不備・古いcommitの拒否試験を追加。`.github/workflows/cms-unified-stage.yml` に回帰テストを登録。
- **実行済み単体テスト：** 隔離Node v22.16で `node --experimental-strip-types --test tests/cms_release_write_policy.test.mjs` 相当の同一ソース/試験を実行し2/2成功。秘密値はテスト用プレースホルダーのみ。
- **未検証：** 変更後リポジトリ全体の型検査、Playwright、GitHub Actions3ジョブは最新HEADで実行待ち/実行中。成功確定までは完成としない。

### 本番保護と残工程
- mainへのマージ、Vercel Productionデプロイ、Sanity productionの書込み、作品原本の変更は実施していない。PR #50はDraft継続。
- リリース候補の完了には、Owner認証付きブラウザCMSの実機アクセス、private下書きの別端末共有可否、Sanityの実アップロード/CORS/原子的公開・読戻し/ロールバック、PC/スマホ視覚監査が必要。Ownerの別途明示承認までは実Sanity productionへの書込みは禁止。
- **次回の最初の仕事：** PR #50最新HEADのGitHub Actions3系統を確認し、失敗があればログから修正。CIが安定するまでは小刻みな追加pushでワークフローをキャンセルし続けない。その後、正式公開の隔離ブラウザ試験と保存/復元の異常系を実装して進める。


## 2026-12-15：公開用日本語作品データ・画像説明の連携修正

### 実装で発見した問題

1. `lib/cms/public-release-reader.ts` は公開済みのCMS `WorkItem` を英語タイトル・説明・画像IDだけに縮約していた。所有者が編集した `titleJa` / `commentJa` / `alt` / `altJa` は署名済み公開スナップショットに存在しても表示側へ渡らず、画像代替文もページで無視されていた。
2. `app/ja/works/page.tsx` は旧Sanityの独立した `work` 文書だけを読み、正式な `cmsLivePointer` / `cmsRelease` と連動していなかった。元の1件のSanity作品と、CMSで承認した178作品の公開状態が食い違う設計だった。
3. トップページの `Portfolio overview` 件数は、CMS公開後でも静的 `workSeries.length`（12）を表示する仕組みだった。

### 修正

- `lib/cms/public-series-projection.ts` を追加。公開作品のみを抽出し、承認済み日英タイトル・キャプションと代替テキストを保持。ローカルファイル名・非公開作品・内部メモを除去。代表画像は表示対象の先頭作品から再計算。
- `lib/cms/public-release-reader.ts` の公開作品変換でこの純粋関数を利用。既存の静的作品データ自体は変更なし。
- `app/work-series-data.ts` の公開作品型に任意の日英メタデータを追加。`app/works/[slug]/page.tsx` は所有者承認済みaltを使い、未指定なら従来タイトルを使用（デザイン変更なし）。
- `app/ja/works/page.tsx` は、`CMS_SITE_RELEASE_SOURCE=sanity-release-pointer` を**別途所有者が承認した本番デプロイで設定した場合のみ**、検証済み公開版または安全な静的フォールバックの全作品をシリーズ別に描画。それ以前は旧表示を維持。
- `app/page.tsx` のシリーズ数を実際の公開済み系列数から表示。
- `tests/cms_public_series.test.mjs` に公開基準12系列178作品の同一性・日英情報の引継ぎ・私的データ排除・非公開作品の除外を追加。`.github/workflows/cms-unified-stage.yml` にテスト登録。

### 検証・残課題

- 変更はすべてPR #50の開発ブランチ。main、Vercel Production、Sanity production、公開画像原本を変更していない。
- **新しい公開用テストと全体Playwright / CIはGitHub Actionsの結果確認中。CI成功と実Productionの成功を混同しない。**
- 本番OAuth、実Sanityへの資産アップロード、公開/復元、本番デプロイは所有者承認待ち。
- 次セッションはPR #50の新しいHEADからCIを確認し、失敗テストがあれば修正、変更前後50画面の比較を再検証する。対象外のブラウザ型管理画面/サーバー下書きは未完成であり、引き続き実装が必要。


## 2026-12-14：追加QA — 新規プロジェクトIDと公開時検証の不整合を修正

- **再現した不具合：** 管理画面で新規プロジェクトコード `AB-` / `AB--CD` が登録可能だった一方、正式公開の `release-manifest.ts` は対応するslugを拒否する。このため、編集と保存には成功しても公開直前で失敗する可能性があった。
- **修正：** `lib/cms/project-identifiers.ts` に一貫したコード・slug検査を追加し、`Gallery.tsx` の登録前チェックと `catalog.ts` の検証を整合化。既存データ、画像、公開サイトは変更しない。
- **テスト：** `tests/project-identifiers.test.mjs` で正常値と末尾/連続ハイフン、長すぎるID等の拒否を追加。`node --experimental-strip-types --test` を隔離Node 22環境で実行して **2/2成功**。GitHub Actions `.github/workflows/cms-unified-stage.yml` に回帰テストを追加。**リポジトリ全体のtypecheck / Playwright / CI結果は未確認なので完了としない。**
- **保存：** PR #50の既存開発ブランチにコミット。main / Vercel Production / Sanity productionへの変更なし。
- **次の工程：** PR #50 HEADの最新CI・型検査・Playwrightを確認し、新規プロジェクト作成→100点登録→保存→復元→公開前審査を実ブラウザで回帰テストする。公開経路の実Sanity送信は所有者承認まで禁止。


## 2026-12-14　Issue #51　日本語 Windows での起動修正

- 実機で LTS、level、com などが命令として扱われたとの報告。旧版は日本語 UTF-8 と LF 改行を含み、実行中にコードページを変更していた。v2 は ASCII、BOM なし、CRLF に統一。GitHub の raw ダウンロードにも CRLF が残るよう対象の1ファイルだけ Git の改行変換を停止。
- 起動失敗時に英語で工程名を表示。Node の終了コードと直前のエラーを残し、キー入力を待つ。必要ソフトがない場合は公式サイトの URL を表示。既存の GitHub OAuth・所有者照合・ローカル限定設定は維持。
- GitHub Actions の Windows CMS launcher を確認。932 と 65001 の各ジョブで生ファイル、日本語と空白を含むフォルダー、失敗時の待機、模擬 GitHub CLI とローカル Git リポジトリを用いた実際の Node/Next 起動を検査する。所有者の実 OAuth は別途本人確認が必要。公開は保留。


## 2026-12-14　Issue #51 の継続記録（PR #50 は Draft）

### 基準と復旧

- 開始時の開発 HEAD は `26f46f6f08d10f82e906a41ca7c2171c170881e9`。main は `8522d471bb9b12fc6b97dcbce7ad66f13f5f0b94`。Vercel Production `dpl_8Put4ioqMt7XwxSAfU7JRu3yb63F` は同じ main の READY。認証関連5変数の対象は Production のみ。値は記録しない。Preview は閉鎖のまま。
- main の画像274ファイルを Git オブジェクトから取得し、作業ツリーの各ファイルと SHA-256 を比較。全件一致。うち公開原本178ファイルは inventory.json とも一致。public と app/work-series-data.ts は main と差分なし。掲載は静的12系列178作品。Sanity 2jvxj72p/production は public、published の series 1、work 1、imageAsset 2、cmsLivePointer 0。公開ドメインは資格情報付き CORS 登録済み。実セッションの可否は未確認。
- 本番は変更していない。開発版の不具合時は先に暗号化バックアップを確保し、当該開発コミットだけを revert する。ブラウザーのサイトデータは消さない。本番復旧は別途承認後に上記デプロイと main を照合。将来の Sanity 切替後はポインタを再読込し、直前版の ID とハッシュを確認してから該当リビジョン条件付きで復元する。応答喪失時は再送前に読取。旧原本は残す。

### 実装・検証

- `46241d2` から起動1回につき1回のログイン、サーバー側4時間期限、失効済み Cookie の拒否、別タブの終了通知を追加。引き続き Windows の GitHub CLI OAuth と数値 ID 一致が必要。開発版の認証を開放していない。
- 全系列先頭100点の選択と「*」検索、常時見つけられる比較バー、変更後の破線、比較中のID表示と1点だけ画像を戻す操作を追加。公開サイト用の overflow による固定失敗を再現し、管理室限定で修正。
- 逆順1/10/50/100点の全件 SHA-256・ID・キャプション照合、保存、再読み込み、単独復元。日英ステートメント・トップ/About/Exhibitions/Contact 各2言語、双方向スクロールを隔離 Chromium で操作。テスト用画像のみ。新規100点追加と278点暗号化保存・復元に成功。
- 画像URLで欠落していた原寸を補完。承認対象フィールドだけを送る処理を共有し、非掲載作品、原本ファイル名、対象外受領記録を除外。画像送信前の全件照合とモックでの拒否・容量超過・通信断・再開・不一致検出。初回公開競合時にポインタ作成を失敗させ、直前版不整合と復元失敗の再試行をテスト。
- 開発環境からの公開サイト直接取得はネットワーク制限、Sanity 直接読取のブラウザ試験もローカルでは失敗。実データは接続済み Sanity と Actions で照合。Windows ご本人の OAuth、実スマホ接続、実 Sanity 書込・公開・復元は未実施。Windows 専用の localhost は他の端末から使えない。実公開用スイッチは無効。継続時も無承認で変更しない。

- 中間版 `46241d2` の [Actions 認証・CMS・本番比較](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49226553843) は認証5件、CMS 11件とビルドに成功。PC/スマホ50画面で有意差分0。[一括操作の回帰](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49226553916) も成功。後続変更では起動フォーム用の乱数と Cookie 署名鍵を分離し、送信モックと日英8ページのテストを追加。再開時は PR #50 の最新 HEAD の両 Actions を確認すること。


### 追加セキュリティ修正：未認証の開発サーバーから管理画面を開けないよう制限

- GitHub本人確認付きのWindowsランチャーは従来どおりOwner数値ID + HMAC Cookie必須。**開発リポジトリをcloneして単に `npm run dev` しただけでは管理画面を開けない**よう、`lib/require-editor.ts`の「未認証のローカル開発許可」を**明示的なCI専用フラグ`CI=true`＋`CMS_ISOLATED_QA_MODE=synthetic-ci`＋ループバック**に限定。
- CI用Playwrightと既存のポート3047ポートフォリオレビューのみ、隔離された合成画像の自動試験に限りこの経路を使用。本番・Vercel Previewでの閲覧、Sanity productionへの書込みは引き続き不可能。
- 対象コミット：`6a5e15712756d339bd5ff0730583a0d432267e0a`／`7b33816a94e683b9f94b91a3b8cc6f05d8156615`／`e2104bc57b37ed000cd3eb4cd4293a40fd952091`。変更後のActionsの成功状態をGitHubで確認すること。


## Issue #51 — 2026-12-14（Eternal作業セッション）：WindowsのChromeから本物のCMSへ入る安全な仕組み

**解決した開発課題：** これまでの写真・全ページ比較のオフラインHTMLは閲覧専用であり、所有者本人が実際に写真や日英文章を保存する導線がなかった。既存の認証制限を維持したまま、**GitHub CLIのブラウザOAuth→本人の数値ID照合→同じPCだけのNext.js編集室**をワンクリックで起動するコードを追加。

- 起動ファイル：`start-masumi-cms.cmd`。WindowsのGit、Node.js LTS、GitHub CLIがない場合は**無料の各公式インストールページを開き処理中断**。ログインが必要な場合は`gh auth login -h github.com -p https -w`でGitHub正規認証。本人認証後に開発ブランチを`%LOCALAPPDATA%\MasumiShioharaCMS\site`へ安全にclone/fast-forwardし、コード編集なしでChromeを起動。
- ローカル起動：`scripts/start-owner-cms.mjs`はGitHubの**数値ID `284662536` をOAuthで照合**し、Next.jsを`127.0.0.1:3015`だけにバインド。Sanity productionの書込環境変数・認証情報をプロセスへ持ち込まず、公開操作のスイッチも無効。PC版の編集画面`/ja/kanri-demo/visual/batch`を開く。
- ローカル認証：`lib/owner-local-policy.ts`、`lib/require-editor.ts`、`app/api/owner/local-login/route.ts`、`app/api/owner/local-logout/route.ts`。ランチャーが生成する256-bit乱数を**URLやブラウザ履歴に含めず、一時的な同一サイトのPOSTフォーム**で送信。本人確認済みのローカル起動時に限り4時間のHttpOnly/SameSite=Strict署名Cookieを発行。無権限アクセス・Vercel Preview・Productionでのローカル経路は拒否。ログアウトでCookieを無効化。**Production側のGitHub OAuthとPreview 404は維持**。
- **発見して修正した重大な実ブラウザ不具合：** 初版のブートストラップ画面は`Referrer-Policy: no-referrer`により、実Chromiumのフォーム送信時`Origin: null`になり、厳格なOrigin照合で403ではなく404として拒否された（CI`49221241056`に実記録）。ブートストラップURLには秘密が含まれないため、起動側の不要なReferrer-Policyだけを外し、**サーバー側の厳格なOrigin照合は一切緩めず再テストで修正を確認**。
- **最新のコード検証：** commit `4ff8e938a04351d112002c9e39d0e26aa890f2ce`で[無料CMS/HMAC/ローカル実ブラウザ認証・10 CMSブラウザ・50画面一致 — SUCCESS](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49222025656)と[100点一括登録・PC/スマホ編集回帰 — SUCCESS](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49222025643)。ローカル認証の**Playwright 4件成功**（未認証404、偽Origin/鍵拒否、本人Cookie発行と実際のキャプション編集・保存・再読み込み、実ブラウザでの自動POSTとログアウト）。サーバー認可ユニット3件成功。従来CMSブラウザ10件成功、公開版ユニット10件成功、既存ギャラリー/認証ユニット9件成功。PC/スマホ各25ルートの**全50画面で有意差分0**。ソースコードのProductionへの反映は一切なし。
- **表示・テスト証拠：** [最新GitHub Actions ZIP](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49222025656/artifacts/16721282271)。`test-results/local-owner-real-cms.png`は認証Cookieがある隔離ブラウザで**実際のキャプションを保存・再読み込み・全ページ比較して撮影**した証拠。Windows実機GitHubログインそのものはまだ未実行。
- **オーナー向け手順：** `docs/owner-local-access-windows.md`。Windows用CMDを一度ダウンロードし、ダブルクリック。全操作がPC内のローカルIndexedDBであり、本番公開はしない。元画像の色・構図・解像度は変更しない。暗号化バックアップを外部へ保存することは引き続き推奨。

**未完／最終承認待ち：** ご本人のWindows Chromeでの実際のGitHub CLI OAuthログインと編集画面起動、実機Safari/iPhoneからの編集（ローカル専用方式ではアクセス不可）、Sanity productionへの実画像アップロード・本番公開・復元およびProductionデプロイ。**これらを完成済みと報告しない。main/Production/Sanity productionは未変更でDraft PR #50を維持。**

**次セッションの開始操作：** Issue #51・PR #50・本ファイルを再読。最新のテスト結果を確認した後、所有者に`start-masumi-cms.cmd`のダウンロードだけを1操作として示し、実機ログインの状態に応じて1画面1操作ずつ検証する。本人承認なしにmainへマージ・本番へデプロイしない。


## Issue #51 — 2026-12-14：開けないSandbox Desktopに依存しない実画面確認

- **見つかった不具合：** 以前の管理画面PC・スマホ画像は内部プレビューが「ページを取得中…」の状態で撮影され、全ページ視覚確認の証拠になっていなかった。
- **実装修正：** `tests/cms_stage_browser.spec.mjs`でiframe内のタイトル・作品画像の自然幅・読み込み完了を確認したあとに撮影。「変更前後を比較」ボタンを実際に押し、PC/スマホの2画面比較も撮影。commit `928175ee7f69381fa31617cb231c295aa6942a26`。
- **本人のための代替確認画面：** `scripts/build_cms_visual_review.py`で本番25ページ×PC/スマホ＝50フルページと開発版の同じ50ページ、さらに管理画面の通常・比較PC/スマホ4画像を、**1つのオフライン`artifacts/cms-review/index.html`** に統合。各ページ・PC/スマホ・管理画面/比較を選択して閲覧できる。ZIP内の100枚を個別に探す必要はない。**これは閲覧専用で、実編集用の管理画面にはならない。**
- **CI結果：** [無料CMS・暗号化バックアップ・10ブラウザテスト・50ページ比較・HTML生成 SUCCESS](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49214393536) ／ [100点一括変更・モバイル回帰 SUCCESS](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49214393507)。テスト対象コードcommit `7340d5c243a00a75362db9a858594b52eb3c2077`。
- **実画面のZIP：** [GitHub Actions artifact](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49214393536/artifacts/16718008164)。中の`artifacts/cms-review/index.html`をChromeで開いて確認する。ChatGPTからは同じHTMLを添付ファイルの直接ダウンロードリンクとして提供できる。
- **旧Sandbox状況：** `mcp-desktop-81295007d570ed8b-s1`は読み取り専用の照会で`stopped`。セッション型Sandboxを恒久管理画面アドレスとして案内しない。本人が開けなかった唯一の原因と断定しない。新しい有料資源の起動や認証緩和は行っていない。
- **安全性：** `main`、Vercel Production、Sanity production、公開178画像原本は未変更。PR #50はDraft継続。
- **未達成：** 所有者本人がChromeで**本当のCMSを認証付きで直接開き、その場で作品を編集する恒久的導線**。オフラインHTMLはその代替ではない。実Sanity公開/復元・Owner OAuth/CORSは承認待ち。
- **次に行う作業：** Issue #51/PR #50と本チェックポイントを確認後、認証を維持したまま本人が直接管理画面を操作できる非公開のアクセス経路を設計・検証する。本人の承認なしにProductionを書き換えない。


最終更新：2026年12月14日 JST  
作業ブランチ：`feat/issue47-unified-sanity-stage-20261214`  
Draft PR：[#50](https://github.com/masumishiohara/masumishiohara-site/pull/50)  
親Issue：[#47](https://github.com/masumishiohara/masumishiohara-site/issues/47)

## 絶対的な境界条件

- **main・Production・Sanity production・178点の作品原本を変更しない。** 一連の開発はDraft PR #50のみ。
- 無料Sanityのデータセットは公開状態なので、**未承認の写真や文章を絶対にアップロードしない。** 現在のSanityには既存1系列・1作品しかなく、公開サイトの12系列・178作品は静的なGitHubソースが基準。
- 編集下書きはIndexedDB（ブラウザ内：**それ自体は暗号化されていない**）。写真原本と日英文章・履歴の外部バックアップはパスフレーズ付きAES-256-GCMファイル`.mscms`を端末にダウンロードする方式。
- `/api/owner/cms` と `/api/owner/cms/upload` のPOSTは常に403。別の**正式公開専用API** `/api/owner/cms/release` も**所有者の別途最終承認があり、本番サーバーで4つの設定が揃うまで403**。現在のProductionには設定していない。
- 書き込み用認証情報を公開JS・GitHub・ログに含めない。既存OAuth認証・canonical host制約とVercel Preview 404を解除しない。
- PR #48と#49を個別にmainへマージしない。一本化はPR #50だけを基準とする。

## 既存管理画面を引き継いだ機能

- [x] 12系列・178作品と将来の100点以上の作品を扱う**単一の管理画面**：`/ja/kanri-demo/visual/batch`。
- [x] 1/10/50/100点登録、一括画像差し替え、ID/ファイル名照合、誤差し替え防止、ドラッグ＆ドロップ、並び替え、シリーズ間移動、複製、非公開切替。
- [x] 5列TSVによる日本語/英語タイトル・キャプションの一括編集、ページ文章・ステートメント編集。
- [x] **ページ全体**のBefore/After、PCとスマホ表示、作品クリック選択。変更前後の写真を別の生成画像に置き換えない。
- [x] 6.5秒後の自動IndexedDB保存、手動一括保存、履歴・競合検出・復元。
- [x] **既存178枚（約183MB）を含む原本バックアップ**。さらに100枚の合成画像を一時的に追加して全278枚のバックアップ・復元をブラウザ上でテスト（合成画像はテスト内限定、実サイトでは使用しない）。改ざん・誤パスフレーズ拒否、ロールバック、漏洩するPOSTがないことを検証。
- [x] サイトの公開前に作品・シリーズ・文章の差分一覧を表示し、端末内に審査用JSONを書き出せる。

## 今回追加した「正式公開・復元」の開発成果

- [x] **安全な模擬公開** `browser-release-simulator.ts` と `FreePublishPanel.tsx`：
  - IndexedDB専用の公開版スナップショット、単一ポインタ、楽観的revision検査。
  - 画像全件SHA-256を検証してから公開相当のポインタを切り替える。
  - トランザクション途中失敗を意図的に注入し、元の公開版が変化しないことを確認。
  - 直前に正常だった版への復元・再読込後の保持。
  - **Sanityへは何も送信せず、本番データは変更しない。**
- [x] `lib/cms/release-manifest.ts`：公開用カタログのSHA-256・作品ID・シリーズID・参照画像の厳格な検査。**非公開作品の説明と画像は公開版に一切含めない。** 178既存IDを損なう削除・非公開設定は安全上拒否。100新規作品のアセット承認をテスト。
- [x] `lib/cms/release-service.ts`：単一のimmutable公開版とSanity上の参照ポインタを**1トランザクションで変更**する設計、同時公開競合拒否、以前の版へ戻すAPI。
- [x] `lib/cms/sanity-release-repository.ts`：オーナーが明示的にProduction設定を許可した場合のみ利用可能なサーバー書込用adapter。トークンはserver-only。
- [x] `sanity/schemas/cmsRelease.ts`・`cmsLivePointer.ts`：自動生成・読取専用表示スキーマ。既存作品に破壊的変更はない。
- [x] `lib/cms/public-release-reader.ts`：オーナーの公開切替以前は**常に178作品の静的サイト**を返す。公開切替後に署名・整合性が一致するimmutable公開版だけを配信し、破損の場合は元の静的サイトへ安全にフォールバックする。
- [x] `app/api/owner/cms/release/route.ts`：所有者OAuth、canonical Origin、厳密な承認フレーズ/文書SHA、revision、デプロイSHAの照合。公開・直前版への復元のいずれも**実本番承認までは403**。
- [x] `lib/cms/approved-asset-check.ts` と `owner-approved-assets.ts`：Sanityの公開画像ID(SHA-1)・元ファイルSHA-256・ピクセル寸法・バイト数を照合。未発表・非公開画像は送信対象から除外。Vercel Function本文上限を避ける**Sanityへの直接アップロード**をOwner承認後だけ実行するコードを用意。**実Sanity・CORS・OAuthでの直接転送は未実施**。
- [x] `ProductionReleasePanel.tsx`：実際の暗号化バックアップを取った状態・保存済み内容・全ページ比較・同意・公開対象SHA下8桁入力が揃わなければ送信しない。復元も明示的な確認語が必要。**現在の公開用UIは無効。**
- [x] `lib/cms/page-copy-transform.ts` と17件のページのSS​​Rラッパー：下書きの`from/to`文章を、ビジュアル編集画面と同じDOM順序キー・元文章を照合した場合だけ**サーバー描画時に置換**。対応しない箇所があれば部分置換せず元のページを表示。公開版が無効な場合、元のHTML・写真・ページ構成を保護。
- [x] 作品一覧、個別作品ページ、ホーム、アーカイブから、**別途承認済みの公開版**を任意に読み込む仕組み。新規プロジェクトもHome下部／アーカイブ／一覧ページに掲載可能な設計。

## 実施したテストと記録

- 従来の無料CMS Playwright **7/7成功**：下書き、178点の原本バックアップ、誤鍵・改ざん拒否、復元、5列TSV、自動保存、認証境界。
- 今回追加：**178点の画像原本照合＋ローカル公開／故障注入／ロールバックのブラウザテスト成功**。別途、**新規100点のテスト画像を登録し、合計278画像の暗号化バックアップ・復元を成功**。
- 今回追加：**正式公開APIの許可前403、実ページ47点の公開状態維持**のブラウザテスト成功。
- Node/esbuild **公開版署名・一括100新規点・atomic rollback・非公開作品の除外・Sanity原本メタデータ照合・サーバー側文章置換**の単体テスト **10/10成功**。
- 既存の静的モデル＋GitHubオーナー認証 **9/9成功**（前回）。型検査 `npx tsc --noEmit --incremental false` は最新開発中ブランチで成功。
- **実Productionの全25ルート×PC/スマホ=50フルページをリードオンリーで撮影**：HTTP200 50件、画像読込失敗0件。 `scripts/capture_cms_production_baseline.mjs` と `artifacts/cms-live-baseline/manifest.json`。GitHub Actionsではスクリーンショットをartifactに保存。
- 全ページの見た目と画像の保護を比較する追加スクリプト：`scripts/compare_cms_baselines.mjs`。本番と開発ビルドで画像・レイアウト・表示一致を比較する。
- **2026-12-14 実測（ローカルproductionビルド）：** 実サイト25ルート×PC/スマホ=50枚と、開発ブランチのproductionビルドを同じ条件で撮影し、`scripts/compare_cms_baselines.mjs`でページ全体を比較。**50/50件すべて有意な画像差分0件・レイアウト高さ完全一致・画像読込エラー0件**。スクリーンショットのファイルバイナリSHA-256が一致するとは限らないため、ピクセル・表示寸法を評価。結果は`artifacts/cms-comparison/report.json`（開発環境）に記録。
- **本番相当のNext.js 14.2.5ビルドが成功。** 4GBの小型開発サンドボックスで並列ビルド時にVMが再起動したため、`next.config.js`の`experimental.cpus:1`と`NODE_OPTIONS=--max-old-space-size=2048`を用いて再試行し成功。Productionデプロイなし。
- CI: `.github/workflows/cms-unified-stage.yml`（無料CMS+公開版mockテスト+50実画面キャプチャ）と `.github/workflows/bulk-review.yml`（100点一括追加、約60ルート表示とBefore/After）。**最新headでのCI結果は最終確認して更新すること。**

## 未検証・最終承認待ち（完成と称してはいけない）

1. **Production上の本人GitHub OAuthを使った管理画面からの実画像アップロード**：Sanity FreeでOwner Cookieを使う直接アップロードにはSanityのCORSでcanonical Origin+credentials設定が必要。未確認であり、実写真は送らない。
2. **Sanity productionへの実際の原子公開・読戻し・復元**：実データに触れない制約のため未実施。モックによる故障注入テストは通過。
3. 実公開後のSEO/Meta画像、全対応ページの目視確認（SSR本文とReact DOM index照合が不一致の箇所は元ページを表示するため要確認）。
4. 実機Safari、モバイル端末での動作確認、所有者本人による全ページ確認。
5. 元の178点の写真原本には何の変更もないが、CMS内で既存IDを非公開にすることは公開前検査で現在拒否する。意図的な公開対象縮小は将来別の所有者承認を要する。
6. browser IndexedDBは暗号化されておらず、秘密情報は機器共有に適さない。オーナーの実機でバックアップとアカウント保護を確認する。
7. 失敗時に配信を停止するため、APIの実行権限切替、正式リリース用CORS・書込トークン設定、Production適用は別の最終工程とする。

## 自律的な継続手順

1. Issue #47、Draft PR #50、このファイルと`docs/cms-owner-guide.md`を読んでから継続。
2. Branch `feat/issue47-unified-sanity-stage-20261214`を読み、**最新head SHAをGitHubで確認**。mainは触らない。
3. `npm ci`、`npx tsc --noEmit --incremental false`。
4. `npm install --no-save --no-package-lock @playwright/test@1.66.0`、`npx playwright install chromium`。
5. `npx playwright test -c playwright.cms.config.mjs --workers=1`（暗号化278点と模擬公開＋サーバー公開ゲートを含む）。
6. `npx esbuild tests/cms_release.test.mjs --bundle --platform=node --format=esm --packages=external --outfile=tests/.cms-release-test-bundle.mjs && node --test tests/.cms-release-test-bundle.mjs`。生成したbundleを削除。
7. `node --experimental-strip-types --test tests/cms_stage_plan.test.mjs tests/owner_auth_guard.test.mjs`。
8. `npm run build` は**`next dev`を停止してから**。同じ`.next`を同時に使用するとJS・CSSの404が発生する。
9. CIの最新2ジョブを確認し、失敗があればログを読み**再現→修正→再テスト**。成果をコミット、PR #50とIssue #47を更新。
10. **最後のOwner承認なしに本番マージ・Vercel Productionデプロイ・Sanity production書込み・未発表作品アップロードを実行しない。** PRはDraft維持。

## 絶対禁止

画像の色調変更・圧縮・クロップ、別の生成画像への置換、安っぽい額装、本番サイト巻戻し、mainへの直接コミット、Sanity公開データセットに未公開作品を配置すること、有料プラン契約、シークレット露出、本番認証緩和。
