import Original from "../../../projects/botanical-portraits/page";
import { japaneseView } from "../../../i18n/catalog";
import { pageMetadata } from "../../../i18n/metadata";

export const metadata = pageMetadata("/projects/botanical-portraits", "作品一覧");

export default function Page() {
  return japaneseView(Original());
}
