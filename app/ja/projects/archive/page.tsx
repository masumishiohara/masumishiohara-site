export default function ArchivePage() {
  return (
    <main className="museumProjectPage room-ar">
      <section className="museumProjectHero">

        <div className="museumCollectionHeader">
          <p className="museumEyebrow">第Ⅳ室</p>

          <span className="museumCollectionCode">
            MBA-AR
          </span>
        </div>

        <h1>収蔵資料</h1>

        <p className="museumProjectLead">育種の記録、農の記憶、姿を消した品種、そして栽培に費やした時間。</p>
      </section>

      <section className="museumArchiveStatement">
        <div>
          <h2>栽培の記憶</h2>

          <p>ここには記録や、選抜の途中で残されなかった個体、実験的な構造、栽培の痕跡を収めています。</p>
        </div>

        <div>
          <p>これらの記録を通じて、栽培が育んできた文明の断片を、懐かしさを超えて伝えます。</p>
        </div>
      </section>

      <section className="museumNextRoom">
        <p>次の展示室</p>

        <a href="/ja/projects/object-works">立体作品</a>
      </section>
    </main>
  );
}
