import { defineField, defineType } from 'sanity';

export const work = defineType({
  name: 'work',
  title: '作品',
  type: 'document',
  fields: [
    defineField({
      name: 'workId',
      title: '作品ID',
      type: 'string',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'titleEn',
      title: '英語タイトル',
      type: 'string',
    }),
    defineField({
      name: 'titleJa',
      title: '日本語タイトル',
      type: 'string',
    }),
    defineField({
      name: 'commentEn',
      title: '英語コメント',
      type: 'text',
      rows: 4,
    }),
    defineField({
      name: 'commentJa',
      title: '日本語コメント',
      type: 'text',
      rows: 4,
    }),
    defineField({
      name: 'image',
      title: '作品画像',
      type: 'image',
      options: {
        hotspot: true,
      },
    }),
    defineField({
      name: 'series',
      title: '所属シリーズ',
      type: 'reference',
      to: [{ type: 'series' }],
    }),
    defineField({ name: 'seriesSlug', title: 'シリーズ識別子', type: 'string' }),
    defineField({ name: 'sourcePath', title: '既存作品の静的画像パス（移行中）', type: 'string' }),
    defineField({ name: 'originalImageKey', title: '元の画像参照', type: 'string' }),
    defineField({ name: 'imageHash', title: '画像SHA-256', type: 'string' }),
    defineField({ name: 'captionFor', title: 'キャプションと作品の照合ID', type: 'string' }),
    defineField({ name: 'altEn', title: '代替文（英語）', type: 'string' }),
    defineField({ name: 'altJa', title: '代替文（日本語）', type: 'string' }),
    defineField({ name: 'reuse', title: '同じ画像の意図的な再利用', type: 'boolean' }),
    defineField({
      name: 'sortOrder',
      title: '表示順',
      type: 'number',
    }),
    defineField({
      name: 'published',
      title: '公開する',
      type: 'boolean',
      initialValue: true,
    }),
  ],
  preview: {
    select: {
      title: 'titleJa',
      subtitle: 'workId',
      media: 'image',
    },
  },
});
