# PR #61　所有者の目視確認用資料

[Chromeで左右の比較を開く](https://masumishiohara-site-g9ka6z22b-masumishioharas-projects.vercel.app/PR61-9a15a4ee.html)　｜　[オフライン用HTML](https://github.com/masumishiohara/masumishiohara-site/raw/refs/heads/review/pr61-9a15a4ee/docs/pr61-9a15a4ee/Masumi-Comparison.html)

上部のページ名を選んでください。右側が最新の復元候補です。左右を一緒にスクロールして末尾まで比較できます。「PC 1440」「スマホ 390」で画面を切り替え、画像をクリックすると原寸で確認できます。Previewにサインインを求められた場合は、権限のあるVercelアカウントをお使いください。

## 対象バージョン

| 対象 | 識別情報 |
|---|---|
| 左側の12月14日保存版 | `8522d471bb9b12fc6b97dcbce7ad66f13f5f0b94` |
| 左側の保存デプロイ | `dpl_8Put4ioqMt7XwxSAfU7JRu3yb63F` |
| 右側の [PR #61](https://github.com/masumishiohara/masumishiohara-site/pull/61) HEAD | `9a15a4ee88b1c77bf534ad17801dd4ef49ebd304` |
| 右側の新規ビルドID | `aiq52EPSoTsnmobm0Huaa` |
| 比較ページの配信用コミット | `3f1d467298e2aaf8038950602d95de83b2ca3a35` |
| 比較資料を保存するブランチ | `review/pr61-9a15a4ee` |

このブランチで更新されるコミット番号は比較資料の保存履歴です。前回資料の ded36ba4 も同じく記録用で、前回記載の候補は 9a15a4ee でした。今回は GitHub のPR情報と refs/pull/61/head でHEADを再確認し、新しい作業ディレクトリにそのコミットを展開して本番用にビルドしました。右側の98画面は新たに撮影しました。PRブランチ、main、本番、Sanityの書き換えはしていません。

## 検証内容

[3回の集計](summary.json)　｜　[全294画面](checks.csv)　｜　[日英切替・書式・検証対象SHA](languages-and-styles.csv)　｜　[画面差分](comparison.csv)　｜　[画像台帳](gallery.csv)

- 49経路 × 2サイズを3回。Chromiumで各画面を末尾までスクロールし、画像の自然寸法、文字の左右端、表示本文、React例外、コンソール、HTTP、通信失敗を検査。言語切替ボタンを毎回クリックし、遷移先と文書言語を検査しました。英語から日本語へのリンクは正本どおり日本語トップへ移動します。
- フォント名・サイズ、行間、文字色、余白、パディングを正本の同一環境の計測値と対照しました。各要素の位置・大きさまで含めると98組のうち83組が一致。文書言語を修正した日本語6経路の両サイズと、折り返しを修正したスマートフォン3画面は異なります。/conversations と /publications は42px、/rooms は18px全高が増えました。/ja/sanity-works では英語切替先を修正済みです。
- 正本のGitに保存された178ファイル、候補のファイル、ローカルHTTPで取得した候補画像をSHA-256で照合しました。シリーズ・作品ID・順序・画像参照は全シリーズのサムネイルと作品データで照合。合計191,295,160バイト。掲載内容、画像の加工、順序の変更はありません。
- [転送元の記録](redirects-3.json)、[カードの遷移](archive-events.json)、[狭い画面を含む9幅の追加検査](widths.json)、[比較ページの画像読込](web-check.json)、[オフライン版の読込](offline-check.json)も収録しています。

## 確認範囲

左は保存デプロイから取得したHTMLを再生した記録です。前回撮影した左側98枚および保存HTMLのSHA-256を[当時の記録](baseline.csv)と照合しました。右側の操作試験は新規ビルドをローカル配信して実施しました。外部ドメインへの接続制限があるため、本番環境での操作試験やCDN全画像の直接検証は含みません。動的ページでは検証時のSanityデータを参照します。所有者の確認前であり、本番反映は行っていません。
