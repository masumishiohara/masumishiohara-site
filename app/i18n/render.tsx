import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { japanesePath } from "./paths";

type Catalog = Record<string, string>;

// Translate only human-readable nodes in the shared view. Preserve image paths,
// IDs, CSS, event handlers and link fragments exactly.
export function renderJapanese(node: ReactNode, dictionary: Catalog,language="ja"): ReactNode {
  function translated(value: string) {
    const key = value.trim().replace(/\s+/g, " ");
    if (!key) return value;
    const text = dictionary[key];
    if (typeof text === "string") return value.replace(/\S[\s\S]*?(?=\s*$)/, () => text);
    if (key === ".") return "。";
    if (/[A-Za-z]/.test(key)) throw new Error("Missing Japanese copy: " + key);
    return value;
  }
  function visit(value: ReactNode): ReactNode {
    if (typeof value === "string") return translated(value);
    if (Array.isArray(value)) {
      // React 19 treats cloned static JSX siblings as a new list. Keep
      // explicit artwork keys and give only unkeyed siblings a stable slot.
      return value.map((child, index) => {
        const result = visit(child);
        return isValidElement(result) && result.key == null
          ? cloneElement(result, { key: `ja-static-${index}` })
          : result;
      });
    }
    if (!isValidElement(value) || value.type === "style") return value;
    const item = value as ReactElement<Record<string, unknown> & { children?: ReactNode; dangerouslySetInnerHTML?: { __html: string } }>;
    if (item.type === "script") {
      if (item.props.type !== "application/ld+json") return item;
      const schema = JSON.parse(item.props.dangerouslySetInnerHTML.__html);
      const artist = {
        name: "塩原真澄", jobTitle: "作家",
        description: "栽培果実、植物の造形、写真、オブジェ制作と素材の記憶をめぐって活動する作家。",
      };
      switch (schema["@type"]) {
        case "WebSite":
          schema.url += "/ja";
          schema.name = artist.name;
          schema.description = "塩原真澄の栽培植物をめぐる作品をシリーズ別に紹介するポートフォリオ。";
          Object.assign(schema.author, artist);
          break;
        case "Person":
          schema.url += "/ja/about";
          Object.assign(schema, artist);
          break;
        case "CreativeWork":
          schema.url = schema.url.replace(/\/dossier$/, "/ja/dossier");
          schema.name = "作品資料 | 塩原真澄";
          schema.creator.name = artist.name;
          schema.about = "編集、展覧会企画、作品収集、メゾンのために選んだ栽培植物の作品。";
          break;
        default: throw new Error("Missing Japanese schema: " + schema["@type"]);
      }
      return cloneElement(item, { dangerouslySetInnerHTML: { __html: JSON.stringify(schema).replace(/</g, "\\u003c") } });
    }
    const p = item.props;
    if(p.notesLocale==="en")return cloneElement(item,{notesLocale:"ja"});
    const changes: Record<string, unknown> = {};
    for (const field of ["alt","title","aria-label","placeholder"]) {
      if (typeof p[field] === "string") changes[field] = translated(p[field]);
    }
    if (typeof p.href === "string") changes.href = japanesePath(p.href).replace(/^\/ja(?=\/|$)/,"/"+language);
    if ("children" in p) changes.children = visit(p.children);
    return cloneElement(item, changes);
  }
  return visit(node);
}
