import Original from "../../information/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/information", "ご案内");

export default function Page() {
  return japaneseView(Original());
}
