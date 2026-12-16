import Original from "../../about/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/about", "プロフィール");

export default function Page() {
  return japaneseView(Original());
}
