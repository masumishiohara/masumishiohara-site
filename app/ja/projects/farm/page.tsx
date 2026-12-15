export default function FarmPage() {
  return (
    <main className="museumProjectPage room-farm">
      <section className="museumProjectHero">
        <div className="museumCollectionHeader">
          <p className="museumEyebrow">第Ⅰ室</p>
          <span className="museumCollectionCode">MBA-FM</span>
        </div>

        <h1>農園</h1>

        <p className="museumProjectLead">栽培と労働、季節の移ろいと育種。その原点であり、作品が生まれる場所。</p>
      </section>

      <section className="museumArchiveStatement">
        <div>
          <h2>栽培の原点</h2>

          <p>畑は作品の背景にとどまらず、形が生まれる最初の場所です。栽培、天候、労働、育種、そして農の時間は、作品と切り離せません。</p>
        </div>

        <div>
          <p>写真に先立ち、オブジェに先立ち、記録に先立って、栽培があります。</p>
        </div>
      </section>

      <section className="museumNextRoom">
        <p>次の展示室</p>

        <a href="/ja/projects/botanical-portraits">植物の肖像</a>
      </section>
    </main>
  );
}
