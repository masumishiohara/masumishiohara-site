export default function CabinetPage() {
  return (
    <main className="museumProjectPage room-cb">
      <section className="museumProjectHero">

        <div className="museumCollectionHeader">
          <p className="museumEyebrow">別室</p>

          <span className="museumCollectionCode">
            MBA-CB
          </span>
        </div>

        <h1>収蔵室</h1>

        <p className="museumProjectLead">展示を控えた作品、今後のシリーズ、素材の研究、主な展示の流れに含まれない作品。</p>
      </section>

      <section className="museumArchiveStatement">
        <div>
          <h2>控えの作品</h2>

          <p>主な展示の順路から離れた作品をこの部屋に収めています。</p>
        </div>

        <div>
          <p>実験的な構造、これからの制作の方向性、素材をめぐる探究の記録をここに残します。</p>
        </div>
      </section>

      <section className="museumNextRoom">
        <p>戻る</p>

        <a href="/ja/rooms">展示室</a>
      </section>
    </main>
  );
}
