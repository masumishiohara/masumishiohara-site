"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  all,
  applyJobs,
  assetKey,
  baseline,
  baselineById,
  byId,
  cover,
  indexPath,
  infoPages,
  inspect,
  inventory,
  pathOf,
  plan,
  validate,
  visible,
  type Catalog,
  type Item,
  type Job,
  type Library,
  type Project,
} from "./catalog";
import {
  bundle,
  firstState,
  latest,
  persist,
  restore,
  verify,
} from "./storage";
import { auditPages, type Sources, type TextField } from "./render";
import Preview from "./Preview";
import FreePublishPanel from "./FreePublishPanel";
import BackupPanel from "./BackupPanel";
import styles from "./batch.module.css";
import { parseBookMetadata, type BookMetadataPackage } from "./book-metadata-import";
import { isValidNewProjectCode } from "../../../../../lib/cms/project-identifiers";

type Session = { data: Catalog; label: string };
const start: Session = { data: baseline, label: "現在の作品" };
const guide = [
  "トップ EN",
  "トップ JA",
  "About",
  "プロフィール",
  "展示 EN",
  "展示 JA",
];
async function endOAuthSession() {
  const csrf = await fetch("/api/auth/csrf", { cache: "no-store", redirect: "error" });
  if (!csrf.ok) throw Error();
  const { csrfToken } = await csrf.json();
  if (!csrfToken) throw Error();
  const result = await fetch("/api/auth/signout", {
    method: "POST", redirect: "error",
    body: new URLSearchParams({ csrfToken, callbackUrl: location.origin, json: "true" }),
  });
  // A CSRF rejection can still return HTTP 200 with a sign-in URL.
  const check = await fetch("/api/auth/session", { cache: "no-store", redirect: "error" });
  if (!check.ok || Object.keys(await check.json()).length) throw Error();
  return result;
}

export default function Gallery({
  commit, expires, oauth,
}: { commit: string; expires?: number; oauth: boolean }) {
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    if (expires === undefined) return;
    const channel = new BroadcastChannel("ms-local-owner");
    const close = () => setLocked(true);
    channel.onmessage = close;
    const timer = window.setTimeout(close, Math.max(0, expires - Date.now()));
    async function check() {
      if (Date.now() >= expires) return close();
      try {
        const result = await fetch("/api/owner/cms", { cache: "no-store" });
        if (!result.ok || result.redirected) close();
      } catch { /* Offline drafts can continue until the local deadline. */ }
    }
    window.addEventListener("pageshow", check);
    window.addEventListener("focus", check);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("focus", check);
      channel.close();
    };
  }, [expires]);
  if (locked) return <main lang="ja" className={styles.app}>
    <h1>管理室のセッションが終了しました</h1>
    {oauth ? <a href="/ja/kanri-demo/visual/batch">GitHubで再ログイン</a> : <>
    <p>起動中の管理室の黒いウィンドウを閉じてください。</p>
    <p>start-masumi-cms.cmd をもう一度開いてください。</p></>}
    <p>同じ Chrome のプロフィールで保存済みの下書きを復元できます。</p>
  </main>;
  return <Editor commit={commit} localMode={expires !== undefined && !oauth} oauth={oauth} />;
}

function Editor({ commit, localMode, oauth }: { commit: string; localMode: boolean; oauth: boolean }) {
  const [db, setDb] = useState(firstState);
  const [lastBackupHead, setLastBackupHead] = useState<string | null>(null);
  const [session, setSession] = useState(start);
  const [undo, setUndo] = useState<Session[]>([]);
  const [redo, setRedo] = useState<Session[]>([]);
  const [library, setLibrary] = useState<Library>(inventory);
  const [urls, setUrls] = useState<Sources>({});
  const objects = useRef(new Map<string, string>());
  const [selected, select] = useState(new Set<string>());
  const [slug, go] = useState(baseline.projects[0].slug);
  const [dest, to] = useState(baseline.projects[1].slug);
  const [tableInput, paste] = useState("");
  const [bookMetadata, setBookMetadata] = useState<BookMetadataPackage | null>(null);
  const [bookImportError, setBookImportError] = useState("");
  const [bookImagesAccepted, setBookImagesAccepted] = useState(false);
  const [bookReplaceCaptions, setBookReplaceCaptions] = useState(false);
  const [query, search] = useState("");
  const [scope, setScope] = useState("page");
  const [path, view] = useState(pathOf(slug));
  const [phone, mobile] = useState(false);
  const [ja, japanese] = useState(false);
  const [compare, comparing] = useState(false);
  const [busy, lock] = useState(true);
  const [notice, tell] = useState("下書きを確認中…");
  const [failed, fail] = useState<Job[]>([]);
  const autoSaveAttemptedFor = useRef<Catalog | null>(null);
  const staged = useRef<Job[]>([]);
  const stagedSelection = useRef(new Set<string>());
  const [mode, setMode] = useState<"add" | "replace">("add");
  const [amount, limit] = useState(50);
  const [offset, skip] = useState(0);
  const [target, setTarget] = useState(1);
  const [issues, report] = useState<string[]>([]);
  const [textField, editText] = useState<TextField>();
  const [newName, nameProject] = useState("");
  const [newCode, codeProject] = useState("");
  const [newJa, jaProject] = useState("");
  const [progress, setProgress] = useState([0, 0]);
  const [historyId, chooseHistory] = useState("");
  const [publishing, confirmRelease] = useState(false);
  const catalog = session.data;
  const projects = catalog.projects;
  const project = projects.find((p) => p.slug === slug) ?? projects[0];
  const works = useMemo(() => all(catalog), [catalog]);
  const lookup = useMemo(() => byId(catalog), [catalog]);
  const dirty = catalog !== latest(db);
  const targetProject = projects.find((p) => p.slug === dest) ?? project;
  const validation = useMemo(
    () => validate(catalog, library),
    [catalog, library],
  );
  const problems = [...validation.errors, ...issues];
  const rows = query === "*" ? works : query.trim()
    ? works.filter((w) =>
        [w.id, w.title, w.titleJa, w.filename, w.statement, w.commentJa,
         w.fruitNameJa, w.fruitNameEn, w.cultivarNameJa, w.cultivarNameEn, w.scientificName]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
      )
    : project.works;
  const pages = useMemo(() => {
    const items = projects.map((p) => pathOf(p.slug));
    return scope === "site"
      ? [...infoPages, indexPath, ...items]
      : scope === "project"
        ? [indexPath, pathOf(project.slug)]
        : [pathOf(project.slug)];
  }, [scope, projects, project.slug]);

  function register(assets: Library) {
    const urlMap: Sources = {};
    for (const [key, a] of Object.entries(assets)) {
      if (!a.file) continue;
      if (!objects.current.has(key))
        objects.current.set(key, URL.createObjectURL(a.file));
      urlMap[key] = objects.current.get(key)!;
    }
    setUrls(urlMap);
    setLibrary(assets);
  }
  useEffect(() => {
    let active = true;
    restore()
      .then(({ state, library }) => {
        if (!active) return;
        setDb(state);
        register(library);
        const data = latest(state);
        setSession({ data, label: "保存済み" });
        go(data.projects[0].slug);
        view(pathOf(data.projects[0].slug));
        tell(
          state.history.length
            ? "前回の下書きを復元しました。"
            : "作品を選ぶか、写真をまとめて追加してください。",
        );
      })
      .catch(() => {
        if (active)
          tell("保存領域を開けません。ブラウザーの設定を確認してください。");
      })
      .finally(() => {
        if (active) lock(false);
      });
    return () => {
      active = false;
      objects.current.forEach((url) => URL.revokeObjectURL(url));
      objects.current.clear();
    };
  }, []);
  // Debounced local-only auto-save: no API requests. The attempt is
  // remembered per in-memory catalog snapshot so quota/conflict errors cannot
  // cause an infinite write loop. Manual "一括保存" remains available.
  useEffect(() => {
    if (!dirty || busy || failed.length > 0 ||
      autoSaveAttemptedFor.current === catalog) return;
    const timer = window.setTimeout(() => {
      autoSaveAttemptedFor.current = catalog;
      void save();
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [catalog, dirty, busy, failed.length]);

  useEffect(() => {
    function leave(e: BeforeUnloadEvent) {
      if (dirty || failed.length || busy) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty, failed, busy]);
  useEffect(() => {
    editText(undefined);
    report([]);
  }, [path, compare]);
  function openProject(next: string) {
    go(next);
    view(pathOf(next));
    skip(0);
    search("");
    select(new Set());
    setTarget(1);
  }
  function switchPage(route: string) {
    if (route.startsWith("/works/")) openProject(route.slice(7));
    else view(route);
  }
  function update(label: string, mutate: (c: Catalog) => void) {
    const next = structuredClone(catalog);
    mutate(next);
    commitEdit(label, next);
  }
  function commitEdit(label: string, next: Catalog) {
    setUndo([...undo.slice(-59), session]);
    setRedo([]);
    setSession({ label, data: next });
    tell(label + " ・ 未保存");
    confirmRelease(false);
  }
  function revert(back: boolean) {
    const list = back ? undo : redo;
    const previous = list.at(-1);
    if (!previous) return;
    if (back) {
      setUndo(undo.slice(0, -1));
      setRedo([...redo, session]);
    } else {
      setRedo(redo.slice(0, -1));
      setUndo([...undo, session]);
    }
    setSession(previous);
    editText(undefined);
    select(new Set());
    skip(0);
    confirmRelease(false);
    if (
      !previous.data.projects.some((p) => p.slug === slug) ||
      (path.startsWith("/works/") &&
        !previous.data.projects.some((p) => pathOf(p.slug) === path))
    )
      openProject(previous.data.projects[0].slug);
    tell(back ? "変更を取り消しました" : "変更をやり直しました");
  }
  function toggle(id: string) {
    if (busy || failed.length || compare) return;
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    select(next);
    const p = projects.find((p) => p.works.some((w) => w.id === id))!;
    if (!next.size) return;
    if (p && !query) {
      go(p.slug);
      search("");
      skip(Math.floor(p.works.findIndex((w) => w.id === id) / amount) * amount);
    }
    if (p) tell(id + " ・ " + p.title + " ・ " + lookup.get(id)?.title);
  }
  function patch(id: string, values: Partial<Item>) {
    update("作品情報 " + id, (c) => Object.assign(byId(c).get(id)!, values));
  }
  function pasteRows() {
    const entries = tableInput
      .replace(/\r/g, "")
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => line.split("\t"));
    if (!entries.length) return;
    const data = entries[0][0].toLowerCase() === "workid"
      ? entries.slice(1) : entries;
    const formats = new Set(data.map((row) => row.length));
    const valid = formats.size === 1 && (formats.has(3) || formats.has(5));
    if (!valid || !data.length) {
      tell("作品IDを含む3列または5列のタブ区切りデータを確認してください。");
      return;
    }
    const columns = data[0].length;
    const seen = new Set<string>();
    for (const row of data) {
      const id = row[0]?.trim();
      if (!id || !lookup.has(id) || seen.has(id)) {
        tell("作品IDが不明または重複しています。全件反映を中止: " + (id || "空欄"));
        return;
      }
      const fields = row.slice(1);
      if (columns === 3 && !fields[0]?.trim()) {
        tell("3列形式では作品タイトルが必要です: " + id);
        return;
      }
      if (columns === 5 && !fields.some((v) => v.trim())) {
        tell("5列形式では更新する列を1つ以上入力してください: " + id);
        return;
      }
      seen.add(id);
    }
    update("表から一括編集 " + data.length + "点", (c) => {
      const targets = byId(c);
      for (const row of data) {
        const target = targets.get(row[0])!;
        if (columns === 3) {
          Object.assign(target, ja
            ? { titleJa: row[1], commentJa: row[2] }
            : { title: row[1], statement: row[2] });
        } else {
          // workId, titleJa, titleEn, captionJa, captionEn.
          // Blank cells retain existing values rather than erasing content.
          const fields = [
            ["titleJa", row[1]], ["title", row[2]],
            ["commentJa", row[3]], ["statement", row[4]],
          ] as const;
          for (const [key, value] of fields) {
            if (value.trim()) target[key] = value.trim();
          }
        }
      }
    });
    paste("");
  }
  async function loadBookMetadata(file: File) {
    setBookMetadata(null);
    setBookImagesAccepted(false);
    setBookReplaceCaptions(false);
    try {
      const data = parseBookMetadata(JSON.parse(await file.text()));
      const missing = data.records.filter((r) =>
        r.cms_work_id_candidate && !lookup.has(r.cms_work_id_candidate));
      if (missing.length) throw Error("管理室にない作品IDがあります: " +
        missing.map((r) => r.cms_work_id_candidate).join(", "));
      setBookMetadata(data);
      setBookImportError("");
      tell("第1便4項目の候補を読み込みました。写真と品種を確認してください。");
    } catch (error) {
      setBookImportError(error instanceof Error ? error.message : "JSONを読み込めません。");
    }
  }
  function importBookMetadata() {
    if (!bookMetadata || !bookImagesAccepted || busy || failed.length ||
      !db.head || db.head !== lastBackupHead) return;
    const candidates = bookMetadata.records.filter((r) => r.cms_work_id_candidate);
    const ids = new Set(candidates.map((r) => r.cms_work_id_candidate));
    if (ids.size !== candidates.length || candidates.some((r) =>
      !r.cms_work_id_candidate || !lookup.has(r.cms_work_id_candidate))) {
      setBookImportError("作品IDが不一致のため一括登録を中止しました。");
      return;
    }
    update("写真集4項目の非公開下書き " + candidates.length + "件", (c) => {
      const targets = byId(c);
      for (const r of candidates) {
        const work = targets.get(r.cms_work_id_candidate!)!;
        work.fruitNameJa = r.fruit_name_ja;
        work.fruitNameEn = r.fruit_name_en;
        work.cultivarNameJa = r.cultivar_name_ja;
        work.cultivarNameEn = r.cultivar_name_en;
        work.scientificName = r.scientific_name_exactly_as_book;
        work.scientificNameTypographicRuns = r.scientific_name_typographic_runs;
        if (bookReplaceCaptions) {
          work.commentJa = r.caption_ja;
          work.statement = r.caption_en;
        } else {
          if (!work.commentJa?.trim()) work.commentJa = r.caption_ja;
          if (!work.statement?.trim()) work.statement = r.caption_en;
        }
      }
    });
    setBookMetadata(null);
    setBookImagesAccepted(false);
    setBookReplaceCaptions(false);
    tell("4項目を非公開下書きへ反映しました。一括保存してください。本番サイトは未変更です。");
  }
  function projectPatch(values: Partial<Project>) {
    update("系列情報", (c) =>
      Object.assign(
        c.projects.find((p) => p.slug === project.slug)!,
        values,
      ),
    );
  }
  function moveProject(dir: number) {
    update("系列の並べ替え", (c) => {
      const pos = projects.indexOf(project);
      c.projects.splice(pos + dir, 0, ...c.projects.splice(pos, 1));
    });
  }
  function addProject() {
    const code = newCode.trim().toUpperCase();
    const key = code.toLowerCase();
    if (
      !isValidNewProjectCode(code) ||
      !newName.trim() ||
      projects.some((p) => p.slug === key || p.code === code)
    ) {
      tell("英数字とハイフンの固有コード（2〜36文字）と英語名が必要です。");
      return;
    }
    update("新規プロジェクト", (c) =>
      c.projects.push({
        slug: key,
        code,
        title: newName.trim(),
        jp: newJa.trim(),
        statement: "",
        heroImage: "",
        works: [],
      }),
    );
    openProject(key);
    nameProject("");
    jaProject("");
    codeProject("");
  }
  function bulk(action: "order" | "move" | "duplicate" | "hide" | "show") {
    if (!selected.size) return;
    const next = structuredClone(catalog);
    const picked = all(next).filter((w) => selected.has(w.id));
    if (action === "show" || action === "hide") {
      picked.forEach((w) => (w.hidden = action === "hide"));
    } else {
      const destination =
        action === "order" ? project.slug : targetProject.slug;
      const p = next.projects.find((p) => p.slug === destination)!;
      if (
        action === "order" &&
        picked.some((w) => !project.works.some((x) => x.id === w.id))
      ) {
        tell("同じシリーズの作品を選んでください");
        return;
      }
      if (action === "duplicate") {
        const taken = byId(next);
        for (const w of picked) {
          let n = 1;
          while (taken.has(w.id + "-COPY" + n)) n++;
          const id = w.id + "-COPY" + n;
          const copy = { ...w, id, captionFor: id, reuse: true };
          taken.set(id, copy);
          p.works.push(copy);
        }
      } else {
        for (const s of next.projects)
          s.works = s.works.filter((w) => !selected.has(w.id));
        p.works.splice(
          action === "order" ? Math.max(0, target - 1) : p.works.length,
          0,
          ...picked,
        );
      }
      openProject(destination);
    }
    select(new Set());
    const title = {
      order: "並べ替え",
      move: "移動",
      duplicate: "複製",
      hide: "非公開",
      show: "掲載",
    };
    commitEdit(title[action] + " " + picked.length + "点", next);
  }
  async function upload(files: File[], direct?: string, retrying = false) {
    if (busy || (failed.length && !retrying) || (!files.length && !retrying))
      return;
    if (!retrying)
      stagedSelection.current = direct ? new Set([direct]) : selected;
    const selection = stagedSelection.current;
    if (direct && files.length !== 1) {
      tell("直接差替は1点、複数は作品IDをファイル名にして一括差替してください");
      return;
    }
    const previous = staged.current;
    const pendingCount = previous.filter((j) => !j.asset).length;
    if (retrying && files.length && files.length !== pendingCount) {
      tell("失敗した件数分のファイルを選んでください");
      return;
    }
    // Recheck all names as a set, but decode and hash only failed uploads.
    const inputs = retrying
      ? previous.map((j) =>
          j.asset || !files.length
            ? j.file
            : pendingCount === 1
              ? files[0]
              : files.find((f) => f.name === j.file.name),
        )
      : files;
    if (inputs.some((file) => !file)) {
      tell("複数再試行では同じファイル名で再選択してください");
      return;
    }
    const operation = retrying
      ? previous[0].replace
        ? "replace"
        : "add"
      : direct
        ? "replace"
        : mode;
    const jobs = plan(inputs as File[], catalog, project, selection, operation);
    if (retrying) {
      jobs.forEach((j, i) => {
        if (previous[i].asset) {
          j.id = previous[i].id;
          j.asset = previous[i].asset;
        }
      });
    }
    const used = new Set(works.map((w) => library[w.image]?.hash));
    const ids = new Set<string>();
    for (const j of jobs)
      if (j.asset) {
        used.add(j.asset.hash);
        ids.add(j.id);
      }
    const pending = jobs.filter((j) => !j.asset);
    lock(true);
    setProgress([0, pending.length]);
    try {
      for (const [i, j] of pending.entries()) {
        try {
          if (j.error) throw Error(j.error);
          if (j.replace && !selection.has(j.id))
            throw Error("選択したIDと一致しません");
          if (!j.replace && lookup.has(j.id)) throw Error("登録済みIDです");
          if (ids.has(j.id)) throw Error("同じ作品IDが複数あります");
          const asset = await inspect(j.file);
          if (used.has(asset.hash)) throw Error("画像が重複しています");
          used.add(asset.hash);
          ids.add(j.id);
          j.asset = asset;
          j.error = undefined;
        } catch (e) {
          j.error = e instanceof Error ? e.message : "画像を確認できません";
        }
        setProgress([i + 1, pending.length]);
      }
      staged.current = jobs;
      const errors = jobs.filter((j) => !j.asset);
      fail(errors);
      if (errors.length) {
        tell(
          `成功 ${jobs.length - errors.length} ・ 失敗 ${errors.length} ・ 全件保留中`,
        );
        return;
      }
      const assets = { ...library };
      jobs.forEach((j) => (assets[assetKey(j.asset!.hash)] = j.asset!));
      register(assets);
      commitEdit(
        (jobs[0].replace ? "差替" : "追加") + " " + jobs.length + "点",
        applyJobs(catalog, project.slug, jobs),
      );
      staged.current = [];
      select(new Set(jobs.map((j) => j.id)));
      search("");
      skip(0);
    } finally {
      lock(false);
    }
  }
  async function save(publish = false) {
    if (failed.length || busy) return;
    lock(true);
    setProgress([0, 0]);
    try {
      if (publish) {
        if (dirty || problems.length)
          throw Error("保存・検証を完了してください");
        tell("全作品を検証中…");
        await verify(catalog, library, (n, t) => setProgress([n, t]));
        tell("全ページのレイアウトとキャプションを検証中…");
        await auditPages(catalog, urls);
      }
      const next = await persist(
        db,
        catalog,
        library,
        publish ? "確認版を一括公開" : session.label,
        publish,
      );
      setDb(next);
      confirmRelease(false);
      tell(
        publish
          ? "この端末の確認版に一括公開しました。本番は未変更です。"
          : "一括保存しました。",
      );
    } catch (e) {
      tell(
        "保存失敗 ・ 前の版を維持しました。" +
          (e instanceof Error ? e.message : ""),
      );
    } finally {
      lock(false);
    }
  }
  const [inspected, inspectWork] = useState("");
  useEffect(() => inspectWork(""), [path, compare]);
  const original = baselineById.get(inspected);
  const currentWork = lookup.get(inspected);
  const blocked = busy || !!failed.length;
  const published = db.history.find((r) => r.id === db.published);
  const selectedItems = works.filter((w) => selected.has(w.id));
  const translateHeading = ja ? "日本語" : "英語";
  return (
    <main lang="ja" className={styles.app}>
      <header className={styles.header}>
        <div>
          <a href="/ja/kanri-demo/visual">‹ 画像管理室</a>
          <h1>作品の一括管理</h1>
          <a href="#encrypted-backup">暗号化バックアップへ ↓</a>
          <a href="#sanity-free-release">Sanity Freeの公開前確認へ ↓</a>
        </div>
        <div>
          <strong>
            {projects.length} 系列 ／ {works.length} 点
          </strong>
          <p>端末内の下書き・6.5秒後に自動保存・本番への送信なし</p>
        </div>
        <button disabled={blocked || !undo.length} onClick={() => revert(true)}>
          取り消す
        </button>
        <button
          disabled={blocked || !redo.length}
          onClick={() => revert(false)}
        >
          やり直す
        </button>
        <button
          className={styles.primary}
          onClick={() => save()}
          disabled={blocked || !dirty}
        >
          一括保存
        </button>
        {(localMode || oauth) && (
          <button type="button" disabled={busy} aria-label={oauth ? "管理室からログアウト" : "ローカル管理画面からログアウト"}
            onClick={async () => {
              if (dirty && !window.confirm(
                "未保存の変更があります。ログアウトしますか？")) return;
              try {
                const result = oauth ? await endOAuthSession() : await fetch("/api/owner/local-logout", {
                  method: "POST", credentials: "same-origin",
                  headers: { "Cache-Control": "no-store" },
                });
                if (!result.ok) throw Error("認証の終了を確認できません。");
                const channel = new BroadcastChannel("ms-local-owner");
                channel.postMessage("logout");
                channel.close();
                window.location.replace("/");
              } catch {
                tell("ログアウトに失敗しました。管理画面を閉じてください。");
              }
            }}>
            ログアウト
          </button>
        )}
      </header>
      <div className={styles.compareBar}>
        <button aria-pressed={compare} onClick={() => {
          comparing(!compare);
          requestAnimationFrame(() => document.querySelector("[data-pages]")?.scrollIntoView({block:"center"}));
        }}>
          {compare ? "編集に戻る" : "変更前後を比較"}
        </button>
        {compare && <>
          <span aria-live="polite">{inspected || "変更後の枠は変更箇所です。写真を押すと作品IDを表示します。"}</span>
          {original && currentWork && currentWork.image !== original.image &&
            <button disabled={blocked} onClick={() => update("写真を元に戻す " + inspected, c => {
              const item = byId(c).get(inspected)!;
              item.image = original.image;
              delete item.filename;
              delete item.reuse;
            })}>この写真だけ元に戻す</button>}
        </>}
      </div>
      <div className={styles.status} role="status">
        <b>{dirty ? "未保存" : db.head ? "保存済み" : "下書きなし"}</b> {notice}
        {!!progress[1] && (
          <span>
            <progress value={progress[0]} max={progress[1]} /> {progress[0]} /{" "}
            {progress[1]}
          </span>
        )}
      </div>
      {!!failed.length && (
        <aside className={styles.error}>
          {failed.map((j, i) => (
            <p key={i}>
              {j.file.name} · {j.id} — {j.error}
            </p>
          ))}
          <label>
            失敗分の再選択
            <input
              type="file"
              multiple
              disabled={busy}
              onChange={(e) => {
                upload(Array.from(e.target.files!), undefined, true);
                e.target.value = "";
              }}
            />
          </label>
          <button disabled={busy} onClick={() => upload([], undefined, true)}>
            失敗分だけ再試行
          </button>
          <button
            disabled={busy}
            onClick={() => {
              fail([]);
              staged.current = [];
              tell("保留分を取り消しました");
            }}
          >
            保留分を破棄
          </button>
        </aside>
      )}
      <fieldset disabled={blocked} className={styles.toolbar}>
        <select
          aria-label="対象シリーズ"
          value={project.slug}
          onChange={(e) => openProject(e.target.value)}
        >
          {projects.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.jp || p.title} ・ {p.works.length}
            </option>
          ))}
        </select>
        <select
          aria-label="比較範囲"
          value={scope}
          onChange={(e) => {
            setScope(e.target.value);
            view(pathOf(project.slug));
          }}
        >
          <option value="page">ページ</option>
          <option value="project">プロジェクト</option>
          <option value="site">サイト全体</option>
        </select>
        <select
          aria-label="表示ページ"
          value={path}
          onChange={(e) => switchPage(e.target.value)}
        >
          {pages.map((route) => (
            <option key={route} value={route}>
              {route === indexPath
                ? "作品一覧"
                : guide[infoPages.indexOf(route)] || route}
            </option>
          ))}
        </select>
        {scope !== "page" && (
          <>
            <button
              disabled={pages.indexOf(path) <= 0}
              onClick={() => switchPage(pages[pages.indexOf(path) - 1])}
            >
              前へ
            </button>
            <span>
              {pages.indexOf(path) + 1} / {pages.length}
            </span>
            <button
              disabled={pages.indexOf(path) >= pages.length - 1}
              onClick={() => switchPage(pages[pages.indexOf(path) + 1])}
            >
              次へ
            </button>
          </>
        )}
        <button aria-pressed={!phone} onClick={() => mobile(false)}>
          PC
        </button>
        <button aria-pressed={phone} onClick={() => mobile(true)}>
          スマホ
        </button>
        <button aria-pressed={!ja} onClick={() => japanese(false)}>
          EN
        </button>
        <button aria-pressed={ja} onClick={() => japanese(true)}>
          日本語
        </button>
      </fieldset>
      <div className={compare ? styles.full : styles.layout}>
        <Preview
          {...{
            catalog,
            path,
            phone,
            urls,
            ja,
            compare,
            selected,
            report,
            editText,
          }}
          pick={compare ? inspectWork : toggle}
          drop={(files, id) => upload(files, id)}
        />
        {!compare && (
          <fieldset className={styles.panel} disabled={blocked}>
            <h2>写真の取り込み</h2>
            <div className={styles.actions}>
              <button
                aria-pressed={mode === "add"}
                onClick={() => setMode("add")}
              >
                新規追加
              </button>
              <button
                aria-pressed={mode === "replace"}
                onClick={() => setMode("replace")}
              >
                一括差替
              </button>
            </div>
            <label
              className={styles.drop}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!blocked) upload(Array.from(e.dataTransfer.files));
              }}
            >
              複数の写真をここにドロップ
              <input
                type="file"
                aria-label="一括画像"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={(e) => {
                  upload(Array.from(e.target.files!));
                  e.target.value = "";
                }}
              />
            </label>
            <small>
              {mode === "add"
                ? "JPEG・PNG・WebP ／ 1点32MBまで"
                : "選択した作品IDをファイル名にしてください。例 MS-CS-002.jpg"}
            </small>
            <h2>選択中　{selected.size} 点</h2>
            {selectedItems.slice(0, 3).map((w) => (
              <p key={w.id}>
                <b>{w.id}</b> {w.title}
                <br />
                {w.statement}
              </p>
            ))}
            {!!selected.size && (
              <button onClick={() => select(new Set())}>選択を解除</button>
            )}
            {textField && (
              <label>
                ページ本文
                <textarea
                  aria-label="ページ本文"
                  key={textField.key}
                  value={
                    catalog.text[path]?.[textField.key]?.to ?? textField.to
                  }
                  onChange={(e) =>
                    update("本文 " + path, (c) => {
                      (c.text[path] ??= {})[textField.key] = {
                        from: textField.from,
                        to: e.target.value,
                      };
                    })
                  }
                />
              </label>
            )}
            <details>
              <summary>プロジェクト追加</summary>
              <label>
                新規コード
                <input
                  value={newCode}
                  onChange={(e) => codeProject(e.target.value)}
                />
              </label>
              <label>
                新規英語名
                <input
                  value={newName}
                  onChange={(e) => nameProject(e.target.value)}
                />
              </label>
              <label>
                新規日本語名
                <input
                  value={newJa}
                  onChange={(e) => jaProject(e.target.value)}
                />
              </label>
              <button onClick={addProject}>プロジェクトを作成</button>
            </details>
            <details>
              <summary>系列情報・ステートメント</summary>
              <label>
                系列名（{translateHeading}）
                <input
                  value={ja ? project.jp : project.title}
                  onChange={(e) =>
                    projectPatch(
                      ja ? { jp: e.target.value } : { title: e.target.value },
                    )
                  }
                />
              </label>
              <label>
                系列説明
                <textarea
                  value={ja ? (project.descriptionJa ?? "") : project.statement}
                  onChange={(e) =>
                    projectPatch(
                      ja
                        ? { descriptionJa: e.target.value }
                        : { statement: e.target.value },
                    )
                  }
                />
              </label>
              <button
                disabled={projects.indexOf(project) === 0}
                onClick={() => moveProject(-1)}
              >
                系列を前に
              </button>
              <button
                disabled={projects.indexOf(project) === projects.length - 1}
                onClick={() => moveProject(1)}
              >
                系列を後に
              </button>
            </details>
          </fieldset>
        )}
      </div>
      {!compare && (
        <fieldset disabled={blocked} className={styles.library}>
          <h2>
            画像ライブラリ　{rows.length} 点 ／ {translateHeading}を編集
          </h2>
          <details>
            <summary>表計算ソフトからまとめて貼り付け</summary>
            <label>
              作品ID・タイトル・キャプションの3列、または workId / titleJa / titleEn / captionJa / captionEn の5列（タブ区切り）
              <textarea
                aria-label="一括編集データ"
                data-testid="caption-batch-input"
                value={tableInput}
                onChange={(e) => paste(e.target.value)}
              />
            </label>
            <button data-testid="caption-batch-apply" disabled={!tableInput} onClick={pasteRows}>
              {translateHeading}の表を反映
            </button>
          </details>
          <details>
            <summary>果物名・品種名・学名・キャプション（日英）の一括登録</summary>
            <p>既存の作品写真・作品ID・掲載順・タイトルは一切変更しません。下部の暗号化バックアップを必ず先に書き出してください。</p>
            <label>4項目登録用JSON
              <input type="file" accept=".json,application/json"
                aria-label="4項目一括登録JSON"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void loadBookMetadata(file);
                }} />
            </label>
            {bookImportError && <p role="alert">{bookImportError}</p>}
            {bookMetadata && <>
              <p>全 {bookMetadata.records.length} 件 ／ 照合候補 {bookMetadata.records.filter((r) => r.cms_work_id_candidate).length} 件 ／ 未照合 {bookMetadata.records.filter((r) => !r.cms_work_id_candidate).length} 件</p>
              <p>候補の写真・果物名・品種名・学名・説明を照合してください。未照合は反映しません。</p>
              <div style={{ maxHeight: 390, overflowY: "auto" }}>
                {bookMetadata.records.map((r) => <div key={r.book_image} style={{ display: "flex", gap: 12, padding: 8, borderBottom: "1px solid #ccc" }}>
                  {r.cms_work_id_candidate && lookup.has(r.cms_work_id_candidate) &&
                    <img width={100} style={{ objectFit: "contain" }} alt={r.cms_work_id_candidate}
                      src={urls[lookup.get(r.cms_work_id_candidate)!.image] ?? lookup.get(r.cms_work_id_candidate)!.image} />}
                  <div>
                    <b>{r.book_image} → {r.cms_work_id_candidate || "未照合（登録しない）"}</b>
                    <div>{r.fruit_name_ja} / {r.cultivar_name_ja || "品種名未記載"}</div>
                    <div>{r.scientific_name_exactly_as_book}</div>
                    <small>{r.caption_ja.slice(0, 85)}…</small>
                  </div>
                </div>)}
              </div>
              <label><input type="checkbox" checked={bookImagesAccepted}
                onChange={(e) => setBookImagesAccepted(e.target.checked)} />
                掲載画像と候補IDの対応を確認し、一括下書き登録を承認する</label>
              <label><input type="checkbox" checked={bookReplaceCaptions}
                onChange={(e) => setBookReplaceCaptions(e.target.checked)} />
                既存の日英キャプションを新しい原稿で上書きすることを別途承認する</label>
              <button data-testid="book-metadata-import" onClick={importBookMetadata}
                disabled={!bookImagesAccepted || !db.head || db.head !== lastBackupHead}>
                4項目を非公開下書きへ反映する
              </button>
              {(!db.head || db.head !== lastBackupHead) &&
                <p>反映には、既存下書きの一括保存と暗号化バックアップの書き出しが必要です。</p>}
            </>}
          </details>
          <div className={styles.toolbar}>
            <input
              type="search"
              aria-label="作品検索"
              placeholder="全系列のID・名前で検索（* で全件）"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                skip(0);
              }}
            />
            {[10, 50, 100].map((n) => (
              <button
                key={n}
                onClick={() => {
                  limit(n);
                  select(
                    new Set(rows.slice(offset, offset + n).map((w) => w.id)),
                  );
                }}
              >
                {n}点選択
              </button>
            ))}
            <button onClick={() => {
              search("*");
              skip(0);
              limit(100);
              select(new Set(works.slice(0, 100).map(w => w.id)));
            }}>全系列の先頭100点を選択</button>
            <button onClick={() => select(new Set(rows.map((w) => w.id)))}>
              全件選択
            </button>
            <button onClick={() => select(new Set())}>解除</button>
            <strong>{selected.size} 点選択中</strong>
            <button
              disabled={!offset}
              onClick={() => skip(Math.max(0, offset - amount))}
            >
              前の行
            </button>
            <span>
              {rows.length ? offset + 1 : 0}–
              {Math.min(offset + amount, rows.length)}
            </span>
            <button
              disabled={offset + amount >= rows.length}
              onClick={() => skip(offset + amount)}
            >
              次の行
            </button>
          </div>
          <fieldset className={styles.toolbar} disabled={!selected.size}>
            <label>
              先頭位置{" "}
              <input
                type="number"
                min={1}
                max={project.works.length}
                value={target}
                onChange={(e) => setTarget(Number(e.target.value))}
              />
            </label>
            <button onClick={() => bulk("order")}>選択順を移動</button>
            <select
              aria-label="移動・複製先"
              value={targetProject.slug}
              onChange={(e) => to(e.target.value)}
            >
              {projects.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.jp || p.title}
                </option>
              ))}
            </select>
            <button onClick={() => bulk("move")}>系列間移動</button>
            <button onClick={() => bulk("duplicate")}>複製</button>
            <button onClick={() => bulk("hide")}>非公開にする</button>
            <button onClick={() => bulk("show")}>掲載に戻す</button>
          </fieldset>
          <div className={styles.scroll}>
            <table>
              <thead>
                <tr>
                  <th>選択</th>
                  <th>原本</th>
                  <th>作品ID ／ 参照先</th>
                  <th>タイトル</th>
                  <th>果物名</th>
                  <th>品種名</th>
                  <th>学名</th>
                  <th>キャプション・解説</th>
                  <th>代替テキスト</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(offset, offset + amount).map((w) => {
                  const meta = library[w.image];
                  const parent = projects.find((p) =>
                    p.works.some((x) => x.id === w.id),
                  )!;
                  const refs = works.filter((item) => item.image === w.image);
                  return (
                    <tr
                      key={w.id}
                      data-id={w.id}
                      aria-selected={selected.has(w.id)}
                    >
                      <td>
                        <input
                          type="checkbox"
                          aria-label={w.id}
                          checked={selected.has(w.id)}
                          onChange={() => toggle(w.id)}
                        />
                      </td>
                      <td>
                        <img
                          src={urls[w.image] ?? w.image}
                          alt={w.title}
                          loading="lazy"
                          onClick={() => toggle(w.id)}
                        />
                      </td>
                      <td>
                        <b>
                          {w.id} {w.hidden && "非公開"}
                        </b>
                        <details>
                          <summary>
                            {meta?.width} × {meta?.height} ・ {parent.code}
                          </summary>
                          {w.filename ?? w.image} ・ 比率{" "}
                          {meta && (meta.width / meta.height).toFixed(3)}
                          {refs.map((v) => (
                            <p key={v.id}>
                              {v.id} ・{" "}
                              {pathOf(
                                projects.find((p) => p.works.includes(v))!.slug,
                              )}
                            </p>
                          ))}
                          {cover(parent)?.id === w.id && (
                            <p>作品一覧の代表画像</p>
                          )}
                        </details>
                      </td>
                      <td><textarea aria-label={"果物名 " + w.id}
                        value={ja ? (w.fruitNameJa ?? "") : (w.fruitNameEn ?? "")}
                        placeholder="果物名"
                        onChange={(e) => patch(w.id, ja ? { fruitNameJa: e.target.value } : { fruitNameEn: e.target.value })} /></td>
                      <td><textarea aria-label={"品種名 " + w.id}
                        value={ja ? (w.cultivarNameJa ?? "") : (w.cultivarNameEn ?? "")}
                        placeholder="品種名未記載"
                        onChange={(e) => patch(w.id, ja ? { cultivarNameJa: e.target.value } : { cultivarNameEn: e.target.value })} /></td>
                      <td>
                        <textarea aria-label={"学名 " + w.id}
                          value={w.scientificName ?? ""} placeholder="写真集の学名"
                          onChange={(e) => patch(w.id, { scientificName: e.target.value, scientificNameTypographicRuns: [] })} />
                        {w.scientificName && <div style={{ fontFamily: "Georgia, serif", fontSize: 13 }}>
                          {w.scientificNameTypographicRuns?.length &&
                           w.scientificNameTypographicRuns.map((part) => part.text).join("") === w.scientificName
                            ? w.scientificNameTypographicRuns.map((part, i) =>
                              <span key={i} style={{ fontStyle: part.italic ? "italic" : "normal" }}>{part.text}</span>)
                            : w.scientificName}
                        </div>}
                      </td>
                      {(
                        [
                          ["タイトル", ja ? "titleJa" : "title"],
                          ["キャプション", ja ? "commentJa" : "statement"],
                          ["代替文", ja ? "altJa" : "alt"],
                        ] as const
                      ).map(([label, key]) => (
                        <td key={key}>
                          <textarea
                            aria-label={label + " " + w.id}
                            value={String(w[key] ?? "")}
                            placeholder={
                              ja
                                ? "未翻訳"
                                : label === "代替文"
                                  ? w.title
                                  : "入力"
                            }
                            onChange={(e) =>
                              patch(w.id, { [key]: e.target.value })
                            }
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </fieldset>
      )}
      <section className={styles.library}>
        <h2>検証と変更履歴</h2>
        <details>
          <summary>
            エラー {problems.length} 件 ・ 確認事項 {validation.warnings.length}{" "}
            件（未翻訳を含む）
          </summary>
          <div className={styles.list}>
            {[...problems, ...validation.warnings].map((m, i) => (
              <p key={i}>{m}</p>
            ))}
          </div>
        </details>
        <div className={styles.toolbar}>
          <select
            aria-label="変更履歴"
            value={historyId}
            onChange={(e) => chooseHistory(e.target.value)}
          >
            <option value="">初期状態</option>
            {db.history.map((r) => (
              <option key={r.id} value={r.id}>
                {new Date(r.time).toLocaleString("ja-JP")} ・ {r.label}
              </option>
            ))}
          </select>
          <button
            disabled={blocked}
            onClick={() => {
              const data =
                db.history.find((r) => r.id === historyId)?.catalog ?? baseline;
              commitEdit("履歴から復元", data);
              openProject(data.projects[0].slug);
            }}
          >
            履歴を復元
          </button>
          <button
            disabled={blocked || !published}
            onClick={() => {
              if (published) {
                commitEdit("確認版を復元", published.catalog);
                openProject(published.catalog.projects[0].slug);
              }
            }}
          >
            公開済みの確認版を読む
          </button>
          <button
            disabled={
              blocked || dirty || !!problems.length || !db.history.length
            }
            onClick={() => confirmRelease(true)}
          >
            一括公開の確認
          </button>
          <button
            disabled={blocked || !published}
            onClick={async () => {
              if (!published) return;
              lock(true);
              try {
                await bundle(published.catalog, library, commit);
                tell(
                  "確認版を書き出しました。承認前に本番反映しないでください。",
                );
              } catch {
                tell("書き出しに失敗しました");
              } finally {
                lock(false);
              }
            }}
          >
            承認用ファイルを書き出す
          </button>
        </div>
        {publishing && (
          <div className={styles.error}>
            <p>
              全作品の原本と参照を検証し、この端末の確認版だけを更新します。本番サイトには反映しません。
            </p>
            <button
              disabled={blocked || dirty || !!problems.length}
              onClick={() => save(true)}
            >
              検証して確認版に一括公開
            </button>
            <button onClick={() => confirmRelease(false)}>中止</button>
          </div>
        )}
        <small>
          本番反映は別ブランチでの所有者承認後のみ。確認版はこのブラウザーに保存されます。変更元{" "}
          {commit.slice(0, 8)}
        </small>
      </section>
      <BackupPanel
        onBusy={lock}
        state={db}
        onExported={(head) => setLastBackupHead(head)}
        library={library}
        dirty={dirty}
        busy={busy}
        onRestored={async () => {
          setLastBackupHead(null);
          const restored = await restore();
          setDb(restored.state);
          register(restored.library);
          const recovered = latest(restored.state);
          setSession({ data: recovered, label: "暗号化バックアップを復元" });
          setUndo([]);
          setRedo([]);
          select(new Set());
          go(recovered.projects[0]?.slug ?? baseline.projects[0].slug);
          view(pathOf(recovered.projects[0]?.slug ?? baseline.projects[0].slug));
          tell("バックアップの履歴と原本を復元しました。本番は未変更です。");
        }}
      />
      <FreePublishPanel
        catalog={catalog}
        commit={commit}
        backedUp={!!db.head && db.head === lastBackupHead}
        library={library}
        dirty={dirty}
        saved={db.history.length > 0}
      />
    </main>
  );
}
