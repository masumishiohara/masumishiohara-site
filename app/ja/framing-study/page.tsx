import type { Metadata } from "next";
import { siteConfig } from "../../site-config";

export const metadata: Metadata = {
  title: "額装の研究 | 塩原真澄",
  alternates: { canonical: `${siteConfig.siteUrl}/ja/framing-study` },
};

export default function FramingStudyPage() {
  return (
    <main className="museumProjectPage">
      <section className="museumProjectHero">
        <p className="museumEyebrow">額装</p>

        <h1>
          額装の<br />研究
        </h1>

        <p className="museumProjectLead">
          額装の研究は今後掲載する予定です。現在は塩原真澄の作品と、作家としての取り組みを中心に紹介しています。
        </p>
      </section>

      <section className="museumNextRoom">
        <p>見る</p>
        <a href="/ja/projects/botanical-portraits">作品</a>
      </section>
    </main>
  );
}
