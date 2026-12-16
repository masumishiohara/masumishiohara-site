import Original from "../../space/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/space", "空間研究");

export default function Page() {
  return japaneseView(Original());
}
