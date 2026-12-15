import { originalUrlPattern } from "../../../../../lib/cms/original-url";
import {
  approvedHomeHero as approved,
  frameStyle,
  photoStyle,
} from "../../../../home-hero";
import {
  clampOffset,
  panLimit,
  series,
  slotId,
  type SavedPhotoDraft,
} from "../drafts";
const allowed = new Set(
  "header nav main section article footer a div h1 h2 h3 h4 p span strong em br img style small ul li".split(
    " ",
  ),
);

// 公開ページの静的な本文・スタイルだけを複製する。取得した HTML をそのまま実行しない。
export function snapshot(html: string, portfolio = false) {
  const origin = location.origin;
  const template = document.createElement("template");
  template.innerHTML = html;
  const root = template.content;
  root.querySelectorAll("script, noscript").forEach((node) => node.remove());
  const main = root.querySelector("main");
  const sheets = Array.from(
    root.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
  );
  if (!main || (!portfolio && !main.querySelector("img")) || !sheets.length)
    throw Error();
  const asset = (path: string, prefix: string) => {
    const url = new URL(path, origin);
    if (url.origin !== origin || !url.pathname.startsWith(prefix))
      throw Error();
    return url.href;
  };
  const css = sheets
    .map((sheet) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = asset(sheet.getAttribute("href") || "", "/_next/static/");
      if (process.env.NODE_ENV === "development")
        link.href = link.href.replace(/\?v=\d+$/, "");
      return link.outerHTML;
    })
    .join("");
  const body = Array.from(root.querySelectorAll("header,main,footer"))
    .filter((el) => !el.parentElement?.closest("header,main,footer"))
    .map((el) => {
      for (const node of [el, ...Array.from(el.querySelectorAll("*"))]) {
        if (
          !allowed.has(node.localName) ||
          node.namespaceURI !== "http://www.w3.org/1999/xhtml"
        )
          throw Error();
        // React が初期 HTML の style 内でエスケープしたフォント名を、描画後の指定に戻す。
        if (node.localName === "style")
          node.textContent = node.textContent?.replace(/&quot;/g, '"') || "";
        for (const { name, value } of Array.from(node.attributes)) {
          if (name === "src" && node.localName === "img") {
            // A published series may now contain immutable Sanity originals.
            // Permit only this project's exact asset paths in portfolio mode.
            node.setAttribute(name, portfolio && originalUrlPattern.test(value)
              ? value : asset(value, "/gallery/"));
            continue;
          }
          if (name === "href" && node.localName === "a")
            node.setAttribute("data-link", value);
          else if (
            /^(class|id|alt|aria-label|aria-labelledby|data-editor-(slot|series|asset))$/.test(
              name,
            )
          )
            continue;
          node.removeAttribute(name);
        }
      }
      return el.outerHTML;
    })
    .join("");
  const policy = `default-src 'none'; style-src 'unsafe-inline' ${origin}; img-src ${origin} blob:${portfolio ? " https://cdn.sanity.io/images/2jvxj72p/production/" : ""}; font-src ${origin}; base-uri 'none'; form-action 'none'`;
  return `<!doctype html><html lang="en"><head>
    <meta http-equiv="Content-Security-Policy" content="${policy}">${css}
    <style>html{overflow:${portfolio ? "auto" : "hidden"};scroll-behavior:auto!important;scrollbar-width:none}::-webkit-scrollbar{display:none}</style>
    </head><body>${body}</body></html>`;
}

export function verifyTarget(doc: Document) {
  const candidates = doc.querySelectorAll<HTMLImageElement>(
    'main section[aria-labelledby="home-title"] img',
  );
  const img = candidates[0];
  if (
    candidates.length !== 1 ||
    img.closest("a")?.dataset.link !== "/works/" + series.slug ||
    img.src !== location.origin + (approved?.src ?? series.heroImage) ||
    img.currentSrc !== img.src ||
    Array.from(doc.images).some((item) => !item.naturalWidth) ||
    Array.from(
      doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
    ).some((link) => !link.sheet)
  ) {
    throw Error("トップページの画像・掲載箇所・スタイルを確認できません。");
  }
  img.draggable = false;
  const target = approved ? img.parentElement! : img;
  if (approved) {
    if (target.tagName !== "SPAN") throw Error("作品枠を確認できません。");
    // snapshot strips inline styles. Reapply only the build's approved values.
    Object.assign(target.style, frameStyle(approved));
    Object.assign(
      img.style,
      photoStyle(approved, approved.naturalWidth, approved.naturalHeight),
    );
  }
  target.dataset.editorSlot = slotId;
  return target;
}

// 元の img を残し、額の内側だけに重ねる。余白部分でも枠がドラッグを受け取る。
export function place(img: HTMLElement, photo: HTMLImageElement) {
  const doc = img.ownerDocument;
  const box = doc.createElement("span");
  box.dataset.comparisonSlot = slotId;
  box.className = img.className;
  box.style.pointerEvents = "none";
  img.style.display = "none";
  img.after(box);
  photo.draggable = false;
  box.append(photo);
  return box;
}

export function position(box: HTMLElement, draft: SavedPhotoDraft) {
  const photo = box.querySelector("img")!;
  Object.assign(box.style, frameStyle(draft));
  Object.assign(
    photo.style,
    photoStyle(draft, photo.naturalWidth, photo.naturalHeight),
  );
  const rect = box.getBoundingClientRect();
  const width = rect.width - 2 * box.clientLeft;
  const height = rect.height - 2 * box.clientTop;
  return { width, height, offsetX: draft.offsetX, offsetY: draft.offsetY };
}

type Pan = ReturnType<typeof position>;
type Change = (offsets: Pick<Pan, "offsetX" | "offsetY">) => void;
// iframe 内の client 座標は既に縮小前の CSS px。枠の内寸を基準に移動する。
export function enablePan(
  box: HTMLElement,
  current: () => Pan,
  change: Change,
) {
  let start: (Pan & { id: number; x: number; y: number }) | undefined;
  box.tabIndex = 0;
  box.setAttribute("aria-label", "写真の位置を矢印キーで調整");
  Object.assign(box.style, {
    touchAction: "none",
    userSelect: "none",
    cursor: "grab",
  });
  box.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || start) return;
    e.preventDefault();
    box.focus({ preventScroll: true });
    box.setPointerCapture(e.pointerId);
    start = { ...current(), id: e.pointerId, x: e.clientX, y: e.clientY };
    box.style.cursor = "grabbing";
  };
  box.onpointermove = (e) => {
    if (!start || e.pointerId !== start.id) return;
    const { width, height, x, y, offsetX, offsetY } = start;
    const nextX = clampOffset(offsetX + (100 * (e.clientX - x)) / width);
    const nextY = clampOffset(offsetY + (100 * (e.clientY - y)) / height);
    // 上限を超えた距離を持ち越さず、向きを戻した瞬間から各軸を動かす。
    if (Math.abs(nextX) === panLimit) {
      start.x = e.clientX;
      start.offsetX = nextX;
    }
    if (Math.abs(nextY) === panLimit) {
      start.y = e.clientY;
      start.offsetY = nextY;
    }
    if (nextX !== current().offsetX || nextY !== current().offsetY)
      change({ offsetX: nextX, offsetY: nextY });
  };
  box.onlostpointercapture = () => {
    start = undefined;
    box.style.cursor = "grab";
  };
  box.onkeydown = (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
      return;
    e.preventDefault();
    const { offsetX, offsetY } = current();
    const step = e.shiftKey ? 0.1 : 1;
    const x = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
    const y = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
    change({
      offsetX: clampOffset(offsetX + x * step),
      offsetY: clampOffset(offsetY + y * step),
    });
  };
}
