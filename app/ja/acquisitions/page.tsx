import type { Metadata } from "next";
import { workSeries } from "../work-series-data";
import { mailtoHref, siteConfig } from "../../site-config";
import styles from "../../acquisitions/acquisitions.module.css";

const siteUrl = siteConfig.siteUrl;
const heroSeries = workSeries.find((series) => series.slug === "canvas-botanical-studies") ?? workSeries[0];

export const metadata: Metadata = {
  title: "作品の購入・収蔵に関するご相談 | 塩原真澄",
  description:
    "塩原真澄が育てた果実や植物の写真作品について、コレクターやギャラリーの方から、購入の可否や展示方法などのご相談をお受けしています。",
  alternates: {
    canonical: `${siteUrl}/ja/acquisitions`,
  },
  openGraph: {
    title: "作品の購入・収蔵に関するご相談 | 塩原真澄",
    description:
      "コレクターやギャラリーの方へ。塩原真澄の植物作品の購入・収蔵に関するお問い合わせ窓口です。",
    url: `${siteUrl}/ja/acquisitions`,
    type: "website",
    images: heroSeries?.heroImage
      ? [
          {
            url: `${siteUrl}${heroSeries.heroImage}`,
            width: 1200,
            height: 900,
            alt: "塩原真澄の作品購入の参考画像",
          },
        ]
      : undefined,
  },
};

const enquiryNotes = [
  {
    title: "作品とシリーズの指定",
    text: "最初のご連絡に、ご希望のシリーズや作品のURLをお書き添えください。実際の作品を見ながら、具体的なご相談を進められます。",
  },
  {
    title: "個人やギャラリーからのご相談",
    text: "コレクター、ギャラリー、アートアドバイザーの方は、ご用途、場所、展示方法、ご希望の時期をお知らせください。",
  },
  {
    title: "写真・立体作品・エディション",
    text: "シリーズや写真、立体作品のほか、表面の質感や展示方法についてもご相談いただけます。購入の可否や作品の仕様は直接お問い合わせください。",
  },
];

const messageItems = [
  "お名前、お立場、ご所属（該当する場合）",
  "ご希望のシリーズまたは作品のURL",
  "購入、展示、個人収蔵、作品選定の助言など、ご相談の背景",
  "ご希望の時期と場所",
  "展示方法、額装、出版、設置に関するご要望",
];

export default function AcquisitionsPage() {
  return (
    <main className={styles.acquisitionsPage}>
      <section className={styles.hero} aria-labelledby="acquisitions-title">
        <div>
          <p className={styles.eyebrow}>作品の購入・収蔵</p>
          <h1 id="acquisitions-title">作品や作品集についての個別相談</h1>
          <p className={styles.lead}>
            コレクター、ギャラリー、アートアドバイザーの方や、作品の購入をご検討の方は、ご希望のシリーズとご用途を簡潔にお知らせください。
          </p>
          <div className={styles.ctaRow}>
            <a className={styles.primaryCta} href="/ja/dossier">作品資料を見る</a>
            <a className={styles.secondaryCta} href={mailtoHref("塩原真澄の作品購入について")}>メールで相談する</a>
          </div>
        </div>
        {heroSeries ? (
          <a className={styles.heroImage} href={`/ja/works/${heroSeries.slug}`}>
            <img src={heroSeries.heroImage} alt={`${heroSeries.title}（購入の参考作品）`} />
            <span>{heroSeries.title}</span>
          </a>
        ) : null}
      </section>

      <section className={styles.noteGrid} aria-label="作品購入のご相談について">
        {enquiryNotes.map((note) => (
          <article key={note.title}>
            <span>{note.title}</span>
            <p>{note.text}</p>
          </article>
        ))}
      </section>

      <section className={styles.requestBlock} aria-labelledby="request-title">
        <div>
          <p className={styles.eyebrow}>最初のご連絡</p>
          <h2 id="request-title">具体的にお答えするために</h2>
        </div>
        <div className={styles.requestList}>
          {messageItems.map((item) => (
            <p key={item}>{item}</p>
          ))}
        </div>
      </section>

      <section className={styles.relatedRoutes} aria-label="関連ページ">
        <a href="/ja/projects/botanical-portraits">
          <span>作品</span>
          <p>お問い合わせの前に、公開中の全シリーズをご覧いただけます。</p>
        </a>
        <a href="/ja/dossier">
          <span>作品資料</span>
          <p>まずは代表的なシリーズから作品の全体像をご覧ください。</p>
        </a>
        <a href="/ja/contact">
          <span>お問い合わせ</span>
          <p>ご相談は {siteConfig.contactEmail} までお寄せください。</p>
        </a>
      </section>

      <section className={styles.finalCta} aria-labelledby="acquisitions-cta-title">
        <div>
          <p className={styles.eyebrow}>ご連絡先</p>
          <h2 id="acquisitions-cta-title">作品の購入や収蔵についてのご相談</h2>
          <p>{siteConfig.contactEmail}</p>
        </div>
        <a className={styles.primaryCta} href={mailtoHref("塩原真澄の作品購入について")}>問い合わせる</a>
      </section>
    </main>
  );
}
