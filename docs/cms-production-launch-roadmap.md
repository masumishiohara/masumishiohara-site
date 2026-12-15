# 作品管理室の公開工程表

[Draft PR #50](https://github.com/masumishiohara/masumishiohara-site/pull/50) / [Issue #51](https://github.com/masumishiohara/masumishiohara-site/issues/51) ／ 2026-12-15。最新の実行結果は両方のHEAD別コメントに記録する。

|Phase|Requirement|Current State|Blocker|Files|Implementation|Tests|Evidence|Status|Commit|Next Action|
|---|---|---|---|---|---|---|---|---|---|---|
|1|回帰・SHA|526d679でCI 3件成功|最終HEAD照合|tests/cms_release*.mjs|SHAなし・不一致を両APIで拒否|型検査・単体と統合35件|49421664541 / 49421664405 / 49421664310|完了|731f06d / 4d19ba6|下記CI判定|
|2|所有者認証|ブラウザから一括管理へ復帰|本番OAuthは導入後|lib/owner-auth.ts、require-editor.ts、batch/page.tsx、Gallery.tsx|JWT期限・CSRF付きログアウト・他タブロック|ローカル5件、隔離JWT・別ID・期限・API|scripts/check-owner-oauth.mjs|完了|28a0cb6|本番設定のみ別確認|
|3|100点編集|既存UIを維持|再選択で100件確認済み|tests/cms_stage_browser.spec.mjs|100件の再選択・全IDと原本SHA比較を追加|1・10・50・100点、日英8ページ・新規100点|再試験5件成功|完了|8f2be86 / 6fc4252|CIで復元後の照合を確認|
|4|非公開保存|IndexedDBと暗号化ファイル|自動同期なし|BackupPanel.tsx、encrypted-backup.ts、Gallery.tsx|処理中ロック、履歴上限と復号条件の統一、最新版のみの救出|300世代、99点目で復元中断、再試行、競合、改ざん|scripts/measure-cms.mjs|完了|28a0cb6 / 8f2be86|全履歴バックアップの結果確認|
|5|原子的公開と復旧|実書込無効|実CORSと公開後の照合は未実施|release-service.ts、ProductionReleasePanel.tsx、owner-approved-assets.ts|再読込と旧版照合、承認失効、アップロード時間制限|同時要求、古い版、通信断、99点送信後の中断、再開、読戻し・復旧失敗|tests/cms_release.test.mjs、ChromiumとSSR|完了|0ff60e7 / 4d19ba6 / 6fc4252|実アセット送信前に承認Bが必要|
|6|画面・性能|端末内50画面、合成最大1000点|最終版の再比較|scripts/capture_cms_production_baseline.mjs、compare_cms_baselines.mjs、measure-cms.mjs|画像デコード、枚数確認、スマホ日本語リンク、計測追加|下表・12系列178原本検証|cms-free-private-backup-evidence|完了|28a0cb6 / 6fc4252|CI比較と証跡を確認|
|7|導入A|未導入|1–6と個別承認|Vercel|なし|未実施|—|未着手|—|書込無効を維持|
|8|作品公開B|停止|個別内容の承認|Sanity|なし|未実施|—|未着手|—|送信禁止|

## 検証履歴と承認の範囲

[526d679の通常ビルドと50画面比較](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49425566277)は差分判定0件。同じ版の[Windows両コードページ](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49425566264)も成功。工程1・6は検証済み版の結果とし、追加修正後の導入判定には必ず最新SHAの全CI成功が必要。工程2～5の完了は隔離試験範囲のみ。実運用の承認と本番試験は含まない。

- 4d19ba6の tests/cms_release_route.test.mjs で公開前と復元後の /ja/works と英語作品一覧の出力が一致。新規100作品の掲載順、原本登録が99件の場合の拒否、新規URLの復元後404も対象。
- 6fc4252のCMSブラウザ試験で先頭作品と一覧の代表画像を一致させ、保存中断と公開画像の参照制限を確認。転送済みアセットはポインタの復旧では非公開に戻せない。
- 導入候補の変更には既存PRの認証・編集画面・公開API・公開データ読取・ページ本文と代表画像の反映・解析除外が含まれる。public/ に原本差分なし。本番は確認時点で8522d47。導入直前に実ドメインの割り当てを再取得する。

## 端末内の実測

Chromium 156、32×32合成PNG、1世代、時間はms、メモリは復元直後のJSヒープMiB。読込はIndexedDB、選択は100 IDの集合生成。写真のデコードや画面描画、大容量実写真での最大メモリを表す値ではない。全点で復元したIDとSHA-256を再照合した。

|点数|読込|選択|保存|暗号化|復号・保存・再読込|ヒープ|
|---:|---:|---:|---:|---:|---:|---:|
|178|51.6|0.1|68|419.4|728.5|4.40|
|278|11.7|0.3|50.1|372.8|438.6|5.47|
|500|47.1|0.2|81.3|944.9|1228.7|7.70|
|1000|28.4|0.1|119.3|774.6|1423.7|10.26|

復元時に参照配列の反復検索をSetに変更。1000点の初回は復元1852ms、11.57MiB。並行処理の負荷が違うため改善率は未確定。実写真178点を含むバックアップ試験は別途実施した。

## CI判定と再開

1. PRのheadRefOidを再取得し、同一SHAのCMS、Portfolio、Windowsの全結果を確認。ActionsのCMS成果物で cms-comparison/report.json の50件、画像欠損、管理画面、性能表を確認する。失敗時はログとtrace.zipから再現する。
2. 開発端末では公開ドメインへのトンネルとSanityの名前解決が失敗した。暫定ビルドは作業用コピーで /sanity-test と /ja/sanity-works の取得時期のみリクエスト時へ変更。リポジトリの両ページは無変更。正式判定にはActionsの通常ビルドを使用する。
3. Aの前に対象SHA、Vercelプロジェクト、現在の正常なデプロイID、OAuth設定の有無、画面証跡を確認。最初は CMS_SITE_RELEASE_SOURCE=static、CMS_SANITY_RELEASE_WRITES=disabled、NEXT_PUBLIC_CMS_SANITY_DIRECT_ASSETS=disabled で専用書込トークンを渡さない。障害時は記録した旧デプロイへ戻す。
4. Bの前に対象版の全作品・日英差分・順番・画像ハッシュ・復旧先を所有者が確認する。公開アセット転送自体が公開行為になる。専用の承認がない限り転送しない。切替後に応答不明なら再送を止め、現在と直前のID・revisionを再取得する。承認済みの直前版への復元はSanityポインタのみを変更し、公開URLの作品を再照合する。Vercelの復旧では公開アセットは非公開にならない。
