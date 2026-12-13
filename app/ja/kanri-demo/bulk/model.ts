import { workSeries } from "../../../work-series-data";

export type EditorWork = {
  id: string;
  image: string;
  titleEn: string;
  titleJa: string;
  captionEn: string;
  captionJa: string;
  hidden: boolean;
  /** Browser-only attachment: never sent to Production by this editor. */
  file?: Blob;
  fileName?: string;
};

export type EditorSeries = {
  slug: string;
  code: string;
  titleEn: string;
  titleJa: string;
  statementEn: string;
  statementJa: string;
  works: EditorWork[];
};

export type EditorState = { version: 1; series: EditorSeries[] };
export type UploadResult = { state: EditorState; added: number; replaced: number; errors: string[] };
export type UploadMode = "add" | "match";

export function initialEditorState(): EditorState {
  return {
    version: 1,
    series: workSeries.map((series) => ({
      slug: series.slug,
      code: series.code,
      titleEn: series.title,
      titleJa: series.jp,
      statementEn: series.statement,
      statementJa: "",
      works: series.works.map((work) => ({
        id: work.id,
        image: work.image,
        titleEn: work.title,
        titleJa: "",
        captionEn: work.statement,
        captionJa: "",
        hidden: false,
      })),
    })),
  };
}

export function countWorks(state: EditorState) {
  return state.series.reduce((sum, series) => sum + series.works.length, 0);
}

export function nextWorkId(series: EditorSeries) {
  let next = Math.max(0, ...series.works
    .map((work) => Number(work.id.match(/-(\d+)$/)?.[1] ?? 0))
    .filter(Number.isFinite)) + 1;
  while (series.works.some((work) => work.id === `${series.code}-${String(next).padStart(3, "0")}`)) next++;
  return `${series.code}-${String(next).padStart(3, "0")}`;
}

export function addSeries(state: EditorState, titleJa: string, titleEn: string) {
  const ja = titleJa.trim();
  const en = titleEn.trim();
  if (!ja || !en) throw Error("日本語名と英語名の両方を入力してください。");
  const n = Math.max(0, ...state.series.map((item) =>
    Number(item.code.match(/^MS-N(\d+)$/)?.[1] ?? 0))) + 1;
  const code = "MS-N" + String(n).padStart(2, "0");
  const slug = "new-series-" + n;
  return {
    state: {
      ...state,
      series: [...state.series, {
        slug, code, titleJa: ja, titleEn: en, statementJa: "", statementEn: "", works: [],
      }],
    },
    slug,
  };
}

export function updateWork(
  state: EditorState,
  seriesSlug: string,
  workId: string,
  fields: Partial<Pick<EditorWork, "titleEn" | "titleJa" | "captionEn" | "captionJa" | "hidden">>,
): EditorState {
  return {
    ...state,
    series: state.series.map((series) => series.slug !== seriesSlug ? series : ({
      ...series,
      works: series.works.map((work) => work.id === workId ? { ...work, ...fields } : work),
    })),
  };
}

export function moveSelected(state: EditorState, fromSlug: string, toSlug: string, ids: Set<string>): EditorState {
  if (fromSlug === toSlug) return state;
  const origin = state.series.find((series) => series.slug === fromSlug);
  const destination = state.series.find((series) => series.slug === toSlug);
  if (!origin || !destination) throw Error("移動先のシリーズが見つかりません。");
  const picked = origin.works.filter((work) => ids.has(work.id));
  const used = new Set(destination.works.map((work) => work.id));
  let next = Math.max(0, ...destination.works
    .map((work) => Number(work.id.match(/-(\d+)$/)?.[1] ?? 0))
    .filter(Number.isFinite)) + 1;
  const incoming = picked.map((work) => {
    let id = work.id;
    if (used.has(id)) {
      do { id = `${destination.code}-${String(next++).padStart(3, "0")}`; }
      while (used.has(id));
    }
    used.add(id);
    return { ...work, id };
  });
  return { ...state, series: state.series.map((series) =>
    series.slug === fromSlug ? { ...series, works: series.works.filter((work) => !ids.has(work.id)) } :
    series.slug === toSlug ? { ...series, works: [...series.works, ...incoming] } : series) };
}

export function shiftSelected(state: EditorState, slug: string, ids: Set<string>, step: -1 | 1): EditorState {
  return { ...state, series: state.series.map((series) => {
    if (series.slug !== slug) return series;
    const works = [...series.works];
    const start = step === -1 ? 1 : works.length - 2;
    for (let i = start; step === -1 ? i < works.length : i >= 0; i -= step) {
      const other = i + step;
      if (other < 0 || other >= works.length) continue;
      if (ids.has(works[i].id) && !ids.has(works[other].id)) {
        [works[i], works[other]] = [works[other], works[i]];
      }
    }
    return { ...series, works };
  }) };
}

export function stageFiles(
  state: EditorState, slug: string, files: File[], mode: UploadMode,
): UploadResult {
  const series = state.series.find((item) => item.slug === slug);
  if (!series) throw Error("シリーズが見つかりません。");
  const works = [...series.works];
  const errors: string[] = [];
  let added = 0;
  let replaced = 0;
  const seen = new Set<string>();
  for (const file of files) {
    const filename = file.name.toLowerCase();
    if (seen.has(filename)) { errors.push(file.name + ": 同一名ファイルが重複しています。"); continue; }
    seen.add(filename);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !file.size || file.size > 32 * 1024 * 1024) {
      errors.push(file.name + ": 32MB以内のJPEG・PNG・WebPを指定してください。");
      continue;
    }
    if (mode === "add" && works.some((work) => work.fileName?.toLowerCase() === filename)) {
      errors.push(file.name + ": すでにこのシリーズの下書きへ登録済みです。");
      continue;
    }
    const basename = file.name.replace(/\.[^.]+$/, "").toLowerCase();
    const candidates = mode === "match" ? works.reduce<number[]>((indices, work, index) => {
      if (work.id.toLowerCase() === basename ||
          (work.image.split("/").at(-1) ?? "").toLowerCase() === filename) {
        indices.push(index);
      }
      return indices;
    }, []) : [];
    if (mode === "match" && candidates.length !== 1) {
      errors.push(file.name + (candidates.length === 0
        ? ": 対応する作品IDがありません。変更しませんでした。"
        : ": 複数の作品に一致しました。誤置換を避けるため変更しませんでした。"));
      continue;
    }
    const existing = candidates[0] ?? -1;
    if (existing >= 0) {
      works[existing] = { ...works[existing], file, fileName: file.name };
      replaced++;
    } else {
      const id = nextWorkId({ ...series, works });
      works.push({
        id, image: "", file, fileName: file.name,
        titleEn: file.name.replace(/\.[^.]+$/, ""), titleJa: "",
        captionEn: "", captionJa: "", hidden: false,
      });
      added++;
    }
  }
  return { state: { ...state, series: state.series.map((item) =>
    item.slug === slug ? { ...item, works } : item) }, added, replaced, errors };
}

/**
 * Spreadsheet paste: columns workId, titleJa, titleEn, captionJa, captionEn.
 * Empty cells leave existing content unchanged, never clear published values.
 */
export function applyCaptionTsv(state: EditorState, input: string) {
  const rows = input.replace(/\r/g, "").split("\n").filter((line) => line.trim());
  const errors: string[] = [];
  let changed = 0;
  const seen = new Set<string>();
  const series = state.series.map((item) => ({ ...item, works: item.works.map((work) => ({ ...work })) }));
  for (const [i, row] of rows.entries()) {
    const cols = row.split("\t");
    const id = cols[0]?.trim() ?? "";
    if (i === 0 && id.toLowerCase() === "workid") continue;
    if (!id || cols.length > 5) { errors.push((i + 1) + "行: 作品IDか列数が不正です。"); continue; }
    if (seen.has(id)) { errors.push((i + 1) + "行: 同じ作品IDが重複しています。"); continue; }
    seen.add(id);
    const matches = series.flatMap((item) => item.works.filter((work) => work.id === id));
    if (matches.length !== 1) { errors.push((i + 1) + "行: 作品ID " + id + " を一意に特定できません。"); continue; }
    const target = matches[0];
    (["titleJa", "titleEn", "captionJa", "captionEn"] as const).forEach((field, col) => {
      const value = cols[col + 1]?.trim();
      if (value !== undefined && value !== "") target[field] = value;
    });
    changed++;
  }
  return { state: { ...state, series }, changed, errors };
}

/**
 * Cross-series replacement is matched ONLY by the unique workId, not a generic
 * filename like 001.jpg (which occurs in many series). This lets owners select
 * 100+ photographs spanning different series without risking mismatches.
 */
export function stageFilesAcrossSeries(state: EditorState, files: File[]): UploadResult {
  const series = state.series.map((group) => ({ ...group, works: [...group.works] }));
  const locations = new Map<string, Array<{ seriesIndex: number; workIndex: number }>>();
  series.forEach((group, seriesIndex) => group.works.forEach((work, workIndex) => {
    const key = work.id.toLowerCase();
    locations.set(key, [...(locations.get(key) || []), { seriesIndex, workIndex }]);
  }));
  const errors: string[] = [];
  const seen = new Set<string>();
  let replaced = 0;
  for (const file of files) {
    const name = file.name.toLowerCase();
    const id = name.replace(/\.[^.]+$/, "");
    if (seen.has(id)) {
      errors.push(file.name + ": 同じ作品IDを持つファイルが複数あります。");
      continue;
    }
    seen.add(id);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) ||
        !file.size || file.size > 32 * 1024 * 1024) {
      errors.push(file.name + ": 32MB以内のJPEG・PNG・WebPを指定してください。");
      continue;
    }
    const matches = locations.get(id) || [];
    if (matches.length !== 1) {
      errors.push(file.name + (matches.length === 0
        ? ": 全シリーズに対応する作品IDがありません。"
        : ": 作品IDが重複しています。安全のため差し替えません。"));
      continue;
    }
    const { seriesIndex, workIndex } = matches[0];
    const work = series[seriesIndex].works[workIndex];
    series[seriesIndex].works[workIndex] = { ...work, file, fileName: file.name };
    replaced++;
  }
  return { state: { ...state, series }, added: 0, replaced, errors };
}
