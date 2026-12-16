import Original from "../../archive/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/archive", "シリーズ一覧");

export default function Page() {
  return japaneseView(Original());
}
