import Original from "../../exhibitions/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/exhibitions", "展示・掲載");

export default function Page() {
  return japaneseView(Original());
}
