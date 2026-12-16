import { alternatives } from "../i18n/locales";
import { siteConfig as metadataSite } from "../site-config";

export default function SpacePage() {
  return (
    <main className="museumProjectPage">
      <section className="museumProjectHero">
        <p className="museumEyebrow">INSTALLATION</p>

        <h1>
          Installation
          <br />
          Studies
        </h1>

        <p className="museumProjectLead">
          Installation studies will be developed later. For now, the site
          focuses on the primary works of Masumi Shiohara.
        </p>
      </section>

      <section className="museumNextRoom">
        <p>VIEW</p>
        <a href="/projects/botanical-portraits">Works</a>
      </section>
    </main>
  );
}

export const metadata = {
  alternates: {
    canonical: metadataSite.siteUrl + "/space",
    languages: alternatives("/space", metadataSite.siteUrl),
  },
};
