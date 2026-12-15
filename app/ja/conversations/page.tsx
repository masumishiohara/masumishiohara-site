import type { Metadata } from "next";
import { siteConfig } from "../../site-config";

export const metadata: Metadata = {
  title: "対話と研究 | 塩原真澄",
  alternates: { canonical: `${siteConfig.siteUrl}/ja/conversations` },
};

const conversations = [
  {
    title: "植物の形とアーカイブ",
    category: "展示企画のための調査",
  },

  {
    title: "栽培という創作行為",
    category: "文化機関との対話",
  },

  {
    title: "植物をめぐる制作と素材の存在感",
    category: "編集者との対話",
  },

  {
    title: "個人空間での展示と静けさ",
    category: "コレクターのための考察",
  },
];

export default function ConversationsPage() {
  return (
    <main className="museumProjectPage room-conversations">

      <div className="museumInstitutionBar">

        <div className="museumInstitutionBarLeft">
          <span>
            MAISON BOTANIQUE ARCHIVE
          </span>

          <span className="museumInstitutionDot" />

          <span>
            対話
          </span>

          <span className="museumInstitutionDot" />

          <span>
            MBA-CV
          </span>
        </div>

        <div className="museumInstitutionBarRight">
          文化機関との対話
        </div>

      </div>

      <section className="museumProjectHero">

        <div className="museumCollectionHeader">
          <p className="museumEyebrow">
            対話
          </p>

          <span className="museumCollectionCode">
            MBA-CV
          </span>
        </div>

        <h1>
          対話と<br />研究
        </h1>

        <p className="museumProjectLead">
          キュレーターとの対話、編集者との交流、文化機関による調査と空間の研究。
        </p>

      </section>

      <section className="museumExhibitionList">

        {conversations.map((item) => (
          <article
            key={item.title}
            className="museumExhibitionItem"
          >

            <div className="museumExhibitionYear">
              MBA
            </div>

            <div className="museumExhibitionMain">

              <h2>
                {item.title}
              </h2>

              <p className="museumExhibitionType">
                {item.category}
              </p>

            </div>

          </article>
        ))}

      </section>

    </main>
  );
}
