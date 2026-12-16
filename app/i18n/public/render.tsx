import { additions } from "../translations";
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
  const exact =
    perLanguage[lang]?.[key] ?? shared[key]?.[lang] ?? additions[lang]?.[key];
  if (typeof exact === "string" && exact.trim()) return exact;
  if (
    !key ||
    key === "Masumi Shiohara" ||
    /^MBA-/.test(key) ||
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
        typeof node[0] === "string" &&
        typeof node[2] === "string" &&
        isValidElement(node[1]) &&
        node[1].type === "br"
      ) {
        const groups: Record<string, Record<string, string[]>> = {
          de: {
            "Framing Study": ["Studie zur", "Rahmung"],
            "Orchard Time": ["Zeit im", "Obstgarten"],
            "Installation Studies": ["Studien zur", "Installation"],
          },
          nl: {
            "Framing Study": ["Studie naar", "inlijsting"],
            "Orchard Time": ["Tijd in de", "boomgaard"],
            "Installation Studies": ["Studies naar", "installaties"],
          },
          ru: {
            "Framing Study": ["Исследование", "обрамления"],
            "Orchard Time": ["Время", "сада"],
            "Installation Studies": ["Этюды", "инсталляций"],
          },
        };
        const pair = groups[lang]?.[node[0].trim() + " " + node[2].trim()];
        if (pair)
          return (
            <>
              {pair[0]}
              <br />
              {pair[1]}
            </>
          );
      }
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
    if (props.notesLocale === "en")
      return cloneElement(node, { notesLocale: lang });
    const changes: Record<string, unknown> = {};
    if ("children" in props)
      changes.children = visit(props.children as ReactNode);
    for (const field of ["aria-label", "title", "alt", "placeholder"]) {
      if (typeof props[field] === "string")
        changes[field] = phrase(props[field] as string, lang);
    }
    if (typeof props.href === "string" && props.href.startsWith("/")) {
      const path = props.href.split(/[?#]/)[0];
      if (pages.includes(path))
        changes.href = localized(path, lang) + props.href.slice(path.length);
      else if (!/\.[a-z0-9]+$/i.test(path))
        throw Error("Unknown page: " + path);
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
