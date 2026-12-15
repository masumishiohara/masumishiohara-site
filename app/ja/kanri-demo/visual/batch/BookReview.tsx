"use client";
import { useMemo, useState } from "react";
import { all, baseline, baselineById, type Catalog } from "./catalog";
import { fieldLabels } from "./botanical";
import { readBatch, reviewPlan, type Batch } from "./book-review";
import type { Plan } from "./metadata-import";
import styles from "./batch.module.css";

export default function BookReview({
  catalog,
  dirty,
  backedUp,
  apply,
}: {
  catalog: Catalog;
  dirty: boolean;
  backedUp: boolean;
  apply: (plan: Plan) => Promise<string>;
}) {
  const [batch, set] = useState<Batch | null>(null),
    [chosen, choose] = useState(new Set<string>()),
    [busy, lock] = useState(false),
    [msg, tell] = useState(""),
    [report, save] = useState("");
  const plan = useMemo(
    () => reviewPlan(batch?.records ?? [], catalog, chosen),
    [batch, catalog, chosen],
  );
  const [confirmed, confirm] = useState<Plan | null>(null);
  const active = plan.rows.filter((row) => !row.reason);
  const blocked =
    busy ||
    dirty ||
    !backedUp ||
    confirmed !== plan ||
    !!plan.errors.length ||
    !active.length;
  async function load(file: File) {
    lock(true);
    set(null);
    choose(new Set());
    tell("");
    try {
      set(await readBatch(file));
    } catch (e) {
      tell(String(e));
    } finally {
      lock(false);
    }
  }
  async function submit() {
    if (blocked) return;
    lock(true);
    try {
      const revision = await apply(plan);
      save(
        JSON.stringify(
          {
            at: new Date().toISOString(),
            revision,
            sha256: batch!.sha,
            production: false,
            approved: active.map((r) => r.workId),
            rows: plan.rows,
          },
          null,
          2,
        ),
      );
      tell(
        active.length +
          "件を非公開下書きに保存・照合しました。保留・除外 " +
          (plan.rows.length - active.length) +
          "件",
      );
      set(null);
    } catch (e) {
      tell("取込中止 " + String(e));
    } finally {
      lock(false);
    }
  }
  return (
    <details className={styles.metadata}>
      <summary>写真集の一括登録（非公開）</summary>
      <p>
        単独HTMLまたは未承認の4項目JSONを選択してください。画像・タイトル・既存の説明文は変更しません。
      </p>
      <input
        type="file"
        aria-label="写真集の照合資料"
        accept=".html,.json"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void load(file);
        }}
      />
      {batch && (
        <fieldset disabled={busy} className={styles.bookReview}>
          <legend>
            {plan.rows.length}件中、登録対象 {active.length}件
          </legend>
          <button
            onClick={() =>
              choose(
                new Set(
                  plan.rows
                    .filter((r) => r.reason === "未選択" || !r.reason)
                    .map((r) => r.bookImage),
                ),
              )
            }
          >
            候補をまとめて選択
          </button>
          <button onClick={() => choose(new Set())}>選択を解除</button>
          <ol className={styles.review}>
            {plan.rows.map((row, i) => {
              const r = batch.records[i],
                selectable = !row.reason || row.reason === "未選択";
              const image =
                row.image || baselineById.get(r.suggestion || "")?.image;
              return (
                <li key={r.book_image}>
                  <label>
                    <input
                      type="checkbox"
                      disabled={!selectable}
                      checked={!row.reason}
                      onChange={(e) => {
                        const next = new Set(chosen);
                        if (e.target.checked) next.add(r.book_image);
                        else next.delete(r.book_image);
                        choose(next);
                      }}
                    />
                    {r.book_image} ・ {row.workId || "未確定"} ・{" "}
                    {row.reason || "登録対象"}
                  </label>
                  {r.suggestion && !row.workId && (
                    <p>
                      参考候補 {r.suggestion}（別シリーズ・仕上げの確認が必要）
                    </p>
                  )}
                  <div className={styles.bookPair}>
                    {r.crop ? (
                      <img src={r.crop} alt="写真集" />
                    ) : (
                      <span>写真集原稿を参照</span>
                    )}
                    {image ? (
                      <img loading="lazy" src={image} alt="掲載作品" />
                    ) : (
                      <span>未特定</span>
                    )}
                  </div>
                  <strong>
                    {r.fruit_name_ja} / {r.fruit_name_en} ・{" "}
                    {r.cultivar_name_ja || "品種記載なし"} {r.cultivar_name_en}
                  </strong>
                  <div className={styles.scientific}>
                    {r.scientific_name_typographic_runs.map((p, k) =>
                      p.italic ? <i key={k}>{p.text}</i> : p.text,
                    )}
                  </div>
                  <p>{r.caption_ja}</p>
                  <p lang="en">{r.caption_en}</p>
                  <details>
                    <summary>差分・対応先の修正</summary>
                    <select
                      aria-label={r.book_image + " 対応先"}
                      value={row.workId}
                      onChange={(e) => {
                        const records = batch.records.slice();
                        records[i] = {
                          ...r,
                          cms_work_id_candidate: e.target.value || null,
                        };
                        set({ ...batch, records });
                        choose(new Set());
                      }}
                    >
                      <option value="">保留</option>
                      {all(baseline).map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.id}
                        </option>
                      ))}
                    </select>
                    <small>対応先の変更で選択をリセットします。</small>
                    {row.changes.map((c) => (
                      <div key={c.field}>
                        {fieldLabels[c.field]} {c.before || "（空欄）"} →{" "}
                        {c.after || "（空欄）"}
                      </div>
                    ))}
                  </details>
                </li>
              );
            })}
          </ol>
          {plan.errors.length > 0 && (
            <p role="alert">{plan.errors.join(" / ")}</p>
          )}
          {dirty ? (
            <p>先に下書きを保存してください。</p>
          ) : !backedUp ? (
            <a href="#encrypted-backup">
              全履歴の暗号化バックアップを保存してください
            </a>
          ) : (
            <label>
              <input
                type="checkbox"
                checked={confirmed === plan}
                disabled={!active.length || !!plan.errors.length}
                onChange={(e) => confirm(e.target.checked ? plan : null)}
              />
              バックアップの保存完了と選択した作品の画像・日英原稿を確認し、下書き登録を承認する
            </label>
          )}
          <button
            className={styles.primary}
            disabled={blocked}
            onClick={submit}
          >
            選択した{active.length}件を一括登録
          </button>
        </fieldset>
      )}
      <p role="status">{msg}</p>
      {report && (
        <button
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob([report], { type: "application/json" }),
            );
            a.download = "private-review.json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 30000);
          }}
        >
          承認記録と差分を保存（非公開）
        </button>
      )}
    </details>
  );
}
