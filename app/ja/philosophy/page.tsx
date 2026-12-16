import Original from "../../philosophy/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/philosophy", "制作理念");

export default function Page() {
  return japaneseView(Original());
}
