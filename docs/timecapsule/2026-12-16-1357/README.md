# 2026年12月16日 13時57分 JST｜ホームページ復元・本番検証完了後｜Fruits & Botanica 第1便22作品のCMS入力開始前

**日英共通化の復元地点**　[PR #62](https://github.com/masumishiohara/masumishiohara-site/pull/62) の承認版 `3dca752` と本番のファイルツリーは一致。サイトの隔離復元は合格。Sanityの画像原本1点と所有者ブラウザの保存状況は未確認。全体の保全は未完了で、写真集の登録は保留。

## 復旧索引

- [保存版](https://github.com/masumishiohara/masumishiohara-site/tree/safety/timecapsule-20261216-1357-pre-book-57f2a3e) ／ [ZIP](https://github.com/masumishiohara/masumishiohara-site/archive/refs/heads/safety/timecapsule-20261216-1357-pre-book-57f2a3e.zip) ／ [前世代](../2026-12-16-1132/README.md)
- Git `57f2a3e0823d0ce83eccf60439f505822af17176`、ツリー `1093f38a115fcedcbb52f61cbef8da77962f0ac2`。Vercelプロジェクト `prj_PM8EFATyyMSNQxS2Odc4dhghxXYQ`、本世代 `dpl_EDDbYk7S2YsSTAXWdKmsaT9AJk7C`、直前版 `dpl_FHafbADYpH95kV76yL14XJoifUv4`。
- [英語](https://www.masumishiohara.com/)と[日本語](https://www.masumishiohara.com/ja)を配信。ルートドメインからwwwへ307転送。管理室と比較画面は未認証時にサインインへ転送。本人ログインは前世代で報告あり。今回の切替後は未確認。
- [本番の初回検査](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49721479698) は86経路、幅390・1280px、3周516画面、転送105、言語切替176、カード48、追加幅27、画像178件に合格。検査端末の日本語フォント不足により初回の画像は基準に採用しない。
- [作品台帳](gallery.csv)で12シリーズ178作品の原本をSHA-256照合。保存先を別の作業場所に展開し、再ビルド、ローカル配信、[日英168画面](restore.csv)で承認版と本文・構造・画像順・リンク・作品位置・学名を照合。旧一覧の転送、言語切替、額装4組、拡大・閉じる操作も合格。

[日本語フォントを確認した本番再検査](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49722490124) も全項目合格。日本語ページのナビで実際にCJK書体が描画されたことをChromeで検査し、農園ページの文字を目視確認。初回と同じ件数を再実施した。[検査記録](verified62.csv) ・ [画面ハッシュ](screens62.csv) ・ [公開画面172枚とログ](PR62-JP-checks.zip)。分割取得後のZIPのSHA-256はGitHubの記録と一致。公開画面だけを収録し、管理室の内容は含まない。

## 保留事項と次の手順

1. [Sanityの台帳](sanity-inventory.csv)と公開データの4件の版が一致。series 1、work 1、画像2、取得範囲で下書き・予約版0。画像1点は配信版と原本のハッシュが異なる。所有者の権限で原本を取得し、サイズとSHA-1が一致してから隔離復元する。配信版は代用しない。
2. 従来の管理室は英語トップのメイン作品をブラウザ内に保存する。今回の共通化では管理室の範囲は変更していない。使用した端末とプロファイルごとに下書き・原本・履歴の有無を確認し、存在する場合は所有者管理の非公開領域で暗号化保存、鍵の分離、隔離復元を行う。原稿や下書きをGitへ入れない。全項目の確認後に写真集の工程へ進む。
3. 復旧するときは障害と対象範囲、所有者の承認を確認し、保存版のSHAとツリー、画像台帳、Sanity文書の版を照合する。対象デプロイの割当または保存版からの隔離ビルドを検証し、Gitの変更が必要なら復旧PRを作る。保存先の履歴は変更しない。Vercelの切替ではSanityとブラウザは戻らない。復旧後は両ドメイン、日英画面、転送、認証、画像を再検査する。
