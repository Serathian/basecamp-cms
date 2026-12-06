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
  },
  timestamps: true,
}
