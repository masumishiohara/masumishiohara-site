# 12月14日版の復旧判定

**本番切替は保留。** 指定された旧版の初期表示でエラーを再現したため、事前検査は不合格です。復元後の記録はありません。[復旧PR #60](https://github.com/masumishiohara/masumishiohara-site/pull/60) は正本と同じツリーで、所有者の承認前にマージしません。

## 復旧ポイント

対象は Vercel プロジェクト `prj_PM8EFATyyMSNQxS2Odc4dhghxXYQ`。いずれも Production、READY です。

| 状態 | Git | Vercel |
|---|---|---|
| 12月14日正本 | `8522d471bb9b12fc6b97dcbce7ad66f13f5f0b94` | `dpl_8Put4ioqMt7XwxSAfU7JRu3yb63F` |
| 切替前の main | `2cbefe4b71635551ba171772f72fc259cff63b3d` | `dpl_GcbySbLqCckmAWgQEgdygCdtTkrr` |

www.masumishiohara.com、masumishiohara.com、masumishiohara-site.vercel.app の割当先を照合。切替前のコードは [専用保全ブランチ](https://github.com/masumishiohara/masumishiohara-site/tree/safety/pre-restore-20261215-2cbefe4) に固定。既存の timecapsule と manifest はそのままです。

[画像台帳](audit/images.csv) ・ [シリーズ順と文章](audit/series.json) ・ [認証・Sanity](security/security.md)

12シリーズ178ファイル、191,295,160バイト。全作品のSHA-256、ID、順番、参照、原画像の寸法をGitで照合しました。黒背景のシリーズには正本の時点で22点あり、削除対象ではありません。配信中のバイナリ全178件を直接取得しての照合はできていません。

## 再復旧

1. 切替前に本番の割当とSHAを照合。上表から変更があれば新たに保全します。
2. 切替後に問題があれば、同プロジェクトの Deployments で切替前のID・SHA・READYを再確認し、Instant Rollback または Promote でそのデプロイを本番へ戻します。
3. www とルートの割当、日英の表示、作品画像、管理画面の未認証時の動作、Sanityのリビジョンを再確認します。Sanityと端末の下書きは上書きしません。
4. ロールバックで自動割当が停止した場合は、承認後に main と復旧候補のツリー一致を確認し、検証済みの main のデプロイを Promote します。自動割当が再開しドメインが正しいことを確認します。マージ済み変更の取り消しには別の revert PR を使います。

## 画面を確認する

[全49ページの画面比較](screens.md) ・ [日英・レイアウト差分](browser/comparison.csv) ・ [画像の表示順](order.csv) ・ [全588件の自動試験](browser/checks.csv)

| 判定対象 | 確認結果 |
|---|---|
| 保存版と現行のHTML | Vercel経由で各49ページがHTTP 200。転送元は別途ローカルで[34件](browser/redirects.log)を確認 |
| 表示内容 | 2サイズ、計98組で本文・画像・リンクが一致。比較したレイアウト値は86組が一致 |
| 日本語 | 正本では日本語6ページの文書言語が英語。日本語トップの全高はPCで2293pxと2304px、スマホで2650pxと2664px（正本、現行の順） |
| React | 正本で日本語トップ、作品一覧、全12シリーズの初期描画に失敗し、ブラウザ側で再描画。ローカル3回とも28画面で再現。現行は0件 |
| 文字切れ | 両版の /rooms、/conversations、/publications で390px幅を超過。[別案の試験結果](mobile/README-ja.md)は45件合格。正本・PR・本番には適用していません |
| 言語切替 | /ja/sanity-works の英語リンク先 /sanity-works は両デプロイで404。/ja/works の英語リンクは作品一覧に到達 |
| 非公開データ | Sanityは作業開始時と再確認時で16件のリビジョン、文書数、作品・画像参照が一致。端末内の暗号化バックアップは今回未取得。既存バックアップの有無は未確認 |

### 試験範囲

- [ローカル試験](browser/README-ja.md) は各Gitコミットから本番ビルドを作り、PC 1440×900 とスマートフォン 390×844 で3回実行。コンソールも含む全条件での3回連続合格は未達です。
- [画面比較](screens.md) は Vercel 経由で取得した正本固定URLと現行 www のHTMLをPlaywrightで再生。直接のブラウザ通信はクラウドのホスト制限で拒否されました。取得したJavaScriptと同名ハッシュのローカルビルド資産、Gitの画像原本、Sanity CDNを使用しました。アクセス解析と一部のリンク先の事前読み込みは再生環境で取得できず、[記録](replay.csv)に含めています。画面は閲覧用JPEGで、作品の原画像は変更していません。
- 正本は style 要素内のフォント名の引用符が初期HTMLで &amp;quot; になり、Reactが期待する文字列と異なります。現行版はこれを修正し、日本語の言語指定と自動翻訳抑止を追加しています。[PR差分](https://github.com/masumishiohara/masumishiohara-site/pull/60/files)はこの5ファイルだけを当時の状態へ戻します。
- CMSや管理画面のログイン後の操作は含みません。動的な日本語作品ページは現在のSanityデータを参照し、12月14日当時のデータベース内容までは保証できません。
