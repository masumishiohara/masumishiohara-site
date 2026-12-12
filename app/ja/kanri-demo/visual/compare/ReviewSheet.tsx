import Rehearsal from "./Rehearsal";
import { useEffect, useRef, useState } from "react";
import { download, recheck, type Checks, type Data, type Review, type Row } from "./review";
import type { place } from "./snapshot";
import styles from "./page.module.css";

export type Change = Awaited<ReturnType<typeof place>>;
export type Session = { signature: string; checks: Checks; stale?: string };
type Props = {
  data: Data; review: Review; changes: Change[]; phone: boolean;
  session: Session; update: (state: Session) => void;
  jump: (item: Change) => void; doc: Document; activeId: string;
};

const percent = (n: number) => Number((Math.abs(n) * 100).toFixed(2)) + "%";
function position(x: number, y: number) {
  return [x ? (x < 0 ? "左 " : "右 ") + percent(x) : "左右中央",
    y ? (y < 0 ? "上 " : "下 ") + percent(y) : "上下中央"].join(" ・ ");
}

export function Details({ row, change }: { row: Row; change: Change }) {
  const { draft, target, original, candidateHash } = row;
  if (!target) return null;
  return (
    <div className={styles.details}>
      <div className={styles.photos}>
        <figure><img src={change.original} alt="元画像" /><figcaption>元画像 ・ {target.assetPath.split("/").pop()}</figcaption></figure>
        <figure><img src={change.url} alt="下書きの作品" /><figcaption>下書き ・ {draft.name}</figcaption></figure>
      </div>
      <div className={styles.fields}>
        <div><b>倍率 {draft.fitPercent}%</b>　{position(draft.offsetX, draft.offsetY)}</div>
        <div>余白色 <i style={{ backgroundColor: draft.paddingColor }} /> {draft.paddingColor.toUpperCase()}</div>
        <div>編集箇所ID　{target.slotId}</div>
        <div>シリーズID　{target.seriesSlug}</div>
        <div>元画像　{target.assetPath}</div>
        <div>下書き更新　{new Date(draft.savedAt).toLocaleString("ja-JP")}</div>
        <details>
          <summary>ファイルの照合結果</summary>
          <p>元画像の SHA-256　{original?.sha256}</p>
          <p>下書きの SHA-256　{candidateHash}</p>
          <p>候補作品　{draft.file.size.toLocaleString("ja-JP")} バイト</p>
        </details>
      </div>
    </div>
  );
}

export default function ReviewSheet({ data, review, changes, phone, session, update, jump, doc, activeId }: Props) {
  const { checks, stale } = session;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [verifiedAt, setVerifiedAt] = useState(review.verifiedAt);
  const pending = useRef<AbortController>();
  const valid = changes.length > 0 && changes.length === review.rows.length && !review.rows.some(row => row.error);
  const key = (id: string) => (phone ? "phone:" : "pc:") + id;
  const allChecked = valid && changes.every(item => checks["pc:" + item.id] && checks["phone:" + item.id]);

  async function verify(action?: "download" | "check", id?: string) {
    if (!valid || stale || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const time = await recheck(data, review, doc, controller.signal);
      if (controller.signal.aborted) return;
      setVerifiedAt(time);
      if (action === "check" && id) update({ ...session, checks: { ...checks, [key(id)]: true } });
      if (action === "download") {
        download(data, review, checks, time);
        setMessage("画像を含まない確認票のダウンロードを開始しました。");
      }
    } catch (reason) {
      if (!controller.signal.aborted) update({
        signature: review.signature, checks: {},
        stale: reason instanceof Error && reason.message.endsWith("。") ? reason.message : "再照合に失敗しました。",
      });
    } finally {
      if (!controller.signal.aborted) {
        pending.current = undefined;
        setBusy(false);
      }
    }
  }

  const latest = useRef(verify);
  const latestChecks = useRef(checks);
  latestChecks.current = checks;
  latest.current = verify;
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && Object.values(latestChecks.current).some(Boolean)) void latest.current();
    };
    if (["#review", "#rehearsal"].includes(location.hash)) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    refresh();
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => {
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
      pending.current?.abort();
      pending.current = undefined;
    };
  }, [review]);

  return (
    <>
    <section id="review" className={styles.sheet} aria-label="公開前の最終確認票">
      <div className={styles.heading}>
        <h2>公開前の最終確認票</h2>
        <button disabled={!valid || !!stale || busy} onClick={() => verify("download")}>
          {busy ? "再照合中…" : "確認票をダウンロード（JSON）"}
        </button>
      </div>
      <p>比較元　{data.source.live ? "公開ページ" : "試作版（代替表示）"}　{data.source.origin}{data.path}</p>
      <p>照合日時　{new Date(verifiedAt).toLocaleString("ja-JP")}</p>
      <p className={styles.note}>確認済みの印はこの画面だけに残ります。公開の承認や実行にはなりません。確認票に画像は含まれません。</p>
      <p aria-live="polite" className={styles.result}>
        {!data.source.live && "本番確認未完了 ・ "}
        {stale ? stale + "確認結果は無効です。再読み込みしてください。" :
          !valid ? "検証未完了 ・ 確認票は作成できません。" :
          allChecked ? (data.source.live ? "PC・スマートフォンで目視確認済み" : "試作版のみ両表示を目視確認済み") : "目視確認未完了 ・ 表示中の端末で作品を確認してください。"}
        {message}
      </p>
      {review.rows.map((row) => {
        const { target, error, draft } = row;
        const item = changes.find(entry => entry.id === target?.slotId);
        if (error || !item || !target) return (
          <p key={draft.key} className={styles.warning}>検証失敗 ・ {typeof draft.name === "string" ? draft.name : "名称不明"}　{error}</p>
        );
        return (
          <article key={draft.key} className={styles.entry} data-active={activeId === item.id}>
            <div className={styles.heading}>
              <h3>{target.label}</h3>
              <button onClick={() => jump(item)}>ページ内の位置を見る</button>
            </div>
            <Details row={row} change={item} />
            <div className={styles.heading}>
              <label>
                <input type="checkbox" disabled={!valid || !!stale || busy || activeId !== item.id}
                  checked={!!checks[key(item.id)]}
                  onChange={event => {
                    if (event.target.checked) void verify("check", item.id);
                    else update({ ...session, checks: { ...checks, [key(item.id)]: false } });
                  }} />
                {phone ? "スマートフォン" : "PC"}表示で画像と周囲の配置を確認した
              </label>
              <span>PC {checks["pc:" + item.id] ? "✓ 済" : "未確認"}　スマートフォン {checks["phone:" + item.id] ? "✓ 済" : "未確認"}</span>
            </div>
          </article>
        );
      })}
    </section>
    <Rehearsal data={data} review={review} doc={doc} enabled={valid && !stale && !busy}
      invalidate={() => update({ signature: review.signature, checks: {}, stale: "最終照合に失敗しました。" })} />
    </>
  );
}
