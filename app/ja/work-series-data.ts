import { workSeries as originals, type WorkSeries } from "../work-series-data";

// Only the two descriptions are new. The artist's Japanese series names,
// work numbers, image paths and display order come from the original catalogue.
const descriptions: Record<string, { series: string; work: string }> = {
  "MS-CS": {
    series: "栽培した果実や植物の造形を、キャンバスシートの上で探ります。",
    work: "果実や植物の姿をキャンバスシートにプリントし、農の現場で育った素材と絵画のような画面を結びます。",
  },
  "MS-AT": {
    series: "アンティークの趣をまとった、果実と植物の古典的な構図。",
    work: "果実や植物を古典的な構図に配し、古い図版や往時の植物画を思わせる一枚に仕立てました。",
  },
  "MS-VL": {
    series: "羊皮紙のような風合いを生かした果実のプリント作品。",
    work: "羊皮紙を思わせるプリントの表面に、記憶と儀式、そして果実を育てた時間が宿ります。",
  },
  "MS-BG": {
    series: "黒い背景に、栽培した果実や植物の姿を浮かび上がらせます。",
    work: "果実や植物を黒い背景に置き、その輪郭と構造、静かな存在感を際立たせました。",
  },
  "MS-GP": {
    series: "果実を育てる時間をたどる作品群。",
    work: "果実が育ち、その様子を観察し、手を入れ、収穫する。生育の過程に沿って、果樹園の時間をたどります。",
  },
  "MS-SS": {
    series: "育種の過程で行われる選抜に目を向けた作品群。",
    work: "残るもの、消えていくもの、次の段階へ進む選抜から外れるもの。それぞれの姿を通して、育種における選抜の過程を描きます。",
  },
  "MS-CF": {
    series: "塩原真澄が自ら栽培し、選抜した果実による構成。",
    work: "塩原真澄が自ら育てて選抜した果実を組み合わせ、農の営みを一枚の写真に写し取ります。",
  },
  "MS-PO": {
    series: "一つの品種の果実だけで構成したポートレイト。",
    work: "一つの品種の果実だけで肖像を構成し、栽培を通じて生まれた形に、その品種ならではの個性と姿、存在感を見いだします。",
  },
  "MS-PC": {
    series: "複数の果実の形が、一つの存在となって現れるポートレイト。",
    work: "栽培によって生まれたさまざまな果実の形を組み合わせ、一つの存在として肖像に仕立てました。",
  },
  "MS-CO": {
    series: "果実の形から生まれたカラーオブジェクト。",
    work: "栽培した果実を素材に、その形を生かしながら写真と彫刻の間を行き来するカラーオブジェクトです。",
  },
  "MS-MO": {
    series: "形と陰影、密度を際立たせたモノクロオブジェクト。",
    work: "モノクロームで形と陰影、密度を際立たせ、果実が持つ彫刻のような存在感を引き出します。",
  },
  "MS-IF": {
    series: "育種と選抜、偶然、そして果物農家のまなざしから生まれる即興の造形。",
    work: "育種と選抜の過程で偶然に出会う形を、果物農家の目で捉えた即興の作品です。",
  },
};

export const workSeries: (WorkSeries & { englishTitle: string })[] = originals.map((series) => {
  const copy = descriptions[series.code];
  if (!copy) throw new Error(`Missing Japanese series text: ${series.code}`);

  return {
    ...series,
    englishTitle: series.title,
    title: series.jp,
    statement: copy.series,
    works: series.works.map((work) => ({
      ...work,
      title: work.title.replace(series.title, series.jp),
      statement: copy.work,
    })),
  };
});
