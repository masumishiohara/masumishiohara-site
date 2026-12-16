import Original from "../../publications/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/publications", "出版物");

export default function Page() {
  return japaneseView(Original());
}
