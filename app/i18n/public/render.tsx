import { cloneElement, isValidElement, type ReactNode } from "react";
import home from "./home.json";
import works from "./works.json";
import ar from "./ar.json";
import hi from "./hi.json";
import ru from "./ru.json";
import id from "./id.json";
import { pages, localized } from "../locales";

const shared: Record<string, Record<string, string>> = { ...home, ...works };
const perLanguage: Record<string, Record<string, string>> = { ar, hi, ru, id };
export function phrase(english: string, lang: string): string {
  const key = english.trim().replace(/\s+/g, " ");
  const exact = perLanguage[lang]?.[key] ?? shared[key]?.[lang];
  if (typeof exact === "string" && exact.trim()) return exact;
  if (
    !key ||
    key === "Masumi" ||
    key === "contact@masumishiohara.com" ||
    /^(MS-[A-Z0-9-]+|[^a-zA-Z]+)$/.test(key)
  )
    return key;
  const numbered = key.match(/^(.+) (\d{3})$/);
  if (numbered) return phrase(numbered[1], lang) + " " + numbered[2];
  throw new Error("Missing " + lang + " translation: " + key);
}

// The same server-rendered templates and photo IDs serve all locales.
// Only approved labels, link destinations and accessibility text are changed.
export function localize(view: ReactNode, lang: string): ReactNode {
  function visit(node: ReactNode): ReactNode {
    if (typeof node === "string")
      return node.replace(/\S[\s\S]*?(?=\s*$)/, () => phrase(node, lang));
    if (Array.isArray(node)) {
      if (
        node.length === 3 &&
        typeof node[0] === "number" &&
        node[1] === " " &&
        typeof node[2] === "string"
      ) {
        const exact = perLanguage[lang]?.[node.join("")];
        if (exact) return exact;
      }
      return node.map((child, index) => {
        const item = visit(child);
        return isValidElement(item) && item.key === null
          ? cloneElement(item, { key: index })
          : item;
      });
    }
    if (!isValidElement<Record<string, unknown>>(node) || node.type === "style")
      return node;
    if (node.type === "script") return null;
    const props = node.props;
    const changes: Record<string, unknown> = {};
    if ("children" in props)
      changes.children = visit(props.children as ReactNode);
    for (const field of ["aria-label", "title", "alt"]) {
      if (typeof props[field] === "string")
        changes[field] = phrase(props[field] as string, lang);
    }
    if (typeof props.href === "string" && props.href.startsWith("/")) {
      if (pages.includes(props.href))
        changes.href = localized(props.href, lang);
      else if (!props.href.startsWith("/gallery/")) {
        changes.hrefLang = "en";
        changes.children = (
          <>
            {changes.children as ReactNode}
            <bdi className="destinationLanguage" lang="en">
              EN
            </bdi>
          </>
        );
      }
    }
    if (
      typeof props.children === "string" &&
      /^MS-[A-Z0-9-]+$/.test(props.children)
    )
      changes.dir = "ltr";
    return cloneElement(node, changes);
  }
  return visit(view);
}
