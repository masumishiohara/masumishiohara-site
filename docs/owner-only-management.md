# 本人専用・画像管理室（GitHub OAuth 2.0）

**現在の状態：PRのコード案。GitHub OAuth App登録と実ログイン試験が完了するまで、管理室は本番もPreviewも404のままです。**
公開ホームページには画像管理室へのリンクを追加しません。公開作品・洋梨の3:4表示、Sanity・Blob・DNSは維持します。

## 世界的に一般的な方式
- GitHub OAuth 2.0（NextAuth.js v4.24.15）を利用し、**本人のGitHubアカウントの不変ID 284662536** だけを許可。メール、ユーザー名、表示名だけでは認可しない。
- OAuth AppはGitHubのDeveloper settingsでご本人が一度登録する。追加のID/パスワードをこちらで発行する必要はない。
- NextAuthの暗号化されたHttpOnly・Secure CookieのJWTセッションを使用し、有効期限は4時間。
- **管理室の各サーバーページで認証検証**を行う。NextAuthの`withAuth`ミドルウェアは使用しない。
- 公開サイトのナビ・フッター・サイトマップに管理室へのリンクを置かない。専用URLは所有者がブックマークで管理する。
- サーバー側は **Production + www.masumishiohara.com** のみに限定。Vercel Previewと別ドメインは404。OAuthの必須環境変数が欠けた場合も404。
- 自動的に画像を公開しない。管理室の保存は本人ブラウザー内の下書きだけ。写真の本番更新には引き続き別PRと明示的な承認が必要。

## ご本人だけが必要になる設定（コード実装・CI完了後に実施）
1. GitHubにログインし、[OAuth Apps](https://github.com/settings/developers) → New OAuth App を作成。名称は「Masumi Shiohara Private Image Editor」等。
2. Homepage URL: `https://www.masumishiohara.com`
   Authorization callback URL: `https://www.masumishiohara.com/api/auth/callback/github`
   権限は`read:user`のみ。**repoや書き込み権限を追加しない**。
3. Vercelの既存`masumishiohara-site`プロジェクトの**Production**環境変数にのみ`ADMIN_GITHUB_CLIENT_ID`と`ADMIN_GITHUB_CLIENT_SECRET`を登録する。GitHubのClient SecretはGitHub PR、チャット、スクリーンショットに貼らない。
4. `NEXTAUTH_URL=https://www.masumishiohara.com` と強い`NEXTAUTH_SECRET`がProductionにあるか確認。既存の値はログや画面に表示しない。旧管理入口用`ADMIN_ALLOWED_HOST`はこの方式では使用しない。
5. 完全なOAuth構成を確認できた後に、所有者による本番導入承認と実機テストを行う。

## 認証が機能しているかの最終ゲート
- 未設定・Preview・他のホストでは、管理室とAuth APIは404。
- wwwのシークレットウィンドウで管理室を開くと、**画像管理室は表示されず**GitHubのログイン要求になる。
- 許可していないGitHubアカウントはOAuthサインイン拒否。Owner IDのみログイン後に管理室を表示。
- `/ja/kanri-demo/visual/compare`も同じサーバー側検証を受ける。
- ログアウト、Cookie削除、期限切れで管理室は表示されない。
- 公開トップはログイン不要・洋梨を維持、訪問者は写真をドラッグできない。
- 本番のアクセス拒否テストはOAuthアプリ登録後に行う。コードの静的検査やPreviewのビルドだけでは完了としない。

## ローカル回帰試験（開発専用）
通常の`npm run dev`（Vercel環境変数なし）では画像管理室の既存UI試験ができるが、**本番相当の認証試験ではない**。

```bash
node --experimental-strip-types --test tests/owner_auth_guard.test.mjs
npx tsc --noEmit --incremental false
PORT=3000 python3 tests/visual_review.py
```

`next-auth`を追加した際にはlockfileの更新と`npm ci`検証が必要。署名CookieやOAuth callbackの実試験はOwnerのアプリ登録後に行う。
