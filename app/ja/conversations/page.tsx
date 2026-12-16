import Original from "../../conversations/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/conversations", "対話");

export default function Page() {
  return japaneseView(Original());
}
