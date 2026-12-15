import {
  all,
  baseline,
  digest,
  inventory,
  validate,
  type Asset,
  type Catalog,
  type Library,
} from "./catalog";

export type Revision = {
  id: string;
  time: string;
  label: string;
  catalog: Catalog;
};
export type State = { head: string; history: Revision[]; published?: string };
const empty: State = { head: "", history: [] };
const name = "ms-gallery-v1";
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("state");
      req.result.createObjectStore("assets");
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onblocked = () => reject(Error("別のタブを閉じてください"));
  });
}
function read<T>(r: IDBRequest<T>) {
  return new Promise<T>((ok, fail) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}
export async function restore() {
  const db = await open();
  try {
    const tx = db.transaction(["state", "assets"]);
    const [state, keys, assets] = await Promise.all([
      read<State>(tx.objectStore("state").get("current")),
      read(tx.objectStore("assets").getAllKeys()),
      read<Asset[]>(tx.objectStore("assets").getAll()),
    ]);
    const library: Library = { ...inventory };
    keys.forEach((key, i) => (library[String(key)] = assets[i]));
    return { state: state ?? empty, library };
  } finally {
    db.close();
  }
}

// The revision pointer, history and new originals commit together, or all roll back.
export async function persist(
  state: State,
  c: Catalog,
  library: Library,
  label: string,
  publish = false,
  verifyWrite = false,
) {
  const db = await open();
  const id = crypto.randomUUID();
  const record: Revision = {
    id,
    time: new Date().toISOString(),
    label,
    catalog: c,
  };
  const next: State = {
    head: id,
    history: [record, ...state.history],
    published: publish ? id : state.published,
  };
  try {
    await new Promise<void>((ok, fail) => {
      const tx = db.transaction(["state", "assets"], "readwrite");
      let conflict = false;
      tx.oncomplete = () => ok();
      tx.onabort = () =>
        fail(
          Error(
            conflict
              ? "別タブで更新済みです。再読込してください"
              : "保存に失敗しました。空き容量を確認して再試行してください",
          ),
        );
      const store = tx.objectStore("state"),
        assets = tx.objectStore("assets");
      const req = store.get("current");
      req.onsuccess = () => {
        if ((req.result?.head ?? "") !== state.head) {
          conflict = true;
          tx.abort();
          return;
        }
        try {
          for (const key of new Set(all(c).map((w) => w.image))) {
            if (!key.startsWith("local:")) continue;
            if (!library[key]?.file) throw Error();
            const exists = assets.getKey(key);
            exists.onsuccess = () => {
              if (!exists.result) assets.add(library[key], key);
            };
          }
          store.put(next, "current");
          if (verifyWrite) {
            // Read our own write before commit. Any mismatch aborts both stores.
            const readback = store.get("current");
            readback.onsuccess = () => {
              if (readback.result?.head !== id ||
                JSON.stringify(readback.result.history?.[0]?.catalog) !== JSON.stringify(c))
                tx.abort();
            };
          }
        } catch {
          tx.abort();
        }
      };
    });
    return next;
  } finally {
    db.close();
  }
}
export async function verify(
  c: Catalog,
  library: Library,
  progress: (n: number, total: number) => void,
) {
  const { errors } = validate(c, library);
  if (errors.length) throw Error(errors[0]);
  const keys = [...new Set(all(c).map((w) => w.image))];
  let cursor = 0,
    done = 0;
  async function worker() {
    while (cursor < keys.length) {
      const key = keys[cursor++],
        a = library[key];
      let file = a.file;
      if (!file) {
        const r = await fetch(key, { cache: "no-cache" });
        if (!r.ok) throw Error("参照切れ " + key);
        file = await r.blob();
      }
      if ((await digest(file)) !== a.hash) throw Error("画像の不一致 " + key);
      progress(++done, keys.length);
    }
  }
  const results = await Promise.allSettled(
    Array.from({ length: 4 }, async () => {
      try {
        await worker();
      } catch (error) {
        cursor = keys.length;
        throw error;
      }
    }),
  );
  for (const result of results)
    if (result.status === "rejected") throw result.reason;
}

// No server-side write. Bundle a complete revision so the owner can approve it separately.
export async function bundle(c: Catalog, library: Library, commit: string) {
  const files: Blob[] = [];
  const assets = [...new Set(all(c).map((w) => w.image))].map((key) => {
    const a = library[key];
    if (a.file) files.push(a.file);
    return {
      key,
      sha256: a.hash,
      size: a.file?.size ?? 0,
      type: a.file?.type ?? "",
    };
  });
  const body = new Blob([
    JSON.stringify({ format: 1, commit, catalog: c, assets }),
    "\n",
    ...files,
  ]);
  const head = await digest(
    new Blob([JSON.stringify({ format: 1, commit, catalog: c, assets })]),
  );
  const a = document.createElement("a");
  a.download = "gallery-" + commit.slice(0, 8) + ".msgallery";
  a.href = URL.createObjectURL(new Blob([head, body]));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export const firstState = empty;
export const latest = (s: State) => s.history[0]?.catalog ?? baseline;
