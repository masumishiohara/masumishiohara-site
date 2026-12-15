import type { Metadata } from "next";
import { siteConfig } from "../../site-config";

export const metadata: Metadata = {
  title: "果樹園の時間 | 塩原真澄",
  alternates: { canonical: `${siteConfig.siteUrl}/ja/philosophy` },
};

export default function PhilosophyPage() {
  return (
    <main className="museumProjectPage">
      <section className="museumProjectHero">
        <p className="museumEyebrow">制作について</p>

        <h1>
          果樹園の<br />時間
        </h1>

        <p className="museumProjectLead">
          塩原真澄の制作に対する考え方は、プロフィールで紹介しています。栽培、育種、果実、写真による造形を、ひとつの創作活動として捉えています。
        </p>
      </section>

      <section className="museumNextRoom">
        <p>読む</p>
        <a href="/ja/about">塩原真澄について</a>
      </section>
    </main>
  );
}
