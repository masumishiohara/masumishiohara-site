import { defineField, defineType } from "sanity";

/**
 * The sole release selector; atomic changes permit instant rollback without
 * in-place rewriting hundreds of public work documents.
 */
export const cmsLivePointer = defineType({
  name: "cmsLivePointer",
  title: "公開版の指示（自動生成・編集禁止）",
  type: "document",
  readOnly: true,
  fields: [
    defineField({ name: "releaseId", type: "string", title: "現在の公開版ID", readOnly: true }),
    defineField({ name: "previousReleaseId", type: "string", title: "直前の公開版ID", readOnly: true }),
    defineField({ name: "updatedAt", type: "datetime", title: "切替日時", readOnly: true }),
  ],
  preview: {
    select: { title:"releaseId", subtitle:"updatedAt" },
    prepare: ({title,subtitle}) => ({
      title: "現在の公開版 " + String(title||"既存静的版").slice(-18),
      subtitle: subtitle || "未切替",
    }),
  },
});
