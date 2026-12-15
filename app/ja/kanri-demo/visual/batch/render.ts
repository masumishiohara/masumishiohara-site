import { privateFields, scientificParts } from "./botanical";
import { snapshot } from "../compare/snapshot";
import {
  baseline,
  baselineById,
  cover,
  indexPath,
  infoPages,
  pathOf,
  translated,
  visible,
  type Catalog,
  type Item,
} from "./catalog";

const pages = new Map<string, string>();
export async function template(path: string) {
  const source = path.startsWith("/works/")
    ? pathOf(baseline.projects[0].slug)
    : path;
  if (!pages.has(source)) {
    if (
      !infoPages.includes(source) &&
      source !== indexPath &&
      source !== pathOf(baseline.projects[0].slug)
    )
      throw Error("対象外のページ");
    const response = await fetch(source);
    if (!response.ok) throw Error("ページを読み込めません");
    pages.set(source, snapshot(await response.text(), true));
  }
  return pages.get(source)!;
}
export type Sources = Record<string, string>;
export type TextField = { key: string; from: string; to: string };
export function render(
  source: string,
  path: string,
  c: Catalog,
  urls: Sources,
  ja: boolean,
  interactive: boolean,
) {
  const fields: TextField[] = [];
  const t = document.createElement("template");
  const [head, body] = source.split("<body>");
  t.innerHTML = body.split("</body>")[0];
  const root = t.content;
  const main = root.querySelector("main")!;
  const text = (parent: ParentNode, selector: string, value: string) => {
    const el = parent.querySelector(selector);
    if (!el) throw Error("公開テンプレートが変わりました " + selector);
    el.textContent = value;
  };
  function appendBotanical(parent: Element, work: Item) {
    const names = (ja ? [work.plantNameJa, work.cultivarNameJa] :
      [work.plantNameEn, work.cultivarNameEn]).filter(Boolean);
    const caption = ja ? work.captionJa : work.captionEn;
    if (!names.length && !work.scientificName && !caption) return;
    const block = document.createElement("div");
    block.dataset.botanical = work.id;
    block.textContent = names.join(" · ");
    if (work.scientificName) {
      const line = document.createElement("div");
      line.dataset.scientific = "";
      try {
        for (const part of scientificParts(work.scientificName, work.scientificStyle)) {
          const node = part.italic ? document.createElement("i") : document.createTextNode("");
          node.textContent = part.text;
          line.append(node);
        }
      } catch {
        line.textContent = work.scientificName;
      }
      block.append(line);
    }
    if (caption) {
      const copy = document.createElement("div");
      copy.dataset.bookCaption = "";
      copy.textContent = caption;
      block.append(copy);
    }
    parent.append(block);
  }
  const comparing = !interactive && c !== baseline;
  const changed = new Set<string>();
  if (comparing) for (const p of c.projects) {
    const before = baseline.projects.find(b => b.slug === p.slug);
    visible(p).forEach((w, n) => {
      const old = baselineById.get(w.id);
      if (!old || before?.works[n]?.id !== w.id || old.image !== w.image ||
          privateFields.some(key => old[key] !== w[key]) ||
          JSON.stringify(translated(old, ja)) !== JSON.stringify(translated(w, ja)))
        changed.add(w.id);
    });
  }
  function setPhoto(parent: ParentNode, w: Item) {
    const img =
      parent instanceof HTMLImageElement
        ? parent
        : parent.querySelector("img")!;
    img.dataset.workId = w.id;
    img.toggleAttribute("data-changed", changed.has(w.id));
    img.alt = translated(w, ja).alt;
    img.src = urls[w.image] ?? w.image;
    img.draggable = false;
    if (img.closest(".thumb,.workCard")) img.loading = "lazy";
  }
  const projects = c.projects.filter((p) => visible(p).length > 0);
  if (path.startsWith("/works/")) {
    const i = projects.findIndex((p) => pathOf(p.slug) === path);
    const p = projects[i];
    if (!p) {
      main.textContent = "この版に掲載作品はありません。";
    } else {
      const works = visible(p),
        first = works[0],
        labels = translated(first, ja);
      text(main, ".portfolioHero h1", ja ? p.jp || p.title : p.title);
      text(
        main,
        ".portfolioHero p:last-child",
        ja ? p.descriptionJa || p.statement : p.statement,
      );
      if (comparing) {
        const before = baseline.projects.find(b => b.slug === p.slug);
        if (before?.statement !== p.statement || before?.descriptionJa !== p.descriptionJa ||
            before?.title !== p.title || before?.jp !== p.jp)
          main.querySelector(".portfolioHero")?.setAttribute("data-changed", "");
      }
      text(main, ".featuredText p", p.code);
      text(main, ".featuredText h2", labels.title);
      text(main, ".featuredText span", labels.statement);
      text(main, ".featuredText small", ja ? p.title : p.jp);
      appendBotanical(main.querySelector(".featuredText")!, first);
      text(
        main,
        ".overviewHead h2",
        ja
          ? `このシリーズの作品 ${works.length} 点`
          : `${works.length} works in this series.`,
      );
      setPhoto(main.querySelector(".featured")!, first);
      const thumb = main.querySelector(".thumb")!,
        card = main.querySelector(".workCard")!;
      const thumbs = main.querySelector(".thumbGrid")!,
        grid = main.querySelector(".workGrid")!;
      thumbs.replaceChildren();
      grid.replaceChildren();
      works.forEach((w, n) => {
        const tile = thumb.cloneNode(true) as HTMLElement;
        tile.removeAttribute("data-link");
        setPhoto(tile, w);
        text(tile, "span", w.id);
        thumbs.append(tile);
        if (!n) return;
        const article = card.cloneNode(true) as HTMLElement;
        article.id = "work-" + w.id.toLowerCase();
        setPhoto(article, w);
        text(article, "p", w.id);
        const label = translated(w, ja);
        text(article, "h2", label.title);
        text(article, "span", label.statement);
        appendBotanical(article.querySelector("span")!.parentElement!, w);
        grid.append(article);
      });
      const links = main.querySelectorAll(".seriesNav a");
      for (const n of [0, 2]) {
        const target =
          projects[(i + n - 1 + projects.length) % projects.length];
        const link = links[n];
        link.replaceChildren(
          link.querySelector("span")!,
          ja ? target.jp || target.title : target.title,
        );
      }
    }
  } else if (path === indexPath) {
    const proto = main.querySelector(".seriesCard")!;
    const grid = main.querySelector(".seriesGrid")!;
    grid.replaceChildren();
    for (const p of projects) {
      const card = proto.cloneNode(true) as HTMLElement;
      const w = cover(p)!;
      card.querySelector("a")!.dataset.link = pathOf(p.slug);
      setPhoto(card, w);
      text(card, ".seriesMeta span", p.code);
      text(card, "h2", ja ? p.jp || p.title : p.title);
      text(card, ".seriesJp", ja ? p.title : p.jp);
      text(
        card,
        ".seriesMeta p:last-child",
        ja ? p.descriptionJa || p.statement : p.statement,
      );
      grid.append(card);
    }
    if (projects.length !== 12)
      text(
        main,
        ".worksIndexHero span",
        ja
          ? `${projects.length} シリーズ`
          : `${projects.length} bodies of work.`,
      );
  } else {
    // Use the fetched page's exact text and guard each patch against source drift.
    const lookup = new Map(baseline.projects.map((p) => [p.heroImage, p.slug]));
    main.querySelectorAll("img").forEach((img) => {
      const link = img.closest<HTMLElement>('a[data-link^="/works/"]');
      const slug = link?.dataset.link?.slice(7) ?? lookup.get(new URL(img.src).pathname);
      const p = projects.find((item) => item.slug === slug);
      if (p) setPhoto(img, cover(p)!);
      else if (slug) img.remove();
    });
    // Keep series-derived navigation and labels in step with catalog order.
    if (path === "/") {
      text(
        main,
        '[aria-label="Portfolio overview"] span',
        String(projects.length),
      );
      const compact = main.querySelector(
        '[aria-label="Additional work series"]',
      )!;
      const proto = compact.querySelector("a")!;
      compact.replaceChildren(
        ...projects.slice(6).map((p) => {
          const row = proto.cloneNode(true) as HTMLElement;
          row.dataset.link = pathOf(p.slug);
          row.replaceChildren(row.querySelector("span")!, p.title);
          text(row, "span", p.code);
          return row;
        }),
      );
    }
    if (path === "/archive") {
      const list = main.querySelector('[aria-label="Series archive list"]')!;
      const proto = list.querySelector("a")!;
      list.replaceChildren(
        ...projects.map((p, i) => {
          const row = proto.cloneNode(true) as HTMLElement;
          row.dataset.link = pathOf(p.slug);
          const values = [
            String(i + 1).padStart(2, "0"),
            p.code,
            p.title,
            p.statement,
          ];
          row
            .querySelectorAll("span")
            .forEach((span, j) => (span.textContent = values[j]));
          return row;
        }),
      );
    }
    const cards = Array.from(
      main.querySelectorAll<HTMLElement>('a[data-link^="/works/"]'),
    ).filter((a) => a.querySelector("h3") && a.querySelector("img"));
    cards.forEach((a, n) => {
      const p =
        path === "/" || path === "/curatorial"
          ? projects[n]
          : projects.find((p) => pathOf(p.slug) === a.dataset.link);
      if (!p) {
        a.remove();
        return;
      }
      a.dataset.link = pathOf(p.slug);
      setPhoto(a, cover(p)!);
      text(a, "span", p.code);
      text(a, "h3", p.title);
      text(a, "p", p.statement);
    });
    main
      .querySelectorAll<HTMLElement>("h1,h2,h3,p,span,strong,a,li")
      .forEach((el, n) => {
        if (
          el.children.length ||
          !el.textContent?.trim() ||
          el.closest(
            'a[data-link^="/works/"],[aria-label="Portfolio overview"] div:first-child span',
          )
        )
          return;
        const key = String(n),
          from = el.textContent,
          edit = c.text[path]?.[key];
        if (edit && edit.from !== from) throw Error("本文の更新競合 " + path);
        if (edit) el.textContent = edit.to;
        if (comparing && edit && edit.to !== from) el.dataset.changed = "";
        fields.push({ key, from, to: el.textContent });
        el.dataset.textKey = key;
      });
  }
  if (
    Object.keys(c.text[path] ?? {}).some(
      (k) => !fields.some((f) => f.key === k),
    )
  )
    throw Error("本文の参照切れ " + path);
  const css = `[data-botanical],[data-scientific]{font:normal 15px/1.6 Georgia,serif;white-space:pre-wrap;overflow-wrap:anywhere;text-transform:none;letter-spacing:normal}[data-botanical]{margin-top:12px}[data-scientific] i{font-style:italic}[data-work-id]{cursor:pointer}[data-changed]{outline:4px dashed #ffb948!important;outline-offset:-4px}[data-picked]{outline:4px solid #ef4438!important;outline-offset:-5px} [data-text-key]:hover{outline:${interactive ? "1px dashed #f5d389" : "0"}}`;
  return {
    html:
      head +
      "<body><style>" +
      css +
      "</style>" +
      t.innerHTML +
      "</body></html>",
    fields,
  };
}

// Exercise the same restrictive snapshot and responsive CSS before moving the release pointer.
// Image bytes are checked separately by verify(). Omit src here to avoid fetching every image twice.
export async function auditPages(c: Catalog, urls: Sources) {
  pages.clear();
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-same-origin");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText =
    "position:fixed;left:-5000px;top:0;visibility:hidden;border:0;max-width:none;height:900px";
  document.body.append(frame);
  try {
    for (const path of [
      ...infoPages,
      indexPath,
      ...c.projects.map((p) => pathOf(p.slug)),
    ]) {
      const source = await template(path);
      const page = render(source, path, c, urls, false, false);
      const t = document.createElement("template");
      t.innerHTML = page.html;
      for (const img of t.content.querySelectorAll("img"))
        img.removeAttribute("src");
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(Error("読み込み失敗 " + path)),
          15000,
        );
        frame.onload = () => {
          clearTimeout(timeout);
          resolve();
        };
        frame.srcdoc = "<!doctype html><html><head>" + t.innerHTML + "</html>";
      });
      const doc = frame.contentDocument!;
      if (
        !doc.querySelector("main") ||
        Array.from(doc.querySelectorAll("link")).some((link) => !link.sheet)
      )
        throw Error("ページまたはスタイル欠損 " + path);
      const p = c.projects.find((p) => pathOf(p.slug) === path);
      if (!p) continue;
      const works = visible(p);
      const images = doc.querySelectorAll<HTMLImageElement>(
        ".featuredImage img,.workCard img",
      );
      if (images.length !== works.length) throw Error("掲載数の不一致 " + path);
      for (const width of [1280, 390]) {
        frame.style.width = width + "px";
        void frame.offsetWidth;
        images.forEach((img, i) => {
          const w = works[i];
          const card = img.closest(".featured,.workCard")!;
          if (
            img.dataset.workId !== w.id ||
            card.querySelector("h2")?.textContent !== w.title ||
            card.querySelector("span")?.textContent !== w.statement ||
            (i > 0 && card.querySelector("p")?.textContent !== w.id)
          )
            throw Error("キャプション不一致 " + w.id);
          if (
            frame.contentWindow!.getComputedStyle(img).objectFit !== "contain"
          )
            throw Error("意図しないトリミング " + w.id + " / " + width);
        });
      }
    }
  } finally {
    frame.remove();
  }
}
