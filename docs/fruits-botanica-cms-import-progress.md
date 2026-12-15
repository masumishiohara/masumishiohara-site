> これはPR #52時点の記録です。最新の手順と検証状況は [統合版](fruits-botanica-cms-entry-roadmap.md) を参照してください。

# 第1便の再開記録

開始時の main と www.masumishiohara.com のProductionは 15504c81273a3fbe08146d30e438c73f2b7e8db6。Sanity 2jvxj72p / production はpublic。公開操作なし。

資料A・Bは未取得。依頼文の22件は候補、4件は未確定。実際の画像照合は0件。候補を順番や品種名でIDへ割り当てない。

## 検証と再開

- ed705bf で工程と基準を記録。2cf7297 で管理画面の取込、組版、事前保護、検証を実装。CIの最終結果はこのブランチのドラフトPRのチェック欄を参照。
- ローカルで型検査、原本台帳照合（12系列、178点のSHA-256と寸法）、Playwrightで従来5列、架空の写真集用16列を検証。順番を逆にした26行から試験用22行を保存。残り156作品は復元した初期データと同一。ID・掲載パス・ハッシュ・写真集ID・書式の異常を拒否。書込内容に異常を注入してトランザクション取消を確認。再読込、初期状態の暗号化ファイルからの復元、復元の取消も確認。
- CIの test-results/metadata-synthetic-*.jpg は架空の試験文を使った対象系列の全ページ画像。en/ja、幅390/1280、before/after。掲載画像は既存の公開原本。写真集との一致の証拠には使わない。cms-metadata-reference.tsv は既存178作品の参照用。試験用バックアップは納品しない。
- 実データの登録、原稿照合、本人環境の事前バックアップ、実データの全ページ確認はすべて未実施。画像変更0。公開設定、Sanity、正式ページは変更しない。

## 非公開作業手順

1. 非公開の経路で照合HTML・承認前CSVと校正済み日英原稿を受け取る。画像の特徴を左右で確認し、要確認の作品は残り11系列でも比較する。候補の順番は使わない。書誌・写真の識別子と個別の承認を照合する。
2. この版の管理画面から「178点のID・原本照合用TSVを保存」で参照表を取得。照合できた行をIDで参照して対象の表を別途作成する。下記ヘッダー順のUTF-8、タブ区切り。改行やタブを含むセルは二重引用符で囲み、内部の二重引用符は2個に重ねる。

```tsv
workId	titleJa	titleEn	captionJa	captionEn	plantNameJa	plantNameEn	cultivarNameJa	cultivarNameEn	scientificName	scientificStyle	bookImage	websiteImage	imageSha256	matchStatus	metadataReviewStatus
```

3. titleEn は title、captionJa は commentJa、captionEn は statement に対応。空欄は現在値を保持。学名は原文をそのまま保存する。scientificStyle には同じ原文の斜体範囲だけを * で囲んだ文字列を入れる。空欄なら標準的な単一の学名を自動組版する。複雑な表記は原稿に合わせて明示し、必ず目視する。
4. bookImage は必須。matchStatus は confirmed / candidate / pending / unmatched、metadataReviewStatus は approved / pending。ID未確定なら workId、websiteImage、imageSha256 を空にして保留。IDを記入した行は3項目すべて台帳と一致させる。確認済みで校正済みの行だけ confirmed と approved を併記。これらの記号は画像の目視照合や承認を代行しない。
5. まず隔離環境で実データを検証する。本人が利用する同じブラウザ・同じオリジンで本機能が利用可能になった後、未保存編集を保存し、全履歴を暗号化して保存。完了を確かめ、TSVを1回読み込み全件差分を確認後、承認済みの変更だけを保存。保存直後に取込結果JSONを端末に保管。画面を離れると出力ボタンは消える。暗号化ファイルと鍵、原稿、TSV、結果JSON、実データの比較画像はGitHubに載せない。
6. 再読込して、画像・ID・日英の全項目・学名の書式と系列ページをPCとスマホで校正。不一致なら直前のバックアップを復元する。公開は別途承認まで禁止。
