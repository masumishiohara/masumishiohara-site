# Masumi Shiohara　復元候補の目視確認

**本番切替前の比較**　左は12月14日の保存デプロイから取得したHTMLの再生画面、右は復元候補を本番用にビルドした画面です。どちらも全ページの末尾まで収録しました。

[比較HTMLをダウンロード](https://github.com/masumishiohara/masumishiohara-site/raw/refs/heads/safety/review-verified-dec14/docs/dec14-check/Masumi-Comparison.html)　｜　[画面ごとの比較表](comparison.csv)　｜　[178作品の台帳](gallery.csv)

HTMLを保存してブラウザで開き、一覧からページを選びます。「PC 1440」と「スマホ 390」で切り替え、縦にスクロールすると2画面を同時に確認できます。片側だけの表示も可能です。HTML内に画像を収録しているため、閲覧時の通信は不要です。

## 基準と候補

| 役割 | コミット | デプロイ |
|---|---|---|
| 12月14日の正本 | `8522d471bb9b12fc6b97dcbce7ad66f13f5f0b94` | `dpl_8Put4ioqMt7XwxSAfU7JRu3yb63F` |
| 検証開始時の本番 | `2cbefe4b71635551ba171772f72fc259cff63b3d` | `dpl_GcbySbLqCckmAWgQEgdygCdtTkrr` |
| 復元候補（Preview） | `9a15a4ee88b1c77bf534ad17801dd4ef49ebd304` | `dpl_84NJxGHM3PJkJVfRK3d9iuy5Kns3` |

[正本をそのまま保存したPR #60](https://github.com/masumishiohara/masumishiohara-site/pull/60) の先端 b66bc27 から作業しました。12月14日までの Production 履歴で確認できた2件は日本時間の同日01時30分と02時13分で、SHAはどちらも正本と一致しました。13日以前のProductionの検索結果は0件でした。Gitでは13日夜の公開ページと14日の正本が一致しています。[調査記録](history/README-ja.md)

## 表示差分の読み方

- 日本語6経路は html の言語を en から ja に変更し、既存の自動翻訳抑止を維持しました。言語に応じた代替フォントの選択や行の高さが変わり得ます。サイト側の書体名・文字サイズ・余白の指定は正本のままです。
- 日本語トップ・作品一覧・12シリーズで、フォント名を囲む引用符が初期HTMLとReactで異なっていました。保存版の3経路で style 内の引用符だけを変える実験を行い、React #418・#423・#425 が解消しました。解析スクリプトを含めても[同じ結果](history/with-script.json)です。公開ブラウザでの発生頻度は未確認です。
- /rooms、/conversations、/publications では狭い幅で切れていた文字を折り返します。下の要素が折り返し分だけ移動します。文字を隠す処理、縮小、余白の削減は行っていません。
- /ja/sanity-works の英語切替先を、存在しない /sanity-works から既存の英語作品一覧へ変更しました。写真集情報の再登録はありません。
- 既定の favicon.ico が404だったため、既存のサイトメタデータ画像 /botanical.jpg をタブ用にも指定しました。アクセス解析は提供元のVercel環境でのみ読み込みます。プロジェクト詳細4経路で二重に発生し中断されていた関連カードの先読みを停止しました。通常のHTMLリンクに変えて、クリック時に移動する動作を検査しました。

[12月14日との差分](changes-from-8522d47.patch)　｜　[現行mainとの差分](changes-from-main.patch)

## 検証の境界

クラウドの外部接続制限により、Chromiumから公開ドメインを直接開くとプロキシで拒否されました。保存版はVercelから取得したHTMLとJavaScript、同じハッシュ名のビルド資産、Git内の画像とSanity CDNで再生しました。右側の画面と3回の操作検査はローカルの本番用ビルドです。Previewの配信HTMLの検査は別に記録しています。画像のSHA-256は正本のGit、候補のファイル、候補のローカルHTTP配信を照合しました。公開CDNのバイナリ全件の一致は未確認です。日本語作品ページなどが取得するSanityの内容は検証時点のものです。

本番変更、mainの更新、Sanityの書き込みは行っていません。管理者の実ログインや端末内の下書きには触れていません。端末の暗号化バックアップは今回未取得です。[保全先と再復旧方法](../review-8522d47/README.md)

## 配信と操作の記録

[Previewの49ページ](qa/preview.csv)　｜　[日英切替16件](qa/switches.json)　｜　[カード遷移24件](qa/archive-events.json)　｜　[追加の9幅](qa/widths.json)　｜　[管理画面の認証テスト](qa/auth.log)

- Vercel Preview から取得した49ページのHTMLはすべてHTTP 200。文書言語、初期HTMLの画像参照と順序、フォント引用符の検査を行いました。対応する正本画面の画像参照・順序と全件一致しました。
- PCとスマートフォンの98組で本文・画像が一致。比較した配置と書式の値は83組で一致。日本語6経路の両サイズと、スマートフォンの折り返し3件が異なります。日本語トップの全高はPCで2293pxから2304px、スマートフォンで2650pxから2664pxに変わりました。/conversations と /publications は各42px、/rooms は18px分だけスマートフォンで長くなります。
- [前候補の遷移時の通信記録](qa/earlier-clicks-64fbf48.json)にある通信中止は、最終候補の24件のクリック検査で解消しました。クリック後の本文を正本と照合しています。
- ブラウザで比較HTMLを開き、196画面すべての画像を読み込んで寸法を検査しました。[検査結果](qa/viewer-check.json)　[外部URLへの直接接続の記録](qa/direct.json)

## 最終判定

**候補 9a15a4e のローカル操作試験は3回連続合格。** 49ページ × 2サイズ × 3回で計294画面を検査しました。各回とも98画面でHTTP 200、画像1,038箇所が読み込まれました。文字切れ、ページ例外、コンソールエラー、通信中止、画像・リンク切れは0件。転送元34件も3回とも正しいURLへ移動しました。

[3回分の集計](qa/summary.json)　｜　[294画面の結果](qa/checks.csv)　｜　[検査条件](qa/README-ja.md)　｜　[HTTP配信の寸法と画像照合](qa/local-assets.csv)

確認時点で www とルートドメインの Production は引き続き 2cbefe4 です。Sanity production は再照合で全16文書のリビジョンと作品参照の一致を確認しました。本番反映と所有者による目視判定は未実施です。
