import Original from "../../dossier/page";
import { japaneseView } from "../../i18n/catalog";
import { pageMetadata } from "../../i18n/metadata";

export const metadata = pageMetadata("/dossier", "作品資料");

export default function Page() {
  return japaneseView(Original());
}
