import type { Metadata } from "next";
import { siteConfig } from "../../site-config";

export const metadata: Metadata = {
  title: "個別の内覧 | 塩原真澄",
  alternates: { canonical: `${siteConfig.siteUrl}/ja/private-preview` },
};

export default function PrivatePreviewPage() {
  return (
    <main className="museumProjectPage room-private">
      <section className="museumProjectHero">
        <div className="museumCollectionHeader">
          <p className="museumEyebrow">
            限定公開
          </p>

          <span className="museumCollectionCode">
            MBA-PR
          </span>
        </div>

        <h1>
          個別の<br />内覧
        </h1>

        <p className="museumProjectLead">
          ギャラリー、編集者、文化機関、コレクターの方には、選りすぐった習作や展示資料、アーカイブ作品、展示企画の提案資料を個別にご案内する場合があります。
        </p>
      </section>

      <section className="museumArchiveStatement">
        <div>
          <h2>
            誰にどのように見せるかも、作品を取り巻く文脈の一部です。
          </h2>
        </div>

        <div>
          <p>
            資料の一部は一般公開を控え、文化機関との個別のやり取りや、展示設営のための資料、キュレーター向けの内覧を通してご紹介しています。
          </p>
        </div>
      </section>

      <section className="museumNextRoom">
        <p>
          戻る
        </p>

        <a href="/ja">
          Maison Botanique Archive
        </a>
      </section>
    </main>
  );
}
