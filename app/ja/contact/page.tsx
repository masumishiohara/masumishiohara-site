import Original from "../../contact/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/contact", "お問い合わせ");

export default function Page() {
  return japaneseView(Original());
}
