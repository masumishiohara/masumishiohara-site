import type { Metadata } from "next";
import { workSeries } from "../work-series-data";
import { mailtoHref, siteConfig } from "../../site-config";
import styles from "../../dossier/dossier.module.css";

const siteUrl = siteConfig.siteUrl;
type WorkSeriesItem = (typeof workSeries)[number];

const prioritySlugs = [
  "black-ground-botanical-works",
  "canvas-botanical-studies",
  "vellum-fruit-studies",
  "antique-botanical-studies",
  "single-botanical-portraits",
  "orchard-and-fruit-studies",
];

const prioritySeries = prioritySlugs
  .map((slug) => workSeries.find((series) => series.slug === slug))
  .filter((series): series is WorkSeriesItem => Boolean(series));

const fallbackSeries = workSeries
  .filter((series) => !prioritySeries.some((item) => item.slug === series.slug))
  .slice(0, Math.max(0, 9 - prioritySeries.length));

const dossierSeries = [...prioritySeries, ...fallbackSeries].slice(0, 9);
const heroSeries = dossierSeries[0] ?? workSeries[0];

export const metadata: Metadata = {
  title: "作品資料 | 塩原真澄",
  description:
    "キュレーター、編集者、ギャラリー、コレクター、メゾンの方に向けて、塩原真澄が栽培した植物の写真作品を選びました。",
  alternates: {
    canonical: `${siteUrl}/ja/dossier`,
  },
  openGraph: {
    title: "作品資料 | 塩原真澄",
    description:
      "出版や展示企画の検討に向けて、育てた植物を撮影した作品の中から代表作を紹介します。",
    url: `${siteUrl}/ja/dossier`,
    type: "website",
    images: heroSeries?.heroImage
      ? [
          {
            url: `${siteUrl}${heroSeries.heroImage}`,
            width: 1200,
            height: 900,
            alt: "塩原真澄の作品資料",
          },
        ]
      : undefined,
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "CreativeWork",
  name: "作品資料 | 塩原真澄",
  url: `${siteUrl}/ja/dossier`,
  creator: {
    "@type": "Person",
    name: "塩原真澄",
  },
  about: "編集、展示、購入、メゾンの企画に向けて選んだ、栽培植物の写真作品。",
};

export default function DossierPage() {
  return (
    <main className={styles.dossierPage}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <section className={styles.hero} aria-labelledby="dossier-title">
        <div>
          <p className={styles.eyebrow}>作品資料 ／ 塩原真澄</p>
          <h1 id="dossier-title">編集者、キュレーター、コレクター、メゾンの方へ</h1>
          <p className={styles.lead}>
            本サイトから代表的な作品を選びました。出版や展覧会、購入、画像使用、文化事業での協働をご相談いただく前に、作品の全体像をご覧いただけます。
          </p>
          <div className={styles.ctaRow}>
            <a className={styles.primaryCta} href="/ja/projects/botanical-portraits">全作品を見る</a>
            <a className={styles.secondaryCta} href={mailtoHref("塩原真澄の作品資料について")}>メールで相談する</a>
          </div>
        </div>
        {heroSeries ? (
          <a className={styles.heroImage} href={`/ja/works/${heroSeries.slug}`}>
            <img src={heroSeries.heroImage} alt={`${heroSeries.title}／塩原真澄`} />
            <span>{heroSeries.title}</span>
          </a>
        ) : null}
      </section>

      <section className={styles.editorialNote} aria-labelledby="note-title">
        <p className={styles.eyebrow}>鑑賞の手がかり</p>
        <h2 id="note-title">静かにページをめくるように。</h2>
        <p>
          余白、植物の輪郭、素材の表面、そして静かに伝わる希少性を大切にしました。誌面のどこに置くか、どのような展覧会に合うか、手元に迎えたいか、メゾンの世界観と響き合うか。そうしたことを見極められるよう、構成をシンプルにしています。
        </p>
      </section>

      <section className={styles.selection} aria-labelledby="selection-title">
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>選んだシリーズ</p>
          <h2 id="selection-title">それぞれの個性を伝える九つのシリーズ</h2>
        </div>
        <div className={styles.selectionGrid}>
          {dossierSeries.map((series, index) => (
            <a href={`/ja/works/${series.slug}`} key={series.slug} className={index === 0 ? styles.featureCard : undefined}>
              <img src={series.heroImage} alt={`${series.title}（作品資料より）`} />
              <div>
                <span>{series.code}</span>
                <h3>{series.title}</h3>
                <p>{series.statement}</p>
              </div>
            </a>
          ))}
        </div>
      </section>

      <section className={styles.routes} aria-label="作品資料の関連ページ">
        <a href="/ja/editorial">
          <span>編集・出版</span>
          <p>出版、写真のディレクション、インタビュー、特集のご相談。</p>
        </a>
        <a href="/ja/acquisitions">
          <span>作品の購入</span>
          <p>コレクターやギャラリーの方からのご相談、購入の可否について。</p>
        </a>
        <a href="/ja/collaborations">
          <span>協働</span>
          <p>メゾン、文化事業、インスタレーション、各種企画のご相談。</p>
        </a>
      </section>

      <section className={styles.finalCta} aria-labelledby="dossier-cta-title">
        <div>
          <p className={styles.eyebrow}>ご連絡先</p>
          <h2 id="dossier-cta-title">該当ページやシリーズのURLを添えてご連絡ください</h2>
          <p>{siteConfig.contactEmail}</p>
        </div>
        <a className={styles.primaryCta} href={mailtoHref("塩原真澄の作品資料に関するお問い合わせ")}>お問い合わせ</a>
      </section>
    </main>
  );
}
