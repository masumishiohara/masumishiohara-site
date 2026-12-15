import { notFound } from "next/navigation";
import { getApprovedWorkSeries } from "../../lib/cms/public-release-reader";
import type { WorkItem } from "../work-series-data";
import entries from "./botanica.json";
import { workSeries } from "../work-series-data";

const canvas = workSeries.find(s => s.slug === "canvas-botanical-studies")!;
const originals = new Map(canvas.works.map(w => [w.id, w]));

function displayTitle(work: WorkItem, ja: boolean) {
  if (!ja) return work.title;
  if (work.titleJa) return work.titleJa;
  return work.title === originals.get(work.id)?.title
    ? work.title.replace(canvas.title, canvas.jp)
    : work.title;
}

function description(work: WorkItem, ja: boolean) {
  if (ja && work.commentJa) return work.commentJa;
  // The common canvas description is printed once in the introduction.
  return work.statement === originals.get(work.id)?.statement ? "" : work.statement;
}

function Botanica({ work, ja }: { work: WorkItem; ja: boolean }) {
  const record = entries[work.id as keyof typeof entries];
  if (!record || record.image !== work.image) return null;
  const names = ja
    ? [record.plantNameJa, record.cultivarNameJa]
    : [record.plantNameEn, record.cultivarNameEn];
  return (
    <div className="bookInfo">
      <strong>{names.filter(Boolean).join(" · ")}</strong>
      <div className="latinName" lang="la">
        {record.scientific.map((text, index) =>
          index % 2 ? <em key={index}>{text}</em> : text
        )}
      </div>
      <div className="bookCaption">{ja ? record.captionJa : record.captionEn}</div>
    </div>
  );
}

export default async function SeriesPage({ slug, ja }: { slug: string; ja: boolean }) {
  const publishedSeries = await getApprovedWorkSeries();
  const series = publishedSeries.find((item) => item.slug === slug);

  if (!series) {
    notFound();
  }

  const currentIndex = publishedSeries.findIndex((item) => item.slug === series.slug);
  const previousSeries =
    currentIndex > 0 ? publishedSeries[currentIndex - 1] : publishedSeries[publishedSeries.length - 1];
  const nextSeries =
    currentIndex < publishedSeries.length - 1 ? publishedSeries[currentIndex + 1] : publishedSeries[0];

  const isCanvas = series.slug === canvas.slug;
  const heroWork = series.works[0];
  const otherWorks = series.works.slice(1);

  return (
    <main className="portfolioPage" translate={isCanvas ? "no" : undefined} lang={ja ? "ja" : "en"}>
      <style>{`
        .portfolioPage{min-height:100vh;padding:150px 0 140px;overflow-x:hidden;background:radial-gradient(circle at 72% 14%,rgba(201,168,106,.032),transparent 28%),linear-gradient(180deg,#060504 0%,#020202 100%);color:rgba(239,231,216,.92)}
        .portfolioHero{width:min(1120px,84%);margin:0 auto 92px}
        .portfolioHero p:first-child{font-size:10px;letter-spacing:.28em;color:rgba(201,168,106,.64);margin-bottom:34px}
        .portfolioHero h1{max-width:980px;margin:0;font-family:Times New Roman,serif;font-size:clamp(54px,6vw,112px);line-height:.98;letter-spacing:-.058em;font-weight:300;color:rgba(239,231,216,.94)}
        .portfolioHero p:last-child{margin-top:34px;max-width:640px;font-size:14px;line-height:2.05;color:rgba(239,231,216,.52)}
        .featured{width:min(1120px,84%);margin:0 auto 130px;display:grid;grid-template-columns:minmax(0,.68fr) minmax(300px,.32fr);gap:64px;align-items:end}
        .featuredImage{width:100%;max-width:760px;margin:0 auto;background:rgba(255,255,255,.01);border:1px solid rgba(201,168,106,.08);overflow:hidden}
        .featuredImage img{display:block;width:100%;height:auto;max-height:72vh;object-fit:contain;object-position:center;background:#050403;filter:brightness(.91) saturate(.94) contrast(1.02)}
        .featuredText{max-width:420px}
        .featuredText p{font-size:10px;letter-spacing:.22em;color:rgba(201,168,106,.62)}
        .featuredText h2{margin-top:14px;font-family:Times New Roman,serif;font-size:clamp(34px,3.2vw,62px);line-height:1.02;letter-spacing:-.052em;font-weight:300;color:rgba(239,231,216,.88)}
        .featuredText span{display:block;margin-top:18px;font-size:13px;line-height:2;color:rgba(239,231,216,.5)}
        .featuredText small{display:block;margin-top:22px;font-size:11px;letter-spacing:.14em;color:rgba(201,168,106,.48)}
        .overview{width:min(1120px,84%);margin:0 auto 90px;padding-top:70px;border-top:1px solid rgba(201,168,106,.08)}
        .overviewHead{display:flex;align-items:end;justify-content:space-between;gap:40px;margin-bottom:34px}
        .overviewHead p{font-size:10px;letter-spacing:.28em;color:rgba(201,168,106,.62)}
        .overviewHead h2{max-width:560px;font-family:Times New Roman,serif;font-size:clamp(28px,3vw,52px);line-height:1.06;letter-spacing:-.05em;font-weight:300;color:rgba(239,231,216,.8)}
        .thumbGrid{display:grid;grid-template-columns:repeat(8,1fr);gap:10px}
        .thumb{position:relative;display:block;overflow:hidden;text-decoration:none;border:1px solid rgba(201,168,106,.08);background:#050403}
        .thumb img{display:block;width:100%;aspect-ratio:1/1;object-fit:cover;filter:brightness(.82) saturate(.88) contrast(1.02)}
        .thumb span{position:absolute;left:6px;bottom:6px;font-size:8px;letter-spacing:.12em;color:rgba(239,231,216,.7);background:rgba(0,0,0,.36);padding:3px 5px}
        .workGrid{width:min(1120px,84%);margin:0 auto 170px;display:grid;grid-template-columns:repeat(3,1fr);gap:90px 42px}
        .workCard img{display:block;width:100%;height:auto;max-height:520px;object-fit:contain;object-position:center;background:#050403;border:1px solid rgba(201,168,106,.08);filter:brightness(.91) saturate(.94) contrast(1.02)}
        .workCard div{margin-top:22px}
        .workCard p{font-size:10px;letter-spacing:.2em;color:rgba(201,168,106,.56)}
        .workCard h2{margin-top:10px;font-family:Times New Roman,serif;font-size:clamp(26px,2.4vw,44px);line-height:1.02;letter-spacing:-.05em;font-weight:300;color:rgba(239,231,216,.86)}
        .workCard span{display:block;margin-top:14px;font-size:12px;line-height:1.9;color:rgba(239,231,216,.48)}
        .portfolioPage .bookInfo{margin-top:16px;font:normal 16px/1.65 Georgia,serif;letter-spacing:normal;overflow-wrap:anywhere;color:rgba(239,231,216,.92)}
        .bookInfo strong{font-weight:normal;color:#e4cb9d}
        .bookInfo .latinName{display:block;margin:3px 0 10px;white-space:pre-wrap;font-style:normal}
        .bookInfo .latinName em{font-style:italic}
        .bookInfo .bookCaption{margin-top:0}
        .portfolioPage:has(.bookInfo) .workCard h2{font-size:clamp(17px,1.35vw,21px);line-height:1.5;letter-spacing:0;color:#c2b8a8}
        .portfolioPage:has(.bookInfo) .featuredText h2{font-size:clamp(20px,2vw,28px);line-height:1.4;letter-spacing:0}
        .portfolioPage:has(.bookInfo) .bookInfo strong{display:block;font-size:clamp(21px,1.8vw,28px);line-height:1.5}
        .portfolioPage .bookInfo .latinName{margin:6px 0 12px;font-size:16px;line-height:1.5}
        .portfolioPage .bookInfo .bookCaption{font-size:16px;line-height:1.8}
        .portfolioPage:has(.bookInfo) .workCard span:empty,.featuredText span:empty,.featuredText small:empty{display:none}
        .portfolioPage:lang(ja) .portfolioHero h1{font-size:clamp(24px,6.4vw,72px);line-height:1.4;letter-spacing:0}
        .portfolioPage:lang(ja) .overviewHead h2{font-size:clamp(19px,4.6vw,40px);line-height:1.5;letter-spacing:0}
        .portfolioPage:has(.bookInfo) .portfolioHero{margin-bottom:56px}
        .portfolioPage:has(.bookInfo){padding-top:clamp(52px,7vw,100px)}
        @media(max-width:700px){.portfolioPage:has(.bookInfo) .workGrid{grid-template-columns:1fr}.portfolioPage:has(.bookInfo) .workCard img{aspect-ratio:auto;max-height:66svh}}
        .bookInfo:lang(ja){line-height:1.85}
        .portfolioPage:has(.bookInfo) .workCard{min-width:0;scroll-margin-top:145px}
        .seriesNav{width:min(1120px,84%);margin:0 auto 160px;padding-top:42px;border-top:1px solid rgba(201,168,106,.08);display:grid;grid-template-columns:1fr 1fr 1fr;gap:28px}
        .seriesNav a{text-decoration:none;color:rgba(239,231,216,.68);font-family:Times New Roman,serif;font-size:clamp(24px,2.4vw,42px);line-height:1.05;letter-spacing:-.045em;transition:color 1.2s ease,opacity 1.2s ease}
        .seriesNav a:hover{color:rgba(201,168,106,.84)}
        .seriesNav span{display:block;margin-bottom:12px;font-size:10px;letter-spacing:.24em;color:rgba(201,168,106,.56)}
        @media(max-width:1000px){.featured{grid-template-columns:1fr;gap:36px}.featuredText{max-width:680px}.thumbGrid{grid-template-columns:repeat(6,1fr)}.workGrid{grid-template-columns:repeat(2,1fr)}}
        @media(max-width:700px){.portfolioPage{padding-top:118px}.portfolioHero,.featured,.overview,.workGrid,.seriesNav{width:calc(100% - 40px)}.portfolioHero h1{font-size:clamp(46px,13vw,82px)}.featuredImage img{max-height:62vh}.overviewHead{display:block}.overviewHead h2{margin-top:16px}.thumbGrid{grid-template-columns:repeat(4,1fr);gap:8px}.workGrid{grid-template-columns:repeat(2,1fr);gap:46px 16px;margin-bottom:110px}.workCard img{max-height:none;aspect-ratio:4/5;object-fit:contain}.workCard div{margin-top:14px}.workCard p{font-size:9px}.workCard h2{font-size:clamp(20px,6vw,32px)}.workCard span{display:none}.seriesNav{grid-template-columns:1fr;gap:34px}}
      `}</style>

      <section className="portfolioHero">
        <p>{ja ? "作品 / 塩原真澄" : "WORKS / MASUMI SHIOHARA"}</p>
        <h1>{ja ? series.jp : series.title}</h1>
        <p>{ja ? series.descriptionJa || "果実や植物をキャンバスシートにプリントしたシリーズです。" : series.statement}
          {isCanvas && !ja && <> {canvas.works[0].statement}</>}
        </p>
      </section>

      <section className="featured">
        <div className="featuredImage">
          <img src={heroWork.image} alt={(ja && heroWork.altJa) || heroWork.alt || displayTitle(heroWork, ja)} />
        </div>
        <div className="featuredText">
          <p>{series.code}</p>
          <h2>{displayTitle(heroWork, ja)}</h2>
          <span>{description(heroWork, ja)}</span>
          <small>{isCanvas ? null : series.jp}</small>
          <Botanica work={heroWork} ja={ja} />
        </div>
      </section>

      <section className="overview">
        <div className="overviewHead">
          <p>{ja ? "作品一覧" : "SERIES INDEX"}</p>
          <h2>{ja ? `このシリーズの作品 ${series.works.length} 点` : `${series.works.length} works in this series.`}</h2>
        </div>
        <div className="thumbGrid">
          {series.works.map((work) => (
            <a href={work.image} target="_blank" rel="noreferrer" key={work.id} className="thumb">
              <img src={work.image} alt={(ja && work.altJa) || work.alt || displayTitle(work, ja)} loading="lazy" />
              <span>{work.id}</span>
            </a>
          ))}
        </div>
      </section>

      <section className="workGrid">
        {otherWorks.map((work) => (
          <article className="workCard" key={work.id} id={`work-${work.id.toLowerCase()}`}>
            <img src={work.image} alt={(ja && work.altJa) || work.alt || displayTitle(work, ja)} loading="lazy" />
            <div>
              <p>{work.id}</p>
              <h2>{displayTitle(work, ja)}</h2>
              <span>{description(work, ja)}</span>
              <Botanica work={work} ja={ja} />
            </div>
          </article>
        ))}
      </section>

      <section className="seriesNav">
        <a href={`/works/${previousSeries.slug}`}>
          <span>{ja ? "前のシリーズ（英語）" : "PREVIOUS"}</span>
          {ja ? previousSeries.jp : previousSeries.title}
        </a>
        <a href={ja ? "/ja/works" : "/projects/botanical-portraits"}>
          <span>{ja ? "一覧" : "INDEX"}</span>
          {ja ? "作品" : "Works"}
        </a>
        <a href={`/works/${nextSeries.slug}`}>
          <span>{ja ? "次のシリーズ（英語）" : "NEXT"}</span>
          {ja ? nextSeries.jp : nextSeries.title}
        </a>
      </section>
    </main>
  );
}
