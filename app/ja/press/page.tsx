import type { Metadata } from "next";
import { mailtoHref, siteConfig } from "../../site-config";
import styles from "../../press/press.module.css";

const siteUrl = siteConfig.siteUrl;

export const metadata: Metadata = {
  title: "取材・画像使用のご依頼 | 塩原真澄",
  description:
    "塩原真澄が育てた植物の写真作品に関する、取材、出版、画像使用、編集、メゾン企画、クレジット表記、作品の参照方法について。",
  alternates: {
    canonical: `${siteUrl}/ja/press`,
  },
  openGraph: {
    title: "取材・画像使用のご依頼 | 塩原真澄",
    description:
      "取材や画像の使用をご検討中の編集者、執筆者、キュレーター、メゾン、文化施設の方へのご案内です。",
    url: `${siteUrl}/ja/press`,
    type: "website",
  },
};

const pressSections = [
  {
    label: "編集・出版のご依頼",
    text:
      "媒体名、記事の方向性、形式、言語、締め切り、ご希望の画像をお知らせください。ウェブ、印刷物、SNS、映像、アーカイブなど、使用先もお書き添えください。",
  },
  {
    label: "メゾンからのご依頼",
    text:
      "企画の背景、求める雰囲気、使用範囲と期間、画像の寸法、発表形式をお知らせください。写真、立体作品、インスタレーション、協働のいずれに関するご依頼かもお書き添えください。",
  },
  {
    label: "画像の使用",
    text:
      "画像の使用には事前の許可が必要です。対象の作品やシリーズのURL、ファイルサイズ、使用地域、使用期間、締め切りをお知らせください。",
  },
  {
    label: "クレジット表記",
    text:
      "作家名、確定したシリーズ名または作品名、制作年（提供がある場合）を記載し、必要に応じて提供元や撮影者も明記してください。掲載前に最終表記をご確認ください。",
  },
];

const requestChecklist = [
  "お名前、お立場、ご所属、ご連絡先",
  "シリーズまたは作品ページのURL",
  "編集、展示、ブランド、企画の概要",
  "画像のサイズ、形式、締め切り、掲載予定日",
  "クレジット表記、言語、使用地域、期間、承認の時期",
];

export default function PressPage() {
  return (
    <main className={styles.pressPage}>
      <section className={styles.intro} aria-labelledby="press-title">
        <p className={styles.eyebrow}>取材・画像使用</p>
        <h1 id="press-title">取材や画像使用のご依頼にあたって</h1>
        <p className={styles.lead}>
          編集者、執筆者、キュレーター、メゾン、文化施設の方へ。取材や掲載、画像使用のご依頼に際して、制作に入る前に使用許可やクレジット表記、対象作品をご確認いただけるよう、ご相談の流れをまとめました。
        </p>
        <div className={styles.ctaRow}>
          <a className={styles.primaryCta} href={mailtoHref("塩原真澄への取材・画像使用のご依頼")}>
            メール {siteConfig.contactEmail}
          </a>
          <a className={styles.secondaryCta} href="/ja/editorial">
            編集・出版
          </a>
        </div>
      </section>

      <section className={styles.pressGrid} aria-label="取材のご依頼について">
        {pressSections.map((section) => (
          <article key={section.label}>
            <span>{section.label}</span>
            <p>{section.text}</p>
          </article>
        ))}
      </section>

      <section className={styles.checklistBlock} aria-labelledby="request-checklist-title">
        <div>
          <p className={styles.eyebrow}>ご依頼の際に</p>
          <h2 id="request-checklist-title">最初のご連絡にお書き添えいただくこと</h2>
        </div>
        <div className={styles.checklist}>
          {requestChecklist.map((item) => (
            <p key={item}>{item}</p>
          ))}
        </div>
      </section>

      <section className={styles.emailPanel} aria-labelledby="press-email-title">
        <div>
          <p className={styles.eyebrow}>ご連絡先</p>
          <h2 id="press-email-title">取材や画像使用のご依頼はこちらへ</h2>
          <p>{siteConfig.contactEmail}</p>
        </div>
        <a className={styles.primaryCta} href={mailtoHref("塩原真澄への取材・画像使用のご依頼")}>
          依頼を送る
        </a>
      </section>

      <section className={styles.finalCta} aria-labelledby="press-cta-title">
        <div>
          <p className={styles.eyebrow}>作品の確認</p>
          <h2 id="press-cta-title">ご希望のシリーズを確認のうえ、ご連絡ください</h2>
        </div>
        <a className={styles.primaryCta} href="/ja/projects/botanical-portraits">
          作品一覧を見る
        </a>
      </section>
    </main>
  );
}
