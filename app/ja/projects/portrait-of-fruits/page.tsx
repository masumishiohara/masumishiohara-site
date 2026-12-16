import Original from "../../../projects/portrait-of-fruits/page";
import { japaneseView } from "../../../i18n/catalog";
import { pageMetadata } from "../../../i18n/metadata";

export const metadata = pageMetadata("/projects/portrait-of-fruits", "果実で描く肖像");

export default function Page() {
  return japaneseView(Original());
}
