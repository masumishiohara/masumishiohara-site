# 画像管理室（Issue #38）

Vercel Preview またはローカルの `npm run dev` で `/ja/kanri-demo/visual` を開きます。通常の本番ビルドでは管理画面は 404 になります。PR #31 の IndexedDB 保存処理、実ページ抽出、左右連動比較と Chromium テストを英語トップ専用に絞りました。表示元は同じビルドの `/` です。

1. 「メイン作品」で洋梨の位置に移動し、写真を選択します。赤枠と `home-hero` を確認します。
2. JPEG・PNG・WebP（32 MiB まで）を選びます。枠は初期値が 3:4 で全体表示です。倍率と縦横位置は表示にだけ適用します。枠と同じ寸法の写真も移動できます。
3. 「下書きを保存する」で、このブラウザーの同じオリジンで新方式の下書き 1 件を保存・更新します。ブラウザーのデータ消去で失われます。再訪時は「下書きを復元する」を使います。
4. 「保存した変更を比較する」で PC とスマートフォンを切り替え、先頭から末尾まで左右を比較します。「画像管理室に戻る」で保存済みの配置から編集を再開できます。枠の高さが変わった場合はページ進捗率で連動します。
5. 「更新ファイルを書き出す」で写真を含む 1 ファイルを保存します。他の端末では「更新ファイルを読み込む」で開けます。別のコミットの場合は現在の配置で確認し直し、再保存します。

[PC 全体比較](1280.jpg) ・ [スマートフォン全体比較](390.jpg) はリポジトリの black-ground-botanical-works/008.jpg を元と同じ 3:4 の枠で 163.7% に拡大し、右へ 47.5% 動かして黒い余白を出したテスト例です。左が変更前、右が下書きです。

## 写真を移動する

写真または枠内の余白をドラッグします。右・下がプラス、左・上がマイナスです。矢印キーは 1% ずつ、Shift＋矢印キーは 0.1% ずつ移動します。倍率（25〜200%）と横・縦位置をそれぞれスライダーと数値欄で 0.1% 単位で調整できます。写真全体が隠れても余白をドラッグして戻せます。「写真を中央に戻す」を押すと倍率と枠を維持して中央に復帰します。

位置は枠の中心から写真の中心までの距離です。横は枠の内幅、縦は内高を基準にそれぞれ −200% から +200% まで動かせます。横 +100% は枠の内幅一つ分右です。枠からはみ出た部分は表示だけを隠します。余白は初期状態で黒です。

### 以前の下書きと更新ファイル

新しい下書きと更新ファイルには `positionVersion: 2` を記録します。旧下書きは別のキーで残ります。新方式の保存がないときは「下書きを復元する」で旧下書きの位置を変換します。以前の Preview と URL のホストが異なる場合、旧画面で書き出した .msphoto を読み込んでください。旧形式の各軸は「旧位置 × (1 − 表示寸法 ÷ 枠内寸)」で換算し、0.1% 単位に丸めて ±200% に収めます。変換後の配置を確認してから保存してください。新しいファイルは旧画面では開けません。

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
if m["version"] != 2 or m["positionVersion"] != 2 or m["slotId"] != "home-hero" or digest(image) != m["sha256"]:
    raise SystemExit("対象または写真不一致")
ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[m["type"]]
dest = pathlib.Path(sys.argv[2])
dest.mkdir()
(dest / ("home-hero." + ext)).write_bytes(image)
(dest / "settings.json").write_bytes(header)
print(m["commit"], m["sha256"])
PY
```

別の承認用ブランチで基準コミットからの差分を確認し、写真を public/gallery 以下の新規パスに置きます。共通の workSeries、OG 画像、001.jpg は維持します。`app/home-hero.ts` の `approvedHomeHero` は現在 null で、従来の洋梨を表示します。承認対象の設定には settings.json から positionVersion、fitPercent、offsetX、offsetY、fit、ratio、paddingColor を転記し、src（/gallery/ から始まるパス）、alt、naturalWidth、naturalHeight（ブラウザーでの画像原寸）を加えます。別の Draft PR で両端末の表示を確認してください。

公開用トップはこの設定をビルド時に固定します。描画には管理室と共通の frameStyle と photoStyle を使い、ドラッグ処理もブラウザーの下書き読み込みも行いません。保存や書き出しだけで本番に写真や位置が反映されることはありません。

## ローカル検証

Python の playwright と Chromium が必要です。開発サーバーの起動後に実行します。公開用の固定表示は一時コピーにテスト用の承認値を入れ、ローカルの別ポートで確認します。比較画像を保存する場合だけ CAPTURE に出力先ディレクトリを指定します。

```sh
npx tsc --noEmit --incremental false
PORT=3000 python3 tests/visual_review.py
```
