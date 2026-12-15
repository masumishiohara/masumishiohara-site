import type { Metadata } from "next";
import { workSeries } from "../work-series-data";
import { mailtoHref, siteConfig } from "../../site-config";
import styles from "../../collaborations/collaborations.module.css";

const siteUrl = siteConfig.siteUrl;
const heroSeries = workSeries.find((series) => series.slug === "black-ground-botanical-works") ?? workSeries[0];

export const metadata: Metadata = {
  title: "メゾン・文化事業との協働 | 塩原真澄",
  description:
    "塩原真澄が育てた植物の写真作品をめぐる、メゾン、編集、文化事業、インスタレーション、素材を軸とした企画のご相談窓口です。",
  alternates: {
    canonical: `${siteUrl}/ja/collaborations`,
  },
  openGraph: {
    title: "メゾン・文化事業との協働 | 塩原真澄",
    description:
      "メゾン、出版、文化事業、インスタレーションなど、素材や植物の表現を生かした企画についてご相談ください。",
    url: `${siteUrl}/ja/collaborations`,
    type: "website",
    images: heroSeries?.heroImage
      ? [
          {
            url: `${siteUrl}${heroSeries.heroImage}`,
            width: 1200,
            height: 900,
            alt: "塩原真澄のメゾンとの協働に向けた参考作品",
          },
        ]
      : undefined,
  },
};

const projectModes = [
  {
    label: "誌面のための静物写真",
    text: "写真のディレクション、特集のビジュアル、植物の静物表現など、抑制の利いた表現と空気感を大切にする出版企画。",
  },
  {
    label: "メゾンと工芸",
    text: "素材から始める視覚表現の研究、季節の植物を生かした表現、洗練された空間づくり、静かな精緻さを求める文化事業。",
  },
  {
    label: "展覧会とインスタレーション",
    text: "シリーズ展示、立体作品と写真の組み合わせ、植物のアーカイブ構想、栽培と記憶をめぐる空間表現。",
  },
];

const briefItems = [
  "企画名と団体名",
  "雑誌、メゾン、展覧会、出版、インスタレーション、文化事業など、企画の概要",
  "本サイトの作品のうち、イメージに近いもの",
  "日程、使用範囲、対象地域、納品形式",
  "クレジット表記、予算の検討状況、決定時期（お分かりの範囲で）",
];

export default function CollaborationsPage() {
  return (
    <main className={styles.collaborationsPage}>
      <section className={styles.hero} aria-labelledby="collaborations-title">
        <div>
          <p className={styles.eyebrow}>メゾン・文化事業との協働</p>
          <h1 id="collaborations-title">植物の作品を、企画や文化事業に</h1>
          <p className={styles.lead}>
            メゾン、編集、文化事業、展覧会、インスタレーションのご相談をお受けしています。塩原真澄の植物作品を、写真として、素材や造形の手がかりとして、あるいは空間の雰囲気をつくる要素としてご検討ください。
          </p>
          <div className={styles.ctaRow}>
            <a className={styles.primaryCta} href="/ja/dossier">作品資料を見る</a>
            <a className={styles.secondaryCta} href={mailtoHref("塩原真澄へのメゾン企画・協働のご相談")}>メールで相談する</a>
          </div>
        </div>
        {heroSeries ? (
          <a className={styles.heroImage} href={`/ja/works/${heroSeries.slug}`}>
            <img src={heroSeries.heroImage} alt={`${heroSeries.title}（協働の参考作品）`} />
            <span>{heroSeries.title}</span>
          </a>
        ) : null}
      </section>

      <section className={styles.modes} aria-label="協働のかたち">
        {projectModes.map((mode) => (
          <article key={mode.label}>
            <span>{mode.label}</span>
            <p>{mode.text}</p>
          </article>
        ))}
      </section>

      <section className={styles.briefBlock} aria-labelledby="brief-title">
        <div>
          <p className={styles.eyebrow}>企画概要</p>
          <h2 id="brief-title">企画の背景を簡潔にお知らせください</h2>
        </div>
        <div className={styles.briefList}>
          {briefItems.map((item) => (
            <p key={item}>{item}</p>
          ))}
        </div>
      </section>

      <section className={styles.linkGrid} aria-label="関連ページ">
        <a href="/ja/editorial">
          <span>編集・出版</span>
          <p>出版、特集、写真のディレクションのご依頼について。</p>
        </a>
        <a href="/ja/press">
          <span>取材・画像使用</span>
          <p>画像の使用、キャプション、クレジット表記について。</p>
        </a>
        <a href="/ja/contact">
          <span>お問い合わせ</span>
          <p>企画概要は {siteConfig.contactEmail} までお送りください。</p>
        </a>
      </section>

      <section className={styles.finalCta} aria-labelledby="collaborations-cta-title">
        <div>
          <p className={styles.eyebrow}>ご連絡先</p>
          <h2 id="collaborations-cta-title">メゾン、編集、文化事業、空間展示のご相談</h2>
          <p>{siteConfig.contactEmail}</p>
        </div>
        <a className={styles.primaryCta} href={mailtoHref("塩原真澄へのメゾン企画・協働のご相談")}>企画概要を送る</a>
      </section>
    </main>
  );
}
