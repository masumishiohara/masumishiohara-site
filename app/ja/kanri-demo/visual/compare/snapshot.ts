import { series, slotId, type SavedPhotoDraft } from "../drafts";
const allowed = new Set(
  "header nav main section article footer a div h1 h2 h3 h4 p span strong em br img style".split(
    " ",
  ),
);

// 公開ページの静的な本文・スタイルだけを複製する。取得した HTML をそのまま実行しない。
export function snapshot(html: string) {
  const origin = location.origin;
  const template = document.createElement("template");
  template.innerHTML = html;
  const root = template.content;
  root.querySelectorAll("script, noscript").forEach((node) => node.remove());
  const main = root.querySelector("main");
  const sheets = Array.from(
    root.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
  );
  if (!main || !main.querySelector("img") || !sheets.length) throw Error();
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
            node.setAttribute(name, asset(value, "/gallery/"));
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
  const policy = `default-src 'none'; style-src 'unsafe-inline' ${origin}; img-src ${origin} blob:; font-src ${origin}; base-uri 'none'; form-action 'none'`;
  return `<!doctype html><html lang="en"><head>
    <meta http-equiv="Content-Security-Policy" content="${policy}">${css}
    <style>html{overflow:hidden;scroll-behavior:auto!important;scrollbar-width:none}::-webkit-scrollbar{display:none}</style>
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
    img.src !== location.origin + series.heroImage ||
    img.currentSrc !== img.src ||
    Array.from(doc.images).some((item) => !item.naturalWidth) ||
    Array.from(
      doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
    ).some((link) => !link.sheet)
  ) {
    throw Error("トップページの画像・掲載箇所・スタイルを確認できません。");
  }
  img.dataset.editorSlot = slotId;
  return img;
}

// 元の img を残し、額の内側だけに重ねる。移動量は各端末の余白・はみ出し幅に対する割合。
export function place(img: HTMLImageElement, photo: HTMLImageElement) {
  const doc = img.ownerDocument;
  const box = doc.createElement("span");
  box.dataset.comparisonSlot = slotId;
  box.className = img.className;
  Object.assign(box.style, {
    position: "relative",
    overflow: "hidden",

    pointerEvents: "none",
  });
  img.style.display = "none";
  img.after(box);
  photo.draggable = false;
  Object.assign(photo.style, {
    position: "absolute",
    maxWidth: "none",
    maxHeight: "none",
    pointerEvents: "none",
  });
  box.append(photo);
  return box;
}

export function position(box: HTMLElement, draft: SavedPhotoDraft) {
  const photo = box.querySelector("img")!;
  box.style.backgroundColor = draft.paddingColor;
  box.style.aspectRatio = draft.ratio;
  const rect = box.getBoundingClientRect();
  const width = rect.width - 2 * box.clientLeft;
  const height = rect.height - 2 * box.clientTop;
  const fit = draft.fit === "contain" ? Math.min : Math.max;
  const scale =
    (fit(width / photo.naturalWidth, height / photo.naturalHeight) *
      draft.fitPercent) /
    100;
  const w = photo.naturalWidth * scale,
    h = photo.naturalHeight * scale;
  const dx = width - w,
    dy = height - h;
  Object.assign(photo.style, {
    width: w + "px",
    height: h + "px",
    left: (dx * (50 + draft.offsetX)) / 100 + "px",
    top: (dy * (50 + draft.offsetY)) / 100 + "px",
  });
  return { dx, dy, offsetX: draft.offsetX, offsetY: draft.offsetY };
}

type Pan = ReturnType<typeof position>;
type Change = (offsets: Pick<Pan, "offsetX" | "offsetY">) => void;
const clamp = (n: number) =>
  Math.max(-50, Math.min(50, Math.round(n * 10) / 10));

// iframe 内の client 座標は既に縮小前の CSS px。余白と見切れで移動量の符号が逆になる。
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
    const { dx, dy, x, y, offsetX, offsetY } = start;
    const nextX =
      Math.abs(dx) < 0.01
        ? offsetX
        : clamp(offsetX + (100 * (e.clientX - x)) / dx);
    const nextY =
      Math.abs(dy) < 0.01
        ? offsetY
        : clamp(offsetY + (100 * (e.clientY - y)) / dy);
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
    const { dx, dy, offsetX, offsetY } = current();
    const x = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
    const y = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
    change({
      offsetX: clamp(offsetX + x * Math.sign(dx)),
      offsetY: clamp(offsetY + y * Math.sign(dy)),
    });
  };
}
