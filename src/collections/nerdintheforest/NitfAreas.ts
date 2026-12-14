import type { CollectionAfterReadHook, CollectionConfig } from 'payload'
import admin from '../users/access/admin'
import nitfPublisher from '../users/access/nitfPublisher'
import { resolveFieldPassAccess } from '@/lib/fieldPass/session'
import { getLockedCountsByArea } from '@/lib/fieldPass/redaction'

const attachLockedCount: CollectionAfterReadHook = async ({ doc, req }) => {
  if (!doc || doc.id == null) return doc
  const access = await resolveFieldPassAccess(req)
  if (access.hasAccess) {
    doc.locked_count = 0
    return doc
  }
  const counts = await getLockedCountsByArea(req)
  doc.locked_count = counts.get(Number(doc.id)) ?? 0
  return doc
}

export const NitfAreas: CollectionConfig = {
  slug: 'nitf_areas',
  admin: {
    useAsTitle: 'name',
    group: 'Nerd in the Forest',
    defaultColumns: ['name', 'slug', 'country'],
  },
  access: {
    read: () => true,
    create: nitfPublisher,
    update: nitfPublisher,
    delete: admin,
  },
  hooks: {
    afterRead: [attachLockedCount],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true },
    { name: 'country', type: 'text', required: true },
    { name: 'description', type: 'textarea' },
    { name: 'center_latitude', type: 'number', required: true },
    { name: 'center_longitude', type: 'number', required: true },
    { name: 'default_zoom', type: 'number', defaultValue: 10 },
    { name: 'hero_image', type: 'upload', relationTo: 'nitf_media' },
    {
      name: 'locked_count',
      type: 'number',
      virtual: true,
      admin: {
        readOnly: true,
        description: 'Aggregated number of Field Pass locations in this area hidden from the caller',
      },
    },
  ],
  timestamps: true,
}
