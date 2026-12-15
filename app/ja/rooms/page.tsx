import type { Metadata } from "next";
import { siteConfig } from "../../site-config";

export const metadata: Metadata = {
  title: "展示室 | 塩原真澄",
  alternates: { canonical: `${siteConfig.siteUrl}/ja/rooms` },
};

import Link from "next/link";

const rooms = [
  {
    label: "第1室",
    code: "MBA-FM",
    title: "果樹園",
    jp: "農園",
    href: "/ja/projects/farm",
    text: "栽培と育種、果樹園に流れる時間、畑の記憶と作品の原点。",
  },
  {
    label: "第2室",
    code: "MBA-FP",
    title: "果実の肖像",
    jp: "果実",
    href: "/ja/projects/botanical-portraits",
    text: "育てた果実を、肖像、標本、果樹学の視点から見た形として捉えます。",
  },
  {
    label: "第3室",
    code: "MBA-PF",
    title: "果実による肖像",
    jp: "人物",
    href: "/ja/projects/portrait-of-fruits",
    text: "栽培した果実の形と象徴的な配置を通して、人の気配を表現します。",
  },
  {
    label: "第4室",
    code: "MBA-AR",
    title: "アーカイブ",
    jp: "収蔵",
    href: "/ja/projects/archive",
    text: "育種の記録、栽培の記憶、選び取られた形、農業に流れる時間。",
  },
  {
    label: "第5室",
    code: "MBA-OW",
    title: "立体作品",
    jp: "オブジェ",
    href: "/ja/projects/object-works",
    text: "キャンバスのオブジェ、モノクロの造形、ヴェラム作品、素材の研究。",
  },
  {
    label: "別室",
    code: "MBA-CB",
    title: "収蔵室",
    jp: "別室",
    href: "/ja/projects/cabinet",
    text: "未公開の作品、今後のシリーズ、素材の研究、主な展示構成に含まれない作品。",
  },
  {
    label: "研究",
    code: "MBA-RW",
    title: "研究部門",
    jp: "研究棟",
    href: "/ja/space",
    text: "額装、展示方法、空間の研究、展示企画の視覚化。",
  },
];

export default function RoomsPage() {
  return (
    <main className="museumProjectPage">
      <section className="museumHero">
        <p className="museumEyebrow">MAISON BOTANIQUE ARCHIVE</p>

        <h1>展示室</h1>

        <p className="museumLead">
          果樹園から果実へ、果実から肖像へ、肖像から収蔵へ、そして収蔵からオブジェへ。
        </p>
      </section>

      <section className="museumSequence">
        <div className="museumSequenceLine">
          農園 <span /> 果実 <span /> 人物 <span /> 収蔵 <span /> オブジェ
        </div>
      </section>

      <section className="museumRoomGrid">
        {rooms.map((room) => (
          <Link key={room.href} href={room.href} className="museumRoomCard">
            <div>
              <div className="museumRoomTopline">
                <p className="museumRoomNumber">{room.label}</p>
                <span className="museumCollectionCode">{room.code}</span>
              </div>

              <h2 className="museumRoomTitle">{room.title}</h2>
              <p className="museumRoomJP">{room.jp}</p>
            </div>

            <div>
              <p className="museumRoomText">{room.text}</p>
              <span className="museumRoomArrow">展示室に入る</span>
            </div>
          </Link>
        ))}
      </section>
    </main>
  );
}
