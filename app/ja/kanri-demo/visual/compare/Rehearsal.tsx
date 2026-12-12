import { useEffect, useRef, useState } from "react";
import { compareFile, discard, recover, register, rehearse, state } from "./rehearsal";
import type { Data, Review } from "./review";
import styles from "./page.module.css";

type Props = {
  data: Data; review: Review; doc: Document; enabled: boolean; invalidate: () => void;
};

export default function Rehearsal({ data, review, doc, enabled, invalidate }: Props) {
  const [storage, setStorage] = useState<Awaited<ReturnType<typeof state>>>();
  const [matched, setMatched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const controller = useRef<AbortController>();
  const refresh = () => state().then(setStorage).catch(() => {
    setStorage(undefined);
    setMessage("試験領域を利用できません。ブラウザーの保存設定をご確認ください。");
  });
  useEffect(() => {
    void refresh();
    return () => controller.current?.abort();
  }, []);

  async function run(task: (signal: AbortSignal) => Promise<void>, success: string, failure: string) {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setMessage("処理中です。端末の確認画面が出たら操作してください。");
    try {
      await task(abort.signal);
      setMessage(success);
    } catch (error) {
      setMessage(error instanceof Error && error.message.endsWith("。") ? error.message : failure);
    } finally {
      await refresh();
      controller.current = undefined;
      setBusy(false);
    }
  }
  return (
    <section id="rehearsal" className={styles.sheet} aria-label="公開手順のリハーサル">
      <div className={styles.heading}><h2>公開手順のリハーサル</h2><strong>端末内の試験専用</strong></div>
      <p>公開サイトは変わりません。画像はこのブラウザーの試験領域だけに複製します。下書きはそのまま残ります。</p>
      <p className={styles.warning}>{!data.source.live && "本番確認未完了 ・ 試作版での練習です。"}
        端末認証はサイト所有者の権限を証明しません。確認票は署名されておらず、公開承認には使えません。</p>
      <div className={styles.entry}>
        <h3>1　目視確認した内容と照合</h3>
        <p>PC・スマートフォンの両方に印を付けて出力した確認票を選んでください。画像ファイルは不要です。</p>
        <input aria-label="確認票のJSON" type="file" accept=".json,application/json" disabled={!enabled || busy}
          onChange={e => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            setMatched(false);
            if (file) void run(async () => {
              await compareFile(file, data, review);
              setMatched(true);
            }, "確認票が一致しました。", "確認票が一致しません。比較元、下書き、両表示の確認欄を見直してください。");
          }} />
        <p>{!enabled ? "照合不可 ・ 比較画面の検証結果をご確認ください。" : matched ? "照合済み" : "未照合"}</p>
      </div>
      <div className={styles.entry}>
        <h3>2　試作用の端末認証</h3>
        <p>初回はこのアドレス専用の認証情報を端末に登録します。対応端末の画面ロックなどを使用します。</p>
        {storage?.registered ? <strong>登録済み ・ 操作ごとに認証します</strong> :
          <button disabled={!storage || busy || !matched || !enabled}
            onClick={() => run(register, "登録しました。", "登録を中止しました。端末の対応状況と画面ロックをご確認ください。")}>
            試作用の認証情報を登録
          </button>}
      </div>
      <div className={styles.entry}>
        <h3>3　保管と復元を試す</h3>
        <p>候補と元画像を保管し、最終照合後に試験用コピーを差し替えます。続けて障害を想定し、自動で元に戻します。</p>
        <button disabled={!enabled || !matched || busy || !storage?.registered || storage.stored}
          onClick={() => run(signal => rehearse(data, review, doc, signal, setMessage, invalidate),
            "試験成功 ・ 端末認証、保管、最終照合、差し替え後の復元を完了しました。全件の元画像と SHA-256 が一致しました。",
            "試験を完了できませんでした。試験用コピーが残っている場合は復元をお試しください。")}>
          認証して復元テストを開始
        </button>
      </div>
      <p role="status" className={styles.result}>{message}</p>
      {storage?.stored && <div className={styles.entry}>
        <h3>保管中の試験用コピー</h3>
        <p>前回の試験が中断した場合も復元できます。再試験の前にコピーを削除してください。登録した認証情報と下書きは残ります。</p>
        <div className={styles.controls}>
          <button disabled={busy} onClick={() => run(recover, "試験用コピーを復元し、元画像との一致を確認しました。", "復元できませんでした。")}>試験用コピーを復元</button>
          <button disabled={busy} onClick={() => {
            if (confirm("試験領域の候補とバックアップだけを削除しますか？"))
              void run(discard, "試験用コピーを削除しました。", "削除できませんでした。");
          }}>試験用コピーを削除</button>
        </div>
      </div>}
    </section>
  );
}
