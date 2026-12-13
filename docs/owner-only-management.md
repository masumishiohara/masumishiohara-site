# 本人専用の画像管理室 — GitHub OAuth 2.0

**現状：実装案（Draftのみ）。本人認証のセットアップと検証が終わるまで、管理室は404のままです。**
現在の公開洋梨、Sanity、Blob、DNS、メール、課金には一切影響しません。

## なぜこの方法か

- GitHub公式OAuth 2.0とNextAuth.js 4の、暗号化されたHTTP-onlyセッションCookieを採用します。自作パスワード・パスワード再発行・ブラウザーに埋め込む秘密鍵を作りません。
- 許可するのは、元リポジトリ所有者として接続済みのGitHubユーザーID **284662536** のみです。別のGitHubアカウント、他人のメール、偽装クエリパラメータは拒否します。
- セッションの有効期間は最大4時間。認証はサーバー側で行い、Cookieは暗号化され、クライアント側で改ざんできません。
- サイト内、ナビゲーション、フッター、サイトマップに管理室リンクは設置しません。管理室のURLは所有者にのみ別途連絡し、ページは検索エンジン向けに noindex / nofollow。
- 一般公開トップページでは、写真を動かす編集機能を提供せず、現在の洋梨3:4を維持します。

## 完成に必要な一度だけの本人操作（設定作成はWorkでも可能）

1. GitHub **Settings → Developer settings → OAuth apps → New OAuth App** から「Masumi Shiohara Private Editor」のOAuthアプリを登録します。GitHub本人ログインが必要です。Homepage URL: `https://www.masumishiohara.com`、Authorization callback URL: `https://www.masumishiohara.com/api/auth/callback/github`。不要な`repo`や書込みスコープは要求しないでください。認可スコープは `read:user` のみ。
2. 作成された **Client ID** と **Client secret** を、Vercelの既存本番プロジェクト `masumishiohara-site` の**Production環境変数** `ADMIN_GITHUB_CLIENT_ID`, `ADMIN_GITHUB_CLIENT_SECRET` に登録します。Secret値はGitHubコメント、ChatGPTチャット、PR、スクリーンショットへ書かないでください。
3. 32バイト以上の暗号学的に強い乱数を `NEXTAUTH_SECRET` に設定します。発行済みの値があれば既存と重複/競合せず流用します。**NEXT_PUBLIC_を付けない**。
4. 認証設定がそろったうえで、保護付きの機能を別途レビューし、所有者の明示承認後に`main`へ導入します。設定が欠落・短すぎる場合は常に404を返します。

## 検証（マージ前に必須）

- OAuth設定なし → 管理画面も`/api/auth/`も404。
- 未ログイン → 管理画面本体は返らずGitHub OAuthログイン画面へリダイレクト。
- 許可されていないGitHubアカウント → アクセス拒否。許可された所有者 → ログイン成功。
- 所有者ログアウト・Cookie削除・4時間経過 → 管理室に入れない。
- `/ja/kanri-demo/visual/compare` も同じサーバー側認証。未ログインには下書き写真の内容を返さない。
- 公開トップは誰でも閲覧可能。ナビゲーション・サイトマップに管理室へのリンクなし。写真は訪問者がドラッグできない。
- Vercelのデプロイ保護は現在**カスタム本番ドメイン除外**なので、これを本人認証の代わりにしない。
- GitHub OAuthアプリの本人登録や環境変数設定前に、**本番マージで安全状態になったと判断しない**。

## ライブラリとプロジェクトに関する注意

- GitHub OAuthのログインに使うだけであり、**GitHubリポジトリへの書き込み権限を与えません**。本番写真の公開は従来どおり独立したGitHub PRと所有者承認が必要です。
- 本変更は現在のPR #39の画像管理室を基礎としています。本PRはPR #39に対するDraftのみで、PR #40のブドウ差し替え案とは別です。
- `next-auth@4.24.15` を導入します。コミット前に `npm install --package-lock-only` によりlockfileを更新し、`npm ci`、`npx tsc --noEmit --incremental false`、`npm run build` で確認します。依存ライブラリ追加後は脆弱性監査も必要です。
