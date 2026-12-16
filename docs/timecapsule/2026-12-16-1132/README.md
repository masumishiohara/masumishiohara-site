# 2026年12月16日 11時32分 JST｜ホームページ復元・本番検証完了後｜Fruits & Botanica 第1便22作品のCMS入力開始前

**保存状況**　サイトと作品178点の保存・隔離復元は合格。Sanity画像原本1点と所有者ブラウザの下書き確認が残る。全体の復元試験が終わるまで写真集の入力を開始しない。

## 保存先と本番の識別

- [公開版のコードと写真](https://github.com/masumishiohara/masumishiohara-site/tree/safety/timecapsule-20261216-1132-pre-book-d40ee34) ・ [ZIPで取得](https://github.com/masumishiohara/masumishiohara-site/archive/refs/heads/safety/timecapsule-20261216-1132-pre-book-d40ee34.zip)
- ブランチ `safety/timecapsule-20261216-1132-pre-book-d40ee34`、コミット `d40ee34f936ca6adbad0ea51d0b2cb8e27a657c4`、ツリー `f40d5fa4abc45c74e4969f483777c948af028ae8`。PR #61 承認版 9a15a4e と同一内容。
- Vercel `prj_PM8EFATyyMSNQxS2Odc4dhghxXYQ`、本世代の復元先 `dpl_FHafbADYpH95kV76yL14XJoifUv4`。www.masumishiohara.com と masumishiohara.com に割当済み。PR #61 より前の旧版は dpl_GcbySbLqCckmAWgQEgdygCdtTkrr。
- [本番検査](https://github.com/masumishiohara/masumishiohara-site/actions/runs/49698899400) は49経路×2幅×3周、転送102、言語16、カード24、追加幅27、178画像合格。管理室の未認証時の転送を確認し、本人からログイン成功の報告を受領。
- 新しい作業領域で保存先から取り出し、ビルドしてローカルHTTP配信を試験。gallery.csv は作品順と原本のSHA-256。restore.csv は390・1280pxでの98画面、追加幅27、言語16、カード24の検査記録。撮影時刻やフォント環境で画像のハッシュは変わり得る。
- Sanity 2jvxj72p / production の公開文書は series 1、work 1、画像2。取得範囲で下書き・版は0。sanity-inventory.csv にリビジョンと検証状態を収録。配信JPEGは原本と区別。ef51b610 の原本は public/botanical.jpg と一致。eaff5c46 は2,025,571バイトの原本が必要。管理室は端末別に保存され、サイトの復元には含まれない。

## 復旧手順

1. 障害時点を別途保全し、復旧する範囲と所有者の承認を確認する。保存用ブランチは変更しない。
2. 別の作業場所に保存版を取得し、コミットとツリー、gallery.csv の全件を検証する。Sanityへの接続が必要なページは、取得時点と現在の文書リビジョンを照合する。
3. 本世代へ戻す場合は対象プロジェクトと上記の本世代のデプロイが一致することを確認し、Vercelで復旧する。利用できない場合は保存コミットから再ビルドし、先に非公開で検証する。main は別の復旧PRで一致させる。
4. Vercelの切替ではSanityとブラウザの下書きは復元されない。必要なものだけ別環境で復元し、画像ハッシュ、参照、件数、日英の文面と画面を照合してから反映する。欠落画像を配信版で置き換えない。
5. www、ルート、管理室、49経路、178作品、転送、言語切替を再検査する。実行日時と結果を記録する。

[前日の保存記録](../2026-12-15/README.md)
