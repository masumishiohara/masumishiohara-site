import { approvedHomeHero as approved, frameStyle, photoStyle } from "../home-hero";
import type { Metadata } from "next";
import { workSeries } from "./work-series-data";
import { mailtoHref, siteConfig } from "../site-config";
import styles from "../page.module.css";

const siteUrl = `${siteConfig.siteUrl}/ja`;

const primarySeries =
  workSeries.find((series) => series.slug === "black-ground-botanical-works") ?? workSeries[0];

const canvasSeries =
  workSeries.find((series) => series.slug === "canvas-botanical-studies") ??
  workSeries[1] ??
  workSeries[0];

const vellumSeries =
  workSeries.find((series) => series.slug === "vellum-fruit-studies") ?? workSeries[2] ?? workSeries[0];

const featuredSeries = workSeries.slice(0, 6);
const quietSeries = workSeries.slice(6, 12);
const heroImage = primarySeries?.heroImage ? `${siteConfig.siteUrl}${primarySeries.heroImage}` : undefined;

export const metadata: Metadata = {
  title: "塩原真澄｜果実と植物の写真作品",
  description:
    "塩原真澄が自園で育てた果実と植物の写真作品をシリーズ別に紹介します。展示、出版、作品購入、ブランドとの共同制作をご検討の方へ。",
  alternates: {
    canonical: siteUrl,
  },
  openGraph: {
    title: "塩原真澄｜果実と植物の写真作品",
    description:
      "果樹園で育てた果実と植物の姿を、素材の質感や表現の違いからたどる塩原真澄の作品集。",
    url: siteUrl,
    type: "website",
    images: heroImage
      ? [
          {
            url: heroImage,
            width: 1200,
            height: 900,
            alt: "塩原真澄の植物作品",
          },
        ]
      : undefined,
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "塩原真澄",
  url: siteUrl,
  description:
    "塩原真澄の果実と植物の作品をシリーズごとに紹介するポートフォリオ。展示や出版のための資料も掲載しています。",
  author: {
    "@type": "Person",
    name: "塩原真澄",
    jobTitle: "作家",
    description:
      "自ら育てた果実と植物の造形、素材に宿る記憶を、写真やオブジェで表現する作家。",
  },
};

export default function Home() {
  return (
    <main className={styles.homePage}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <section className={styles.heroSection} aria-labelledby="home-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>塩原真澄 / 果実と植物の写真作品</p>
          <h1 id="home-title">静かな光に、植物のかたちを写しとる。</h1>
          <p className={styles.lead}>
            塩原真澄は、果樹栽培と育種に携わりながら、自園で育てた果実や植物を撮影している写真家です。写真やオブジェ、プリントのような平面に、果樹園で流れる時間をとどめています。展示や出版のために作品を探す方にも、一点ずつじっくりご覧いただけるようにまとめました。
          </p>
          <div className={styles.ctaRow} aria-label="作品と資料へのご案内">
            <a className={styles.primaryCta} href="/ja/projects/botanical-portraits">
              作品を見る
            </a>
            <a className={styles.secondaryCta} href="/ja/dossier">
              作品資料
            </a>
            <a className={styles.secondaryCta} href="/ja/curatorial">
              キュレーション資料
            </a>
            <a className={styles.tertiaryCta} href={mailtoHref("塩原真澄への編集・出版に関するお問い合わせ")}>
              {siteConfig.contactEmail}
            </a>
          </div>
        </div>

        {primarySeries ? (
          <a className={styles.heroImageWrap} href={`/ja/works/${primarySeries.slug}`} draggable={false}>
            {approved ? (
              <span className={styles.heroImage} style={frameStyle(approved)}>
                <img
                  draggable={false}
                  src={approved.src}
                  alt={approved.alt}
                  style={photoStyle(approved, approved.naturalWidth, approved.naturalHeight)}
                />
              </span>
            ) : (
              <img
                draggable={false}
                src={primarySeries.heroImage}
                alt={`塩原真澄「${primarySeries.title}」`}
                className={styles.heroImage}
              />
            )}
            <span className={styles.heroImageCaption}>
              注目のシリーズ / {primarySeries.title}
            </span>
          </a>
        ) : null}
      </section>

      <section className={styles.maisonPanel} aria-labelledby="maison-title">
        <div>
          <p className={styles.eyebrow}>編集者・メゾンの方へ</p>
          <h2 id="maison-title">作品の佇まいを伝える、控えめな構成。</h2>
        </div>
        <p>
          装飾を抑えることで、一点ごとの空気感や表面の質感、希少な植物の構造、素材に宿る記憶が浮かび上がります。美術品を間近で眺めるときや、雑誌の静物写真、メゾンのアーカイブをひもとくときのような鑑賞を目指しました。
        </p>
      </section>

      <section className={styles.routePanel} aria-labelledby="route-panel-title">
        <div>
          <p className={styles.eyebrow}>目的別のご案内</p>
          <h2 id="route-panel-title">出版・展示・作品購入をご検討の方へ。</h2>
        </div>
        <div className={styles.routePanelLinks}>
          <a href="/ja/dossier">作品資料</a>
          <a href="/ja/acquisitions">作品購入</a>
          <a href="/ja/curatorial">キュレーション資料</a>
          <a href="/ja/collaborations">コラボレーション</a>
        </div>
      </section>

      <section className={styles.portfolioMetrics} aria-label="ポートフォリオの概要">
        <div>
          <span>{workSeries.length}</span>
          <p>公開中のシリーズ</p>
        </div>
        <div>
          <span>編集・展示</span>
          <p>出版や展示の検討に使える作品資料</p>
        </div>
        <div>
          <span>モバイル</span>
          <p>スマートフォンでも少ないスクロールで一覧できる構成</p>
        </div>
      </section>

      <section className={styles.sectionBlock} aria-labelledby="featured-series-title">
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>作品一覧</p>
          <h2 id="featured-series-title">シリーズから作品をたどる。</h2>
          <p>
            黒い背景、キャンバスの織り目、ヴェラムのような質感、写真による記録、オブジェの構成。それぞれのシリーズを、ひとつの展示室に見立てました。編集者、キュレーター、コレクターの方は、作品群の雰囲気を見ながら、気になる一点の情報までたどることができます。
          </p>
        </div>

        <div className={styles.seriesGrid}>
          {featuredSeries.map((series) => (
            <a className={styles.seriesCard} href={`/ja/works/${series.slug}`} key={series.slug}>
              <img
                src={series.heroImage}
                alt={`「${series.title}」の代表作`}
                className={styles.seriesImage}
              />
              <div className={styles.seriesText}>
                <span>{series.code}</span>
                <h3>{series.title}</h3>
                <p>{series.statement}</p>
              </div>
            </a>
          ))}
        </div>

        {quietSeries.length > 0 ? (
          <div className={styles.compactSeries} aria-label="その他のシリーズ">
            {quietSeries.map((series) => (
              <a href={`/ja/works/${series.slug}`} key={series.slug}>
                <span>{series.code}</span>
                {series.title}
              </a>
            ))}
          </div>
        ) : null}

        <a className={styles.textLink} href="/ja/projects/botanical-portraits">
          すべての作品を見る
        </a>
      </section>

      <section className={styles.editorialBand} aria-labelledby="practice-summary-title">
        <div>
          <p className={styles.eyebrow}>制作について</p>
          <h2 id="practice-summary-title">果実や枝葉に刻まれる、季節と手入れの記録。</h2>
        </div>
        <p>
          一つの果実、一枚の葉、一輪の花、一本の枝には、天候や生長、収穫、人の手を経て熟し、やがて失われていくまでの時間が刻まれています。写真とその表面の質感を通して、こうした素材の静かな変化を捉えています。
        </p>
      </section>

      <section className={styles.dualFeature} aria-labelledby="material-title">
        {canvasSeries ? (
          <a className={styles.dualImage} href={`/ja/works/${canvasSeries.slug}`}>
            <img src={canvasSeries.heroImage} alt={`「${canvasSeries.title}」より`} />
          </a>
        ) : null}
        <div>
          <p className={styles.eyebrow}>表面と素材</p>
          <h2 id="material-title">宝石を留めるように、植物のかたちを引き立てる。</h2>
          <p>
            黒い背景には、植物の輪郭と存在感が際立ちます。キャンバスでは、自ら育てた植物の形が布の織り目に重なります。ヴェラムのような表面は像を記憶のようにやわらげ、写真やオブジェには素材を間近で観察し、手で触れた感覚が残ります。
          </p>
          <a className={styles.secondaryCta} href="/ja/about">
            制作について読む
          </a>
        </div>
      </section>

      <section className={styles.signatureFeature} aria-labelledby="signature-title">
        {vellumSeries ? (
          <a href={`/ja/works/${vellumSeries.slug}`}>
            <img src={vellumSeries.heroImage} alt={`「${vellumSeries.title}」の細部`} />
          </a>
        ) : null}
        <div>
          <p className={styles.eyebrow}>編集者・メゾンの方へ</p>
          <h2 id="signature-title">静かな一枚が、心に残るように。</h2>
          <p>
            一画面に置く要素を絞り、余白を広く取りました。飾りを抑えた構成の中で、植物そのものの気品が伝わるようにしています。
          </p>
          <a className={styles.secondaryCta} href="/ja/editorial">
            編集・出版のご案内
          </a>
        </div>
      </section>

      <section className={styles.pathwayGrid} aria-label="主なページ">
        <a href="/ja/dossier">
          <span>01</span>
          <h2>作品資料</h2>
          <p>編集者、キュレーター、コレクター、メゾンの方に向けて、代表作をまとめました。</p>
        </a>
        <a href="/ja/projects/botanical-portraits">
          <span>02</span>
          <h2>作品</h2>
          <p>植物のシリーズや表現の違いから、公開作品をご覧いただけます。</p>
        </a>
        <a href="/ja/acquisitions">
          <span>03</span>
          <h2>作品購入</h2>
          <p>コレクター、ギャラリー、アートアドバイザーの方からの作品に関するご相談を承ります。</p>
        </a>
        <a href="/ja/curatorial">
          <span>04</span>
          <h2>展示企画</h2>
          <p>美術館や文化施設での展示企画、研究、批評のための資料を紹介します。</p>
        </a>
      </section>

      <section className={styles.resourceStrip} aria-labelledby="resource-title">
        <div>
          <p className={styles.eyebrow}>関連資料</p>
          <h2 id="resource-title">編集・展示企画・収集・共同制作のために。</h2>
        </div>
        <div className={styles.resourceLinks}>
          <a href="/ja/dossier">作品資料</a>
          <a href="/ja/archive">シリーズ一覧</a>
          <a href="/ja/process">制作過程</a>
          <a href="/ja/curatorial">展示企画</a>
          <a href="/ja/acquisitions">作品購入</a>
          <a href="/ja/collaborations">コラボレーション</a>
          <a href="/ja/press">報道・画像使用</a>
        </div>
      </section>

      <section className={styles.finalCta} aria-labelledby="final-cta-title">
        <div>
          <p className={styles.eyebrow}>お問い合わせ</p>
          <h2 id="final-cta-title">編集、展示、作品購入、メゾンとの共同制作や各種企画のご相談。</h2>
          <p>{siteConfig.contactEmail}</p>
        </div>
        <a className={styles.primaryCta} href={mailtoHref("塩原真澄へのお問い合わせ")}>
          お問い合わせを送る
        </a>
      </section>
    </main>
  );
}
