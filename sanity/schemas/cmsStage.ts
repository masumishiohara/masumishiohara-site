import { defineField, defineType } from 'sanity';

// Staging-only audit record. The actual site never reads this document type.
// The snapshot supports an explicit rollback of the rehearsal dataset.
export const cmsStage = defineType({
  name: 'cmsStage',
  title: 'CMS移行テスト履歴（公開用ではありません）',
  type: 'document',
  fields: [
    defineField({ name: 'batchId', title: '操作ID', type: 'string', readOnly: true }),
    defineField({ name: 'createdAt', title: '保存日時', type: 'datetime', readOnly: true }),
    defineField({ name: 'catalogJson', title: 'カタログJSON（復元用）', type: 'text', readOnly: true }),
    defineField({ name: 'imageMapJson', title: '画像の参照（復元用）', type: 'text', readOnly: true }),
    defineField({ name: 'fingerprint', title: 'SHA-256', type: 'string', readOnly: true }),
    defineField({ name: 'projectCount', title: '系列数', type: 'number', readOnly: true }),
    defineField({ name: 'workCount', title: '作品数', type: 'number', readOnly: true }),
    defineField({ name: 'previousBatchId', title: '直前の版', type: 'string', readOnly: true }),
    defineField({ name: 'publishedAt', title: 'テスト公開日時', type: 'datetime', readOnly: true }),
  ],
  preview: {
    select: { title: 'batchId', subtitle: 'createdAt' },
  },
});
