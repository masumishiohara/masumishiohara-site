# TC-20261216-1930-JST ｜ 公開前タイムカプセル

**2026年12月16日 19時30分（日本時間）　Fruits & Botanica 第1便22作品・日英第2版の所有者確認後、公開反映前**

[本番切り戻しマニュアル](production.md) ｜ [保存した公開版](https://github.com/masumishiohara/masumishiohara-site/tree/57f2a3e0823d0ce83eccf60439f505822af17176) ｜ [前世代](../2026-12-16-1600/README.md)

## 緊急時と任意復元の使い分け

**公開サイトに障害があるとき**　切替前の配信IDを控える。Vercelの masumishiohara-site で下表のIDとSHAを照合する。既にこの版なら同じ版への再切替は避け、CMS・設定・ドメインを確認する。別の版が配信中で、この保存点を使える場合は[手順2](production.md)に従う。正常時でも同じ復元先を指定できる。即時切替の可否は保持状況・権限・当日の候補に依存する。

|対象|保存点|用途|
|---|---|---|
|公開サイト|Vercel `dpl_EDDbYk7S2YsSTAXWdKmsaT9AJk7C`、Git `57f2a3e0823d0ce83eccf60439f505822af17176`|www とルート両方の割当、READY、main一致を照合。全12系列178画像|
|入稿確認専用|所有者限定 Sites 第2版 `270934a39ac786d8494f6f6b999f7d2857c3d97e`|正方形47点、日英22作品。公開サイトへ載せない|
|CMS|[部分復元記録](cms.json)|公開4文書、配信画像2点、原本1点。もう1点の原本と非公開データは範囲外|

### 障害がなくても使える隔離復元

LinuxまたはWSLで、この台帳フォルダ一式を固定コミットから取得し、そのフォルダ内で実行。Git、GNU sha256sum、Python 3.10以上を使用。出力先は存在しない場所を指定する。失敗時は既存フォルダを消さず別名で再試行する。配信やデータ更新は一切行わない。

```sh
sh restore.sh ../restored-1930
```

[復元スクリプト](restore.sh) は台帳を照合し、GitHubの保存ブランチを取得、固定SHA・ツリー・Git内部整合性・[449ファイル](FILES.sha256)を検証する。GitHubが使えない場合は保管環境で dr-prod/main-57f2a3e-source.bundle のSHA-256を [restores.json](restores.json) と照合し、次の手順で復元する。履歴を省いた控えのコミットは異なるが、ツリーは同一。ローカル控えの長期保持は保証されない。

```sh
git clone --branch restore-main-57f2a3e /path/to/main-57f2a3e-source.bundle ../offline-1930
manifest="$PWD/FILES.sha256"
(cd ../offline-1930 && test "$(git rev-parse 'HEAD^{tree}')" = 1093f38a115fcedcbb52f61cbef8da77962f0ac2 && sha256sum -c "$manifest")
```

隔離した作業環境で依存を確認する。今回のビルドは Node 24、既存の依存一式、Next 14.2.5 で実施した。新規環境ではロックファイルに従い npm ci で準備し、既知の安全性問題を点検する。初回は Sanity の名前解決失敗、既設プロキシを使用して再試行に成功。外部CMSに接続できない状態での再ビルドは未保証。ターミナル1で復元先に移動して実行する。

```sh
export NEXT_TELEMETRY_DISABLED=1 NODE_USE_ENV_PROXY=1
npm run build && npm run start -- -H 127.0.0.1 -p 3883
```

ターミナル2でこの台帳フォルダから次を実行する。ブラウザ検査にはPlaywrightとChromiumを使う。検査後はターミナル1で Ctrl+C。公開再開時は[本番手順](production.md)で両言語と認証を別途検査する。

```sh
python3 check_web.py 3883 > ../new-web.csv
python3 redirect.py 3883
```

### 所有者限定の確認版を戻す

1. 所有者のSitesで「Fruits & Botanica｜22作品 入稿確認」の第2版を選び、上記コミットと照合。確認だけなら既存の確認リンクで日英版を保存する。配信先の復旧時も所有者限定を維持する。
2. 別途、同じSitesの非公開ソースに保存ブランチ `safety/timecapsule-20261216-1930` を作成した。所有者のSites連携で当該ブランチを空の場所に取得。固定SHA `bd5b69a26ceb500f24983f88c2bb3533e3ad6e48` と照合。確認コードはこのチャットに別保管し、Gitやコマンド引数に記録しない。
3. 非公開フォルダで Python の cryptography を用意し、この台帳の `python3 restore_proof.py /path/to/private-checkout ../proof-v2.html` を実行。対話入力で確認コードを渡す。8部とローダー、設定を[照合](proof.sha256)してから復号する。保存済みHTMLも SHA-256 `5f77a59d749ee7b611d0fd5ba8fbf0e11248a767f7ca73aed572e1e21f2f5e87` と照合。初版一式も同じコードで開くため、開けただけで合格にしない。
4. CMSの控えは非公開ブランチ内で `python3 restore_cms.py ../sanity-public-partial.zip` により取り出す。ZIPを照合し、空の場所で展開後 hashes.json と照合する。未取得原本は2000×2665、2,025,571バイト。原本のSHA-1を[記録](cms.json)のファイル名先頭と照合する。配信JPEGで代用しない。下書き、端末内の履歴、アカウント設定、環境変数、認証情報は別管理。本番へ自動投入しない。

## 時系列ロードマップと判定

```mermaid
flowchart TD
 A[配信先・固定版・対象を記録] --> B[空の領域に復元]
 B --> C{版と全ファイルが一致するか}
 C -->|不一致| D[停止して別の控えを照合]
 C -->|一致| E[画像・日英・操作・転送を反復検査]
 E --> F{目的に必要な検査が合格したか}
 F -->|いいえ| D
 F -->|はい| G{本番切替が必要か}
 G -->|いいえ| H[比較結果を記録して終了]
 G -->|はい| I[承認・旧配信先の保持・権限確認]
 I --> J[対象版に切替後に再検査]
 J --> K{正常か}
 K -->|いいえ| L[記録した切替前の版へ復帰し調査]
 K -->|はい| H
```

|日本時間・工程|実施結果と根拠|
|---|---|
|19時30分　対象固定|mainとVercel割当を照合。未公開データは公開台帳に含めない|
|19時31分　ソースとCMS|[独立復元2周](restores.json)で449ファイル、178画像のサイズ・ハッシュ・JPEG復号が一致。CMS隔離展開は2周、原本取得は1点不足。原本取得APIは401|
|19時32分　異常検査|[336件](tests.csv)。正常3回、欠損・誤コード・破損等77件、旧版部分混入254通り、新旧各1対照。[実装の模擬試験8件](wrapper.csv)で全旧版の通過を確認。復元ツールで全旧版を拒否、既存出力を保護|
|19時34分　確認版|[Chromium 3周](audit.json)。日英各10幅、サムネイル2,820件、選択264回。外部通信0。ローカルファイル直開きが制限され、復元HTMLをメモリから渡した。実機Safariは未検査|
|19時35分以降　公開版|[HTTP 3周](web.csv)。日英84経路、未認証の隔離管理画面2経路、178画像が各周合格。旧URL2経路は307のLocationが欠落。[ブラウザ6回](redirect.txt)は正しい遷移先を確認。新たな公開変更なし|
|最終照合|GitHub保存ブランチから restore.sh で449ファイル一致。非公開保存ブランチを再取得し、復号したHTML・CMS ZIPのバイト一致を確認。台帳改変と既存復元先も拒否。Vercelの候補一覧取得は403。実際の本番切替・切替時間は未検証|
