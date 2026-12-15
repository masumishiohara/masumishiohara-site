"use client";

import { useEffect, useMemo, useState } from "react";
import { baseline, validate, type Catalog, type Library } from "./catalog";
import { makeFreeReleasePlan } from "./free-release-plan";
import styles from "./batch.module.css";
import ProductionReleasePanel from "./ProductionReleasePanel";
import { verify } from "./storage";
import {
  readSimulation, restorePreviousSimulation, simulatePublication,
  type SimulationState,
} from "./browser-release-simulator";

type PublicAudit = {
  available: boolean; staticWorks: number; staticSeries: number;
  sanityWorks?: number; sanitySeries?: number; matchedWorkIds?: number;
  error?: string;
};

export default function FreePublishPanel({
  catalog, library, dirty, saved, backedUp, commit,
}: {
  catalog: Catalog; library: Library; dirty: boolean; saved: boolean;
  backedUp: boolean; commit: string;
}) {
  const verification = useMemo(() => validate(catalog, library), [catalog, library]);
  const plan = useMemo(
    () => makeFreeReleasePlan(
      baseline, catalog, verification.errors, verification.warnings,
    ), [catalog, verification],
  );
  const [audit, setAudit] = useState<PublicAudit | null>(null);
  const [busy, setBusy] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [reviewedCatalog, setReviewedCatalog] = useState<Catalog | null>(null);
  const [sim, setSim] = useState<SimulationState | null>(null);
  const [simProgress, setSimProgress] = useState("");
  const reviewMatches = reviewed && reviewedCatalog === catalog;
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    readSimulation().then((found) => {
      if (active) setSim(found);
    }).catch(() => {
      if (active) setMessage("テスト公開の記録を読み込めません。");
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    setReviewed(false);
    setReviewedCatalog(null);
  }, [catalog]);

  async function auditSanity() {
    if (busy) return;
    setBusy(true);
    try {
      // Only aggregate public Sanity data is requested. The private draft
      // catalog, local files and captions are never sent in this request.
      const response = await fetch("/api/owner/cms?view=audit", {
        cache: "no-store", credentials: "same-origin",
      });
      if (!response.ok) throw Error("公開済みSanity情報を取得できません。");
      const result = await response.json() as PublicAudit;
      setAudit(result);
      setMessage(result.available ? "公開済みSanityデータを読み取っただけです。" :
        "Sanityの登録件数を確認できませんでした。接続後に再試行してください。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "読取に失敗しました。");
    } finally { setBusy(false); }
  }

  async function exportReview() {
    if (busy || dirty || !saved || !reviewMatches ||
      plan.errorMessages.length || !plan.changes.length) return;
    setBusy(true);
    try {
      // A local review document, not a publish credential or a document
      // that Sanity can import automatically. Contains no original bytes.
      const json = JSON.stringify({
        ...plan,
        reviewOnly: true,
        ownerReviewRequired: true,
        productionWriteAuthorized: false,
      }, null, 2);
      const bytes = new TextEncoder().encode(json);
      const hash = await crypto.subtle.digest("SHA-256", bytes);
      const sum = Array.from(new Uint8Array(hash), (n) =>
        n.toString(16).padStart(2, "0")).join("");
      const file = new Blob([json, "\n"], { type: "application/json" });
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = "cms-local-review-" + sum.slice(0, 10) + ".json";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setMessage("差分一覧を端末に書き出しました。識別子 SHA-256：" +
        sum.slice(0, 16) + "。Sanityや公開サイトは変更していません。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "差分の書き出しに失敗しました。");
    } finally { setBusy(false); }
  }


  async function runRehearsal(injectFailure: boolean) {
    if (busy || dirty || !saved || !reviewMatches ||
      plan.errorMessages.length || !plan.changes.length || !sim) return;
    setBusy(true);
    setMessage(injectFailure ? "途中失敗の故障試験を実行中…" : "写真原本を検証してテスト公開を処理中…");
    setSimProgress("既存写真と追加作品のSHA-256を検証しています。");
    try {
      await verify(catalog, library, (n, total) =>
        setSimProgress("写真原本を検証 " + n + " / " + total));
      const state = await simulatePublication(
        catalog, library, sim.pointer?.rev ?? null, injectFailure);
      setSim(state);
      setMessage("端末内のテスト公開に成功。公開版 " +
        (state.pointer?.active || "").slice(0, 12) +
        "。Sanityや本番には何も送信していません。");
    } catch (error) {
      // The mock transaction intentionally aborts before pointer commit.
      const observed = await readSimulation().catch(() => sim);
      setSim(observed);
      setMessage(error instanceof Error ? "テスト公開を中断：" + error.message :
        "テスト公開を中断しました。");
    } finally {
      setSimProgress("");
      setBusy(false);
    }
  }
  async function undoRehearsal() {
    if (busy || !sim?.pointer) return;
    setBusy(true);
    setMessage("直前のテスト公開版へ復元しています…");
    try {
      const state = await restorePreviousSimulation(
        sim.pointer.rev, library);
      setSim(state);
      setMessage("テスト公開を直前の正常な状態に戻しました。本番は未変更です。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "復元に失敗しました。");
    } finally { setBusy(false); }
  }

  return (
    <section className={styles.library} id="sanity-free-release"
      aria-label="無料プランでの公開前確認" data-testid="free-release-panel">
      <h2>Sanity Free：公開前の最終確認（本番未反映）</h2>
      <p>
        <strong>未発表作品・非公開文章・画像原本はSanityへ送信しません。</strong>
        この画面では変更前後を確認し、承認候補の差分一覧を端末へ保存できます。
        本番サイトへ公開する機能は、所有者による最終承認と安全な配信・復旧試験が終わるまで提供しません。
      </p>
      <div className={styles.toolbar}>
        <button data-testid="read-public-sanity" onClick={auditSanity} disabled={busy}>
          公開Sanityの登録件数だけを確認
        </button>
        <button data-testid="view-local-diff"
          onClick={() => { setShowReview((v) => !v); setReviewed(false); setReviewedCatalog(null); }}>
          {showReview ? "差分一覧を閉じる" : "公開前の差分一覧を見る"}
        </button>
      </div>
      {audit && <p data-testid="free-sanity-audit">
        {audit.available
          ? "GitHub静的掲載 " + audit.staticSeries + "系列・" + audit.staticWorks +
            "点 ／ 公開Sanity " + audit.sanitySeries + "系列・" + audit.sanityWorks +
            "点 （作品ID一致 " + audit.matchedWorkIds + "点）"
          : "GitHub静的掲載 " + audit.staticSeries + "系列・" + audit.staticWorks + "点 ／ " + audit.error}
      </p>}
      <p data-testid="free-release-summary">
        既存 {plan.originalProjectCount}系列・{plan.originalWorkCount}作品 ／
        編集後 {plan.updatedProjectCount}系列・{plan.updatedWorkCount}作品 ／
        変更 {plan.changes.length}件 ／
        エラー {plan.errorMessages.length}件 ／
        確認事項 {plan.warningMessages.length}件
      </p>
      {dirty && <p role="alert">下書きに未保存の変更があります。最初に「一括保存」を実行してください。</p>}
      {!saved && <p role="alert">保存済みの下書きがありません。先に作品を保存してください。</p>}
      {plan.errorMessages.length > 0 && (
        <details open>
          <summary>公開準備を中止する検査エラー</summary>
          {plan.errorMessages.slice(0, 15).map((item, index) =>
            <p key={index} role="alert">{item}</p>)}
        </details>
      )}
      {showReview && (
        <div data-testid="free-release-diff">
          <h3>変更内容（表示のみ・外部送信なし）</h3>
          {!plan.changes.length && <p>現在の公開データからの変更はありません。</p>}
          {plan.changes.map((item) => (
            <details key={item.kind + item.id}>
              <summary>{item.kind === "work" ? "作品" : item.kind === "series" ? "シリーズ" : "文章"}
                ：{item.id} — {item.description}</summary>
              <div className={styles.toolbar}>
                <div style={{ minWidth: "40%", overflowWrap: "anywhere" }}>
                  <strong>変更前</strong>
                  <pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(item.before, null, 2)}</pre>
                </div>
                <div style={{ minWidth: "40%", overflowWrap: "anywhere" }}>
                  <strong>変更後</strong>
                  <pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(item.after, null, 2)}</pre>
                </div>
              </div>
            </details>
          ))}
        </div>
      )}
      <div className={styles.toolbar}>
        <label>
          <input type="checkbox" data-testid="review-confirmation" checked={reviewMatches}
            onChange={(event) => {
              setReviewed(event.target.checked);
              setReviewedCatalog(event.target.checked ? catalog : null);
            }} />
          差分と写真のページ全体表示を確認した（まだ公開を承認する操作ではありません）
        </label>
        <button data-testid="export-local-release-review"
          disabled={busy || dirty || !saved || !reviewMatches ||
            plan.errorMessages.length > 0 || !plan.changes.length}
          onClick={exportReview}>
          公開候補の差分をローカルファイルに保存
        </button>
      </div>

      <fieldset data-testid="publication-rehearsal" disabled={busy}>
        <legend>公開・復元のリハーサル（端末内のみ・本番書き込みなし）</legend>
        <p>
          写真原本のSHA-256を全件確認してから、公開版全体を一度に切り替える処理を
          IndexedDB内で再現します。故障を注入した場合でも、旧版への参照を維持します。
          <strong>これは実際のSanity公開ではありません。</strong>
        </p>
        <p data-testid="sim-publish-status">
          {sim
            ? "テスト公開版：" + (sim.pointer?.active ? sim.pointer.active.slice(0, 16) : "静的サイトの既存版") +
              " ／ テスト履歴：" + sim.releaseCount + "版"
            : "テスト公開の状態を確認中…"}
        </p>
        <div className={styles.toolbar}>
          <button data-testid="sim-publish" onClick={() => runRehearsal(false)}
            disabled={!sim || dirty || !saved || !reviewMatches ||
              plan.errorMessages.length > 0 || !plan.changes.length}>
            原本を照合してテスト公開
          </button>
          {process.env.NODE_ENV !== "production" && (
            <button data-testid="sim-fail" onClick={() => runRehearsal(true)}
              disabled={!sim || dirty || !saved || !reviewMatches ||
                plan.errorMessages.length > 0 || !plan.changes.length}>
              公開途中の故障を再現
            </button>
          )}
          <button data-testid="sim-rollback" onClick={undoRehearsal}
            disabled={!sim?.pointer}>
            直前のテスト公開版へ復元
          </button>
        </div>
        {simProgress && <p role="status" data-testid="sim-progress">{simProgress}</p>}
        <small>公開処理はこのブラウザ内で完結します。Sanity productionへの正式公開は
          別途所有者が承認するまで無効です。</small>
      </fieldset>

      <ProductionReleasePanel catalog={catalog} library={library}
        dirty={dirty} saved={saved} reviewed={reviewMatches}
        backedUp={backedUp} commit={commit} />
      <p role="status">{message}</p>
      <small>
        出力したJSONは参照・審査用であり、Sanityへの公開処理を行うファイルではありません。
        写真原本の暗号化バックアップは別の「バックアップと復元」欄で行ってください。
        本番公開・mainへのマージは、所有者の別途明示的な承認が必要です。
      </small>
    </section>
  );
}
