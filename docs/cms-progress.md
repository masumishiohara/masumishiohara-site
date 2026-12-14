# Issue #47 — Sanity Free統合CMS 開発チェックポイント

更新日：2026-12-14（日本時間）  
統合ブランチ：`feat/issue47-unified-sanity-stage-20261214`  
Draft PR：[#50](https://github.com/masumishiohara/masumishiohara-site/pull/50)  
親Issue：[#47](https://github.com/masumishiohara/masumishiohara-site/issues/47)  
過去の別実装：PR #48 / PR #49（単純マージしない）

## 重要な無料プラン運用方針

- Sanity Freeには**Privateデータセットがない**ため、未公開の写真、文章、キャプション、下書き履歴をSanityへ送らない。
- 非公開の編集は所有者のブラウザ内IndexedDBに保存。**IndexedDBの保存内容自体は暗号化されない**ので、端末の利用者権限とバックアップ管理は必須。
- 写真原本、追加原本、日英文章、プロジェクト、保存履歴はAES-256-GCMによるパスフレーズ付き`.mscms`ファイルに暗号化して保存・復元できる。
- 発表前の下書きはSanity Freeの公開データセットへ絶対に登録しない。サーバー側 `/api/owner/cms` / `/api/owner/cms/upload` **全POSTは403で拒否**。GETの公開済みSanity監査だけを許す。
- 現在公開中の作品ページはGitHub静的データが中心（12系列・178作品）。Sanity productionは1系列・1作品（`MS-BG-001`）だけ。Sanityに全178点が入っていると誤認しない。
- Production、main、既存作品、Sanity productionには一切書き込まない。実公開機能はユーザー承認まで実装検証の対象外として明示する。

## 実際に実装した機能

- [x] PR #49の視覚的な一括作品管理UIを引き継ぎ、PR #48の5列（日英）TSV一括編集を統合。管理画面を重複させない。
- [x] 既存12系列178点の選択、1/10/50/100点の画像登録、並び替え、移動、複製、非公開、編集前後の全ページ比較（PC・スマホ）、本文変更を維持。
- [x] 管理画面で一括保存・履歴・復元に加えて、操作から6.5秒後の**IndexedDB自動保存**を追加。保存エラーは同じスナップショットで無限再試行しない。
- [x] `encrypted-backup.ts` に、PBKDF2-SHA-256（31万回）＋AES-256-GCM（各ブロック独立 nonce/AAD）のバックアップ生成・検証・原本込みの復号・ブラウザ内のトランザクション復元を実装。
- [x] 保存した既存原本と新規原本のSHA-256を検証し、圧縮・変形なしにバックアップファイルへ収録。復元は全件認証・一致確認が終わる前にIndexedDBへ書かない。
- [x] バックアップ復元前の状態をリカバリー用スロットに保持し、ブラウザから取り込み前に戻せる機能を実装。
- [x] `free-release-plan.ts` と `FreePublishPanel.tsx` に、作品・シリーズ・ページの変更前後差分を**ブラウザ内だけで生成**する確認画面を追加。
- [x] 差分のローカルJSONエクスポート（公開用ではない）。ユーザーによるチェックと保存済み下書きが必要。**画像原本の外部転送はしない。**
- [x] 不要になった有料Privateテスト用のUI・Sanityステージング書込みサービス・スキーマを削除。
- [x] Sanity productionは書込トークンを使わない**公開済み件数の読み取り専用監査**に限定。
- [x] GitHub OAuth・管理画面の保護、既存トップ画像専用管理室を維持。

## 検証の実績と未検証

- 旧PR #49の全面ブラウザ回帰：100点登録/比較などに成功した記録がある。統合以前のものは統合版の成功と区別する。
- **無料プラン版Playwright/Chromium 7/7成功（2026-12-14、約1.4分）**：一括管理画面、全Sanity POST拒否、公開データの読取専用監査、5列TSVとローカル公開差分、パスフレーズ制約、**178点の写真原本入り約183MB暗号化バックアップ**、誤パスフレーズ・改ざん拒否、正常復元と取込前へのロールバック、6.5秒後の自動保存とリロード復元を実ブラウザで確認。暗号化バックアップの操作中に未承認のPOST送信がないことも確認。
- **静的モデル5件＋既存オーナー認証4件＝計9/9成功**。ローカル型検査 `npx tsc --noEmit --incremental false` とNext.js 14.2.5の `npm run build` も成功。
- PR #49由来のPortfolio全ページブラウザ回帰は、追加された自動保存が先に完了した結果、従来テストが「手動の一括保存ボタンは常に押せる」と誤認して失敗。自動保存が起きた場合にも一時的な未保存の変更を作って保存失敗を検証するようテストを修正し、GitHub Actionsで再試行中。未成功の段階では完成扱いにしない。
- CIワークフロー：`.github/workflows/cms-unified-stage.yml`（無料モードの実ブラウザ暗号化バックアップ検査を含む）、`.github/workflows/bulk-review.yml`（ページ全体の表示検査を引き継ぐ）。
- **未検証／未完成**：本番OAuthを利用した所有者操作、実機Safari、Sanity productionの承認後公開・ロールバック、全178点のSanity移行、ユーザー本人の画面確認。Freeの本番公開は実装未完であり、完成と報告しない。
- 必要なブラウザテストは所有者の実際の未公開データを使わず、隔離テストの合成画像・文章を使用する。

## 次回再開手順

1. Issue #47と Draft PR #50 を読み、必ず現在の `docs/cms-progress.md` を確認する。
2. ブランチ `feat/issue47-unified-sanity-stage-20261214` をcheckoutし、最新SHAを記録する。Productionのmainには直接コミットしない。
3. `npm ci` と `npx tsc --noEmit --incremental false`。
4. `npm install --no-save --no-package-lock @playwright/test@1.66.0`、`npx playwright install chromium`。
5. `npx playwright test -c playwright.cms.config.mjs --workers=1`。安全なローカル開発で暗号化のフルブラウザ試験、改ざん拒否、復旧を確認。
6. `node --experimental-strip-types --test tests/cms_stage_plan.test.mjs`（静的ID/参照モデル検査）と既存のオーナー認証試験を実行。
7. `npm run build` の際は**next devと同時に同一.nextディレクトリを使用しない**。前回のCSS/JS 404は同時実行による開発環境の干渉が原因だった。
8. 最新のGitHub Actions結果とフルページPC/スマホ画面をPR #50へ添付し、失敗があれば再現・修正・再テスト。
9. Sanity Freeの**承認済み作品だけを登録する出版フローと本番配信切替**は別工程として安全設計する。承認なしにproductionへ一切書き込まない。
10. ユーザーが完成した管理画面全体を確認するまでは、Draft PR #50をmainへマージしない。

## 禁止事項

未発表の画像・説明文・ローカルバックアップをGitHubやSanity Freeの公開データセットに保存しない。作業用の仮画像をユーザーの実作品と混同しない。暗号化パスフレーズをログや環境変数に保存しない。勝手な画像クロップ・色調変更をしない。認証制限を緩和しない。有料サービスを契約しない。
