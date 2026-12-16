import { alternatives } from "../i18n/locales";
import { siteConfig as metadataSite } from "../site-config";

export default function FramingStudyPage() {
  return (
    <main className="museumProjectPage">
      <section className="museumProjectHero">
        <p className="museumEyebrow">FRAMING</p>

        <h1>
          Framing
          <br />
          Study
        </h1>

        <p className="museumProjectLead">
          Framing studies will be developed as a future section. The current
          site prioritizes the works and artistic identity of Masumi Shiohara.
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
    canonical: metadataSite.siteUrl + "/framing-study",
    languages: alternatives("/framing-study", metadataSite.siteUrl),
  },
};
