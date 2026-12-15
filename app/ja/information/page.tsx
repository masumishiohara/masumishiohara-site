import type { Metadata } from "next";
import { mailtoHref, siteConfig } from "../../site-config";
import styles from "../../information/information.module.css";

const siteUrl = siteConfig.siteUrl;

export const metadata: Metadata = {
  title: "ご利用案内 | 塩原真澄",
  description:
    "塩原真澄の作品の閲覧、お問い合わせ、画像の使用、取材、クレジット表記のご案内です。",
  alternates: {
    canonical: `${siteUrl}/ja/information`,
  },
  openGraph: {
    title: "ご利用案内 | 塩原真澄",
    description:
      "作品の閲覧や参照、お問い合わせ、画像使用の申請に関するご案内です。",
    url: `${siteUrl}/ja/information`,
    type: "website",
  },
};

const informationSections = [
  {
    number: "01",
    title: "作品の見方",
    text:
      "作品はシリーズごとにまとめています。まず作品一覧から、見たい表現や素材の質感に合うシリーズをお選びください。",
  },
  {
    number: "02",
    title: "制作過程について",
    text:
      "制作過程のページでは、栽培、観察、撮影、表面の質感、オブジェ、記録の蓄積が、各シリーズの構成にどう結びついているかを紹介します。",
  },
  {
    number: "03",
    title: "展示・編集のご相談",
    text:
      "展覧会、出版、取材、誌面掲載などのご相談には、シリーズ名、ページのURL、企画の趣旨、日程、会場名または媒体名、ご希望の画像サイズをお書き添えください。",
  },
  {
    number: "04",
    title: "画像使用とクレジット",
    text:
      "掲載画像は、使用許可が確認できるまでは閲覧・参照のみにお使いください。使用をご希望の場合は、目的、使用形態、対象地域、期間、クレジット表記の条件をお知らせください。",
  },
];

const quickLinks = [
  { label: "作品一覧", href: "/ja/projects/botanical-portraits" },
  { label: "シリーズ別アーカイブ", href: "/ja/archive" },
  { label: "展示企画のために", href: "/ja/curatorial" },
  { label: "制作過程", href: "/ja/process" },
  { label: "プロフィール", href: "/ja/about" },
  { label: "編集・出版のご相談", href: "/ja/editorial" },
  { label: "取材・画像のご依頼", href: "/ja/press" },
  { label: "展示・掲載", href: "/ja/exhibitions" },
  { label: "お問い合わせ", href: "/ja/contact" },
];

export default function InformationPage() {
  return (
    <main className={styles.informationPage}>
      <section className={styles.intro} aria-labelledby="information-title">
        <p className={styles.eyebrow}>ご利用案内</p>
        <h1 id="information-title">作品の閲覧、画像使用、取材のご案内</h1>
        <p className={styles.lead}>
          作品の見方と、ご相談の際にお知らせいただきたい事項をまとめました。展示や編集、作品の収集、共同制作や企画に携わる方は、下記の連絡先まで直接お問い合わせください。
        </p>
      </section>

      <section className={styles.informationGrid} aria-label="ご利用にあたって">
        {informationSections.map((section) => (
          <article key={section.number} className={styles.informationCard}>
            <span>{section.number}</span>
            <h2>{section.title}</h2>
            <p>{section.text}</p>
          </article>
        ))}
      </section>

      <section className={styles.referenceBlock} aria-labelledby="reference-title">
        <div>
          <p className={styles.eyebrow}>お問い合わせの記載事項</p>
          <h2 id="reference-title">該当する作品ページを明記してください。</h2>
        </div>
        <div className={styles.referenceList}>
          <p>作家名　塩原真澄</p>
          <p>シリーズ名または作品ページのURL</p>
          <p>ご依頼の目的</p>
          <p>媒体名、会場名、団体名または企画の概要</p>
          <p>日程、場所、ご希望の返信方法</p>
        </div>
      </section>

      <section className={styles.linkPanel} aria-labelledby="pathways-title">
        <div>
          <p className={styles.eyebrow}>関連ページ</p>
          <h2 id="pathways-title">制作活動の全体像から、ご相談の内容に合うページへ。</h2>
        </div>
        <div className={styles.quickLinks}>
          {quickLinks.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </div>
      </section>

      <section className={styles.finalCta} aria-labelledby="information-cta-title">
        <div>
          <p className={styles.eyebrow}>お問い合わせ</p>
          <h2 id="information-cta-title">作品をご覧のうえ、具体的なご希望をお知らせください。</h2>
        </div>
        <div className={styles.ctaStack}>
          <a className={styles.primaryCta} href="/ja/projects/botanical-portraits">
            作品を見る
          </a>
          <a className={styles.secondaryCta} href={mailtoHref("塩原真澄へのお問い合わせ")}>
            {siteConfig.contactEmail}
          </a>
        </div>
      </section>
    </main>
  );
}
