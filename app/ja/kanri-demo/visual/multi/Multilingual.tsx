"use client";
import { useEffect, useRef, useState } from "react";
import {
  builtIn,
  canonical,
  entries,
  initial,
  languages,
  original,
  validateDraft,
  type Draft,
  type Copy,
} from "./model";
import {
  exportBackup,
  historyFor,
  importBackup,
  saveDraft,
  type Revision,
} from "./storage";
import { translateCopy } from "./translate";
import Preview from "./Preview";
import s from "./multi.module.css";

const label = (lang: string) =>
  languages[lang] ||
  new Intl.DisplayNames(["ja"], { type: "language" }).of(lang) ||
  lang;
const empty = { title: "", body: "", alt: "" };
const fields = [
  ["title", "見出し・作品名", 500],
  ["body", "本文", 20000],
  ["alt", "画像の説明", 1000],
] as const;
const describe = (e: unknown) =>
  e instanceof DOMException && e.name === "OperationError"
    ? "復元できません。パスフレーズとファイルを確認してください。"
    : e instanceof Error
      ? e.message
      : "処理できませんでした。";
const dateLabel = (at: number) => new Date(at).toLocaleString("ja-JP");
export default function Multilingual() {
  const [draft, set] = useState<Draft>(() => initial("home"));
  const [langs, pair] = useState(["ja", "en"]);
  const [custom, code] = useState("");
  const [width, size] = useState(1280);
  const [history, record] = useState<Revision[]>([]);
  const [dirty, mark] = useState(false);
  const [busy, lock] = useState(true);
  const [notice, say] = useState("読み込み中…");
  const [password, key] = useState("");
  const [error, fail] = useState(false);
  const [query, search] = useState("");
  const [show, display] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const photo = useRef<HTMLInputElement>(null);
  const restore = useRef<HTMLInputElement>(null);
  const selected = entries.find((e) => e.id === draft.id)!;
  const [image, src] = useState("");
  useEffect(() => {
    if (!draft.photo) {
      src("");
      return;
    }
    const url = URL.createObjectURL(draft.photo);
    src(url);
    return () => URL.revokeObjectURL(url);
  }, [draft.photo]);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  async function run(fn: () => Promise<void>) {
    lock(true);
    fail(false);
    say("処理中…");
    try {
      await fn();
    } catch (e) {
      fail(true);
      say(describe(e));
    } finally {
      lock(false);
    }
  }
  async function load(id: string) {
    const rows = await historyFor(id);
    record(rows);
    set(rows[0]?.draft ?? initial(id));
    mark(false);
    if (photo.current) photo.current.value = "";
    say(
      rows.length
        ? "保存した下書きを開きました。"
        : "現在の公開原稿から開始します。",
    );
  }
  useEffect(() => {
    void run(() => load("home"));
    return () => abort.current?.abort();
  }, []);
  function edit(next: Draft) {
    set(next);
    mark(true);
    fail(false);
    say("未保存の変更があります。");
  }
  function write(lang: string, c: Copy) {
    edit({ ...draft, copy: { ...draft.copy, [lang]: c } });
  }
  function choose(index: number, lang: string) {
    if (langs[1 - index] === lang) {
      pair([...langs].reverse());
      return;
    }
    pair(langs.map((x, i) => (i === index ? lang : x)));
  }
  const options = Array.from(
    new Set([...Object.keys(languages), ...Object.keys(draft.copy), ...langs]),
  );
  const text = (l: string) => draft.copy[l] ?? original(draft.id, l);
  const current = {
    ...draft,
    copy: {
      ...draft.copy,
      ...Object.fromEntries(langs.map((l) => [l, text(l)])),
    },
  };
  async function translate(index: number) {
    const target = langs[index],
      source = langs[1 - index],
      from = text(source);
    if (!from.title.trim() || !from.body.trim())
      throw Error("翻訳元の見出しと本文を入力してください。");
    if (
      draft.copy[target] &&
      Object.values(text(target)).some(Boolean) &&
      !confirm(label(target) + "の入力内容を翻訳案で置き換えますか？")
    ) {
      say("翻訳を取り消しました。");
      return;
    }
    const ref = original(draft.id, source),
      dest = original(draft.id, target);
    const local = builtIn.includes(target) && builtIn.includes(source);
    const request = { ...empty };
    for (const [field] of fields)
      if (!local || ref[field] !== from[field] || !dest[field])
        request[field] = from[field];
    const controller = new AbortController();
    abort.current = controller;
    try {
      const result = Object.values(request).some(Boolean)
        ? await translateCopy(
            request,
            source,
            target,
            draft.latin,
            controller.signal,
            say,
          )
        : empty;
      if (controller.signal.aborted) throw Error("翻訳を中止しました。");
      const translated = { ...empty };
      for (const [field] of fields)
        translated[field] = request[field]
          ? result[field]
          : from[field]
            ? dest[field]
            : "";
      write(target, { ...text(target), ...translated });
      say(
        "翻訳案を作成しました。固有名詞と表記を確認してから保存してください。",
      );
    } finally {
      abort.current = null;
    }
  }
  const revision = history[0]?.at ?? 0;
  const matches = entries.filter((e) =>
    [e.id, e.group, e.title, original(e.id, "ja").title]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  return (
    <main className={s.room} lang="ja">
      <header className={s.head}>
        <div>
          <small>MASUMI SHIOHARA　/　管理室</small>
          <h1>日英・多言語編集</h1>
        </div>
        <a href="/ja/kanri-demo/visual">英語トップの位置調整に戻る</a>
      </header>
      <div className={s.bar}>
        <div>
          <b>
            {selected.group}　{draft.id === "home" ? "メイン作品" : draft.id}
          </b>
          <p role="status" className={error ? s.error : ""}>
            {notice}
          </p>
        </div>
        {busy && (
          <button
            onClick={() => abort.current?.abort()}
            disabled={!abort.current}
          >
            翻訳を中止
          </button>
        )}
        <button
          className={s.primary}
          disabled={busy || !dirty}
          onClick={() =>
            run(async () => {
              validateDraft(draft);
              await saveDraft(draft, revision);
              await load(draft.id);
              say("このブラウザに保存しました。公開サイトは変わりません。");
            })
          }
        >
          {dirty ? "下書きを保存" : "保存待ちの変更なし"}
        </button>
      </div>
      <fieldset disabled={busy} className={s.content}>
        <section className={s.common}>
          <div>
            <h2>01　共通の写真と学名</h2>
            <p>非公開の下書きです。保存先はこのブラウザです。</p>
            <label>
              検索　{matches.length}件
              <input
                type="search"
                value={query}
                placeholder="作品番号・シリーズ名"
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <label>
              編集対象
              <select
                value={draft.id}
                onChange={(e) => {
                  const id = e.target.value;
                  if (
                    !dirty ||
                    confirm("未保存の変更を破棄して切り替えますか？")
                  )
                    void run(() => load(id));
                }}
              >
                {(matches.includes(selected)
                  ? matches
                  : [selected, ...matches]
                ).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.id === "home" ? "トップページ" : e.id + "　" + e.group}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <img
            className={s.image}
            src={image || selected.image}
            alt="共通の写真"
          />
          <div>
            <label>
              写真を差し替える
              <input
                ref={photo}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  void run(async () => {
                    const next = { ...draft, photo: file };
                    validateDraft(next);
                    const bmp = await createImageBitmap(file);
                    bmp.close();
                    edit(next);
                  });
                }}
              />
            </label>
            <p>JPEG・PNG・WebP、20 MBまで</p>
            <button
              disabled={!draft.photo}
              onClick={() => edit({ ...draft, photo: null })}
            >
              公開写真に戻す
            </button>
            <label>
              学名（翻訳対象外）<small>斜体の部分だけ &lt;i&gt; と &lt;/i&gt; で囲めます。</small>
              <input
                dir="ltr"
                spellCheck={false}
                maxLength={500}
                value={draft.latin}
                placeholder="原本どおりに入力"
                onChange={(e) => edit({ ...draft, latin: e.target.value })}
              />
            </label>
          </div>
        </section>
        <section className={s.edit}>
          <h2>02　言語ごとの原稿</h2>
          <p>
            公開サイトと共通の{builtIn.length}言語で、見出し・本文・画像説明の初期原稿を用意しました。写真集の追記は各言語で個別に入力します。変更した文章や追加言語は対応ブラウザの端末翻訳または手入力を使います。翻訳モデルの初回取得には通信が必要な場合があります。
          </p>
          <div className={s.row}>
            <button
              disabled={builtIn.every((l) => draft.copy[l])}
              onClick={() => {
                const next = { ...draft.copy };
                for (const l of builtIn)
                  if (!next[l]) next[l] = original(draft.id, l);
                edit({ ...draft, copy: next });
                say(
                  "公開時の原稿の対訳案を追加しました。変更した原稿は各言語で翻訳し直してください。",
                );
              }}
            >
              未入力の言語に初期対訳案を追加
            </button>
            <span>編集中　{Object.keys(draft.copy).map(label).join("・")}</span>
          </div>
          <div className={s.row}>
            <input
              value={custom}
              aria-label="追加する言語コード"
              placeholder="言語コード 例：ro"
              onChange={(e) => code(e.target.value)}
            />
            <button
              onClick={() => {
                try {
                  const l = canonical(custom);
                  choose(1, l);
                  code("");
                  fail(false);
                  say("右側で編集できます。");
                } catch (e) {
                  fail(true);
                  say(describe(e));
                }
              }}
            >
              右側に言語を追加
            </button>
          </div>
          <div className={s.grid}>
            {langs.map((l, i) => (
              <div key={i} className={s.card}>
                <div className={s.row}>
                  <select
                    aria-label={i ? "右の言語" : "左の言語"}
                    value={l}
                    onChange={(e) => choose(i, e.target.value)}
                  >
                    {options.map((o) => (
                      <option key={o} value={o}>
                        {label(o)} · {o}
                      </option>
                    ))}
                  </select>
                  <button onClick={() => run(() => translate(i))}>
                    {label(langs[1 - i])}から翻訳
                  </button>
                </div>
                <p>
                  {draft.copy[l]
                    ? "編集原稿"
                    : builtIn.includes(l)
                      ? "対訳案・未確認"
                      : "追加言語・手入力可"}
                </p>
                {fields.map(([k, name, max]) => (
                  <label key={k}>
                    {name}
                    <textarea
                      dir="auto"
                      lang={l}
                      rows={k === "body" ? 6 : 2}
                      maxLength={max}
                      value={text(l)[k]}
                      onChange={(e) =>
                        write(l, { ...text(l), [k]: e.target.value })
                      }
                    />
                  </label>
                ))}
                {draft.id !== "home" && (
                  <fieldset>
                    <legend>写真集の追記（手入力・自動翻訳の対象外）</legend>
                    {([["fruit","果物名"],["cultivar","品種名"],["caption","キャプション"]] as const).map(([k,name]) => (
                      <label key={k}>{name}
                        <textarea data-book={k} dir="auto" lang={l}
                          rows={k==="caption"?5:2} maxLength={k==="caption"?20000:500}
                          value={text(l)[k] ?? ""}
                          onChange={e=>write(l,{...text(l),[k]:e.target.value})} />
                      </label>
                    ))}
                  </fieldset>
                )}
                <button
                  disabled={!builtIn.includes(l)}
                  onClick={() => {
                    if (confirm("見出し・本文・画像の説明を戻しますか？ 写真集の追記は残ります。"))
                      write(l, { ...text(l), ...original(draft.id, l) });
                  }}
                >
                  初期原稿に戻す
                </button>
              </div>
            ))}
          </div>
        </section>
        <section className={s.preview}>
          <h2>03　公開レイアウトで比較</h2>
          <p>
            下書きは選択中の1作品だけに適用します。写真集の追記は既存原稿と別に表示します。スマホで既存の説明が非表示の場合も追記は読めます。追加言語で対訳のない周辺文は省略します。
          </p>
          <div className={s.row}>
            {[320, 390, 768, 1280].map((n) => (
              <button
                key={n}
                aria-pressed={n === width}
                onClick={() => size(n)}
              >
                {n}px
              </button>
            ))}
            <button className={s.primary} onClick={() => display(!show)}>
              {show ? "比較を閉じる" : "左右で比較する"}
            </button>
          </div>
          {show && (
            <div className={s.grid}>
              {langs.map((l) => (
                <div key={l}>
                  <h3>{label(l)}</h3>
                  <Preview draft={current} lang={l} width={width} />
                </div>
              ))}
            </div>
          )}
        </section>
        <section>
          <h2>04　保存履歴とバックアップ</h2>
          <details>
            <summary>この作品の履歴　{history.length}件</summary>
            {history.map((r) => (
              <div className={s.row} key={r.at}>
                {dateLabel(r.at)}
                <button
                  onClick={() => {
                    if (
                      !dirty ||
                      confirm("未保存の変更を破棄して読み込みますか？")
                    )
                      edit(r.draft);
                  }}
                >
                  編集欄に読み込む
                </button>
              </div>
            ))}
          </details>
          <details>
            <summary>全作品の履歴を暗号化して保存・復元</summary>
            <p>
              この多言語管理室の保存済み履歴だけを対象にします。従来の画像管理室・一括取込・Sanityは含みません。パスフレーズはファイルとは別に保管してください。紛失すると復元できません。
            </p>
            <label>
              パスフレーズ（12文字以上）
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => key(e.target.value)}
              />
            </label>
            <button
              disabled={dirty || password.trim().length < 12}
              onClick={() =>
                run(async () => {
                  const data = await exportBackup(password);
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(data);
                  a.download =
                    "Masumi-" +
                    new Date().toISOString().slice(0, 10) +
                    ".msvault";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
                  key("");
                  say("暗号化したファイルを作成しました。");
                })
              }
            >
              暗号化してダウンロード
            </button>
            <label>
              復元ファイル
              <input ref={restore} type="file" accept=".msvault" />
            </label>
            <button
              disabled={dirty || password.trim().length < 12}
              onClick={() =>
                run(async () => {
                  const file = restore.current?.files?.[0];
                  if (!file) throw Error("ファイルを選択してください。");
                  if (
                    !confirm(
                      "保存済み履歴に追加します。履歴が分岐している場合は復元しません。",
                    )
                  ) {
                    say("復元を取り消しました。");
                    return;
                  }
                  const n = await importBackup(file, password);
                  key("");
                  await load(draft.id);
                  say(n + "件の履歴を追加しました。");
                })
              }
            >
              照合して復元
            </button>
          </details>
        </section>
      </fieldset>
    </main>
  );
}
