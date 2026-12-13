# 画像管理室（Issue #38）

Vercel Preview またはローカルの `npm run dev` で `/ja/kanri-demo/visual` を開きます。通常の本番ビルドでは管理画面は 404 になります。PR #31 の IndexedDB 保存処理、実ページ抽出、左右連動比較と Chromium テストを英語トップ専用に絞りました。表示元は同じビルドの `/` です。

1. 「メイン作品」で洋梨の位置に移動し、写真を選択します。赤枠と `home-hero` を確認します。
2. JPEG・PNG・WebP（32 MiB まで）を選びます。枠は初期値が 3:4 で全体表示です。倍率と縦横位置は表示にだけ適用します。余白や見切れがない方向では位置を変えても動きません。
3. 「下書きを保存する」で、このブラウザーの同じオリジンにある 1 件を上書きします。ブラウザーのデータ消去で失われます。再訪時は「下書きを復元する」を使います。
4. 「保存した変更を比較する」で PC とスマートフォンを切り替え、先頭から末尾まで左右を比較します。枠の高さが変わった場合はページ進捗率で連動します。
5. 「更新ファイルを書き出す」で写真を含む 1 ファイルを保存します。他の端末では「更新ファイルを読み込む」で開けます。別のコミットの場合は現在の配置で確認し直し、再保存します。

[PC 全体比較](1280.jpg) ・ [スマートフォン全体比較](390.jpg) はリポジトリの 009.jpg を使ったテスト例です。左が変更前、右が下書きです。

## 承認後に別の Draft PR を準備する場合

ファイルには写真のメタデータも含まれます。公開可能か確認し、信頼できる経路で受領してください。SHA-256 は破損やハッシュと内容の不一致を検出します。署名や所有者認証はなく、ハッシュごと作り直した第三者のファイルを識別できません。

まず上の手順で読み込み、表示と掲載箇所を確認します。次の例はリポジトリ外の新しいフォルダーに原本と設定を取り出します。既存ファイルの上書き、Git 操作、公開は行いません。

```sh
python3 - /path/to/file.msphoto /path/to/new-review-folder <<'PY'
import hashlib, json, pathlib, sys
digest = lambda b: hashlib.sha256(b).hexdigest()
data = pathlib.Path(sys.argv[1]).read_bytes()
if digest(data[64:]).encode() != data[:64]:
    raise SystemExit("ファイル不一致")
header, image = data[64:].split(b"\n", 1)
m = json.loads(header)
if m["version"] != 1 or m["slotId"] != "home-hero" or digest(image) != m["sha256"]:
    raise SystemExit("対象または写真不一致")
ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[m["type"]]
dest = pathlib.Path(sys.argv[2])
dest.mkdir()
(dest / ("home-hero." + ext)).write_bytes(image)
(dest / "settings.json").write_bytes(header)
print(m["commit"], m["sha256"])
PY
```

別ブランチで基準コミットからの差分を確認し、新規パスに写真を置きます。`app/page.tsx` の home-title 内のメイン作品だけで新規パスを参照し、共通の workSeries、OG 画像、001.jpg は維持します。枠は ratio と paddingColor を使用し、compare/snapshot.ts の place と同じ計算で描画します。内寸と写真寸法の比の小さい方（cover は大きい方）に fitPercent / 100 を掛け、各軸の残り幅に (50 + offsetX または offsetY) / 100 を掛けて配置します。PC・スマートフォンで再比較し、別の Draft PR で承認を受けます。

## ローカル検証

Python の playwright と Chromium が必要です。開発サーバーの起動後に実行します。比較画像を保存する場合だけ CAPTURE に出力先ディレクトリを指定します。

```sh
npx tsc --noEmit --incremental false
PORT=3000 python3 tests/visual_review.py
```
