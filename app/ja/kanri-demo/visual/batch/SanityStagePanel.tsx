"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Catalog, Library } from "./catalog";
import styles from "./batch.module.css";

type Capability = { configured: boolean; dataset: string | null; writesDisabledReason: string | null };
type StageStatus = Capability & {
  current: null | { batchId: string; workCount: number; projectCount: number;
    fingerprint: string; revision?: string; createdAt: string; publishedAt?: string };
  history: Array<{ _id: string; batchId: string; createdAt: string;
    workCount: number; projectCount: number; fingerprint: string }>;
};
type StageAudit = {
  available: boolean; staticWorks: number; staticSeries: number;
  sanityWorks?: number; sanitySeries?: number; matchedWorkIds?: number;
  missingSanityWorks?: number; error?: string;
};
type StagePlan = {
  ready: boolean; workCount: number; projectCount: number; documentCount: number;
  fingerprint: string; issues: string[]; missingAssets: string[]; warnings: string[];
};
type AssetMap = Record<string, { assetId: string; sha256?: string }>;
type ServerResponse = Record<string, unknown>;

const endpoint = "/api/owner/cms";
const uploadEndpoint = "/api/owner/cms/upload";
const MAX_SAFE_UPLOAD = 4 * 1024 * 1024;
const ASSET_MAP_KEY = "masumi-cms-isolated-stage-asset-map";

async function getJSON<T>(path: string): Promise<T> {
  const response = await fetch(path, { credentials: "same-origin", cache: "no-store" });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Sanityの照会に失敗しました。");
  return result as T;
}
async function postJSON<T>(body: object): Promise<T> {
  const response = await fetch(endpoint, {
    method: "POST", credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json", "x-cms-action": "1" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Sanityの処理に失敗しました。");
  return result as T;
}
async function postImage(file: File): Promise<{ assetId: string; sha256: string }> {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch(uploadEndpoint, {
    method: "POST", headers: { "x-cms-action": "1" },
    credentials: "same-origin", body,
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "画像のアップロードに失敗しました。");
  return result;
}

function explain(error: unknown) {
  return error instanceof Error ? error.message : "処理できませんでした。";
}

export default function SanityStagePanel({
  catalog, library, onImport,
}: {
  catalog: Catalog; library: Library;
  onImport: (next: Catalog) => void;
}) {
  const [status, setStatus] = useState<StageStatus | null>(null);
  const [audit, setAudit] = useState<StageAudit | null>(null);
  const [plan, setPlan] = useState<StagePlan | null>(null);
  const [stageMap, setStageMap] = useState<AssetMap>({});
  const stageMapRef = useRef<AssetMap>({});
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("");
  const [confirmTestPublish, setConfirmTestPublish] = useState(false);
  const [selectedHistory, setSelectedHistory] = useState("");
  const [wasLoaded, setWasLoaded] = useState(false);

  function keepMap(map: AssetMap) {
    setStageMap(map);
    stageMapRef.current = map;
    try { sessionStorage.setItem(ASSET_MAP_KEY, JSON.stringify(map)); }
    catch { /* Browser remains operational with an in-memory map. */ }
  }
  const refresh = useCallback(async () => {
    const result = await getJSON<StageStatus>(endpoint + "?view=status");
    setStatus(result);
    return result;
  }, []);

  useEffect(() => {
    let current = true;
    try {
      const stored = sessionStorage.getItem(ASSET_MAP_KEY);
      if (stored) {
        const map = JSON.parse(stored) as AssetMap;
        if (map && typeof map === "object" && !Array.isArray(map)) {
          setStageMap(map);
          stageMapRef.current = map;
        }
      }
    } catch { /* Do not overwrite any data on a storage failure. */ }
    refresh().catch((err) => { if (current) setMessage(explain(err)); })
      .finally(() => { if (current) setWasLoaded(true); });
    return () => { current = false; };
  }, [refresh]);

  async function run(task: () => Promise<void>) {
    if (running) return;
    setRunning(true);
    setProgress("");
    setMessage("");
    try { await task(); }
    catch (error) { setMessage("操作中止: " + explain(error)); }
    finally { setRunning(false); setProgress(""); }
  }

  async function inspectProduction() {
    await run(async () => {
      const result = await getJSON<StageAudit>(endpoint + "?view=audit");
      setAudit(result);
      setMessage("本番Sanityを読み取り専用で監査しました。写真と公開ページは変更していません。");
    });
  }
  async function dryRun() {
    await run(async () => {
      const result = await postJSON<StagePlan>({
        action: "dryRun", catalog, imageMap: stageMapRef.current,
      });
      setPlan(result);
      setMessage(result.ready
        ? "移行プランの検証に成功しました。下書き保存はまだ行っていません。"
        : "移行前に確認が必要です。未転送の画像または入力エラーがあります。");
    });
  }
  async function importExisting() {
    await run(async () => {
      if (!status?.configured) throw Error(
        status?.writesDisabledReason || "隔離Sanityへの接続が必要です。");
      const originals = [...new Set(catalog.projects.flatMap((p) =>
        p.works.map((w) => w.image)))].filter((key) =>
          key.startsWith("/gallery/") && !stageMapRef.current[key],
        );
      const failures: string[] = [];
      for (let i = 0; i < originals.length; i++) {
        const path = originals[i];
        setProgress("元の写真を隔離Sanityへ転送しています: " +
          (i + 1) + " / " + originals.length);
        try {
          const result = await postJSON<{
            sourcePath: string; assetId: string;
            dimensions?: { width?: number; height?: number } | null;
          }>({ action: "importExistingAsset", sourcePath: path });
          if (result.sourcePath !== path) throw Error("画像の照合が一致しません。");
          const original = library[path];
          if (original && result.dimensions &&
            (result.dimensions.width !== original.width ||
             result.dimensions.height !== original.height)) {
            throw Error("元の画像のピクセル寸法が一致しません。");
          }
          keepMap({ ...stageMapRef.current, [path]: { assetId: result.assetId } });
        } catch (error) {
          failures.push(path + ": " + explain(error));
        }
      }
      if (failures.length) throw Error(
        failures.length + "点の取り込みに失敗しました。失敗分だけ再実行できます: " +
        failures.slice(0, 4).join("; "),
      );
      setMessage("隔離Sanityへ既存画像 " + originals.length +
        "点を取り込みました。元の公開画像と本番データは変更していません。");
    });
  }

  async function stage() {
    await run(async () => {
      if (!status?.configured) throw Error(
        status?.writesDisabledReason || "隔離Sanityデータセットへの接続が必要です。",
      );
      // Upload only photographs that are held in the owner's local gallery.
      // In all cases keep file bytes unchanged (no color correction / resizing).
      const missing = [...new Set(catalog.projects.flatMap((p) =>
        p.works.map((w) => w.image)))]
        .filter((key) => key.startsWith("local:") && !stageMapRef.current[key]);
      const failures: string[] = [];
      for (let i = 0; i < missing.length; i++) {
        const key = missing[i];
        const stored = library[key];
        setProgress("画像アセットを検証・登録中 " + (i + 1) + " / " + missing.length);
        if (!stored?.file) {
          failures.push(key + ": 元ファイルがありません。");
          continue;
        }
        if (stored.file.size > MAX_SAFE_UPLOAD) {
          failures.push(key + ": Vercel標準制限により4MBを超えるファイルの直接アップロードは未対応です。");
          continue;
        }
        const extension = stored.file.type === "image/png" ? ".png"
          : stored.file.type === "image/webp" ? ".webp" : ".jpg";
        const formFile = new File([stored.file], key.slice(6) + extension,
          { type: stored.file.type });
        try {
          const uploaded = await postImage(formFile);
          if (uploaded.sha256 !== key.slice(6))
            throw Error("転送した画像のSHA-256が一致しません。");
          keepMap({ ...stageMapRef.current,
            [key]: { assetId: uploaded.assetId, sha256: uploaded.sha256 } });
        } catch (err) { failures.push(key + ": " + explain(err)); }
      }
      if (failures.length) throw Error(
        failures.length + "点の登録が完了していません: " + failures.slice(0, 3).join("; "),
      );
      setProgress("全作品の対応関係を検証しています。");
      const report = await postJSON<StagePlan>({
        action: "dryRun", catalog, imageMap: stageMapRef.current,
      });
      setPlan(report);
      if (!report.ready) throw Error(
        [...report.issues, ...report.missingAssets].slice(0, 5).join("; ")
      );
      setProgress("隔離Sanityへ下書きを原子的に保存しています。");
      const stored = await postJSON<{ batchId: string; publishedToProduction: boolean }>({
        action: "stage", catalog, imageMap: stageMapRef.current,
        expectedRev: status.current?.revision ?? null,
      });
      if (stored.publishedToProduction) throw Error("予期しない公開応答を検出しました。");
      await refresh();
      setMessage("隔離Sanityへ下書きを保存しました（" + stored.batchId.slice(0, 8) +
        "）。本番サイトとProductionデータは変更していません。");
    });
  }
  async function testPublish() {
    await run(async () => {
      if (!status?.configured || !status.current?.batchId)
        throw Error("隔離テスト用の下書きを保存してください。");
      const result = await postJSON<{ publishedToIsolatedDataset: boolean;
        publishedToProduction: boolean }>({
        action: "publishTest", batchId: status.current.batchId,
        confirmation: "PUBLISH_TO_ISOLATED_SANITY_DATASET",
      });
      if (!result.publishedToIsolatedDataset || result.publishedToProduction)
        throw Error("公開先を確認できません。");
      setConfirmTestPublish(false);
      await refresh();
      setMessage("隔離されたSanityテスト環境への公開を確認しました。本番は変更していません。");
    });
  }
  async function restore() {
    await run(async () => {
      if (!selectedHistory || !status?.current?.revision)
        throw Error("復元する履歴を選択してください。");
      await postJSON({
        action: "restore", historyId: selectedHistory,
        expectedRev: status.current.revision,
      });
      await refresh();
      setSelectedHistory("");
      setMessage("隔離Sanityの以前の下書きを新しい版として復元しました。本番は未変更です。");
    });
  }
  async function loadRemote() {
    await run(async () => {
      const result = await getJSON<{
        catalog: Catalog; imageMap: AssetMap; revision: string; batchId: string;
      }>(endpoint + "?view=load");
      // A remote catalog can reference images uploaded in a different browser.
      // Do not import it if this device doesn't have its original local Blob.
      const absent = result.catalog.projects.flatMap((p) => p.works)
        .filter((w) => w.image.startsWith("local:") && !library[w.image]);
      if (absent.length) throw Error(
        "この端末に画像原本がない作品が" + absent.length +
        "点あります。誤表示を防ぐため、下書きの取り込みは中止しました。",
      );
      keepMap(result.imageMap);
      onImport(result.catalog);
      await refresh();
      setMessage("隔離Sanityの下書きを管理画面へ読み込みました。未保存の編集として表示します。");
    });
  }

  return (
    <section id="sanity-stage-panel" className={styles.library} data-testid="sanity-stage-panel" aria-label="Sanity安全接続">
      <h2>Sanityとの安全な接続（隔離テスト環境）</h2>
      <p>この機能は本番Sanityとは別のデータセットで、保存・復元・公開相当の操作を検証するためのものです。
        実サイトへの公開機能ではありません。</p>
      <div className={styles.toolbar}>
        <button onClick={inspectProduction} disabled={running || !wasLoaded} data-testid="audit-sanity">本番Sanityの読取り監査</button>
        <button onClick={dryRun} disabled={running || !wasLoaded} data-testid="cms-dry-run">作品の対応関係を検証</button>
        <button onClick={() => void run(async () => { await refresh(); setMessage("状態を再取得しました。"); })}
          disabled={running || !wasLoaded}>接続状態を更新</button>
      </div>
      {audit && <p role="status" data-testid="sanity-audit">
        {audit.available
          ? "静的作品 " + audit.staticSeries + "系列・" + audit.staticWorks +
            "点 / 公開Sanity " + audit.sanitySeries + "系列・" + audit.sanityWorks +
            "点（作品ID一致 " + audit.matchedWorkIds + "点）"
          : "本番Sanityの読取に失敗: " + audit.error}
      </p>}
      {plan && (
        <div data-testid="cms-plan">
          <p>移行プラン：{plan.projectCount}系列、{plan.workCount}点、{plan.documentCount}ドキュメント。</p>
          <p>検証：{plan.ready ? "一致" : "要確認"} / エラー {plan.issues.length} /
            未転送画像 {plan.missingAssets.length} / 未翻訳など {plan.warnings.length}</p>
          {plan.issues.concat(plan.missingAssets).slice(0, 6).map((item, i) =>
            <p key={i} role="alert">{item}</p>)}
        </div>
      )}
      <p>接続先：{status?.dataset || "未設定"}　/　
        {status?.configured ? "隔離Sanityへのアクセス設定あり" :
          (status?.writesDisabledReason || (wasLoaded ? "接続設定がありません。" : "確認中…"))}</p>
      {status?.current && (
        <p data-testid="stage-revision">下書き版：{status.current.batchId.slice(0, 8)} /
          {status.current.projectCount}系列・{status.current.workCount}点、
          保存日時 {new Date(status.current.createdAt).toLocaleString("ja-JP")}</p>
      )}
      <p>既存ギャラリー画像は安全なURL照合によって隔離Sanityへ取り込めます。
        新しく追加した画像のアップロードは現在、1ファイル4MB以内の隔離テスト用です。
        大きな元写真は未対応として処理を停止します。勝手な圧縮やトリミングはしません。</p>
      <div className={styles.toolbar}>
        <button data-testid="import-existing-assets"
          disabled={running || !status?.configured}
          onClick={importExisting}>
          既存画像を隔離Sanityへ一括移行（未登録分のみ）
        </button>
        <button data-testid="stage-to-sanity" disabled={running || !status?.configured}
          onClick={stage}>画像を確認して隔離Sanityへ下書きを一括保存</button>
        <button data-testid="load-from-sanity" disabled={running || !status?.configured}
          onClick={loadRemote}>隔離Sanityの下書きを読み込む</button>
        <button disabled={running || !status?.current || !status.configured}
          onClick={() => setConfirmTestPublish((v) => !v)}>隔離環境の公開テスト</button>
      </div>
      {confirmTestPublish && (
        <div role="group" aria-label="隔離環境の公開テスト確認">
          <p>これは指定された別データセットだけを更新します。Productionや公開サイトには反映しません。</p>
          <button data-testid="confirm-test-publish" disabled={running}
            onClick={testPublish}>隔離データセット内だけで公開を検証</button>
          <button onClick={() => setConfirmTestPublish(false)} disabled={running}>中止</button>
        </div>
      )}
      {status && status.history.length > 0 && (
        <div className={styles.toolbar}>
          <select aria-label="隔離Sanityの復元履歴" value={selectedHistory}
            onChange={(e) => setSelectedHistory(e.target.value)}>
            <option value="">復元履歴を選択</option>
            {status.history.map((h) => (
              <option key={h._id} value={h._id}>
                {new Date(h.createdAt).toLocaleString("ja-JP")} {h.workCount}点
              </option>
            ))}
          </select>
          <button onClick={restore} disabled={!selectedHistory || running}>隔離下書きを以前の版へ復元</button>
        </div>
      )}
      <p role="status">{progress || message}</p>
      <small>ProductionのCMSデータと実作品は、この管理画面からは公開・上書きできません。
        公開には別の最終審査・所有者承認が必要です。</small>
    </section>
  );
}
