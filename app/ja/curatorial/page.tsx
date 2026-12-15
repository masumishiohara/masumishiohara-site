import type { Metadata } from "next";
import { workSeries } from "../work-series-data";
import { mailtoHref, siteConfig } from "../../site-config";
import styles from "../../curatorial/curatorial.module.css";

const siteUrl = siteConfig.siteUrl;
const heroSeries = workSeries.find((series) => series.slug === "black-ground-botanical-works") ?? workSeries[0];
const contextSeries = workSeries.slice(0, 6);

export const metadata: Metadata = {
  title: "展示企画のために | 塩原真澄",
  description:
    "塩原真澄が育てた植物の写真作品を、展覧会、文化施設での展示、編集のための調査、文化事業の視点からご紹介します。",
  alternates: {
    canonical: `${siteUrl}/ja/curatorial`,
  },
  openGraph: {
    title: "展示企画のために | 塩原真澄",
    description:
      "展覧会や文化施設での展示、編集のための調査、文化事業に向けて、作品を読み解く手がかりをご紹介します。",
    url: `${siteUrl}/ja/curatorial`,
    type: "website",
    images: heroSeries?.heroImage
      ? [
          {
            url: `${siteUrl}${heroSeries.heroImage}`,
            width: 1200,
            height: 900,
            alt: "塩原真澄の展示企画に向けた参考作品",
          },
        ]
      : undefined,
  },
};

const curatorialPoints = [
  {
    number: "01",
    title: "栽培という時間",
    text:
      "作品は、撮影のずっと前から始まっています。果樹園での手入れ、収穫、果実を扱う手つき、日々の天候や季節の移ろい。積み重ねた時間が、写真や立体作品に物としての重みを与えます。",
  },
  {
    number: "02",
    title: "植物のかたちと存在感",
    text:
      "果実、葉、枝、花、そしてその表面。それぞれを一つの存在として捉えます。要素を絞った構図のなかで、小さな自然の造形が細部までくっきりと、堂々と立ち現れます。",
  },
  {
    number: "03",
    title: "表面、記憶、アーカイブ",
    text:
      "黒い背景、キャンバスの肌理、羊皮紙を思わせる柔らかさ、記録としての写真。シリーズごとに異なる表面が、標本と像と記憶の距離を変えていきます。",
  },
];

const exhibitionUses = [
  "植物のイメージと現代の静物表現",
  "栽培、果樹園での営み、素材に宿る記憶",
  "写真、表面、立体作品を生かした展示",
  "誌面の静物写真、メゾンの視覚文化、控えめな贅沢の表現",
];

export default function CuratorialPage() {
  return (
    <main className={styles.curatorialPage}>
      <section className={styles.hero} aria-labelledby="curatorial-title">
        <div>
          <p className={styles.eyebrow}>展示企画のために ／ 塩原真澄</p>
          <h1 id="curatorial-title">栽培と写真、素材に宿る記憶のあいだで</h1>
          <p className={styles.lead}>
            キュレーター、編集者、文化施設や企画に携わる方へ。シリーズを通して、育てた植物にどのように目を向けてきたのか、作品を読み解く手がかりをご紹介します。
          </p>
          <div className={styles.ctaRow}>
            <a className={styles.primaryCta} href="/ja/dossier">作品資料を見る</a>
            <a className={styles.secondaryCta} href="/ja/projects/botanical-portraits">作品を見る</a>
            <a className={styles.secondaryCta} href={mailtoHref("塩原真澄の展示企画について")}>展示のご相談</a>
          </div>
        </div>
        {heroSeries ? (
          <a className={styles.heroImage} href={`/ja/works/${heroSeries.slug}`}>
            <img src={heroSeries.heroImage} alt={`${heroSeries.title}／塩原真澄`} />
            <span>{heroSeries.title}</span>
          </a>
        ) : null}
      </section>

      <section className={styles.statement} aria-labelledby="statement-title">
        <p className={styles.eyebrow}>ステートメント</p>
        <h2 id="statement-title">植物に、時間の痕跡を見る。</h2>
        <p>
          果実や植物のかたちは、標本、静物、肖像、記録の境界にあります。画面の静けさは、見る人の歩みをゆるめるためのものです。熟していく様子、もろさ、表面の質感、手入れの跡、やがて失われるものに、目を凝らせるように。
        </p>
      </section>

      <section className={styles.pointGrid} aria-label="作品を読み解く視点">
        {curatorialPoints.map((point) => (
          <article key={point.number}>
            <span>{point.number}</span>
            <h2>{point.title}</h2>
            <p>{point.text}</p>
          </article>
        ))}
      </section>

      <section className={styles.seriesContext} aria-labelledby="series-title">
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>シリーズ紹介</p>
          <h2 id="series-title">展覧会や出版、メゾンの企画に向けたシリーズ</h2>
        </div>
        <div className={styles.seriesGrid}>
          {contextSeries.map((series) => (
            <a key={series.slug} href={`/ja/works/${series.slug}`}>
              <img src={series.heroImage} alt={`${series.title}（展示の参考作品）`} />
              <div>
                <span>{series.code}</span>
                <h3>{series.title}</h3>
                <p>{series.statement}</p>
              </div>
            </a>
          ))}
        </div>
      </section>

      <section className={styles.usePanel} aria-labelledby="uses-title">
        <div>
          <p className={styles.eyebrow}>展示・掲載のテーマ</p>
          <h2 id="uses-title">展覧会や誌面で作品を紹介するための視点</h2>
        </div>
        <ul>
          {exhibitionUses.map((use) => (
            <li key={use}>{use}</li>
          ))}
        </ul>
      </section>

      <section className={styles.finalCta} aria-labelledby="curatorial-cta-title">
        <div>
          <p className={styles.eyebrow}>ご相談にあたって</p>
          <h2 id="curatorial-cta-title">ご希望のシリーズのURLを添えてご連絡ください</h2>
          <p>{siteConfig.contactEmail}</p>
        </div>
        <a className={styles.primaryCta} href={mailtoHref("塩原真澄の展示企画について")}>お問い合わせ</a>
      </section>
    </main>
  );
}
