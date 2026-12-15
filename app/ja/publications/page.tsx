import type { Metadata } from "next";
import { siteConfig } from "../../site-config";

export const metadata: Metadata = {
  title: "出版と編集の仕事 | 塩原真澄",
  alternates: { canonical: `${siteConfig.siteUrl}/ja/publications` },
};

const publications = [
  {
    year: "2026",
    title: "栽培された形",
    type: "作家による出版物",
  },

  {
    year: "2025",
    title: "植物アーカイブの研究",
    type: "編集調査",
  },

  {
    year: "2025",
    title: "『婦人画報』特集",
    type: "雑誌掲載",
  },

  {
    year: "2025",
    title: "栽培と素材の存在感",
    type: "文化機関のためのテキスト",
  },
];

export default function PublicationsPage() {
  return (
    <main className="museumProjectPage room-publications">

      <div className="museumInstitutionBar">

        <div className="museumInstitutionBarLeft">
          <span>
            MAISON BOTANIQUE ARCHIVE
          </span>

          <span className="museumInstitutionDot" />

          <span>
            出版物
          </span>

          <span className="museumInstitutionDot" />

          <span>
            MBA-PB
          </span>
        </div>

        <div className="museumInstitutionBarRight">
          文化機関の出版物
        </div>

      </div>

      <section className="museumProjectHero">

        <div className="museumCollectionHeader">
          <p className="museumEyebrow">
            出版物
          </p>

          <span className="museumCollectionCode">
            MBA-PB
          </span>
        </div>

        <h1>
          出版と<br />編集の仕事
        </h1>

        <p className="museumProjectLead">
          作家による出版物、編集記事、展覧会のための寄稿、文化機関による調査研究。
        </p>

      </section>

      <section className="museumExhibitionList">

        {publications.map((item) => (
          <article
            key={item.title}
            className="museumExhibitionItem"
          >

            <div className="museumExhibitionYear">
              {item.year}
            </div>

            <div className="museumExhibitionMain">

              <h2>
                {item.title}
              </h2>

              <p className="museumExhibitionType">
                {item.type}
              </p>

            </div>

          </article>
        ))}

      </section>

    </main>
  );
}
