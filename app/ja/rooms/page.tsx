import Original from "../../rooms/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/rooms", "展示室");

export default function Page() {
  return japaneseView(Original());
}
