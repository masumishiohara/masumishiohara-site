# Masumi Shiohara 公開サイトの復旧手順

対象は公開サイトのコード・配信画像・ドメインの割り当て。障害時はまず現在の配信先を控え、所有者が承認した復旧時点を選ぶ。この文書は既存の保存記録に基づく。Vercel上の現在の配信先、旧版の残存、利用権限は復旧時に確認する。

## 1　対象と復旧時点を選ぶ

- 公開先は [英語トップ](https://www.masumishiohara.com/) と [日本語トップ](https://www.masumishiohara.com/ja)。[ルートドメイン](https://masumishiohara.com/) は www へ転送する。
- Vercel のプロジェクトは `masumishiohara-site`。ID は `prj_PM8EFATyyMSNQxS2Odc4dhghxXYQ`。GitHub は [masumishiohara/masumishiohara-site](https://github.com/masumishiohara/masumishiohara-site)。
- 時刻は日本時間。保存日とデプロイの作成日は異なる場合がある。日付だけで選ばず、下表のデプロイIDとリンク先の固定コミットを両方照合する。

|保存時点と用途|固定コミット|Vercel の本番デプロイID|
|---|---|---|
|2026年12月16日 19:30／16:00／13:57　日英共通化後、セキュリティ更新・写真集実入力前。両時点は同じ公開版|[57f2a3e](https://github.com/masumishiohara/masumishiohara-site/commit/57f2a3e0823d0ce83eccf60439f505822af17176)|`dpl_EDDbYk7S2YsSTAXWdKmsaT9AJk7C`|
|12月16日 11:32　PR #61 復元後、日英共通化前|[d40ee34](https://github.com/masumishiohara/masumishiohara-site/commit/d40ee34f936ca6adbad0ea51d0b2cb8e27a657c4)|`dpl_FHafbADYpH95kV76yL14XJoifUv4`|
|12月15日　言語表示修正後、目視合格は未確認|[0999618](https://github.com/masumishiohara/masumishiohara-site/commit/0999618f90577f0225884e4dfcb9b7db63715b8b)|`dpl_7MHmztPhLt7WanKcb6vmugE2ubAb`|
|12月15日　写真集情報公開前、CMS導入後|[15504c8](https://github.com/masumishiohara/masumishiohara-site/commit/15504c81273a3fbe08146d30e438c73f2b7e8db6)|`dpl_9U1r72ZMNPSFGHTBJft23AU2fbj3`|
|12月15日　CMS導入前|[8522d47](https://github.com/masumishiohara/masumishiohara-site/commit/8522d471bb9b12fc6b97dcbce7ad66f13f5f0b94)|`dpl_8Put4ioqMt7XwxSAfU7JRu3yb63F`|

**選択の目安**　日英の共通構成を維持する場合、表の中では19:30版が候補。11:32以前へ戻すと共通化後の変更を失う。16:00に別保存された PR #63、#64、#65 は本番配信先に含まれない。各版とも古い依存関係を含む。既知の脆弱性や認証不具合が再発する場合は旧デプロイへの直接切替を避け、手順3で修正版を用意する。

## 2　既存デプロイへ切り戻す

1. 障害の日時、対象URL、再現手順、現在の本番デプロイIDとGit SHA、両ドメインの割当、進行中のデプロイを記録する。認証情報や非公開原稿を記録しない。現行版に戻せるかも確認する。
2. Vercelの該当プロジェクトで **Deployments** を開き、候補の詳細でプロジェクトID、デプロイID、Git SHA、環境が **Production**、状態が **READY** であることを照合する。IDが一致しない、削除済み、選択不可の場合は手順3へ進む。既に目的の版が配信中なら再切替せず、データ、設定、ドメイン側の障害を切り分ける。
3. 非公開で候補を検査し、失われる変更、セキュリティへの影響、切替前に戻す方法を所有者に伝える。**対象版と本番切替の承認を得てから**、Vercelのロールバック操作で該当する本番デプロイを選ぶ。最終確認画面の戻り先IDと対象ドメインが想定どおりの場合だけ確定する。直前版しか選べず目的の版と異なる場合は中止する。
4. 完了表示後、両ドメインの配信先と自動割り当ての状態を記録し、手順4を実施する。異常時は切替を繰り返さず、承認された退避先への復帰か修正に移る。
5. GitHubの `main` は切替で変わらない。次の自動配信による再発を防ぐため、原因の修正または問題の変更を取り消すPRを作成し、検証と承認を経て統合する。修正版のProductionデプロイを確認し、必要に応じて承認済みの版を **Promote** する。自動割り当てと両ドメインを再確認する。

## 3　任意の保存時点を別環境に復元する

公開前の比較だけならこの手順で止める。任意の日時を指定する場合、当時配信されていたデプロイとSHAの証拠が必要。記録のない時刻は、直近の保存点で代用できるか確認する。

1. [タイムカプセル索引](https://github.com/masumishiohara/masumishiohara-site/tree/2ba2630fd67479845192dc8d91f2fce2dd9a7ca2/docs/timecapsule) から対象世代の台帳を取得する。16:00の保存4版を照合する場合、同世代の検証用コピーで `sha256sum -c SHA256SUMS` を実行する。次に空の別フォルダへ `verify_restore.py` と `gallery.csv` をコピーし、`python3 verify_restore.py` を実行する。GitHubから各版を3回取得し、SHA・全ファイル・178画像を照合する。元の台帳や証跡は上書きしない。
2. 次の例は16:00の公開版を空の作業場所に取り出す。別時点の場合は保存記録に合わせてブランチ名・完全なSHA・ツリー値をそろえて変更する。ツリーの記録がない時点では固定SHAと当時の台帳から照合する。

```sh
set -eu
umask 077
mkdir recovery-1600
cd recovery-1600
git init
git fetch --no-tags https://github.com/masumishiohara/masumishiohara-site.git refs/heads/safety/timecapsule-20261216-1600-pre-security-main-57f2a3e
test "$(git rev-parse FETCH_HEAD)" = 57f2a3e0823d0ce83eccf60439f505822af17176
test "$(git rev-parse 'FETCH_HEAD^{tree}')" = 1093f38a115fcedcbb52f61cbef8da77962f0ac2
git switch -c recovery/preview-1600 FETCH_HEAD
```

3. 作業環境に16:00のGit bundleが残っている場合、SHA-256 が `7e5da915ef8875971f9a6f66c545d048c0787d96e6dde3e5064664a9e9a05992` と一致することを確認する。初期化したリポジトリ内で `git bundle verify <ファイル>` と `git bundle list-heads <ファイル>` を実行する。対象参照がある場合、上の取得元URLをファイルの絶対パスに置き換えられる。
4. 本番書込権限のない隔離環境で依存関係とセキュリティを確認し、必要な修正を別コミットに分けてビルドする。候補の検査後、本番反映が必要な場合だけ差分を復旧PRとして提示する。再ビルドは新しいデプロイIDになる。承認後の切替と再検査は手順2・4に従う。保存ブランチの更新や削除、強制プッシュはしない。

## 4　切替前後の確認と記録

- [英語作品一覧](https://www.masumishiohara.com/projects/botanical-portraits)・[日本語作品一覧](https://www.masumishiohara.com/ja/projects/botanical-portraits)、両トップ、作品詳細で日英切替、作品位置、画像順、本文、学名と斜体、額装、拡大と閉じる動作を確認する。12シリーズ178作品の画像を該当世代の台帳と照合する。
- 16:00版は `restore-http.csv` の日英各42ページを幅390pxと1280pxで3周確認する。ルートドメインのwwwへの307転送、旧経路 `/works` と `/ja/works` はHTTPの転送先と実ブラウザの到達先を別々に記録する。保存版の隔離試験では旧2経路でLocationヘッダーが欠落し、ブラウザでは移動できた。
- `/ja/kanri-demo/visual` と `/ja/kanri-demo/visual/compare` は本番の未認証時にサインインへ転送されること、所有者が認証後に開けることを確認する。認証未設定の隔離環境では404が記録されている。未認証で編集画面が見えた場合は公開を止める。
- 終了記録に日時、担当者、承認範囲、切替前後のID・SHA、両ドメインの結果、検査件数、失敗箇所、残作業と再開地点を残す。

**別途復旧が必要な範囲**　Vercelの切替ではSanity、所有者ブラウザ内の下書き・履歴・写真原本は戻らない。16:00の保存記録ではSanity公開4文書、配信画像2点、原本1点を照合済み。未取得の原本1点は2,025,571バイトで、配信版と異なる。必要な場合は所有者の権限で取得し、別の隔離環境で原本と参照関係を照合する。データの書き戻しには対象を限定した別承認が必要。
