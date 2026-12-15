"use client";
import { useMemo, useRef, useState } from "react";
import { all, baseline, inventory, type Catalog, type Item } from "./catalog";
import { headers, planImport, type Plan } from "./metadata-import";
import { botanicalFields, fieldLabels, scientificParts } from "./botanical";
import styles from "./batch.module.css";

function download(name: string, data: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function template() {
  const rows = all(baseline).map((w) =>
    headers
      .map(
        (name) =>
          (
            ({
              workId: w.id,
              websiteImage: w.image,
              imageSha256: inventory[w.image].hash,
              matchStatus: "pending",
              metadataReviewStatus: "pending",
            }) as Record<string, string>
          )[name] ?? "",
      )
      .join("\t"),
  );
  download(
    "cms-metadata-reference.tsv",
    "\uFEFF" + [headers.join("\t"), ...rows].join("\r\n"),
    "text/tab-separated-values;charset=utf-8",
  );
}
function Name({ raw, style }: { raw?: string; style?: string }) {
  try {
    return (
      <span className={styles.scientific}>
        {scientificParts(raw, style).map(({ text, italic }, i) =>
          italic ? <i key={i}>{text}</i> : text,
        )}
      </span>
    );
  } catch {
    return <span role="alert">原文と書式が一致しません</span>;
  }
}
export function BotanicalEditor({
  work,
  patch,
}: {
  work: Item;
  patch: (values: Partial<Item>) => void;
}) {
  return (
    <details>
      <summary>果物名・品種・学名・写真集キャプション</summary>
      <div className={styles.botany}>
        {work.bookImage && (
          <p>
            {work.bookImage} ・{" "}
            {work.metadataReviewStatus === "approved" ? "校正済み" : "要再確認"}
          </p>
        )}
        {(["captionJa", "captionEn"] as const).map((key) => (
          <label key={key}>
            {fieldLabels[key]}
            <textarea
              rows={6}
              aria-label={fieldLabels[key] + " " + work.id}
              value={work[key] ?? ""}
              onChange={(e) => patch({ [key]: e.target.value })}
            />
          </label>
        ))}
        {botanicalFields.map((field) => (
          <label key={field}>
            {fieldLabels[field]}
            <input
              aria-label={fieldLabels[field] + " " + work.id}
              value={work[field] ?? ""}
              onChange={(event) =>
                patch({
                  [field]: event.target.value,
                  ...(field === "scientificName"
                    ? { scientificStyle: "" }
                    : {}),
                })
              }
            />
          </label>
        ))}
        <small>
          斜体にする範囲を * で囲みます。書式が空欄のときは自動組版します。
        </small>
        <Name raw={work.scientificName} style={work.scientificStyle} />
      </div>
    </details>
  );
}
export default function MetadataImport({
  catalog,
  ja,
  dirty,
  backedUp,
  apply,
}: {
  catalog: Catalog;
  ja: boolean;
  dirty: boolean;
  backedUp: boolean;
  apply: (plan: Plan) => Promise<string>;
}) {
  const [input, setInput] = useState("");
  const [report, setReport] = useState("");
  const [message, setMessage] = useState("");
  const [reading, setReading] = useState(false);
  const sequence = useRef(0);
  const plan = useMemo(
    () => planImport(input, catalog, ja),
    [input, catalog, ja],
  );
  const [approved, approve] = useState<Plan | null>(null);
  const [backup, confirmBackup] = useState<Plan | null>(null);
  const active = plan.rows.filter((r) => !r.reason && r.changes.length);
  const overwrites = active.reduce(
    (n, r) => n + r.changes.filter((c) => c.before.trim()).length,
    0,
  );
  const disabled =
    reading ||
    !!plan.errors.length ||
    !active.length ||
    (!!overwrites && approved !== plan) ||
    (plan.book && (dirty || !backedUp || backup !== plan));
  async function load(file: File) {
    const ticket = ++sequence.current;
    setInput("");
    setMessage("");
    setReading(true);
    try {
      if (file.size > 2_000_000) throw Error();
      const content = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      if (ticket === sequence.current) setInput(content);
    } catch {
      if (ticket === sequence.current)
        setMessage("UTF-8のTSV（2MB以下）を選択してください。");
    } finally {
      if (ticket === sequence.current) setReading(false);
    }
  }
  async function submit() {
    if (disabled) return;
    try {
      const revision = await apply(plan);
      const summary =
        active.length +
        "件を" +
        (revision
          ? "非公開下書きに保存・照合しました"
          : "編集画面に反映しました。保存してください");
      setReport(
        JSON.stringify(
          {
            at: new Date().toISOString(),
            revision: revision || null,
            production: false,
            applied: active.map((r) => r.workId),
            rows: plan.rows,
          },
          null,
          2,
        ),
      );
      setInput("");
      setMessage(summary);
    } catch (e) {
      setMessage(
        "取込中止 ・ " + (e instanceof Error ? e.message : "書込失敗"),
      );
    }
  }
  return (
    <details className={styles.metadata}>
      <summary>表計算ソフトからまとめて貼り付け</summary>
      <div className={styles.toolbar}>
        <label>
          写真集・作品情報の読込
          <input
            type="file"
            aria-label="取込TSV"
            accept=".tsv,.txt"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void load(file);
            }}
          />
        </label>
        <button onClick={template}>178点のID・原本照合用TSVを保存</button>
      </div>
      <p>
        従来の3列・5列も使えます。空欄は変更しません。写真集形式は一致確認済み（confirmed）かつ校正済み（approved）の行だけを取り込みます。
      </p>
      <textarea
        aria-label="一括編集データ"
        data-testid="caption-batch-input"
        value={input}
        disabled={reading}
        onChange={(e) => {
          setInput(e.target.value);
          setMessage("");
        }}
      />
      {input && (
        <>
          <p>
            <strong>
              {plan.rows.length}件中、反映候補 {active.length}件 ・ 上書き{" "}
              {overwrites}項目
            </strong>
          </p>
          {!!plan.errors.length && (
            <div role="alert" className={styles.error}>
              全件反映を中止。{plan.errors.join(" ／ ")}
            </div>
          )}
          <ol className={styles.review}>
            {plan.rows.map((r, n) => (
              <li key={n}>
                <strong>
                  {r.bookImage} {r.workId || "ID未確定"} ・{" "}
                  {r.reason || "変更候補"}
                </strong>
                {r.image && <small>{r.image}</small>}
                {r.changes.map((c) => (
                  <div key={c.field}>
                    <b>
                      {fieldLabels[c.field]} ・{" "}
                      {c.before.trim() ? "上書き" : "新規"}
                    </b>
                    <span>{c.before || "（空欄）"}</span> →{" "}
                    <strong>{c.after || "自動組版"}</strong>
                  </div>
                ))}
                {!r.reason && plan.book && (
                  <Name
                    raw={
                      r.changes.find((c) => c.field === "scientificName")
                        ?.after ??
                      all(catalog).find((w) => w.id === r.workId)
                        ?.scientificName
                    }
                    style={
                      all(plan.next).find((w) => w.id === r.workId)
                        ?.scientificStyle
                    }
                  />
                )}
              </li>
            ))}
          </ol>
          {plan.book && (
            <p>
              {dirty ? (
                "先に現在の下書きを一括保存してください。"
              ) : !backedUp ? (
                <a href="#encrypted-backup">
                  取込前に全履歴の暗号化バックアップを保存してください。
                </a>
              ) : (
                <label>
                  <input
                    type="checkbox"
                    checked={backup === plan}
                    onChange={(e) =>
                      confirmBackup(e.target.checked ? plan : null)
                    }
                  />
                  取込前の暗号化ファイルの保存完了を確認した
                </label>
              )}
            </p>
          )}
          {!!overwrites && (
            <label>
              <input
                type="checkbox"
                data-testid="confirm-overwrites"
                checked={approved === plan}
                onChange={(e) => approve(e.target.checked ? plan : null)}
              />
              表示された既存文章の上書きを確認した
            </label>
          )}
          <button
            className={styles.primary}
            data-testid="caption-batch-apply"
            disabled={disabled}
            onClick={submit}
          >
            {plan.book
              ? "確認済みの行を非公開下書きに保存"
              : (ja ? "日本語" : "英語") + "の表を反映"}
          </button>
        </>
      )}
      {message && <p aria-live="polite">{message}</p>}
      {report && (
        <button
          onClick={() =>
            download("private-import-result.json", report, "application/json")
          }
        >
          前回の取込結果JSONを端末に保存（非公開）
        </button>
      )}
    </details>
  );
}
