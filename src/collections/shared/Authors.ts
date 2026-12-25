import type { CollectionConfig } from 'payload'
import admin from '../users/access/admin'

export const Authors: CollectionConfig = {
  slug: 'authors',
  admin: {
    useAsTitle: 'name',
    group: 'Admin',
  },
  access: {
    read: () => true,
    create: admin,
    update: admin,
    delete: admin,
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true },
    { name: 'bio', type: 'textarea' },
    { name: 'avatar', type: 'upload', relationTo: 'jr_media' },
    {
      name: 'sites',
      type: 'select',
      hasMany: true,
      options: [
        { label: 'jake-reddy.com', value: 'jake-reddy' },
        { label: 'nerdintheforest.com', value: 'nerdintheforest' },
        { label: 'reddyontheroad.com', value: 'reddyontheroad' },
      ],
    },
  ],
}
