"use client";
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  draftRequest,
  readDraft,
  draftKey,
  legacyKey,
  panLimit,
  initial,
  type SavedPhotoDraft,
  type Settings,
} from "./drafts";
import { pack, unpack, validate } from "./package";
import { snapshot } from "./compare/snapshot";
import Board from "./Board";
import styles from "./page.module.css";

// 負号だけを入力中の空値を、前の数値で上書きしない。
function PrecisionInput({
  label,
  min,
  max,
  value,
  update,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  update: (n: number) => void;
}) {
  const [editing, setEditing] = useState<string>();
  return (
    <input
      type="number"
      aria-label={label}
      min={min}
      max={max}
      step={0.1}
      value={editing ?? value}
      onBlur={() => setEditing(undefined)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onChange={(e) => {
        const n = e.target.valueAsNumber;
        setEditing(e.target.value);
        if (Number.isFinite(n))
          update(Math.max(min, Math.min(max, Math.round(n * 10) / 10)));
      }}
    />
  );
}

export default function Room({ commit }: { commit: string }) {
  const compare = usePathname().endsWith("/compare");
  const [phone, setPhone] = useState(false);
  const [html, setHtml] = useState("");
  const [draft, setDraft] = useState<SavedPhotoDraft>();
  const [saved, setSaved] = useState(false);
  const [selected, setSelected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [message, tell] = useState("");
  const select = useCallback(() => setSelected(true), []);
  useEffect(() => {
    let active = true;
    setPhone(window.innerWidth < 700);
    fetch("/", { cache: "no-store" })
      .then((r) => r.text())
      .then((text) => {
        if (active) setHtml(snapshot(text));
      })
      .catch(() => {
        if (active) tell("トップページを読み込めません。");
      });
    if (compare || new URLSearchParams(location.search).get("resume") === "1")
      restore();
    return () => {
      active = false;
    };
  }, [compare]);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    tell("");
    try {
      await task();
    } catch (e) {
      tell(e instanceof Error ? e.message : "処理できませんでした。");
    } finally {
      setBusy(false);
    }
  }
  function restore() {
    run(async () => {
      const stored =
        (await readDraft(draftKey)) ?? (await readDraft(legacyKey));
      const value = stored && (await validate(stored));
      if (!value) throw Error("このブラウザーに下書きがありません。");
      const converted = stored.key === legacyKey;
      if ((converted || value.commit !== commit) && compare)
        throw Error(
          "別の版の下書きです。画像管理室で復元し、再保存してください。",
        );
      setDraft(value);
      select();
      setSaved(!converted && value.commit === commit);
      if (converted) {
        tell(
          "旧下書きの位置を変換しました。±200%の範囲で配置を確認して保存してください。旧下書きは残ります。",
        );
        return;
      }
      tell(
        value.commit === commit
          ? "保存済みの下書きです。"
          : "別の版から復元しました。現在の配置を確認して保存してください。",
      );
    });
  }
  function load(file: File, portable: boolean) {
    run(async () => {
      const imported = portable ? await unpack(file) : undefined;
      const value =
        imported?.draft ??
        (await validate({
          ...initial,
          file,
          name: file.name,
          key: draftKey,
          commit,
          savedAt: new Date().toISOString(),
        }));
      setDraft(value);
      select();
      setSaved(false);
      if (imported?.converted) {
        tell(
          "旧ファイルの位置を変換しました。±200%の範囲で配置を確認して保存してください。",
        );
        return;
      }
      tell(
        value.commit === commit
          ? "一時表示中です。"
          : "別の版のファイルです。現在の配置を確認して保存してください。",
      );
    });
  }
  const change = useCallback((values: Partial<Settings>) => {
    const savedAt = new Date().toISOString();
    setDraft((previous) => previous && { ...previous, ...values, savedAt });
    setSaved(false);
    tell("");
  }, []);
  function save() {
    run(async () => {
      if (!draft) return;
      const value = {
        ...draft,
        commit,
        savedAt:
          draft.commit === commit ? draft.savedAt : new Date().toISOString(),
      };
      await draftRequest("readwrite", (store) => store.put(value));
      setDraft(value);
      setSaved(true);
      tell("このブラウザーに保存しました。");
    });
  }
  function download() {
    run(async () => {
      if (!draft) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await pack(draft));
      link.download = "home-hero-" + commit.slice(0, 7) + ".msphoto";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      tell("更新ファイルを書き出しました。公開はされません。");
    });
  }
  const base = "/ja/kanri-demo/visual";
  return (
    <main className={styles.app} lang="ja">
      <header className={styles.header}>
        <div>
          <h1>{compare ? "変更前後の比較" : "画像管理室"}</h1>
          <p>プレビュー専用 ・ 写真はこの端末だけで扱います。</p>
          {!compare && <a href="/ja/kanri-demo/visual/multi">日英・多言語管理室を開く →</a>}
        </div>
        <div className={styles.toggle}>
          <button
            aria-pressed={!phone}
            onClick={() => {
              setReady(false);
              setPhone(false);
            }}
            disabled={!phone}
          >
            PC
          </button>
          <button
            aria-pressed={phone}
            onClick={() => {
              setReady(false);
              setPhone(true);
            }}
            disabled={phone}
          >
            スマートフォン
          </button>
        </div>
        {compare && <a href={base + "?resume=1"}>画像管理室に戻る</a>}
      </header>
      <div className={compare ? undefined : styles.layout}>
        {html && (!compare || draft) && (
          <Board
            key={String(phone)}
            {...{ phone, compare, html, draft, selected, select }}
            ready={setReady}
            change={change}
            blocked={busy}
          />
        )}
        <fieldset disabled={busy} className={styles.panel}>
          {compare ? (
            <>
              {draft && (
                <>
                  <strong>home-hero ・ {draft.name}</strong>
                  <button
                    disabled={!ready}
                    className={styles.primary}
                    onClick={download}
                  >
                    更新ファイルを書き出す
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <h2>英語トップ ・ メイン作品</h2>
              {!selected ? (
                <>
                  <p>ページの洋梨を選んでください。</p>
                  <button disabled={!ready} onClick={select}>
                    洋梨を選択
                  </button>
                </>
              ) : (
                <>
                  <strong>選択中 ・ home-hero</strong>
                  <label>
                    写真を選ぶ（32 MBまで）
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) load(f, false);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </>
              )}
              {draft && (
                <>
                  <strong>
                    {draft.name} ・ {saved ? "保存済み" : "未保存"}
                  </strong>
                  <p>
                    枠内の写真や余白をドラッグできます。右・下がプラスです。矢印キーで1%、Shift＋矢印キーで0.1%ずつ移動します。
                  </p>
                  <button onClick={() => change({ offsetX: 0, offsetY: 0 })}>
                    写真を中央に戻す
                  </button>
                  <label>
                    表示枠の縦横比{" "}
                    <select
                      value={draft.ratio}
                      onChange={(e) => change({ ratio: e.target.value })}
                    >
                      {["3 / 4", "1 / 1", "4 / 3", "2 / 3"].map((x) => (
                        <option key={x} value={x}>
                          {x.replace(" / ", ":")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    フィット{" "}
                    <select
                      value={draft.fit}
                      onChange={(e) =>
                        change({
                          fit: e.target.value === "cover" ? "cover" : "contain",
                        })
                      }
                    >
                      <option value="contain">全体を収める</option>
                      <option value="cover">枠を満たす</option>
                    </select>
                  </label>
                  {(["fitPercent", "offsetX", "offsetY"] as const).map(
                    (k, i) => (
                      <div key={k} className={styles.adjustment}>
                        <label>
                          {["倍率", "横位置", "縦位置"][i]}　{draft[k]}%
                          <input
                            type="range"
                            min={i ? -panLimit : 25}
                            max={i ? panLimit : 200}
                            step={0.1}
                            value={draft[k]}
                            onChange={(e) =>
                              change({ [k]: Number(e.target.value) })
                            }
                          />
                        </label>
                        <PrecisionInput
                          label={
                            [
                              "拡大率（%）",
                              "横の移動量（%）",
                              "縦の移動量（%）",
                            ][i]
                          }
                          min={i ? -panLimit : 25}
                          max={i ? panLimit : 200}
                          value={draft[k]}
                          update={(n) => change({ [k]: n })}
                        />
                      </div>
                    ),
                  )}
                  <label>
                    余白色{" "}
                    <input
                      type="color"
                      value={draft.paddingColor}
                      onChange={(e) => change({ paddingColor: e.target.value })}
                    />
                  </label>
                  <button onClick={() => change(initial)}>
                    調整を初期値に戻す
                  </button>
                  <button
                    disabled={!ready || saved}
                    className={styles.primary}
                    onClick={save}
                  >
                    下書きを保存する
                  </button>
                  {saved && (
                    <a href={base + "/compare"}>保存した変更を比較する →</a>
                  )}
                </>
              )}
              <hr />
              <button onClick={restore}>下書きを復元する</button>
              <label>
                更新ファイルを読み込む
                <input
                  type="file"
                  accept=".msphoto"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) load(f, true);
                    e.target.value = "";
                  }}
                />
              </label>
            </>
          )}
          <p role="status">{message}</p>
          <small>基準コミット　{commit.slice(0, 10)}</small>
        </fieldset>
      </div>
    </main>
  );
}
