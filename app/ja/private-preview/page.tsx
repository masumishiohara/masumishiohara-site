import Original from "../../private-preview/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/private-preview", "関係者向け内覧");

export default function Page() {
  return japaneseView(Original());
}
