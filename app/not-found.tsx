import { drafts } from "./i18n/translations";
import Missing from "./Missing";
export default function NotFound() {
  const messages = Object.fromEntries(
    Object.entries(drafts).map(([lang, d]) => [lang, d.jump.slice(2)]),
  );
  messages.en = ["Page not found", "Home"];
  messages.ja = ["ページが見つかりません", "ホーム"];
  return <Missing messages={messages} />;
}
