import type { Metadata } from "next";
import { workSeries } from "../work-series-data";
import { siteConfig } from "../../site-config";
import styles from "../../archive/archive.module.css";

const siteUrl = siteConfig.siteUrl;
const heroSeries = workSeries.find((series) => series.slug === "canvas-botanical-studies") ?? workSeries[0];

export const metadata: Metadata = {
  title: "シリーズ別アーカイブ | 塩原真澄",
  description:
    "塩原真澄の植物作品をシリーズごとにまとめた索引です。編集、展覧会の企画、作品の収集や資料調査にご利用ください。",
  alternates: {
    canonical: `${siteUrl}/ja/archive`,
  },
  openGraph: {
    title: "シリーズ別アーカイブ | 塩原真澄",
    description:
      "編集、展覧会の企画、作品の収集や資料調査のためのシリーズ別索引です。",
    url: `${siteUrl}/ja/archive`,
    type: "website",
    images: heroSeries?.heroImage
      ? [
          {
            url: `${siteUrl}${heroSeries.heroImage}`,
            width: 1200,
            height: 900,
            alt: "塩原真澄のシリーズ別アーカイブ掲載作品",
          },
        ]
      : undefined,
  },
};

const archiveNotes = [
  "作品全体をひと目で見渡したいときは、この索引をご利用ください。",
  "各シリーズのページでは、作品名や写真を確認しながら、作品群の雰囲気をご覧いただけます。",
  "ご依頼の際は、最初のご連絡にシリーズ名、コード、ページのURLをお書き添えください。",
];

export default function ArchivePage() {
  return (
    <main className={styles.archivePage}>
      <section className={styles.hero} aria-labelledby="archive-title">
        <div>
          <p className={styles.eyebrow}>シリーズ別アーカイブ / MASUMI SHIOHARA</p>
          <h1 id="archive-title">作品を見渡すための索引</h1>
          <p className={styles.lead}>
            公開中のシリーズへのリンクを一覧にまとめました。編集者、キュレーター、コレクター、アドバイザー、企画に携わる皆さまが、各作品ページを開く前に全体像をつかむための索引です。
          </p>
        </div>
        {heroSeries ? (
          <a className={styles.heroImage} href={`/ja/works/${heroSeries.slug}`}>
            <img src={heroSeries.heroImage} alt={`${heroSeries.title} の参考作品`} />
            <span>{heroSeries.title}</span>
          </a>
        ) : null}
      </section>

      <section className={styles.archiveIntro} aria-labelledby="archive-intro-title">
        <p className={styles.eyebrow}>索引の使い方</p>
        <h2 id="archive-intro-title">一連の展示室を巡るように、作品をシリーズごとにまとめています。</h2>
        <div>
          {archiveNotes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      </section>

      <section className={styles.seriesTable} aria-label="シリーズ一覧">
        {workSeries.map((series, index) => (
          <a key={series.slug} href={`/ja/works/${series.slug}`}>
            <span className={styles.index}>{String(index + 1).padStart(2, "0")}</span>
            <span className={styles.code}>{series.code}</span>
            <span className={styles.title}>{series.title}</span>
            <span className={styles.statement}>{series.statement}</span>
          </a>
        ))}
      </section>

      <section className={styles.routeBand} aria-label="関連ページ">
        <a href="/ja/dossier">作品資料</a>
        <a href="/ja/curatorial">展示企画のために</a>
        <a href="/ja/projects/botanical-portraits">写真で見る作品一覧</a>
      </section>
    </main>
  );
}
