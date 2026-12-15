# タイムカプセル作成後に起きた本番デプロイ更新（2026-12-15）

タイムカプセルの基準点①は、作成時点でProductionだった`0999618f90577f0225884e4dfcb9b7db63715b8b`であり、現在は最新Productionとは限らない。

その後、`main`がコミット`21bdff1f31ba377654ad35993d62581ca648b341`へ更新された。

- コミット：`Revert #56 and restore portfolio to #55 (#57)`
- 意味：言語表示保護を追加した`0999618`（PR #56）を取り消した。英語ページの日本語混入・表示崩れが再発し得るため、**この版を正常復元候補とはみなさない**。
- 新しいVercel Production：`dpl_2Ekj8t82CSUHTPUpaZqHDV4YrhSf`。確認時点READY。
- 変更後のコードの保全ブランチ：`safety/timecapsule-20261215-after-revert-21bdff`。このブランチにも公開直後のソースと作品画像のGit参照が保存されている。
- この追加状態の保管は、Vercelトラフィックを戻す操作ではない。

**表示が崩れた場合、第一候補は引き続き写真集22作品の情報公開前版`dpl_9U1r72ZMNPSFGHTBJft23AU2fbj3`**。画像やCMSまで壊れた場合は`dpl_8Put4ioqMt7XwxSAfU7JRu3yb63F`を検討する。

将来、所有者が明示承認してロールバックするまでは、ProductionもSanityも変更しない。
