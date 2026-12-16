"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import FullPagePreview from "./FullPagePreview";
import {
  addSeries, applyCaptionTsv, countWorks, initialEditorState, moveSelected, nextWorkId,
  shiftSelected, stageFiles, stageFilesAcrossSeries, updateWork, type EditorState, type EditorWork, type UploadMode,
} from "./model";
import { loadSnapshot, restorePrevious, saveSnapshot, validateUpload } from "./storage";
import styles from "./bulk.module.css";

function statusMessage(reason: unknown) {
  return reason instanceof Error ? reason.message : String(reason);
}

export default function BatchManager() {
  const baseline = useMemo(initialEditorState, []);
  const [draft, setDraft] = useState<EditorState>(baseline);
  const [slug, setSlug] = useState(baseline.series[0]?.slug ?? "");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [filter, setFilter] = useState("");
  const [captionTsv, setCaptionTsv] = useState("");
  const [compare, setCompare] = useState(false);
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [locale, setLocale] = useState<"ja" | "en">("en");
  const [mode, setMode] = useState<UploadMode>("add");
  const [allSeriesMatch, setAllSeriesMatch] = useState(false);
  const [moveTo, setMoveTo] = useState("");
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [newJa, setNewJa] = useState("");
  const [newEn, setNewEn] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("変更はこのブラウザー内だけに保存されます。公開サイトは変わりません。");
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState("");
  const [loaded, setLoaded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const savedState = useRef<EditorState>(baseline);
  const urlCache = useRef<Map<Blob, string>>(new Map());
  const latest = useRef(draft);
  latest.current = draft;

  useEffect(() => {
    let active = true;
    loadSnapshot()
      .then((snapshot) => {
        if (!active) return;
        if (snapshot) {
          setDraft(snapshot.state);
          savedState.current = snapshot.state;
          setSavedAt(snapshot.savedAt);
          setMessage("保存済みの下書きを復元しました。公開サイトは変更していません。");
        }
      })
      .catch((error) => { if (active) setMessage("下書き読み込みエラー: " + statusMessage(error)); })
      .finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, []);

  // Reuse object URLs across caption edits: regenerating 100 image URLs for
  // each keystroke makes the visual editor unnecessarily slow and flickery.
  useEffect(() => {
    const needed = new Set<Blob>();
    const urls: Record<string, string> = {};
    for (const series of draft.series) for (const work of series.works) {
      if (!work.file) continue;
      needed.add(work.file);
      let url = urlCache.current.get(work.file);
      if (!url) {
        url = URL.createObjectURL(work.file);
        urlCache.current.set(work.file, url);
      }
      urls[work.id] = url;
    }
    for (const [blob, url] of urlCache.current) {
      if (!needed.has(blob)) {
        URL.revokeObjectURL(url);
        urlCache.current.delete(blob);
      }
    }
    setImageUrls(urls);
  }, [draft]);

  useEffect(() => () => {
    for (const url of urlCache.current.values()) URL.revokeObjectURL(url);
    urlCache.current.clear();
  }, []);

  function setEdited(next: EditorState) {
    setDraft(next);
    setDirty(true);
  }

  const series = draft.series.find((item) => item.slug === slug) ?? draft.series[0];
  const original = baseline.series.find((item) => item.slug === series?.slug);
  const filtered = series?.works.filter((item) => [item.id, item.titleEn, item.titleJa, item.fileName]
    .some((value) => value?.toLocaleLowerCase().includes(filter.toLocaleLowerCase()))) ?? [];
  const allSelected = filtered.length > 0 && filtered.every((work) => selected.has(work.id));

  function chooseSeries(value: string) {
    setSlug(value);
    setSelected(new Set());
    setFilter("");
    setMoveTo("");
  }

  function toggle(id: string) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function updateSeries(fields: Partial<Pick<typeof series, "titleEn" | "titleJa" | "statementEn" | "statementJa">>) {
    if (!series) return;
    setEdited({
      ...draft,
      series: draft.series.map((item) => item.slug === series.slug ? { ...item, ...fields } : item),
    });
  }

  function updateField(work: EditorWork, key: "titleEn" | "titleJa" | "captionEn" | "captionJa", value: string) {
    setEdited(updateWork(draft, series.slug, work.id, { [key]: value }));
  }

  async function upload(input: FileList | File[] | null) {
    if (!input || !series || !loaded || busy) return;
    const incoming = Array.from(input);
    if (!incoming.length) return;
    setBusy(true);
    const errors: string[] = [];
    const files: File[] = [];
    try {
      for (let i = 0; i < incoming.length; i++) {
        setProgress(`画像検証 ${i + 1} / ${incoming.length}`);
        try { await validateUpload(incoming[i]); files.push(incoming[i]); }
        catch (error) { errors.push(statusMessage(error)); }
      }
      if (files.length) {
        const result = allSeriesMatch && mode === "match"
          ? stageFilesAcrossSeries(latest.current, files)
          : stageFiles(latest.current, series.slug, files, mode);
        errors.push(...result.errors);
        if (result.added || result.replaced) setEdited(result.state);
        setMessage(
          `${result.added}点追加、${result.replaced}点差し替えを下書きへ反映。` +
          (errors.length ? ` 未処理${errors.length}件: ${errors.slice(0, 8).join(" / ")}` : "") +
          " 公開サイトは変更していません。",
        );
      } else setMessage(errors.join(" / "));
    } catch (error) {
      setMessage("一括処理に失敗: " + statusMessage(error));
    } finally {
      setProgress("");
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function pasteCaptions() {
    const result = applyCaptionTsv(draft, captionTsv);
    if (result.changed) setEdited(result.state);
    if (!result.errors.length) setCaptionTsv("");
    setMessage(
      result.changed + "件の作品情報を下書きへ反映しました。" +
      (result.errors.length ? " エラー: " + result.errors.slice(0, 10).join(" / ") : "") +
      " 公開サイトは変更していません。",
    );
  }

  async function save() {
    if (!loaded || busy) return;
    setBusy(true);
    try {
      const submitted = draft;
      const date = await saveSnapshot(submitted);
      savedState.current = submitted;
      setSavedAt(date);
      const noNewEdits = latest.current === submitted;
      if (noNewEdits) setDirty(false);
      setMessage(noNewEdits
        ? "すべての下書きを保存しました。公開サイトへの反映は行っていません。"
        : "保存中に別の編集がありました。最新の変更をもう一度保存してください。");
    } catch (error) {
      setMessage("下書きを保存できません: " + statusMessage(error));
    } finally { setBusy(false); }
  }

  async function undo() {
    if (busy) return;
    setBusy(true);
    try {
      const snapshot = await restorePrevious();
      setDraft(snapshot.state);
      savedState.current = snapshot.state;
      setSavedAt(snapshot.savedAt);
      setDirty(false);
      setSelected(new Set());
      setMessage("前回保存時の状態に復元しました。");
    } catch (error) { setMessage(statusMessage(error)); }
    finally { setBusy(false); }
  }

  function discardUnsaved() {
    if (!dirty || busy) return;
    setDraft(savedState.current);
    setDirty(false);
    setSelected(new Set());
    setMessage("未保存の変更を取り消し、最後に保存した下書きへ戻しました。");
  }

  function selectedAction(action: "hide" | "show" | "duplicate" | "up" | "down" | "move") {
    if (!selected.size || !series) return;
    if (action === "up" || action === "down") {
      setEdited(shiftSelected(draft, series.slug, selected, action === "up" ? -1 : 1));
    } else if (action === "hide" || action === "show") {
      let next = draft;
      for (const id of selected) next = updateWork(next, series.slug, id, { hidden: action === "hide" });
      setEdited(next);
    } else if (action === "move") {
      if (!moveTo || moveTo === series.slug) { setMessage("移動先のシリーズを指定してください。"); return; }
      setEdited(moveSelected(draft, series.slug, moveTo, selected));
      setSelected(new Set());
    } else {
      const works = [...series.works];
      const copies = series.works.filter((work) => selected.has(work.id)).map((work) => {
        const id = nextWorkId({ ...series, works });
        const copy = { ...work, id };
        works.push(copy);
        return copy;
      });
      setEdited({ ...draft, series: draft.series.map((item) =>
        item.slug === series.slug ? { ...item, works } : item) });
      setMessage(copies.length + "点を下書き内に複製しました。");
    }
  }

  function createSeries() {
    try {
      const result = addSeries(draft, newJa, newEn);
      setEdited(result.state);
      chooseSeries(result.slug);
      setNewJa("");
      setNewEn("");
      setMessage("新しいプロジェクトを下書きに追加しました。公開サイトは変わりません。");
    } catch (error) { setMessage(statusMessage(error)); }
  }

  if (!loaded) return <main className={styles.main} data-testid="bulk-loading"><p role="status">保存済みの下書きを読み込んでいます…</p></main>;

  if (!series) return <main>シリーズデータを読み込めません。</main>;

  return (
    <main className={styles.main} data-testid="bulk-manager">
      <div className={styles.top}>
        <div>
          <a className={styles.return} href="/ja/kanri-demo/visual">← トップ画像の管理室</a>
          <p className={styles.eyebrow}>MASUMI SHIOHARA / PRIVATE MANAGEMENT</p>
          <h1>作品の一括管理</h1>
          <p>作品一覧・文章編集・ページ全体プレビューを一つの画面で操作します。</p>
        </div>
        <div className={styles.saveArea}>
          <span className={styles.draftBadge}>ローカル下書き · 本番未反映</span>
          <button data-testid="save-draft" onClick={save} disabled={!loaded || busy || !dirty}
            className={styles.primary}>{dirty ? "変更を一括保存" : "保存済み"}</button>
          <button data-testid="discard-changes" onClick={discardUnsaved} disabled={!dirty || busy}>
            未保存の変更を取り消す
          </button>
          <button onClick={undo} disabled={busy || !loaded}>以前の保存へ戻す</button>
          <small>最終保存：{savedAt ? new Date(savedAt).toLocaleString("ja-JP") : "未保存"}</small>
        </div>
      </div>

      <div className={styles.status} role="status">{progress || message}</div>
      <div className={styles.summary}>
        <strong>{draft.series.length}</strong> シリーズ　 /　 <strong>{countWorks(draft)}</strong> 作品
        <span>（初期データ：{baseline.series.length} シリーズ・{countWorks(baseline)}作品）</span>
      </div>

      <div className={styles.editor}>
        <div className={styles.sidebar}>
          <section className={styles.panel}>
            <h2>1. シリーズとプロジェクト</h2>
            <label>編集対象
              <select data-testid="series-select" value={series.slug} onChange={(e) => chooseSeries(e.target.value)}>
                {draft.series.map((item) => <option key={item.slug} value={item.slug}>
                  {item.titleJa} — {item.works.length}点
                </option>)}
              </select>
            </label>
            <details>
              <summary>新しいプロジェクトを作成</summary>
              <label>日本語名<input value={newJa} onChange={(e) => setNewJa(e.target.value)} /></label>
              <label>英語名<input value={newEn} onChange={(e) => setNewEn(e.target.value)} /></label>
              <button data-testid="create-series" onClick={createSeries}>下書きへ追加</button>
            </details>
            <label>シリーズ名（日本語）
              <input value={series.titleJa} onChange={(e) => updateSeries({ titleJa: e.target.value })} /></label>
            <label>Series title (English)
              <input value={series.titleEn} onChange={(e) => updateSeries({ titleEn: e.target.value })} /></label>
            <label>ステートメント（日本語）
              <textarea rows={2} value={series.statementJa}
                onChange={(e) => updateSeries({ statementJa: e.target.value })} /></label>
            <label>Statement (English)
              <textarea rows={3} value={series.statementEn}
                onChange={(e) => updateSeries({ statementEn: e.target.value })} /></label>
          </section>

          <section className={styles.panel}>
            <h2>2. 画像を一括登録／差し替え</h2>
            <label>登録方法
              <select value={mode} onChange={(e) => setMode(e.target.value as UploadMode)}>
                <option value="add">新しい作品として追加</option>
                <option value="match">作品IDとファイル名を一致させて差し替え</option>
              </select>
            </label>
            {mode === "match" && (
              <label className={styles.checkboxLine}>
                <input type="checkbox" data-testid="all-series-match" checked={allSeriesMatch}
                  onChange={(event) => setAllSeriesMatch(event.target.checked)} />
                全シリーズを対象に作品IDで照合（100点以上の一括差し替え）
              </label>
            )}
            <div data-testid="upload-zone" className={styles.drop}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); void upload(e.dataTransfer.files); }}>
              <p>写真をまとめてここへドラッグ＆ドロップ</p>
              <label className={styles.fileLabel}>
                ファイルを複数選択
                <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp"
                  multiple onChange={(e) => void upload(e.target.files)} />
              </label>
              <small>JPEG・PNG・WebP、各32MB以内。元の写真を加工しません。</small>
            </div>
          </section>

          <section className={styles.panel}>
            <h2>3. 一括操作</h2>
            <p>選択中：<strong data-testid="selected-count">{selected.size}</strong>点</p>
            <div className={styles.buttonRow}>
              <button onClick={() => selectedAction("up")} disabled={!selected.size}>上へ</button>
              <button onClick={() => selectedAction("down")} disabled={!selected.size}>下へ</button>
              <button onClick={() => selectedAction("duplicate")} disabled={!selected.size}>複製</button>
              <button onClick={() => selectedAction("hide")} disabled={!selected.size}>非公開</button>
              <button onClick={() => selectedAction("show")} disabled={!selected.size}>再表示</button>
            </div>
            <label>移動先
              <select value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                <option value="">移動先を選択</option>
                {draft.series.filter((item) => item.slug !== series.slug).map((item) =>
                  <option key={item.slug} value={item.slug}>{item.titleJa}</option>)}
              </select>
            </label>
            <button onClick={() => selectedAction("move")} disabled={!selected.size || !moveTo}>選択作品を移動</button>
          </section>
        </div>

        <div className={styles.workspace}>
          <section className={styles.panel}>
            <div className={styles.panelHeading}>
              <h2>4. 写真とキャプション（連続編集）</h2>
              <div className={styles.buttonRow}>
                <input aria-label="作品を検索" placeholder="作品ID・タイトルで検索"
                  value={filter} onChange={(e) => setFilter(e.target.value)} />
                <button onClick={() => setSelected(allSelected ? new Set() : new Set(filtered.map((item) => item.id)))}>
                  {allSelected ? "選択解除" : "検索結果を全選択"}
                </button>
              </div>
            </div>
            <details>
              <summary>表計算ソフトから複数の作品情報を一括貼り付け（TSV）</summary>
              <p>タブ区切り、列順：workId　titleJa　titleEn　captionJa　captionEn。空欄は変更しません。</p>
              <textarea data-testid="caption-tsv" aria-label="作品情報を一括貼り付け"
                rows={4} placeholder={"workId\\ttitleJa\\ttitleEn\\tcaptionJa\\tcaptionEn"}
                value={captionTsv} onChange={(e) => setCaptionTsv(e.target.value)} />
              <button data-testid="apply-tsv" disabled={!captionTsv.trim()} onClick={pasteCaptions}>
                まとめて下書きへ反映
              </button>
            </details>
            <div className={styles.tableWrap}>
              <table>
                <thead><tr><th>選択</th><th>写真</th><th>作品ID</th><th>タイトル / 日本語</th><th>Title / English</th><th>キャプション / 日本語</th><th>Caption / English</th></tr></thead>
                <tbody>{filtered.map((work) => (
                  <tr key={work.id} className={work.hidden ? styles.hiddenRow : undefined}>
                    <td><input type="checkbox" aria-label={work.id + "を選択"} checked={selected.has(work.id)}
                      onChange={() => toggle(work.id)} /></td>
                    <td><button className={styles.thumbnailButton} onClick={() => toggle(work.id)}
                      title="ページ全体での対象写真を選択">
                      {(imageUrls[work.id] || work.image) ?
                        <img src={imageUrls[work.id] || work.image} alt={work.id} /> : <span>写真なし</span>}
                    </button></td>
                    <td><code>{work.id}</code>{work.hidden && <small> 非公開</small>}</td>
                    {(["titleJa", "titleEn", "captionJa", "captionEn"] as const).map((key) => (
                      <td key={key}><textarea aria-label={work.id + " " + key}
                        value={work[key]} rows={2} onChange={(e) => updateField(work, key, e.target.value)} /></td>
                    ))}
                  </tr>
                ))}</tbody>
              </table>
              {!filtered.length && <p>該当する作品はありません。</p>}
            </div>
          </section>

          <section className={styles.panel} id="full-preview">
            <div className={styles.panelHeading}>
              <div><h2>5. 実ページ全体を見ながら確認</h2><p>写真をクリックすると表の選択状態に反映します。</p></div>
              <div className={styles.buttonRow}>
                <button data-testid="compare-button" className={compare ? styles.primary : undefined}
                  onClick={() => setCompare((value) => !value)}>{compare ? "比較を閉じる" : "変更前後を比較"}</button>
                <button data-testid="locale-japanese" aria-pressed={locale === "ja"}
                  onClick={() => setLocale("ja")}>日本語</button>
                <button aria-pressed={locale === "en"}
                  onClick={() => setLocale("en")}>English</button>
                <button onClick={() => setDevice("desktop")} aria-pressed={device === "desktop"}>PC</button>
                <button onClick={() => setDevice("phone")} aria-pressed={device === "phone"}>スマホ</button>
              </div>
            </div>
            <FullPagePreview original={original} edited={series} selected={selected} onPick={toggle}
              imageUrls={imageUrls} compare={compare} device={device} locale={locale} />
          </section>
          <div className={styles.note}>公開操作はまだ実装していません。この管理画面の変更は端末内の下書きです。Sanityへの安全な移行と公開機能は次の開発段階です。</div>
        </div>
      </div>
    </main>
  );
}
