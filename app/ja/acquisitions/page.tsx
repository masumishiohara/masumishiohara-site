import Original from "../../acquisitions/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/acquisitions", "作品購入");

export default function Page() {
  return japaneseView(Original());
}
