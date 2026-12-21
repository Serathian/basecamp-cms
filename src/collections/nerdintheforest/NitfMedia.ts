import type { AccessResult, CollectionConfig } from 'payload'
import admin from '../users/access/admin'
import nitfPublisher from '../users/access/nitfPublisher'
import { hasFieldPassAccess } from '../users/access/fieldPass'
import { getLockedMediaIds } from '@/lib/fieldPass/redaction'

export const NitfMedia: CollectionConfig = {
  slug: 'nitf_media',
  admin: {
    useAsTitle: 'filename',
    group: 'Nerd in the Forest',
  },
  access: {
    read: async ({ req }): Promise<AccessResult> => {
      if (await hasFieldPassAccess(req)) return true
      const lockedMediaIds = await getLockedMediaIds(req)
      if (lockedMediaIds.length > 0) {
        return { id: { not_in: lockedMediaIds } }
      }
      return true
    },
    create: nitfPublisher,
    update: nitfPublisher,
    delete: admin,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
  ],
  upload: {
    staticDir: 'media/nitf_media',
    adminThumbnail: ({ doc }) => {
      const sizes = doc?.sizes as { thumbnail?: { url?: unknown } } | undefined
      const thumbUrl = sizes?.thumbnail?.url
      if (typeof thumbUrl === 'string' && thumbUrl.length > 0) return thumbUrl
      return typeof doc?.url === 'string' && doc.url.length > 0 ? doc.url : null
    },
    imageSizes: [
      {
        name: 'thumbnail',
        width: 400,
        height: undefined,
        position: 'centre',
        formatOptions: {
          format: 'webp',
          options: { quality: 80 },
        },
      },
      {
        name: 'card',
        width: 768,
        height: undefined,
        position: 'centre',
        formatOptions: {
          format: 'webp',
          options: { quality: 82 },
        },
      },
      {
        name: 'tablet',
        width: 1024,
        height: undefined,
        position: 'centre',
        formatOptions: {
          format: 'webp',
          options: { quality: 82 },
        },
      },
      {
        name: 'hero',
        width: 1600,
        height: undefined,
        position: 'centre',
        formatOptions: {
          format: 'webp',
          options: { quality: 85 },
        },
      },
    ],
  },
  timestamps: true,
}
