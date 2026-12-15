export default function ObjectWorksPage() {
  return (
    <main className="museumProjectPage room-ow">
      <section className="museumProjectHero">

        <div className="museumCollectionHeader">
          <p className="museumEyebrow">第Ⅴ室</p>

          <span className="museumCollectionCode">
            MBA-OW
          </span>
        </div>

        <h1>立体作品</h1>

        <p className="museumProjectLead">キャンバスを用いたオブジェ、モノクロームの造形、ヴェラム作品、素材の研究。</p>
      </section>

      <section className="museumArchiveStatement">
        <div>
          <h2>素材の存在感</h2>

          <p>これらの作品は像の枠を超え、表面として、印刷された物体として、そして栽培が生む構造として存在します。</p>
        </div>

        <div>
          <p>この展示室では、写真が彫刻や栽培、表面、素材の記憶と結びつきます。</p>
        </div>
      </section>

      <section className="museumNextRoom">
        <p>戻る</p>

        <a href="/ja/rooms">展示室</a>
      </section>
    </main>
  );
}
