import { drafts } from "./i18n/translations";
import rows from "./work-notes-public.json";
import WorkJump from "./WorkJump";
type Props = { notesLocale: string; id?: string; caption?: boolean };
export default function WorkNotes({ notesLocale, id, caption }: Props) {
  const ja = notesLocale === "ja";
  const draft = drafts[notesLocale];
  const labels = ja
    ? ["解説のある22作品", "作品へ移動"]
    : (draft?.jump.slice(0, 2) ?? ["22 works with notes", "Go to work"]);
  if (!id)
    return (
      <WorkJump
        labels={labels}
        items={rows.map((r, i) => ({
          id: "work-" + r.workId.toLowerCase(),
          label: [
            r.workId.slice(-3),
            ja ? r.fruitJa : (draft?.notes[i][0] ?? r.fruitEn),
            ja ? r.varietyJa : r.varietyEn,
          ]
            .filter(Boolean)
            .join(" "),
        }))}
      />
    );
  const r = rows.find((x) => x.workId === id);
  if (!r) return null;
  const i = rows.indexOf(r);
  if (caption)
    return (
      <bdi data-note="caption">
        {ja ? r.captionJa : (draft?.notes[i][1] ?? r.captionEn)}
      </bdi>
    );
  return (
    <>
      <bdi data-note="fruit">
        {ja ? r.fruitJa : (draft?.notes[i][0] ?? r.fruitEn)}
      </bdi>
      <bdi data-note="cultivar">{ja ? r.varietyJa : r.varietyEn}</bdi>
      <bdi data-note="latin" lang="la" dir="ltr">
        {r.scientificNameHtml
          .split(/<\/?i>/)
          .map((s, i) => (i % 2 ? <i key={i}>{s}</i> : s))}
      </bdi>
    </>
  );
}
