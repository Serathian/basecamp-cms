import type { CollectionConfig } from 'payload'
import admin from '../users/access/admin'

export const NitfMagicLinks: CollectionConfig = {
  slug: 'nitf_magic_links',
  admin: {
    useAsTitle: 'email',
    group: 'Nerd in the Forest',
    defaultColumns: ['email', 'expires_at', 'consumed_at', 'createdAt'],
  },
  access: {
    read: admin,
    create: admin,
    update: admin,
    delete: admin,
  },
  fields: [
    {
      name: 'email',
      type: 'email',
      required: true,
      index: true,
    },
    {
      name: 'token_hash',
      type: 'text',
      required: true,
      unique: true,
    },
    {
      name: 'membership',
      type: 'relationship',
      relationTo: 'nitf_field_passes',
    },
    {
      name: 'expires_at',
      type: 'date',
      required: true,
    },
    {
      name: 'consumed_at',
      type: 'date',
    },
    {
      name: 'redirect_to',
      type: 'text',
    },
  ],
  timestamps: true,
}
