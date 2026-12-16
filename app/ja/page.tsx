import Original from "../page";
import { japaneseView } from "../i18n/catalog";
import { pageMetadata } from "../i18n/metadata";

export const metadata = pageMetadata("/", "作品集");

export default function Page() {
  return japaneseView(Original());
}
