import type { CollectionConfig } from 'payload'
import admin from '../users/access/admin'
import nitfPublisher from '../users/access/nitfPublisher'

export const NitfMedia: CollectionConfig = {
  slug: 'nitf_media',
  admin: {
    useAsTitle: 'filename',
    group: 'Nerd in the Forest',
  },
  access: {
    read: () => true,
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
