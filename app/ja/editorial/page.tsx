import type { Metadata } from "next";
import { workSeries } from "../work-series-data";
import { mailtoHref, siteConfig } from "../../site-config";
import styles from "../../editorial/editorial.module.css";

const siteUrl = siteConfig.siteUrl;
type WorkSeriesItem = (typeof workSeries)[number];

const blackGround = workSeries.find((series) => series.slug === "black-ground-botanical-works") ?? workSeries[0];
const editorialSlugs = [
  "black-ground-botanical-works",
  "canvas-botanical-studies",
  "vellum-fruit-studies",
];
const leadSeries = editorialSlugs
  .map((slug) => workSeries.find((series) => series.slug === slug))
  .filter((series): series is WorkSeriesItem => Boolean(series));
const additionalSeries = workSeries
  .filter((series) => !leadSeries.some((lead) => lead.slug === series.slug))
  .slice(0, Math.max(0, 6 - leadSeries.length));
const selectedSeries = [...leadSeries, ...additionalSeries];

export const metadata: Metadata = {
  title: "編集者・メゾンの方へ | 塩原真澄",
  description:
    "編集者、キュレーター、メゾン、ギャラリー、文化事業に携わる方に向けて、塩原真澄の植物作品を紹介します。",
  alternates: {
    canonical: `${siteUrl}/ja/editorial`,
  },
  openGraph: {
    title: "編集者・メゾンの方へ | 塩原真澄",
    description:
      "出版、展示企画、メゾンとの協働、画像使用のご相談についてご案内します。",
    url: `${siteUrl}/ja/editorial`,
    type: "website",
    images: blackGround?.heroImage
      ? [
          {
            url: `${siteUrl}${blackGround.heroImage}`,
            width: 1200,
            height: 900,
            alt: "塩原真澄の編集・出版向け作品資料",
          },
        ]
      : undefined,
  },
};

const viewingNotes = [
  {
    label: "編集のための構成",
    text: "ウェブや印刷物の編集にあたり、作品の参照やキャプションの作成がしやすいよう、シリーズごとに写真の大小や配置を整理しています。",
  },
  {
    label: "メゾンの視点から",
    text: "希少性、素材の持ち味、植物の輪郭、表面の質感や空気感が伝わるよう、装飾を抑えています。",
  },
  {
    label: "展示企画のために",
    text: "展示解説の準備、画像の使用申請、文化施設への企画提案の際には、各作品ページのURLをご利用ください。",
  },
];

const requestDetails = [
  "媒体、ブランド、施設、企画の名称",
  "対象のシリーズまたは作品のURL",
  "使用目的、対象地域、使用期間、締め切り",
  "必要な画像サイズ、形式、キャプション、クレジット表記",
  "ご担当者名とご希望の回答時期",
];

export default function EditorialPage() {
  return (
    <main className={styles.editorialPage}>
      <section className={styles.hero} aria-labelledby="editorial-title">
        <div>
          <p className={styles.eyebrow}>編集者・メゾンの方へ</p>
          <h1 id="editorial-title">出版、メゾン、展示企画のための作品案内</h1>
          <p className={styles.lead}>
            塩原真澄が育て、撮影した植物の作品を初めてご覧になる方へ。編集者、執筆者、キュレーター、ギャラリー、メゾン、文化事業に携わる方に向けて、代表的なシリーズをまとめました。
          </p>
          <div className={styles.ctaRow}>
            <a className={styles.primaryCta} href="/ja/dossier">
              作品資料
            </a>
            <a className={styles.secondaryCta} href="/ja/projects/botanical-portraits">
              作品を見る
            </a>
            <a className={styles.secondaryCta} href={mailtoHref("塩原真澄への編集・メゾン企画のご相談")}>
              メールで相談する
            </a>
          </div>
        </div>
        {blackGround ? (
          <a className={styles.heroImage} href={`/ja/works/${blackGround.slug}`}>
            <img src={blackGround.heroImage} alt={`${blackGround.title}／塩原真澄`} />
            <span>{blackGround.title}</span>
          </a>
        ) : null}
      </section>

      <section className={styles.noteGrid} aria-label="編集・掲載をご検討の方へ">
        {viewingNotes.map((note) => (
          <article key={note.label}>
            <span>{note.label}</span>
            <p>{note.text}</p>
          </article>
        ))}
      </section>

      <section className={styles.selection} aria-labelledby="selection-title">
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>作品を選ぶ手がかり</p>
          <h2 id="selection-title">誌面で際立つシリーズ</h2>
          <p>
            静物写真、植物が醸し出す空気、写真の表面、上質な手仕事、素材に宿る記憶に関わる企画には、こちらのシリーズからご覧ください。
          </p>
        </div>
        <div className={styles.seriesGrid}>
          {selectedSeries.map((series) => (
            <a href={`/ja/works/${series.slug}`} key={series.slug}>
              <img src={series.heroImage} alt={`${series.title}のサムネイル`} />
              <div>
                <span>{series.code}</span>
                <h3>{series.title}</h3>
                <p>{series.statement}</p>
              </div>
            </a>
          ))}
        </div>
      </section>

      <section className={styles.requestBlock} aria-labelledby="request-title">
        <div>
          <p className={styles.eyebrow}>ご依頼の際に</p>
          <h2 id="request-title">最初のご連絡にお書き添えいただくこと</h2>
        </div>
        <div className={styles.requestList}>
          {requestDetails.map((item) => (
            <p key={item}>{item}</p>
          ))}
        </div>
      </section>

      <section className={styles.finalCta} aria-labelledby="editorial-cta-title">
        <div>
          <p className={styles.eyebrow}>ご連絡先</p>
          <h2 id="editorial-cta-title">編集、メゾン、取材、企画のご相談</h2>
          <p>{siteConfig.contactEmail}</p>
        </div>
        <a className={styles.primaryCta} href={mailtoHref("塩原真澄への編集・メゾン企画のご相談")}>
          お問い合わせ
        </a>
      </section>
    </main>
  );
}
