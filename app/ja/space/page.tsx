import type { Metadata } from "next";
import { siteConfig } from "../../site-config";

export const metadata: Metadata = {
  title: "展示空間の研究 | 塩原真澄",
  alternates: { canonical: `${siteConfig.siteUrl}/ja/space` },
};

export default function SpacePage() {
  return (
    <main className="museumProjectPage">
      <section className="museumProjectHero">
        <p className="museumEyebrow">展示</p>

        <h1>
          展示空間の<br />研究
        </h1>

        <p className="museumProjectLead">
          展示空間の研究は今後掲載する予定です。現在は塩原真澄の主要作品を中心に紹介しています。
        </p>
      </section>

      <section className="museumNextRoom">
        <p>見る</p>
        <a href="/ja/projects/botanical-portraits">作品</a>
      </section>
    </main>
  );
}
