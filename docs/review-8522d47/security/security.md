# 管理画面と Sanity の保全確認

2026-12-15 12:47 UTC 前後、読み取りのみ。Vercel の web_fetch_vercel_url でアプリのログイン情報を付けずに確認。クラウドからの直接通信はプロキシで拒否されたため、プロキシの応答は判定から除外。

|パス|www.masumishiohara.com の最終応答|12月14日版の固定ドメイン|
|---|---|---|
|/ja/kanri-demo/visual|200 Sign in with GitHub|404|
|/ja/kanri-demo/visual/compare|200 Sign in with GitHub|404|
|/api/auth/providers|200 GitHub OAuth|404|
|/api/auth/session|200 空のセッション {}|未試験|

固定ドメインは masumishiohara-site-n45uzv9tk-masumishioharas-projects.vercel.app 。www 以外では閉じる設計と一致。管理室本体は未認証で表示されなかった。所有者による実ログイン・ログアウトは未試験。

Vercel prj_PM8EFATyyMSNQxS2Odc4dhghxXYQ の ADMIN_GITHUB_CLIENT_ID、ADMIN_GITHUB_CLIENT_SECRET、NEXTAUTH_URL、NEXTAUTH_SECRET がいずれも production 限定で存在することを復号せず確認。値は保存していない。8522d47 と 2cbefe4 の認証・管理室コードは同一。Node v24.22.3 の tests/owner_auth_guard.test.mjs で所有者 ID、必須構成、ホスト、開発限定モードの4試験合格。ロールバック後も www で認証の再確認が必要。

Sanity 2jvxj72p / production（public、raw）全16件。system.group 11、system.retention 1、series 1、work 1、画像資産 2。下書き・バージョン各0。作品のシリーズ参照1件と画像参照1件が解決。シリーズ表紙参照なし。クエリ、参照先、リビジョンは sanity-before.json に保存。公開178作品のファイル台帳とは別管理。Vercel の切替で Sanity は巻き戻らない。

端末の IndexedDB、編集履歴、バックアップにはアクセスせず、変更なし。今回暗号化バックアップは取得していない。既存バックアップの有無は不明。
