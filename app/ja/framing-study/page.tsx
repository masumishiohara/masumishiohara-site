import Original from "../../framing-study/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/framing-study", "額装研究");

export default function Page() {
  return japaneseView(Original());
}
