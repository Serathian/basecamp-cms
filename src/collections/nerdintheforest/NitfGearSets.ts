import type { CollectionConfig } from 'payload'
import admin from '../users/access/admin'
import nitfPublisher from '../users/access/nitfPublisher'

export const NitfGearSets: CollectionConfig = {
  slug: 'nitf_gear_sets',
  admin: {
    useAsTitle: 'name',
    group: 'Nerd in the Forest',
    defaultColumns: ['name', 'category', 'slug'],
  },
  access: {
    read: () => true,
    create: nitfPublisher,
    update: nitfPublisher,
    delete: admin,
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true },
    {
      name: 'category',
      type: 'select',
      required: true,
      options: [
        { label: 'Shelter', value: 'shelter' },
        { label: 'Sleep', value: 'sleep' },
        { label: 'Cook', value: 'cook' },
        { label: 'Water', value: 'water' },
        { label: 'Pack', value: 'pack' },
        { label: 'Apparel', value: 'apparel' },
        { label: 'Navigation & Tools', value: 'navigation_tools' },
        { label: 'Electronics', value: 'electronics' },
        { label: 'Field Repair & Hygiene', value: 'hygiene_repair' },
      ],
    },
    { name: 'spec_note', type: 'text' },
    { name: 'description', type: 'textarea' },
    { name: 'image', type: 'upload', relationTo: 'nitf_media' },
    {
      name: 'items',
      type: 'relationship',
      relationTo: 'nitf_gear_items',
      hasMany: true,
      required: true,
      admin: {
        description: 'Ordered list of gear items belonging to this set',
      },
    },
  ],
  timestamps: true,
}
