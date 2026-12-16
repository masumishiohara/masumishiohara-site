import Original from "../../../projects/archive/page";
import { japaneseView } from "../../../i18n/catalog";
import { pageMetadata } from "../../../i18n/metadata";

export const metadata = pageMetadata("/projects/archive", "アーカイブ");

export default function Page() {
  return japaneseView(Original());
}
