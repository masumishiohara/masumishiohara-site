import Original from "../../../projects/object-works/page";
import { japaneseView } from "../../../i18n/catalog";
import { pageMetadata } from "../../../i18n/metadata";

export const metadata = pageMetadata("/projects/object-works", "オブジェ");

export default function Page() {
  return japaneseView(Original());
}
