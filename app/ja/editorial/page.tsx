import Original from "../../editorial/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/editorial", "編集・出版");

export default function Page() {
  return japaneseView(Original());
}
