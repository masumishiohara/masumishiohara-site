import type { Metadata } from "next";
import { workSeries } from "../work-series-data";
import styles from "../../process/process.module.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.masumishiohara.com";
const canvasSeries =
  workSeries.find((series) => series.slug === "canvas-botanical-studies") ?? workSeries[0];
const blackGroundSeries =
  workSeries.find((series) => series.slug === "black-ground-botanical-works") ?? workSeries[1] ?? workSeries[0];
const ogImage = canvasSeries?.heroImage ? `${siteUrl}${canvasSeries.heroImage}` : undefined;

export const metadata: Metadata = {
  title: "制作過程 | 塩原真澄",
  description:
    "塩原真澄の植物作品が生まれる過程を紹介します。栽培、観察、撮影、表面の質感、オブジェ、記録の蓄積からシリーズの編集まで。",
  alternates: {
    canonical: `${siteUrl}/ja/process`,
  },
  openGraph: {
    title: "制作過程 | 塩原真澄",
    description:
      "塩原真澄の制作における栽培、観察、撮影、版画を思わせる質感、オブジェの制作、シリーズの編集。",
    url: `${siteUrl}/ja/process`,
    type: "article",
    images: ogImage
      ? [
          {
            url: ogImage,
            width: 1200,
            height: 900,
            alt: "塩原真澄の植物作品と制作過程",
          },
        ]
      : undefined,
  },
};

const processSteps = [
  {
    number: "01",
    title: "栽培と選択",
    text:
      "果実、葉、枝、花。果樹園に生まれる形の中から、構造や季節感、表面の質感、手入れの痕跡に目を向けて被写体を選びます。",
  },
  {
    number: "02",
    title: "観察と配置",
    text:
      "写真に収める前に、重み、向き、色、輪郭、傷み、熟し方、やがて失われていく姿を、時間をかけて見つめます。",
  },
  {
    number: "03",
    title: "写真と表面",
    text:
      "写真、版画を思わせる質感、キャンバスの画面、黒い背景、羊皮紙のような風合い。それぞれが植物の形の見え方を変えます。",
  },
  {
    number: "04",
    title: "シリーズの編集",
    text:
      "繰り返し現れる形を、背景、大きさ、質感、素材の状態の違いに沿って見比べられるよう、作品をシリーズにまとめます。",
  },
];

const materialNotes = [
  "黒い背景は、輪郭と明暗の対比、静かな存在感を際立たせます。",
  "キャンバスの作品では、果実や植物の形が、織り目のある画面と結びつきます。",
  "羊皮紙を思わせる表面は像をやわらげ、記憶や、時が止まったような感覚を呼び起こします。",
  "オブジェや写真には、手で触れた感覚と記録、素材そのものが伝える痕跡が残ります。",
];

export default function ProcessPage() {
  return (
    <main className={styles.processPage}>
      <section className={styles.hero} aria-labelledby="process-title">
        <div>
          <p className={styles.eyebrow}>制作過程</p>
          <h1 id="process-title">栽培から写真へ。作品に残る手の跡。</h1>
          <p className={styles.lead}>
            作品一覧と作家の言葉をつなぐ、制作の過程を紹介します。育てた植物が写真になり、表面の質感をまとい、オブジェとなり、やがてシリーズへとまとまるまでをたどります。
          </p>
          <div className={styles.ctaRow}>
            <a className={styles.primaryCta} href="/ja/projects/botanical-portraits">
              作品を見る
            </a>
            <a className={styles.secondaryCta} href="/ja/about">
              プロフィール
            </a>
          </div>
        </div>
        {canvasSeries ? (
          <a className={styles.heroImage} href={`/ja/works/${canvasSeries.slug}`}>
            <img src={canvasSeries.heroImage} alt={`${canvasSeries.title} の制作例`} />
            <span>{canvasSeries.title}</span>
          </a>
        ) : null}
      </section>

      <section className={styles.stepGrid} aria-label="制作の流れ">
        {processSteps.map((step) => (
          <article key={step.number}>
            <span>{step.number}</span>
            <h2>{step.title}</h2>
            <p>{step.text}</p>
          </article>
        ))}
      </section>

      <section className={styles.materialBlock} aria-labelledby="surface-title">
        {blackGroundSeries ? (
          <a className={styles.surfaceImage} href={`/ja/works/${blackGroundSeries.slug}`}>
            <img src={blackGroundSeries.heroImage} alt={`${blackGroundSeries.title} の表面の質感`} />
          </a>
        ) : null}
        <div>
          <p className={styles.eyebrow}>表面の質感</p>
          <h2 id="surface-title">背景が変わると、同じ植物の形も違って見えます。</h2>
          <div className={styles.noteList}>
            {materialNotes.map((note) => (
              <p key={note}>{note}</p>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.finalCta} aria-labelledby="process-cta-title">
        <div>
          <p className={styles.eyebrow}>作品を見る</p>
          <h2 id="process-cta-title">制作過程からシリーズ一覧へ。</h2>
        </div>
        <a className={styles.primaryCta} href="/ja/projects/botanical-portraits">
          作品一覧を開く
        </a>
      </section>
    </main>
  );
}
