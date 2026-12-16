import { alternatives } from "../i18n/locales";
import { siteConfig as metadataSite } from "../site-config";

export default function PhilosophyPage() {
  return (
    <main className="museumProjectPage">
      <section className="museumProjectHero">
        <p className="museumEyebrow">ABOUT</p>

        <h1>
          Orchard
          <br />
          Time
        </h1>

        <p className="museumProjectLead">
          Masumi Shiohara’s philosophy is now presented through the About page,
          where cultivation, breeding, fruit, and photographic form are treated
          as one artistic practice.
        </p>
      </section>

      <section className="museumNextRoom">
        <p>READ</p>
        <a href="/about">About Masumi Shiohara</a>
      </section>
    </main>
  );
}

export const metadata = {
  alternates: {
    canonical: metadataSite.siteUrl + "/philosophy",
    languages: alternatives("/philosophy", metadataSite.siteUrl),
  },
};
