import Original from "../../collaborations/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/collaborations", "コラボレーション");

export default function Page() {
  return japaneseView(Original());
}
