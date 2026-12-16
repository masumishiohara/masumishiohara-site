import { alternatives } from "../../i18n/locales";
import { siteConfig as metadataSite } from "../../site-config";

export default function ObjectWorksPage() {
  return (
    <main className="museumProjectPage room-ow">
      <section className="museumProjectHero">

        <div className="museumCollectionHeader">
          <p className="museumEyebrow">
            ROOM V
          </p>

          <span className="museumCollectionCode">
            MBA-OW
          </span>
        </div>

        <h1>
          Object Works
        </h1>

        <p className="museumProjectLead">
          Canvas objects, monochrome forms,
          vellum works, and material studies.
        </p>
      </section>

      <section className="museumArchiveStatement">
        <div>
          <h2>
            Material Presence
          </h2>

          <p>
            These works move beyond the image.
            They exist as surfaces,
            print objects,
            and cultivated structures.
          </p>
        </div>

        <div>
          <p>
            The object room connects photography
            with sculpture,
            cultivation,
            surface,
            and material memory.
          </p>
        </div>
      </section>

      <section className="museumNextRoom">
        <p>
          RETURN
        </p>

        <a href="/rooms">
          Exhibition Rooms
        </a>
      </section>
    </main>
  );
}

export const metadata = {
  alternates: {
    canonical: metadataSite.siteUrl + "/projects/object-works",
    languages: alternatives("/projects/object-works", metadataSite.siteUrl),
  },
};
