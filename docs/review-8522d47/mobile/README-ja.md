# スマートフォンの文字切れ対策案

対象は main 2cbefe4b71635551ba171772f72fc259cff63b3d の app/globals.css。mobile.patch は git apply --check で適用可能と確認済み。mobile.css は追記部分。ここでの試験はローカルの main に Playwright で同じ CSS を読み込ませたもの。公開版への適用や Vercel 上の実証は含まない。

390px 幅では、既存 CSS の overflow-x が hidden のため、文書幅だけ調べると見えない文字切れがある。両コミットに共通して /conversations は Institutional Dialogue の右端が 443px、/publications は Institutional Publications が 429px、/rooms は object が 431px に達した。修正案は 700px 以下で表示欄を折り返し、区切りの幅と間隔を調整する。360px 以下では /rooms の Exhibition Rooms 見出しも調整する。作品画像、順序、文章、リンクに変更はない。

checks.json の run 0 は修正前の比較対象。run 1〜3 は修正案の検査。3 ページ × 5 幅（320、375、390、430、1440px）× 3 回の計 45 件すべてで、本文・リンク一致、画像失敗なし、文字領域・文書・body の幅超過なし、HTTP 200 を確認。1440px では要素の位置とサイズも一致。desktop.json は 1440 × 900 でアニメーションの時間を揃えた修正前（main）・修正後（patch）の PNG の SHA-256。3 ページとも完全一致。390px の JPG はフルページ撮影なので、修正前には画面外の部分も含む。

ローカル環境で /_vercel/insights/script.js が HTTP 404 となるため、コンソールエラーを含めた全項目の合格は確認できていない。日英の切替先や React エラーはこの CSS の対象外。
