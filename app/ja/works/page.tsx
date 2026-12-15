import { getApprovedPublicCatalog } from '../../../lib/cms/public-release-reader';
import type { WorkSeries } from '../../work-series-data';

function ApprovedJapaneseWorks({ series }: { series: WorkSeries[] }) {
  // The approved immutable release, not old standalone Sanity "work" docs,
  // must be the source of truth after the owner activates publication.
  const total = series.reduce((n, p) => n + p.works.length, 0);
  return (
    <main lang="ja" style={{
      minHeight: '100vh', background: '#050504', color: '#efe7d8',
      padding: '80px 7vw', fontFamily: 'serif',
    }}>
      <h1 style={{ fontSize: 'clamp(32px, 5vw, 56px)', fontWeight: 400 }}>
        作品
      </h1>
      <p style={{ color: 'rgba(239,231,216,.72)', lineHeight: 1.9 }}>
        公開中の作品をシリーズごとにご覧いただけます。
      </p>
      <p style={{ marginTop: 24 }}>
        <a href="/ja/works/canvas-botanical-studies" style={{ color: '#e4cb9d' }}>
          キャンバスシート作品を見る
        </a>
      </p>
      <p style={{ color: '#c9a86a', marginTop: 32 }}>
        {series.length}シリーズ・{total}作品
      </p>
      {series.map((project) => (
        <details key={project.slug} style={{
          maxWidth: 1200, marginTop: 32, borderTop: '1px solid rgba(239,231,216,.2)',
          paddingTop: 24,
        }}>
          <summary style={{ cursor: 'pointer', fontSize: 'clamp(20px, 3vw, 32px)' }}>
            {project.jp || project.title} — {project.works.length}点
          </summary>
          <p style={{ lineHeight: 1.9, color: 'rgba(239,231,216,.72)' }}>
            {project.descriptionJa || project.statement}
          </p>
          <p>
            <a href={`/works/${project.slug}`} style={{ color: '#c9a86a' }}>
              English / 作品シリーズを見る
            </a>
          </p>
          <div style={{
            display: 'grid', gap: 24,
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 230px), 1fr))',
          }}>
            {project.works.map((work) => (
              <article key={work.id} style={{
                border: '1px solid rgba(239,231,216,.18)',
                padding: 18, background: 'rgba(255,255,255,.02)',
              }}>
                <img src={work.image}
                  alt={work.altJa || work.titleJa || work.alt || work.title}
                  loading="lazy"
                  style={{ width: '100%', height: 'auto', display: 'block',
                    marginBottom: 20 }} />
                <p style={{ color: '#c9a86a', margin: '0 0 10px', fontSize: 12 }}>
                  {work.id}
                </p>
                <h2 style={{ fontSize: 22, fontWeight: 400, margin: '0 0 14px' }}>
                  {work.titleJa || work.title}
                </h2>
                <p style={{ lineHeight: 1.8, color: 'rgba(239,231,216,.78)' }}>
                  {work.commentJa || work.statement}
                </p>
              </article>
            ))}
          </div>
        </details>
      ))}
    </main>
  );
}

import { createClient } from 'next-sanity';

const client = createClient({
  projectId: '2jvxj72p',
  dataset: 'production',
  apiVersion: '2024-01-01',
  useCdn: false,
});

type SanityWork = {
  _id: string;
  workId?: string;
  titleJa?: string;
  titleEn?: string;
  commentJa?: string;
  commentEn?: string;
  sortOrder?: number;
  published?: boolean;
  imageUrl?: string;
  series?: {
    titleJa?: string;
    titleEn?: string;
    seriesId?: string;
  };
};

const worksQuery =
"*[_type == 'work' && published == true] | order(sortOrder asc) {_id, workId, titleJa, titleEn, commentJa, commentEn, sortOrder, published, 'imageUrl': image.asset->url, series->{titleJa, titleEn, seriesId}}";

export const dynamic = 'force-dynamic';
export default async function JapaneseSanityWorksPage() {
  const approved = await getApprovedPublicCatalog();
  // A reader deployment alone must not publish a different Japanese page.
  // Null pointers (including a rollback) preserve the original query and UI.
  if (approved.source === 'sanity') {
    return <ApprovedJapaneseWorks series={approved.series} />;
  }
  // Preserve the existing published Sanity entries below the series links.
  const works = await client.fetch<SanityWork[]>(worksQuery);

  return (
    <main lang="ja" translate="no"
      style={{
        minHeight: '100vh',
        background: '#050504',
        color: '#efe7d8',
        padding: '80px 7vw',
        fontFamily: 'serif',
      }}
    >
      <h1 style={{ fontSize: 56, fontWeight: 400 }}>
        作品
      </h1>

      <p style={{ color: 'rgba(239,231,216,.72)', lineHeight: 1.9 }}>
        シリーズごとに作品をご覧いただけます。
      </p>

      <nav aria-label="シリーズ一覧" style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
        gap: 16, margin: '36px 0 64px', maxWidth: 1150,
      }}>
        {approved.series.map(project => {
          const japanese = project.slug === 'canvas-botanical-studies';
          return <a key={project.slug} href={`${japanese ? '/ja' : ''}/works/${project.slug}`}
            style={{padding: '18px 0', borderTop: '1px solid #4b4232', lineHeight: 1.7}}>
            {project.jp || project.title}
            <small style={{display: 'block', color: '#c9a86a'}}>
              {project.works.length}点{japanese ? '' : ' ・ 英語ページ'}
            </small>
          </a>;
        })}
      </nav>
      {works.length > 0 && <h2 style={{ fontWeight: 400, marginBottom: 24 }}>その他の掲載作品</h2>}

      <div style={{ display: 'grid', gap: 20, maxWidth: 900, marginTop: 32 }}>
        {works.map((work) => (
          <article
            key={work._id}
            style={{
              border: '1px solid rgba(239,231,216,.18)',
              padding: 24,
              background: 'rgba(255,255,255,.02)',
            }}
          >
            {work.imageUrl && (
  <img
    src={work.imageUrl}
    alt={work.titleJa || work.titleEn || work.workId}
    style={{
      width: '100%',
      height: 'auto',
      display: 'block',
      marginBottom: 20,
    }}
  />
)}
            <p style={{ color: '#c9a86a', margin: '0 0 10px' }}>
              {work.workId || '作品IDなし'}
            </p>

            <h2 style={{ fontSize: 30, fontWeight: 400, margin: '0 0 14px' }}>
              {work.titleJa || work.titleEn || 'タイトルなし'}
            </h2>

            <p style={{ lineHeight: 1.9, color: 'rgba(239,231,216,.78)' }}>
              {work.commentJa || work.commentEn || 'コメントなし'}
            </p>

            <p style={{ color: 'rgba(239,231,216,.58)', marginTop: 20 }}>
              シリーズ：{work.series?.titleJa || work.series?.titleEn || '未設定'}
            </p>

            <p style={{ color: 'rgba(239,231,216,.58)' }}>
              表示順：{typeof work.sortOrder === 'number' ? work.sortOrder : '未設定'}
            </p>
          </article>
        ))}
      </div>
    </main>
  );
}