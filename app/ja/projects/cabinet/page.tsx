import Original from "../../../projects/cabinet/page";
import { japaneseView } from "../../../i18n/catalog";
import { pageMetadata } from "../../../i18n/metadata";

export const metadata = pageMetadata("/projects/cabinet", "別室");

export default function Page() {
  return japaneseView(Original());
}
