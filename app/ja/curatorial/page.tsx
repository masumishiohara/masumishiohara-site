import Original from "../../curatorial/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/curatorial", "キュレーション資料");

export default function Page() {
  return japaneseView(Original());
}
