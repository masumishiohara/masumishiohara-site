"use client";

import { useState } from "react";
import styles from "./page.module.css";

type Stage = "home" | "where" | "edit" | "preview" | "confirm" | "finished";
type HelpKey = "page" | "series" | "position" | "photo" | "title" | "description" | "draft" | "preview" | "publish";

const stages: Stage[] = ["home", "where", "edit", "preview", "confirm", "finished"];
const help: Record<HelpKey, { title: string; detail: string }> = {
  page: { title: "ページとは？", detail: "ホームページの中の、見る人が開く1枚の画面です。例：「日本語の作品一覧」。" },
  series: { title: "シリーズとは？", detail: "似たテーマの作品をまとめたグループです。どこに作品を並べるかを選ぶために使います。" },
  position: { title: "掲載位置とは？", detail: "そのページ内で作品が並ぶ順番です。上から何番目に見せるかを決めます。実際の位置との接続は、この試作品では行いません。" },
  photo: { title: "作品写真とは？", detail: "ホームページに掲載する、あなたが撮影した本物の写真です。写真の加工や切り抜きはこの画面では行いません。" },
  title: { title: "作品名とは？", detail: "写真の横や下に表示する名前です。公開前に、文字の見え方も確認します。" },
  description: { title: "説明文とは？", detail: "見る人へ伝えたい内容です。ここでは練習用の文章を入力できます。本番の文章は変更されません。" },
  draft: { title: "下書きとは？", detail: "まだホームページに公開していない内容です。編集を途中でやめても公開しない、という区別です。この試作品では保存自体も行いません。" },
  preview: { title: "プレビューとは？", detail: "公開する前に、作品写真・文章・配置の見え方を確認する画面です。この試作品の表示はイメージで、本番ページとの完全一致ではありません。" },
  publish: { title: "公開とは？", detail: "ホームページを訪れた人に変更を見せることです。この試作品に本当の公開機能はありません。最後の操作も練習だけです。" },
};

function Help({ item }: { item: HelpKey }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={styles.helpWrap}>
      <button type="button" className={styles.helpButton} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={help[item].title}>ⓘ <span>これは何？</span></button>
      {open && <span className={styles.helpPanel} role="note"><strong>{help[item].title}</strong><span>{help[item].detail}</span></span>}
    </span>
  );
}

export default function KanriDemoPage() {
  const [stage, setStage] = useState<Stage>("home");
  const [pageName, setPageName] = useState("日本語の作品一覧");
  const [series, setSeries] = useState("ボタニカル作品");
  const [position, setPosition] = useState("先頭");
  const [photo, setPhoto] = useState("/images/growth.jpg");
  const [title, setTitle] = useState("作品名の入力例");
  const [description, setDescription] = useState("ここに作品の説明を入力します。見え方をプレビューで確認できます。");
  const [phoneView, setPhoneView] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const step = stages.indexOf(stage);
  const steps = ["何をする？", "どこに載せる？", "内容を入力", "見え方を確認", "最終確認"];
  const reset = () => { setStage("home"); setHelpOpen(false); };

  return (
    <main className={styles.app}>
      <header className={styles.header}>
        <div className={styles.brand}><div className={styles.brandIcon}>果</div><div><strong>塩原真澄 作品管理室</strong><span>やさしい日本語の管理画面・試作品</span></div></div>
        <button className={styles.headerHelp} onClick={() => setHelpOpen(!helpOpen)} aria-expanded={helpOpen}>ⓘ 使い方</button>
      </header>
      <div className={styles.warning} role="status"><strong>安全な画面見本です。</strong> 本物の作品データへの接続・保存・公開は一切行いません。画面を閉じると入力内容は消えます。</div>
      {helpOpen && <section className={styles.generalHelp}><strong>この画面の使い方</strong><p>①やりたいことを選ぶ → ②掲載する場所を選ぶ → ③内容を入力 → ④プレビューで確かめる → ⑤最後に確認します。分からない言葉は ⓘ「これは何？」を押してください。いつでも最初に戻れます。</p></section>}

      <div className={styles.shell}>
        <aside className={styles.side}>
          <div className={styles.sideTitle}>いま確認している場所</div>
          <div className={styles.crumb}><span>日本語サイト</span><span>↓</span><strong>{pageName}</strong><span>↓</span><strong>{series}</strong><span>↓</span><strong>{position}に掲載</strong></div>
          <div className={styles.divider}/>
          <p className={styles.smallHeading}>使い方を忘れたら</p>
          <p className={styles.sideText}>右上の「ⓘ 使い方」や、項目の「ⓘ これは何？」を押せば、いつでも説明が出ます。</p>
          <button className={styles.sideReset} onClick={reset}>⌂ 最初の画面に戻る</button>
        </aside>

        <div className={styles.mainArea}>
          {stage !== "home" && stage !== "finished" && <div className={styles.steps} aria-label="操作の進み具合">{steps.map((label,i) => <div key={label} className={i===step-1?styles.stepActive:i<step-1?styles.stepDone:styles.step}><span>{i<step-1?"✓":i+1}</span><small>{label}</small></div>)}</div>}

          {stage === "home" && <section>
            <div className={styles.eyebrow}>まず、やりたいことを選んでください</div>
            <h1>今日は何をしますか？</h1>
            <p className={styles.lead}>専門用語を覚える必要はありません。画面の案内に沿って進めます。</p>
            <div style={{marginBottom:24,padding:20,background:"#fff0ed",border:"2px solid #e44c3b",borderRadius:14}}><strong style={{display:"block",marginBottom:8,fontSize:18}}>実際のページ全体を見ながら変更場所を選べます</strong><p style={{margin:"0 0 14px",fontSize:14}}>ページをそのまま表示し、変えたい画像を直接押すと赤枠で示す新しい画面です。まだ保存・公開はできません。</p><a href="/ja/kanri-demo/visual" style={{display:"inline-block",padding:"12px 18px",borderRadius:9,background:"#2e6340",color:"white",fontWeight:700,textDecoration:"none"}}>実際のページを見て、画像の場所を選ぶ ›</a></div>
            <div className={styles.actionGrid}>
              <button className={styles.actionCard} onClick={() => setStage("where")}><span className={styles.actionIcon}>＋</span><strong>新しい作品を追加する</strong><span>写真・作品名・説明を登録する練習</span><b>ここから始める ›</b></button>
              <button className={styles.actionCard} onClick={() => setStage("where")}><span className={styles.actionIcon}>✎</span><strong>作品を直す</strong><span>写真や文章を変更する画面の練習</span><b>場所を選ぶ ›</b></button>
              <button className={styles.actionCard} onClick={() => setStage("where")}><span className={styles.actionIcon}>▦</span><strong>掲載する場所を確認する</strong><span>ページとシリーズを目で見て選ぶ</span><b>場所を選ぶ ›</b></button>
              <button className={styles.actionCard} onClick={() => setStage("preview")}><span className={styles.actionIcon}>◎</span><strong>公開前の見え方を見る</strong><span>プレビューを先に試してみる</span><b>見本を見る ›</b></button>
            </div>
          </section>}

          {stage === "where" && <section>
            <div className={styles.eyebrow}>手順 1 / 4</div>
            <h1>どこに載せますか？</h1>
            <p className={styles.lead}>写真付きの見本を選んでください。実際の掲載位置はまだ変更されません。</p>
            <div className={styles.field}><div className={styles.fieldHead}><strong>掲載するページ</strong><Help item="page"/></div><div className={styles.choices}>{["日本語の作品一覧","日本語トップページ","英語の作品一覧"].map(x=><button key={x} className={pageName===x?styles.choiceSelected:styles.choice} onClick={()=>setPageName(x)}>{pageName===x?"✓ ":""}{x}</button>)}</div></div>
            <div className={styles.field}><div className={styles.fieldHead}><strong>作品のグループ</strong><Help item="series"/></div><div className={styles.choices}>{["ボタニカル作品","成長過程","造形的な果実"].map(x=><button key={x} className={series===x?styles.choiceSelected:styles.choice} onClick={()=>setSeries(x)}>{series===x?"✓ ":""}{x}</button>)}</div></div>
            <div className={styles.field}><div className={styles.fieldHead}><strong>掲載する順番</strong><Help item="position"/></div><div className={styles.choices}>{["先頭","2番目","最後"].map(x=><button key={x} className={position===x?styles.choiceSelected:styles.choice} onClick={()=>setPosition(x)}>{position===x?"✓ ":""}{x}</button>)}</div></div>
            <div className={styles.buttonRow}><button className={styles.back} onClick={reset}>戻る</button><button className={styles.next} onClick={()=>setStage("edit")}>次へ：作品を入力 ›</button></div>
          </section>}

          {stage === "edit" && <section>
            <div className={styles.eyebrow}>手順 2 / 4</div>
            <h1>作品の内容を入力</h1>
            <p className={styles.lead}>難しい設定はありません。写真・作品名・説明文だけ確認します。</p>
            <div className={styles.field}><div className={styles.fieldHead}><strong>作品の写真</strong><Help item="photo"/></div><p className={styles.inputHint}>この見本では、サイトに存在する画像から選ぶだけです。実際の作品登録は行いません。</p><div className={styles.imageChoices}>{[{src:"/images/growth.jpg",alt:"既存画像の見本1"},{src:"/images/botanical.jpg",alt:"既存画像の見本2"},{src:"/images/sculptural.jpg",alt:"既存画像の見本3"}].map(x=><button key={x.src} aria-label={x.alt} aria-pressed={photo===x.src} onClick={()=>setPhoto(x.src)} className={photo===x.src?styles.imageChoiceActive:styles.imageChoice}><img src={x.src} alt={x.alt}/><span>{photo===x.src?"✓ 選択中":"選ぶ"}</span></button>)}</div></div>
            <div className={styles.field}><div className={styles.fieldHead}><label htmlFor="demo-title">作品の名前</label><Help item="title"/></div><input id="demo-title" className={styles.input} value={title} onChange={e=>setTitle(e.target.value)} placeholder="例：作品の日本語名"/></div>
            <div className={styles.field}><div className={styles.fieldHead}><label htmlFor="demo-description">作品の説明</label><Help item="description"/></div><textarea id="demo-description" className={styles.textarea} value={description} onChange={e=>setDescription(e.target.value)} rows={5}/></div>
            <div className={styles.notice}>ⓘ 入力した内容はまだ公開されていません。この画面見本では保存もされません。 <Help item="draft"/></div>
            <div className={styles.buttonRow}><button className={styles.back} onClick={()=>setStage("where")}>‹ 戻る</button><button className={styles.next} onClick={()=>setStage("preview")}>次へ：プレビューを見る ›</button></div>
          </section>}

          {stage === "preview" && <section>
            <div className={styles.eyebrow}>手順 3 / 4</div>
            <div className={styles.titleRow}><h1>公開前のプレビュー</h1><Help item="preview"/></div>
            <p className={styles.lead}>写真、名前、文章をよく確認してください。この画面の配置は完成イメージであり、本番サイトと完全に同じ表示ではありません。</p>
            <div className={styles.previewTools}><strong>表示の切り替え</strong><button className={!phoneView?styles.toggleOn:styles.toggle} onClick={()=>setPhoneView(false)}>▣ パソコン</button><button className={phoneView?styles.toggleOn:styles.toggle} onClick={()=>setPhoneView(true)}>▯ スマートフォン</button></div>
            <div className={phoneView?styles.phoneContainer:styles.desktopContainer}><div className={styles.previewTop}><span>MASUMI SHIOHARA</span><span>作品一覧 — 表示見本</span></div><div className={styles.previewBody}><div className={styles.previewImage}><img src={photo} alt="選択した見本画像"/></div><div className={styles.previewCopy}><small>{series}</small><h2>{title||"作品名が未入力です"}</h2><p>{description||"説明文は未入力です。"}</p></div></div></div>
            <div className={styles.notice}>このプレビューは**配置のイメージ**です。実サイトでの表示確認・実データ連携は今後実装します。</div>
            <div className={styles.buttonRow}><button className={styles.back} onClick={()=>setStage("edit")}>‹ 内容を直す</button><button className={styles.next} onClick={()=>setStage("confirm")}>これでOK：最終確認へ ›</button></div>
          </section>}

          {stage === "confirm" && <section>
            <div className={styles.eyebrow}>手順 4 / 4</div>
            <div className={styles.titleRow}><h1>最後の確認</h1><Help item="publish"/></div>
            <p className={styles.lead}>実際の公開はしません。公開する前の確認方法だけを練習します。</p>
            <div className={styles.summary}><div><span>ページ</span><strong>{pageName}</strong></div><div><span>作品のグループ</span><strong>{series}</strong></div><div><span>順番</span><strong>{position}</strong></div><div><span>作品名</span><strong>{title||"未入力"}</strong></div></div>
            <div className={styles.safeNotice}>🔒 <strong>この画面では公開されません。</strong>「公開操作の練習」を押しても、GitHub・Vercel・Sanityには一切送信しません。</div>
            <div className={styles.buttonRow}><button className={styles.back} onClick={()=>setStage("preview")}>‹ プレビューへ戻る</button><button className={styles.next} onClick={()=>setStage("finished")}>公開操作を練習する ›</button></div>
          </section>}

          {stage === "finished" && <section className={styles.finish}><div className={styles.finishIcon}>✓</div><h1>操作の練習が完了しました</h1><p>ページの選択、作品の入力、プレビュー、最終確認という流れを体験できました。</p><div className={styles.safeNotice}>本番サイトには**何も公開されていません**。作品データの保存も行っていません。</div><button className={styles.next} onClick={reset}>最初からもう一度試す</button></section>}
        </div>
      </div>
      <footer className={styles.footer}>操作画面の試作品（閲覧・操作練習専用）｜本番サイト・作品データ・Sanityには接続していません。</footer>
    </main>
  );
}
