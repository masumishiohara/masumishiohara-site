# 2026年12月16日 16時00分 JST｜日英キャプション仮表示確認後｜セキュリティ更新・管理室と多言語版の本番導入・写真集22作品の実入力前

16時00分に対象確認、16時01分にGitHubへ4版を一括保存。前世代の台帳と保存版は維持。**ソース4版は復元確認済み。所有者データの完全復元は保留。** 保存版は更新前の依存を含むため、復旧時も隔離環境で扱う。

## 復旧索引

[前世代の復旧記録](../2026-12-16-1357/README.md) ・ [公開版の基準画面](../2026-12-16-1357/screens62.csv) ・ [178画像台帳](gallery.csv)

Vercel の production 最新記録は `prj_PM8EFATyyMSNQxS2Odc4dhghxXYQ` の `dpl_EDDbYk7S2YsSTAXWdKmsaT9AJk7C`。GitHub main と一致。対象ドメインは www.masumishiohara.com と masumishiohara.com。PR各版は別々の保存点で、本番への統合は行っていない。

|保存対象|固定コミット|取得|ファイル数|
|---|---|---|---|
|[公開サイト](https://github.com/masumishiohara/masumishiohara-site/tree/safety/timecapsule-20261216-1600-pre-security-main-57f2a3e)|[57f2a3e0823d0ce83eccf60439f505822af17176](https://github.com/masumishiohara/masumishiohara-site/commit/57f2a3e0823d0ce83eccf60439f505822af17176)|[ZIP](https://github.com/masumishiohara/masumishiohara-site/archive/57f2a3e0823d0ce83eccf60439f505822af17176.zip)|449|
|[PR #63 多言語管理室](https://github.com/masumishiohara/masumishiohara-site/tree/safety/timecapsule-20261216-1600-pre-security-pr63-e64a97d)|[e64a97dde2c929a566717ec3d4e7a14975a76736](https://github.com/masumishiohara/masumishiohara-site/commit/e64a97dde2c929a566717ec3d4e7a14975a76736)|[ZIP](https://github.com/masumishiohara/masumishiohara-site/archive/e64a97dde2c929a566717ec3d4e7a14975a76736.zip)|466|
|[PR #64 言語切り替え](https://github.com/masumishiohara/masumishiohara-site/tree/safety/timecapsule-20261216-1600-pre-security-pr64-aa0ef39)|[aa0ef399d42a7d0d3f90ddd643584cb77e0252e9](https://github.com/masumishiohara/masumishiohara-site/commit/aa0ef399d42a7d0d3f90ddd643584cb77e0252e9)|[ZIP](https://github.com/masumishiohara/masumishiohara-site/archive/aa0ef399d42a7d0d3f90ddd643584cb77e0252e9.zip)|472|
|[PR #65 キャプション管理室（#63を含む）](https://github.com/masumishiohara/masumishiohara-site/tree/safety/timecapsule-20261216-1600-pre-security-pr65-22390ba)|[22390ba444908e3324aa7fc51b6f9b3addf336d1](https://github.com/masumishiohara/masumishiohara-site/commit/22390ba444908e3324aa7fc51b6f9b3addf336d1)|[ZIP](https://github.com/masumishiohara/masumishiohara-site/archive/22390ba444908e3324aa7fc51b6f9b3addf336d1.zip)|473|

## 復元試験と検証手順

1. 空の一時ディレクトリで [verify_restore.py](verify_restore.py) と gallery.csv を一緒に置き、GitとPythonで `python3 verify_restore.py` を実行。3回とも別の空リポジトリへ取得。固定SHA・Gitオブジェクト・ファイルの内容・画像サイズとSHA-256を照合する。出力先には検証用のコピーを使う。
2. [12回の結果](summary.csv) と [延べ5,580ファイルの照合記録](files.csv) を参照。画像2,136件が一致。プログラムの実行やデータベースの復元はこの試験に含まない。
3. 別途、作業環境内に履歴を含むGit bundleを作成し、git bundle verify を実施。SHA-256 は `7e5da915ef8875971f9a6f66c545d048c0787d96e6dde3e5064664a9e9a05992`。恒久取得先は上記GitHubの各固定版。作業環境内の複製の永続性は保証されない。
4. 復旧が必要な場合は目的の版を選び、検証済みSHAから別ブランチを作る。管理室認証、日英の画像・本文・経路とセキュリティ対策を隔離環境で再検証。所有者承認後のみ本番反映。Vercelの公開先の切替だけではSanityやブラウザ内データは戻らない。

## 未完了の範囲と次の工程

Sanity公開文書4件は前世代と一致。配信画像2点と取得済み原本1点を含む公開範囲の複製を作業環境で3回別々に展開し、参照関係と画像を照合。Sanityへの書き戻しはしていない。システム文書、認証が必要な2,025,571バイトの原本、所有者ブラウザの原本・履歴・下書き、認証情報、未保存の試験入力は含まない。実入力の前に原本を取得して前世代のSHA-1と比較し、所有者側の保存状況確認、暗号化、鍵の分離、隔離復元を完了する。過去の試験原稿を取り込まない。

## 追加検証と再開地点

保存したGit bundleから公開版を隔離復元し、元の依存ライブラリを再利用してビルドした。[HTTP検証記録](restore-http.csv) の日英各42ページと認証未設定の管理室2経路は3周258件が合格。追加の旧URL 2経路×3周はHTTP転送先ヘッダーがないため要注意。Chromiumでの自動移動は6件とも成功した。

[セキュリティ更新のロードマップと検査結果](https://github.com/masumishiohara/masumishiohara-site/tree/395369830861cdb2a4c6318ad44a52927024bc9f/docs/security-20261216) ・ [公開版の修正候補 #67](https://github.com/masumishiohara/masumishiohara-site/pull/67) ・ [未公開管理室の保存履歴検証 #66](https://github.com/masumishiohara/masumishiohara-site/pull/66)

更新版は上記2経路のHTTP転送先が正しく、作品位置の維持・額装・拡大・学名を含む操作試験も3周合格。初回の言語切替の時間超過と画素差はロードマップに記載。更新候補は保存版と別管理。所有者の承認前に公開しない。
