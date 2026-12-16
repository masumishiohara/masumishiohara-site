import { alternatives } from "../../i18n/locales";
import { siteConfig as metadataSite } from "../../site-config";

export default function PortraitOfFruitsPage() {
  return (
    <main className="museumProjectPage room-pf">
      <section className="museumProjectHero">

        <div className="museumCollectionHeader">
          <p className="museumEyebrow">
            ROOM III
          </p>

          <span className="museumCollectionCode">
            MBA-PF
          </span>
        </div>

        <h1>
          Portrait of Fruits
        </h1>

        <p className="museumProjectLead">
          Human presence represented
          through cultivated fruits,
          symbolic forms, and object-like
          arrangements.
        </p>
      </section>

      <section className="museumNextRoom">
        <p>
          NEXT ROOM
        </p>

        <a href="/projects/archive">
          Archive
        </a>
      </section>
    </main>
  );
}

export const metadata = {
  alternates: {
    canonical: metadataSite.siteUrl + "/projects/portrait-of-fruits",
    languages: alternatives("/projects/portrait-of-fruits", metadataSite.siteUrl),
  },
};
