# Masumi Shiohara — 2026-12-15 復旧タイムカプセル

> **保全状態**：作成済み。**復元は実行していない。** 所有者の明示的な別指示があるまで現在の Production を変更しない。
>
> 作成基準：2026-12-15（日本時間）。作成時点の情報であり、復元操作時にはGitHub/Vercel/Sanityの現在状態を再照合する。

## 1. 保存したコードと写真の復旧ポイント

| 状態 | GitHub固定ブランチ | Git SHA | Vercel Productionデプロイ |
|---|---|---|---|
| ① 現在の公開版（言語表示修正後／最終表示の目視合格は未保証） | `safety/timecapsule-20261215-current-0999618` | `0999618f90577f0225884e4dfcb9b7db63715b8b` | `dpl_7MHmztPhLt7WanKcb6vmugE2ubAb` |
| ② 写真集22作品の情報公開前（CMSは導入済み） | `safety/timecapsule-20261215-pre-book-15504c8` | `15504c81273a3fbe08146d30e438c73f2b7e8db6` | `dpl_9U1r72ZMNPSFGHTBJft23AU2fbj3` |
| ③ CMS導入前 | `safety/timecapsule-20261215-pre-cms-8522d47` | `8522d471bb9b12fc6b97dcbce7ad66f13f5f0b94` | `dpl_8Put4ioqMt7XwxSAfU7JRu3yb63F` |

所有アカウント：`masumishiohara/masumishiohara-site`。Vercel Project ID：`prj_PM8EFATyyMSNQxS2Odc4dhghxXYQ`。Team ID：`team_okf2N0a5pyXtVjn3lsnhUZX1`。

コード・`public/gallery/`の写真原本は、各ブランチが当該コミットを指していることにより保全する。安全ブランチをmainへマージしたり削除したりしない。

## 2. Sanity dataset の保存範囲

- Project ID：`2jvxj72p`
- Dataset：`production`（公開データセット）
- 同梱ファイル：`sanity-public-snapshot.json`
- 公開ユーザードキュメント：`series` 1件、`work` 1件
- `cmsRelease` 0件、`cmsLivePointer` 0件
- `sanity.imageAsset` 2件のID、CDN URL、サイズ、寸法を記録

**注意**：Sanityの画像アセット実体はこのJSONには保存していない。完全なSanityデータセットのエクスポートではなく、公開ドキュメントと画像参照のスナップショットである。内部システム文書・下書き・秘密情報は含めていない。将来Sanityを変更する前には別途正式なデータセットexportと画像アセットの保存が必要。

現行の22作品の公開メタデータはNext.jsの`app/works/botanica.json`などGitHub側に含まれる。現在の登録方式に応じて、GitHubとSanityの両方を照合する。

## 3. 公開に失敗した際の実行順序（所有者の復元許可があった場合のみ）

1. 現在の Production SHA、VercelデプロイID、公開ページの不具合の証拠を記録する。**直前の正常版をむやみに書き換えない。**
2. 不具合が作品情報の公開・日英表示に起因する場合、原則として②のVercelデプロイ `dpl_9U1r72ZMNPSFGHTBJft23AU2fbj3` を最初の復元候補とする。CMSまで問題がある場合に限り③を検討する。①は現行版の保存であり、問題が解消済みの保証ではない。
3. Vercelの`request_rollback`など正式な操作で**該当デプロイに本番トラフィックを戻す**。復元前にデプロイが`READY`か再確認する。プレビューデプロイを本番と誤認しない。
4. 英語・日本語の作品ページ、トップ、作品一覧、管理画面（所有者ログイン）、画像読み込みを確認する。異常があれば報告し、無限にロールバックを繰り返さない。
5. Vercelのトラフィック復元だけでは`main`は元に戻らない。再デプロイで再発させないため、原因を修正または`main`の不具合コミットを**revertするPR**を作り、所有者の承認後にマージする。強制pushはしない。
6. Vercelのrollbackに伴う自動ドメイン割当ての動作を確認し、修正版の再公開時は検証済みProductionデプロイをpromoteして復旧する。
7. Sanityの公開ドキュメントやアセットを変更した場合は、差分とrevを比較して**別の復元承認**を受ける。VercelだけのロールバックではSanityデータは戻らない。

## 4. 所有者ブラウザ内の下書き（重要な未保全項目）

CMSのIndexedDB下書き・履歴・未公開画像は**Chromeのそのプロファイル・オリジンにしかない場合がある**。これらはGitHubブランチやVercelロールバックでは復元できない。今回こちらから所有者ChromeのIndexedDBにアクセスしておらず、未公開下書きの暗号化バックアップは未取得。

本格公開前に、所有者がCMSの「非公開の暗号化バックアップと復元」で**全履歴・画像原本を含む暗号化ファイル**をエクスポートし、パスフレーズとは別の安全な保管先へ保存すること。パスフレーズや暗号化ファイルをGitHubにアップロードしない。

## 5. 禁止事項

- このタイムカプセルの作成を根拠に本番公開、CMSへの書込み、Sanity productionへの書込みを実行しない。
- 画像原本の上書き、作品順序変更をしない。
- 復旧時、Sanityの公開データを無条件で全削除・上書きしない。
- 所有者の明示的な承認なしでロールバックを実行しない。
- `safety/timecapsule-20261215-*`ブランチを削除したり前進させたりしない。

## 6. 非公開の試験と公開前の合格条件

新規リリースはまずPreviewでPC・スマホの全ページ差分、日英切替、学名の斜体・立体、画像178点のハッシュ・並び順、1/10/22/26点の取り込み・再読込・復元を複数回試験する。ログ・比較画像を提示して所有者が承認するまで、本番へ適用しない。

復旧の実行依頼例：`本番表示が崩れたので、まず②の写真集公開前デプロイのREADYを再確認し、影響範囲を説明してからVercelをロールバックしてください。`
