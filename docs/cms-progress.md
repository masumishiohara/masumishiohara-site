# Issue #47 — CMS実装の再開チェックポイント

更新：2026-12-14（JST）  
ブランチ：`feat/issue-47-bulk-cms-20261214`  
Draft PR：[#48](https://github.com/masumishiohara/masumishiohara-site/pull/48)  
対象Issue：[#47](https://github.com/masumishiohara/masumishiohara-site/issues/47)

## 達成状況（このPRは未完成）

- **公開サイト・main・Sanity productionには変更なし。** 本PRは作業用ブランチ上のみに存在。
- `app/work-series-data.ts` の既存データから12系列・178作品を読み取り、閲覧と選択ができる管理画面を新規追加。
- 新URL：`/ja/kanri-demo/bulk`。本番では既存のオーナーGitHub OAuth認可条件を満たす場合のみアクセスできる。Previewや認証未設定は404。ローカル開発では既存方針に従ってアクセス可。
- 複数の写真をドラッグ＆ドロップまたはファイル選択で一括追加／作品ID一致で差し替え。全12系列をまたぐ100点の一括差し替えに対応し、ID重複・不一致は拒否。
- 対象画像・タイトル・日本語／英語キャプション、シリーズ説明の編集。作品の複数選択、複製、順序移動、シリーズ間移動、非公開設定。
- **実際の公開作品ページのHTMLを読み込んで**変更前後をページ全体で比較する機能（静的 `/works/[slug]` レイアウト対象）。PC/スマートフォン幅、日英表示を切替。左右スクロール同期。
- IndexedDBにローカル下書き（写真Blob含む）を一括保存し、直前の保存履歴を最大5件保持して復元。
- PlaywrightのCI構成と7件のブラウザテストを新規追加。
- 静的型検査 `npx tsc --noEmit --incremental false`：成功。
- `npm run build`：成功（Next.js 14.2.5）。
- 既存のオーナー認証ポリシー試験：4/4 成功。
- 元作品 `public/gallery` について読み取り専用SHA-256検査：12シリーズ・178画像・178個のユニークなファイルハッシュ、欠損・ファイル内容の完全重複なし。
- 日本語画像表示を読めるよう、CIへ `fonts-noto-cjk` のインストールを追加。
- **Playwright実ブラウザ最終15件すべて成功（2026-12-14 JST、Chromium 160 / Playwright 1.66.0、実行約90秒）**。1・10・50・100点の一括追加／下書き保存／リロード復元、**6シリーズを横断する100点一括差し替え**、PC/スマホの実ページ全体比較、左右スクロール同期、日英プレビュー、表形式TSV一括文章編集、非公開、並べ替え、新規プロジェクト作成、履歴復元、未保存編集の取消、異常画像拒否、作品ID不一致時の誤置換防止、通信エラーからのプレビュー復旧を実ブラウザで検証した。初回7件中2件でIndexedDB読み込み競合を発見→修正して解消後、最終15/15を再テストした。

## 未完成・誤認しないこと

- **公開機能は未実装**。画像や文章はローカルの下書きにしか保存されず、公開サイト・Sanityに送信されない。公開済みの作品管理システムが完成したわけではない。
- Sanity production上の実際の登録作品数やデータの移行元／連携範囲は未調査。現時点の12/178はコードの静的定義。
- Sanityへの安全な下書き同期・公開承認、画像アセットの再利用、携帯実機、サイト全体の横断プレビュー、メディア画像のエクスポート、数百点の性能最適化は残る。
- 現在のページ比較は `/works/[slug]` の実ページHTMLを基にローカル下書きを注入したもので、本番Sanityへの反映結果ではない。
- CSSや既存写真を上書きしていない。写真の原本はブラウザー内にBlobとして保持するのみ。

## 再開手順

1. PR #48 と Issue #47、上記の未完事項を確認する。新しい追加説明書で上書きせず、実装とテストを続ける。
2. ブランチをcheckout。依存関係は `npm ci`。
3. `npx tsc --noEmit --incremental false` で型検査。
4. Playwrightテストランナーを一時インストール：`npm install --no-save --no-package-lock @playwright/test@1.66.0`、`npx playwright install chromium`。ローカルのUbuntu 26.04 Sandboxでは `libnspr4 libnss3 libasound2t64` を追加した。GitHub ActionsのUbuntuではworkflowに依存ライブラリインストールがある。
5. `npx playwright test -c playwright.config.mjs --workers=1`。
6. スクリーンショット：`test-results/bulk-before-after-desktop.png`、`test-results/bulk-before-after-phone.png`。GitHub Actionsでは `bulk-manager-browser-evidence` artifact。
7. 失敗時はPlaywrightの `test-results/*/error-context.md` とtraceを確認し、コードを修正して再実行。1/10/50/100点すべての成功まで完了扱いにしない。
8. 次段階はSanityの**別データセット/下書き**を用いた安全なデータ同期設計から始める。本番データの上書きや本番サイトへの公開は所有者の承認まで行わない。

## 本番保護と作業範囲

`main` にはpush/mergeしていない。新URLに公開サイトからのリンクはない。Vercelの自動Previewが作成されても、管理ルートはホスト・環境・OAuth確認で閉じる。PRがDraftの間は所有者の確認なしにProductionへ反映しない。
