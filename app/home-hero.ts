// The public page only uses settings explicitly included in a reviewed build.
// A browser draft never selects a public photo.
export type Framing = {
  positionVersion: 2;
  fitPercent: number;
  offsetX: number;
  offsetY: number;
  paddingColor: string;
  ratio: string;
  fit: "contain" | "cover";
};

export type ApprovedHero = Framing & {
  src: string;
  alt: string;
  naturalWidth: number;
  naturalHeight: number;
};

export const approvedHomeHero: ApprovedHero | null = null;

export function frameStyle(settings: Framing) {
  return {
    position: "relative",
    overflow: "hidden",
    containerType: "size",
    aspectRatio: settings.ratio,
    backgroundColor: settings.paddingColor,
  } as const;
}

// Use the frame's content box. Its border makes the inner ratio slightly
// different from the selected outer aspect ratio. Height follows the original.
export function photoStyle(
  settings: Framing,
  naturalWidth: number,
  naturalHeight: number,
) {
  const fit = settings.fit === "contain" ? "min" : "max";
  const zoom = settings.fitPercent;
  return {
    position: "absolute",
    pointerEvents: "none",
    maxWidth: "none",
    maxHeight: "none",
    width: `${fit}(${zoom}cqw, ${(zoom * naturalWidth) / naturalHeight}cqh)`,
    height: "auto",
    left: 50 + settings.offsetX + "%",
    top: 50 + settings.offsetY + "%",
    transform: "translate(-50%, -50%)",
  } as const;
}
