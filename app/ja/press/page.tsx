import Original from "../../press/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/press", "プレス");

export default function Page() {
  return japaneseView(Original());
}
