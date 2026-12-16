import Original from "../../../projects/farm/page";
import { japaneseView } from "../../../i18n/catalog";
import { pageMetadata } from "../../../i18n/metadata";

export const metadata = pageMetadata("/projects/farm", "農園");

export default function Page() {
  return japaneseView(Original());
}
