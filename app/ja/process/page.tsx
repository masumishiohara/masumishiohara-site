import Original from "../../process/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/process", "制作過程");

export default function Page() {
  return japaneseView(Original());
}
