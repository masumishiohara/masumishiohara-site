import { defineField, defineType } from "sanity";

/**
 * Publication snapshots are immutable and written only after final owner
 * approval. This schema does not create/publish any records by itself.
 */
export const cmsRelease = defineType({
  name: "cmsRelease", title: "公開版スナップショット（自動生成・編集禁止）",
  type: "document",
  readOnly: true,
  fields: [
    defineField({ name: "format", type: "string", title: "データ形式", readOnly: true }),
    defineField({ name: "catalogJson", type: "text", title: "作品・文章の全公開スナップショット", readOnly: true }),
    defineField({ name: "catalogSha256", type: "string", title: "作品一覧のSHA-256", readOnly: true }),
    defineField({ name: "sourceSha256", type: "string", title: "承認前下書きのSHA-256", readOnly: true }),
    defineField({ name: "projectCount", type: "number", title: "シリーズ数", readOnly: true }),
    defineField({ name: "workCount", type: "number", title: "作品数", readOnly: true }),
    defineField({ name: "createdAt", type: "datetime", title: "公開版作成日時", readOnly: true }),
  ],
  preview: {
    select: {title:"catalogSha256",subtitle:"createdAt"},
    prepare: ({title,subtitle}) => ({
      title: "作品一覧 " + String(title||"").slice(0,12),
      subtitle: subtitle || "作成日時不明",
    }),
  },
});
