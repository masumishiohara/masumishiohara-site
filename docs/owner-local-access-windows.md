# Windows Chromeで使う「本物の作品管理室」— 安全なローカルアクセス

更新：2026年12月14日／親Issue #47／継続Issue #51／Draft PR #50

## 目的と現在の公開禁止

これまでの`cms-final-visual-review.html`は**閲覧専用**でした。今回の`start-masumi-cms.cmd`は**WindowsのChromeから本物の編集画面を起動するためのランチャー**です。

GitHubの所有者アカウントを公式GitHub CLIのOAuth認証で照合し、**同じパソコンだけの`http://127.0.0.1:3015`**にNext.js管理画面を起動します。

**本番`www.masumishiohara.com`の内容は変更しません。** Sanityの公開データセットへ未発表画像・未公開文章を送ることもありません。正式公開APIは明示的な所有者最終承認まで403で停止します。Vercel Previewは従来どおり404であり、認証緩和はしません。

## 所有者本人の最初の操作

**[Windows用・管理画面起動ファイル（start-masumi-cms.cmd）](https://github.com/masumishiohara/masumishiohara-site/blob/feat/issue47-unified-sanity-stage-20261214/start-masumi-cms.cmd)**

1. GitHub の「Download raw file」を押します。
2. 保存した新しい `start-masumi-cms.cmd` をダブルクリックします。

画面の先頭に `[CMS] Windows launcher v2` が表示されます。コードページの変更は不要です。エラー時は `[ERROR] Failed step` で停止した工程を確認できます。キーを押すまで画面は閉じません。

既存の開発ブランチを必要に応じて更新し、Chromeで本物の編集画面を起動します。ユーザー自身がコードを編集したりターミナルのコマンドを入力する必要はありません。

最初の起動には以下の**無料**ソフトが必要です。どれかが不足している場合、起動ファイルがそのソフトの**公式サイトのURLを表示してキー入力を待ちます**。インストール完了後にもう一度同じ起動ファイルを開いてください。

- [Git for Windows](https://git-scm.com/downloads/win)
- [Node.js LTS（20以上）](https://nodejs.org/en/download)
- [GitHub CLI](https://cli.github.com/)
- Google Chrome（既にインストール済みならそのまま使用）

GitHub CLIで未ログインの場合、**GitHubの正規のブラウザログイン**が開きます。アカウントIDがサイト所有者のID `284662536` と一致しなければ起動を拒否します。パスワード・2FAコード・アクセストークンをChatGPTへ送る必要はありません。

## 操作できる画面

起動するとChromeに`http://127.0.0.1:3015/ja/kanri-demo/visual/batch`が開きます。

- 12系列・178点を管理。新しい系列・100点一括登録・写真差し替え。
- 実際の**ページ全体**に表示された写真をクリックし、複数選択。
- 画面上の「変更前後を比較」でPC・スマホ・日英のBefore/After。
- 日本語/英語のキャプション、作品紹介やページ文章を編集。
- 自動保存・一括保存・暗号化バックアップ・取り消しと復元。
- 「ログアウト」を押せば本人用の短期間のローカル認証Cookieが破棄されます。

写真の色調・構図・縦横比を許可なく変更しません。サーバーへ作品原本をアップロードしません。

**ローカルIndexedDBは暗号化されていません。** Windowsユーザーアカウントを保護し、`.mscms`暗号化バックアップを外付けストレージなどへ保存してください。Chromeの閲覧データを消去すると、端末内の下書きも失われる可能性があります。

## 安全設計と実行範囲

1. GitHub CLIのOAuthセッションから、GitHubの**数値アカウントID**を本人のものと照合。アカウント名やメールを信用して認証を省略しません。
2. 次回起動時にも本人照合。取得したコードは`%LOCALAPPDATA%\MasumiShioharaCMS\site`に保持し、更新は`git pull --ff-only`。ローカルプログラムの変更を勝手に破棄しません。
3. Next.jsは`127.0.0.1:3015`にのみバインド。家のWi-Fiやインターネット上の他端末に公開しません。
4. 256-bit乱数による**起動ごとの一時パス**を使い、同じ端末のブラウザへPOSTフォームからだけ短期間のHttpOnly Cookieを発行。パスワードや鍵をURL・ブラウザ履歴へ載せません。
5. Cookieは`SameSite=Strict`、4時間の最大有効期間。ログアウトで破棄。PCの管理画面を使い終わったら起動ウィンドウも閉じて終了。
6. バックエンド側では起動時のGitHub所有者確認、Cookie、接続先Hostの一致をすべて再確認します。
7. **Vercel Preview/Productionでは上記のローカル認証経路は無効**。既存のGitHub OAuth Productionログインを変えません。
8. Sanity Freeに未公開写真を登録しない。公開操作は無効のまま。

## 制限と未検証事項

- この方式は**Windows PC専用のローカル編集室**です。スマートフォン向けにページ表示を切り替える機能はありますが、iPhoneからWi-Fi越しに直接アクセスできるわけではありません。
- 本人の実際のWindows環境にGitHub CLI・Git・Node・Chromeがあるか、実機でGitHub OAuthを完了できるかは、**本人の最初の起動まで未検証**です。
- Sanity productionへの実際の書き込み・画像の公開・本番デプロイは実施していません。ここは明示的な最終承認の後にのみ実施します。
- 本番サイトの正式な管理画面URLを有効化する作業は、別のリリース工程として残します。

## 開発者向けの検証

`tests/owner_local_policy.test.mjs`は所有者ID、Host、Cookie、Preview/Production拒否を検証。 `tests/owner_local_gateway.spec.mjs`は、隔離されたPlaywright用ポート`3025`で認証前404、POSTログイン、実管理画面の表示、未承認公開403、ログアウトと閉鎖を検査します。

**このテストの鍵は合成値であり、実際のGitHub認証情報ではありません。** 全体回帰とNext.js build、本番50ページのPC・スマホ比較は既存GitHub Actionsに統合しています。

テストが成功しても、利用者本人のWindowsでの操作確認を終えるまでは完成と宣言しません。
