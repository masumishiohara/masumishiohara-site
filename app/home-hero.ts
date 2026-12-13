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

// This arrangement is a review-only proposal until the PR is explicitly approved.
export const approvedHomeHero: ApprovedHero | null = {
  src: "/gallery/home-hero-proposals/grape-8-79ec8569.jpg",
  alt: "Three vertically arranged grape cluster compositions on a black ground, by Masumi Shiohara",
  naturalWidth: 2000,
  naturalHeight: 2667,
  positionVersion: 2,
  fitPercent: 200,
  offsetX: -15.9,
  offsetY: -22.9,
  paddingColor: "#000000",
  ratio: "3 / 4",
  fit: "contain",
};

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
