# Issue #47 統合CMS開発 — 継続作業チェックポイント

更新：2026-12-14（JST）  
統合ブランチ：`feat/issue47-unified-sanity-stage-20261214`  
Draft PR：[#50](https://github.com/masumishiohara/masumishiohara-site/pull/50)  
親Issue：[#47](https://github.com/masumishiohara/masumishiohara-site/issues/47)  
参照PR：[48](https://github.com/masumishiohara/masumishiohara-site/pull/48) ／ [49](https://github.com/masumishiohara/masumishiohara-site/pull/49)

## 採用方針

- PR #49の管理画面（`app/ja/kanri-demo/visual/batch`）を**唯一の管理UI**として採用し、新しい統合ブランチの開始地点とした。
- PR #48の優れた点である日本語・英語の**5列TSV一括編集**機能を既存の3列編集と互換性を持たせて取り込んだ。
- 既存のトップ画像専用管理画面を維持し、本番の作品・デザイン・コードの変更は行っていない。
- PR #48 / PR #49 を単純マージして二重の管理画面を残すことはしない。PR #50もDraftのまま。

## データの照合（本番への読取りのみ）

- GitHub静的作品：12系列・178作品、元画像178点を維持。PR #49の既存監査は画像ファイル・作品ID・全ページ比較を含む。
- 公開Sanityデータ：1系列・1作品（`MS-BG-001`）。178作品全件はまだSanityに移行されていない。
- Sanity projectId：リポジトリの既存設定を利用。dataset `production` への**読取専用**アクセス。
- 管理画面のSanityセクションからも読取専用の監査結果を確認できる。**本番Sanityへの更新コマンドは存在しない。**

## TASK 1 — 統合

- [x] PR #49を基本実装として統合用ブランチ作成
- [x] 元の認証保護とトップ画像専用編集を保持
- [x] PR #48の一括TSV日英4フィールド編集を採用
- [x] GitHub Draft PR #50作成
- [ ] PR #49の全回帰テストを新しい統合ブランチで最終確認

## TASK 2 — Sanity連携

- [x] 既存Sanityのスキーマを拡張（既存ドキュメントの削除なし）。
- [x] 178作品からSanityへのドキュメント投影と作品ID・キャプション・画像参照の検証。
- [x] 元画像を厳密に許可された既存URLからSanityの**隔離データセット**へ移行するAPIを実装。
- [x] 新規JPEG/PNG/WebPの隔離テスト用アップロードを実装（Vercel標準の4MB制限内）。
- [x] 隔離Sanity向け下書き一括保存（トランザクション、revision照合）、読み戻し、隔離環境だけへの公開相当、履歴復元を実装。
- [x] API認証に既存GitHub OAuthポリシーを再利用、POSTには同一Origin検証と管理用ヘッダーを要求。
- [x] 本番のURL/データセットへの書き込みを明示的に禁止。
- [ ] **実際の別Sanityデータセットに対する書込み・再読込・公開相当・復元のE2E**。現状は `SANITY_CMS_STAGE_DATASET` と `SANITY_CMS_STAGE_TOKEN` が未設定のため、書き込み経路は503で閉鎖。
- [ ] 4MB超の新規画像アップロード方法を完成させる（Sanity Studioを通じたオーナー認証付き直接転送等）。
- [ ] 全178点のSanityアセットを実際に移行・照合する。
- [ ] 実公開の承認フロー・バックアップ・可逆的な配信切替は未実装。

## TASK 3 — 統合管理UI

- [x] 一つの管理画面で大量画像・文章・シリーズ・全ページ比較・履歴機能を維持。
- [x] Sanity監査・移行検証・画像転送・隔離下書き・テスト公開・復元を画面下部へ統合。
- [x] 自動判定で本番Sanityの有効な書き込み先がない場合は操作を無効化。
- [ ] 隔離Sanityを使ったUI保存・読込みの実動作は未検証。
- [ ] 使いやすさの本人レビュー。

## TASK 4 — 自動検証

- [x] `node --experimental-strip-types --test tests/cms_stage_plan.test.mjs`：4/4 成功（178点、100点追加、重複、欠損、アセットID）。
- [x] Chromiumでオーナー専用管理画面、Sanity本番監査、Origin拒否、重複ID・未設定時の保存拒否を検証。React起動前のクリック消失を検出・修正。
- [x] PR #49には既存の100点一括画像登録と60画面のスクリーンショット検証がある。
- [x] 新規CI `.github/workflows/cms-unified-stage.yml` を追加。
- [ ] 新規CIと既存の `Portfolio browser review` が統合ブランチで最終成功することを確認。
- [ ] 隔離Sanityに対する実際のCRUD/公開相当/復元テスト。
- [ ] 実機Safari・本人のGitHub OAuthでの本番相当認証テスト。

## TASK 5 — 提出

- [x] GitHub Draft PR #50にコードを保存。
- [x] PR #49で保存済みのPC・スマートフォン・全体比較・100点追加の視覚的資料を引き継ぐ。
- [ ] 統合版のテストスクリーンショットをCI artifactに保存・確認。
- [ ] 安全に本人が操作できる画面の確認。
- [ ] 本番反映は**未実施／所有者承認待ち**。

## 既知の技術的制約・事故回避

- Vercel Functionsの標準リクエスト本文にはサイズ制限があるため、**今回の新規写真転送は1ファイル4MiBに制限**。元写真を勝手にリサイズ・再エンコードしない。
- 178点の元写真は独自ドメイン上の公開原本をSanityへURLから取り込む方式を実装。アセットIDの寸法とGitHubに登録された画像インベントリを照合し、一致しないものは拒否。実転送テストは未実施。
- Productionの管理画面は既存認証条件に従い、Vercel Previewでは404のまま。動作テストは隔離したローカル開発環境で実施。
- ローカルでは `npm run build` と `next dev` を**同じ .next に対して同時実行しない**こと。前回CSS/JSが404となるのはこの開発環境干渉で、公開サイトの不具合ではない。
- 隔離データセット名は `cms-stage-` で始まるものだけを許可し、`SANITY_CMS_STAGE_DATASET` / `SANITY_CMS_STAGE_TOKEN` をサーバー側で安全に設定する必要がある。\n- Sanityで「テスト公開」を行っても**Productionやmasumishiohara.comは変更されない**。実サイトがSanityから配信されるようになる配信切替は、データ完全移行とレビュー後、所有者承認が必要。

## 再開手順

1. `git checkout feat/issue47-unified-sanity-stage-20261214` して PR #50 と本ファイルを読む。
2. `npm ci`、`npx tsc --noEmit --incremental false` で型検査。
3. `node --experimental-strip-types --test tests/cms_stage_plan.test.mjs`。
4. `npm install --no-save --no-package-lock @playwright/test@1.66.0`、`npx playwright install --with-deps chromium`。
5. **開発サーバーを停止し .next を初期化した上で** `npx playwright test -c playwright.cms.config.mjs --workers=1`。
6. `npm run build` を単独で実行。静的生成時のSanity外部アクセスが不調なら原因を調査し、未検証と区別。
7. PR #49の `bash scripts/review47.sh` と既存CIを確認。PC/スマホ、実ページ全体の写真を比較。
8. 安全な隔離データセットの設定がある場合のみ、178点元画像→Sanityへのテスト転送→下書き保存→読み戻し→隔離公開→復元を検証。**本番データの更新やPRマージは行わない。**
9. 機能追加・テストごとに作業ブランチへコミットし、PR #50で成果・成功/失敗/未検証を更新する。
