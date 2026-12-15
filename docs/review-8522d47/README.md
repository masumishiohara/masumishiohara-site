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
