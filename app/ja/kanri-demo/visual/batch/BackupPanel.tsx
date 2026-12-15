"use client";

import { useEffect, useState } from "react";
import { baseline, type Library } from "./catalog";
import type { State } from "./storage";
import {
  BACKUP_EXTENSION, commitRestoredBackup, decryptEncryptedBackup,
  exportEncryptedBackup, hasImportRecovery, rollbackImportedDraft,
} from "./encrypted-backup";
import styles from "./batch.module.css";

function explain(error: unknown) {
  return error instanceof Error ? error.message : "バックアップ処理に失敗しました。";
}
export default function BackupPanel({
  state, library, dirty, busy, onBusy, onRestored, onExported,
}: {
  state: State; library: Library; dirty: boolean; busy: boolean;
  onBusy: (busy: boolean) => void;
  onRestored: () => Promise<void>;
  onExported?: (head: string) => void;
}) {
  const [passphrase, setPassphrase] = useState("");
  const [repeat, setRepeat] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [hasRecovery, setHasRecovery] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [latestOnly, setLatestOnly] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("まだこの画面からバックアップを書き出していません。");
  const locked = running || dirty || busy;
  useEffect(() => {
    let active = true;
    hasImportRecovery().then((available) => {
      if (active) setHasRecovery(available);
    }).catch(() => {});
    return () => { active = false; };
  }, []);


  async function execute(operation: () => Promise<void>) {
    if (locked) return;
    onBusy(true);
    setRunning(true);
    setProgress("");
    try { await operation(); }
    catch (error) { setMessage("処理中止: " + explain(error)); }
    finally {
      onBusy(false);
      setRunning(false);
      setProgress("");
      setPassphrase("");
      setRepeat("");
    }
  }
  function progressFor(done: number, total: number) {
    setProgress("写真原本の検証と暗号化 " + done + " / " + total);
  }
  async function backup() {
    await execute(async () => {
      if (passphrase !== repeat) throw Error("確認用のパスフレーズと一致しません。");
      const initialId=crypto.randomUUID();
      const initial={head:initialId,history:[{id:initialId,time:new Date().toISOString(),label:"初期状態",catalog:baseline}]};
      const archive = await exportEncryptedBackup(
        !state.history.length ? initial :
        latestOnly ? { head: state.head, history: state.history.slice(0,1) } : state,
        library, passphrase, progressFor,
      );
      if (!latestOnly) {
        setProgress("全履歴の復号・照合中");
        const check = await decryptEncryptedBackup(archive, passphrase);
        if (JSON.stringify(check.state) !== JSON.stringify(state.history.length ? state : initial))
          throw Error("バックアップの履歴が元の下書きと一致しません。");
      }
      const download = document.createElement("a");
      const url = URL.createObjectURL(archive);
      download.href = url;
      download.download =
        "masumi-portfolio-backup-" + new Date().toISOString().slice(0, 10) + BACKUP_EXTENSION;
      document.body.append(download);
      download.click();
      download.remove();
      if (!latestOnly) onExported?.(state.head);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setMessage("暗号化バックアップ（" + Math.round(archive.size / 1024 / 1024) +
        "MB）の書き出しを開始しました。ダウンロード完了後、別の保存先にもコピーしてください。");
    });
  }
  async function restoreFromFile() {
    await execute(async () => {
      if (!selectedFile) throw Error("暗号化バックアップのファイルを選択してください。");
      if (!confirmReplace) throw Error("現在の下書きを置き換える確認が必要です。");
      setProgress("ファイルを復号・検証しています。");
      const inspected = await decryptEncryptedBackup(
        selectedFile, passphrase, (n, total) =>
          setProgress("写真原本と作品IDの検証 " + n + " / " + total),
      );
      // A full integrity check must finish before any database write happens.
      await commitRestoredBackup(inspected, state.head);
      await onRestored();
      setHasRecovery(true);
      setConfirmReplace(false);
      setSelectedFile(null);
      setMessage("暗号化バックアップから" + inspected.photoCount +
        "点の写真原本と下書き履歴を復元しました。公開サイトは変更していません。");
    });
  }

  async function undoImport() {
    await execute(async () => {
      await rollbackImportedDraft(state.head);
      await onRestored();
      setHasRecovery(true);
      setMessage("バックアップを読み込む直前の下書きへ戻しました。すべてこの端末内だけの操作です。");
    });
  }

  return (
    <section id="encrypted-backup" className={styles.library} data-testid="encrypted-backup-panel"
      aria-label="暗号化バックアップと復元" aria-busy={running}>
      <h2>非公開の暗号化バックアップと復元（無料・ローカル保存）</h2>
      <p>
        既存178点の原本と追加作品、キャプション、プロジェクト、下書き履歴を
        <strong> AES-256-GCM </strong>で暗号化して、パソコンに保存します。
        <strong>Sanity・Vercel・GitHubへ未公開作品を送信しません。</strong>
      </p>
      {dirty && <p role="alert">未保存の変更があります。先に「一括保存」を行ってください。</p>}
      {state.history.length === 0 && (
        <p role="alert">下書きがない場合は初期状態を暗号化して保存します。</p>
      )}
      <p>重要：ブラウザのデータ消去や端末の故障に備えて、書き出したファイルを別の保存先にも保管してください。
        パスフレーズを忘れた場合、復元できません。</p>
      <div className={styles.toolbar}>
        <label>
          バックアップ用パスフレーズ（12文字以上）
          <input aria-label="バックアップ用パスフレーズ" type="password"
            autoComplete="new-password" value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)} />
        </label>
        <label>
          確認用のパスフレーズ
          <input aria-label="確認用のパスフレーズ" type="password"
            autoComplete="new-password" value={repeat}
            onChange={(event) => setRepeat(event.target.value)} />
        </label>
        <label>
          <input type="checkbox" disabled={locked} checked={latestOnly}
            onChange={e=>setLatestOnly(e.target.checked)} />
          最新版のみ保存する（過去の履歴と確認版の指定を除外。正式公開には全履歴が必要です）
        </label>
        <button data-testid="export-encrypted-backup"
          disabled={locked || passphrase.length < 12 ||
            repeat.length < 12}
          onClick={backup}>{latestOnly ? "最新版と使用中の原本を暗号化して保存" : "写真原本と全履歴を暗号化して保存"}</button>
      </div>
      <div className={styles.toolbar}>
        <label>
          暗号化バックアップファイルを選択
          <input aria-label="暗号化バックアップファイル" type="file"
            accept={BACKUP_EXTENSION} onChange={(event) => {
              setSelectedFile(event.target.files?.[0] ?? null);
              setConfirmReplace(false);
            }} />
        </label>
        <label>
          <input type="checkbox" aria-label="現在の下書きを置き換えることを確認"
            checked={confirmReplace} onChange={(event) =>
              setConfirmReplace(event.target.checked)} />
          検証後、現在のブラウザ内下書きをバックアップの内容に置き換える
        </label>
        <button data-testid="restore-encrypted-backup"
          disabled={locked || !selectedFile || !confirmReplace || passphrase.length < 12}
          onClick={restoreFromFile}>ファイルを検証して復元</button>
        <button data-testid="undo-imported-backup" disabled={locked || !hasRecovery}
          onClick={undoImport}>バックアップ取込前の下書きに戻す</button>
      </div>
      {progress && <p role="status">{progress}</p>}
      <p role="status" data-testid="backup-result">{message}</p>
      <small>暗号化にはPBKDF2-SHA-256とAES-256-GCMを使用します。
        パスフレーズは保存・送信せず、間違った暗号や破損ファイルはデータベースを変更する前に拒否します。
        これは本番作品を公開する操作ではありません。</small>
    </section>
  );
}
