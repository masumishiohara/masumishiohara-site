import home from "./home.json";
import engineering from "./engineering.json";
import culture from "./culture.json";
import botany from "./botany.json";
import { renderJapanese } from "./render";

// The portfolio vocabulary is authoritative for reused series names.
const catalog = { ...engineering, ...culture, ...home, ...botany };
export function japaneseView(view: React.ReactNode) {
  return renderJapanese(view, catalog);
}
