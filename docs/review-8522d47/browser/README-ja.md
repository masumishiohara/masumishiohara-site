# Playwright によるローカル照合

- base は 8522d471bb9b12fc6b97dcbce7ad66f13f5f0b94、head は 2cbefe4b71635551ba171772f72fc259cff63b3d。両方とも git archive から Next.js 14.2.5 の production ビルドを作成し、Chromium で検査した。実際の Vercel デプロイや本番通信の証明には使えない。Sanity のデータは検査時のものを参照した。
- 49 URL を 1440 × 900 と 390 × 844 で読み込み、各 3 回、スクロール後の画像、本文、掲載順、ページ末尾、例外を記録した。34 転送元は別に HTTP 307 と最終遷移先を 1 回確認した。認証領域は含めていない。
- checks.csv は 1 行が 1 回の検査。comparison.csv は初回の 98 組の比較。layoutEqual は本文・見出し・画像・ナビゲーション等の座標と主要 CSS 値、imagesEqual は img の参照・代替テキスト・自然寸法・読み込み状態を照合。jpegEqual は圧縮したスクリーンショットのバイト一致で、撮影時のアニメーションにも影響される。画像原本の検証には別の SHA-256 記録を参照。
- 初回撮影時のアニメーションが続いていた 12 ページは、終了を待った再撮影を比較に採用。head の /ja/works は、初回に Chromium が検証環境の CA を認識できなかったため、専用プロファイルに環境の CA を設定して再検査した 3 回を採用した。
- measuredWidth は通常 documentElement.scrollWidth。アニメーション待機後に再測定したページの初回は body.scrollWidth を使用。両版とも body の overflow-x が hidden なので、文書幅のみの判定では 3 ページの文字切れを検出できない。overflow.json には文字領域の右端を記録した。
- すべての画面でローカルには存在しない /_vercel/insights/script.js の HTTP 404 を記録した。エラーなしという合格条件は満たしていない。base では追加で 14 ルートに React エラー、日本語 6 ルートに lang="en" の指定を検出した。両版とも /ja/sanity-works の英語切替先 /sanity-works が HTTP 404。/ja/works の英語切替先は /projects/botanical-portraits。
