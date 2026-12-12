import { clampPosition, draftKey, imageSelector, sameTarget, verifyTarget, type SavedPhotoDraft } from "../drafts";

export type Snapshot = { html: string; origin: string; live: boolean; pageHash?: string; fallbackReason?: string };
const allowed = new Set("header nav main section article footer a div h1 h2 h3 h4 p span strong em br img style".split(" "));

// 公開ページの静的な本文・スタイルだけを複製する。取得した HTML をそのまま実行しない。
export function snapshot(html: string, origin: string, live: boolean): Snapshot {
  if (live && !["https://www.masumishiohara.com", "https://masumishiohara.com"].includes(origin)) throw Error();
  const template = document.createElement("template");
  template.innerHTML = html;
  const root = template.content;
  root.querySelectorAll("script, noscript").forEach(node => node.remove());
  const main = root.querySelector("main");
  const sheets = Array.from(root.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'));
  if (!main || !main.querySelector("img") || !sheets.length) throw Error();
  const asset = (path: string, prefix: string) => {
    const url = new URL(path, origin);
    if (url.origin !== origin || !url.pathname.startsWith(prefix)) throw Error();
    return url.href;
  };
  const css = sheets.map(sheet => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = asset(sheet.getAttribute("href") || "", "/_next/static/");
    if (!live && process.env.NODE_ENV === "development") link.href = link.href.replace(/\?v=\d+$/, "");
    return link.outerHTML;
  }).join("");
  const body = Array.from(root.querySelectorAll("header,main,footer"))
    .filter(el => !el.parentElement?.closest("header,main,footer"))
    .map(el => {
      for (const node of [el, ...Array.from(el.querySelectorAll("*"))]) {
        if (!allowed.has(node.localName) || node.namespaceURI !== "http://www.w3.org/1999/xhtml") throw Error();
        // React が初期 HTML の style 内でエスケープしたフォント名を、描画後の指定に戻す。
        if (node.localName === "style") node.textContent = node.textContent?.replace(/&quot;/g, '"') || "";
        for (const {name, value} of Array.from(node.attributes)) {
          if (name === "src" && node.localName === "img") {
            node.setAttribute(name, asset(value, "/gallery/"));
            continue;
          }
          if (name === "href" && node.localName === "a") node.setAttribute("data-link", value);
          else if (/^(class|id|alt|aria-label|aria-labelledby|data-editor-(slot|series|asset))$/.test(name)) continue;
          node.removeAttribute(name);
        }
      }
      return el.outerHTML;
    }).join("");
  const policy = `default-src 'none'; style-src 'unsafe-inline' ${origin}; img-src ${origin} blob:; font-src ${origin}; base-uri 'none'; form-action 'none'`;
  return { origin, live, html: `<!doctype html><html lang="en"><head>
    <meta http-equiv="Content-Security-Policy" content="${policy}">${css}
    <style>html{scroll-behavior:auto!important;scrollbar-width:none}::-webkit-scrollbar{display:none}</style>
    </head><body inert>${body}</body></html>` };
}

// 公開版には試作ブランチの data-editor 属性がない。セクションと作品リンクで場所を特定する。
function identify(img: HTMLImageElement, path: string, live: boolean) {
  const link = img.closest("a")?.getAttribute("data-link");
  const slug = link?.match(/^\/works\/([a-z0-9-]+)$/)?.[1];
  if (!slug) return;
  const section = img.closest("section");
  let slot: string | undefined;
  if (path === "/") {
    switch (section?.getAttribute("aria-labelledby")) {
      case "home-title": slot = "home-hero"; break;
      case "featured-series-title": slot = "home-series-" + slug; break;
      case "material-title": slot = "home-material-canvas"; break;
      case "signature-title": slot = "home-signature-vellum"; break;
    }
  } else if (section?.matches(".seriesGrid") && img.closest("article.seriesCard")) {
    slot = "works-index-series-" + slug;
  }
  if (!slot) return;
  const data = img.dataset;
  if (live && !img.matches("[data-editor-slot],[data-editor-series],[data-editor-asset]")) {
    data.editorSlot = slot;
    data.editorSeries = slug;
    data.editorAsset = new URL(img.src).pathname;
  }
  return data.editorSlot === slot && data.editorSeries === slug;
}

export function validFile(file: Blob) {
  return file instanceof Blob && file.size > 0 && file.size <= 100 * 1024 * 1024 &&
    /^image\/(jpeg|png|webp|avif)$/.test(file.type);
}

export function validMetadata(draft: SavedPhotoDraft) {
  return typeof draft.name === "string" && !!draft.name.trim() && !/blob:|data:/i.test(draft.name) &&
    typeof draft.savedAt === "string" && Number.isFinite(Date.parse(draft.savedAt)) &&
    typeof draft.paddingColor === "string" && /^#[0-9a-fA-F]{6}$/.test(draft.paddingColor) &&
    [draft.fitPercent, draft.offsetX, draft.offsetY].every(Number.isFinite) &&
    Math.abs(draft.offsetX) <= 0.5 && Math.abs(draft.offsetY) <= 0.5 &&
    draft.fitPercent >= 25 && draft.fitPercent <= 200;
}

export function matches(doc: Document, path: string, source: Snapshot, drafts: SavedPhotoDraft[]) {
  const images = Array.from(doc.querySelectorAll<HTMLImageElement>(imageSelector));
  const known = images.map(img => identify(img, path, source.live));
  return images.flatMap((img, i) => {
    if (!known[i]) return [];
    const target = verifyTarget(path, img, source.origin);
    if (!target?.verified) return [];
    const key = draftKey(path, { index: i + 1, src: location.origin + target.assetPath });
    const draft = drafts.find(item => item.key === key);
    if (!draft || !sameTarget(target, draft.sourceTarget) ||
        drafts.filter(item => item.sourceTarget?.slotId === target.slotId).length !== 1 ||
        !validMetadata(draft) ||
        !validFile(draft.file)) return [];
    return [{ img, draft, target }];
  });
}

// 元の img を残し、枠の内側だけを覆う。ページのレイアウトや額装には手を加えない。
export async function place(img: HTMLImageElement, draft: SavedPhotoDraft, url: string) {
  const doc = img.ownerDocument;
  const photo = doc.createElement("img");
  photo.src = url;
  await photo.decode();
  const rect = img.getBoundingClientRect();
  const { width, height } = rect;
  const view = doc.defaultView!;
  const border = view.getComputedStyle(img);
  const box = doc.createElement("div");
  const top = rect.top + view.scrollY;
  box.dataset.comparisonSlot = draft.sourceTarget!.slotId;
  Object.assign(box.style, {
    position: "absolute", top: top + "px", left: rect.left + view.scrollX + "px",
    width: width + "px", height: height + "px", overflow: "hidden", zIndex: "1",
    backgroundColor: draft.paddingColor, borderRadius: border.borderRadius,
    clipPath: `inset(${border.borderTopWidth} ${border.borderRightWidth} ${border.borderBottomWidth} ${border.borderLeftWidth})`,
  });
  const size = draft.fitPercent + "%";
  const [x, y] = clampPosition(rect, photo, draft.fitPercent, draft.offsetX * width, draft.offsetY * height);
  Object.assign(photo.style, {
    display: "block", position: "absolute", top: "50%", left: "50%", width: size, height: size,
    maxWidth: "none", maxHeight: "none", objectFit: "contain", border: "none", filter: "none",
    transform: `translate(-50%, -50%) translate(${x}px, ${y}px)`,
  });
  box.append(photo);
  doc.body.append(box);
  return { top: top + height / 2, name: draft.name, id: box.dataset.comparisonSlot, url, original: img.src };
}
