# 画像管理室の本人専用入口（Vercel Authentication）

**この文書に管理用URLを掲載しますが、公開ホームページやメニューにはリンクを追加しません。**
管理者専用URL：公開リポジトリやサイト内には記載せず、Vercelの保護済みホストに対応するURLを本人だけが保管します。

## 採用した理由
- 既存のVercel Authentication（プラットフォーム認証）を再利用。本人は今使っているVercelアカウントでログインし、追加OAuthアプリ、第三者認証サービス、独自パスワードDB、費用増を不要にします。
- 本番Vercelプロジェクトの現状は`ssoProtection.deploymentType=all_except_custom_domains`、すなわち通常の本番独自ドメインは一般公開、生成されたVercelデプロイURLは認証必須の設定。Vercel公式: https://vercel.com/docs/deployment-protection
- 確認時のVercelチーム登録メンバーはOwner本人1人。この**チームの人員やVercelの保護設定が増減したら再点検が必要**です。共有リンクや保護例外を付けないでください。
- 本番の画像管理室は**Production環境変数 `ADMIN_ALLOWED_HOST` で指定したVercel認証済みホスト上だけ**開く。公開用独自ドメイン（www.masumishiohara.comおよびmasumishiohara.com）で`/ja/kanri-demo/visual`を直接入力してもサーバー側で404。環境変数`VERCEL_ENV=production`と`ADMIN_ALLOWED_HOST`に照合したリクエストHostを検証（クライアントJavaScriptで隠すだけではない）。
- Preview環境でもVercel Authenticationを必須とする。製品側の認証によるURL保護に依存するため、プロジェクトの保護を無効にした場合は運用停止する。
- `/compare`は編集ページを再利用し、同じ制限を受ける。公開ナビ、フッター、サイトマップには管理入口を追加しない。meta robots noindex, nofollow。
- 管理室の編集内容はブラウザーのIndexedDBに下書きとして保存、外部へアップロードしない。写真の**本番公開は引き続き別PRと本人承認**が必要。一般公開ホームページの洋梨は維持。

## 必ず確認すべきこと
1. Vercel Settings → Deployment Protection が**Standard Protection（現在の all_except_custom_domains）**、Vercel Authentication有効のままで、共有リンク・バイパス・例外がないこと。
2. **ログアウト・シークレットウィンドウ**で管理専用URLを開き、Vercel本人ログインが必須になること。他人のアカウントでは開けないこと。Ownerとしてログイン済みなら管理画面が開くこと。
3. 公開用`https://www.masumishiohara.com/`はログインせず閲覧可能。独自ドメインの管理パスは404。通常の公開サイトに管理入口へのリンクがないこと。既存洋梨の3:4表示は不変。
4. 所有者本人が写真を選び、ドラッグ→下書き保存→PC/スマホ比較→.msphoto書き出しを行えること（ただし**自動公開はできない**）。
5. Vercelの構成変更時、ドメインを追加・変更する際は公開前に管理専用URLのアクセス制御を再点検。
6. Production環境変数`ADMIN_ALLOWED_HOST`はサーバー側に設定し、GitHub/公開ページに値を載せない。未設定なら404。旧PR #41のGitHub OAuth案は**不要**。PR #41はマージしない。先行調査でVercel Productionに設定した未使用の `NEXTAUTH_SECRET` と `NEXTAUTH_URL` は本コードでは読み込まず、後でVercel Dashboard上から削除する。secret値は公開しない。

**セキュリティ境界はVercelの保護済みドメイン**です。管理ページに直接アクセスするユーザーの本人確認はVercelが行います。管理用URLを秘密にすること自体は認証の代わりになりません。PRのマージ前にVercel Authenticationの実際の拒否動作を確認できない場合は、未検証であることを明示してリリースを延期します。
