import type { CollectionBeforeValidateHook, CollectionConfig } from 'payload'
import admin from '../users/access/admin'
import nitfPublisher from '../users/access/nitfPublisher'

export function slugifyGearType(name: unknown): string {
  if (typeof name !== 'string') return ''
  return name
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const populateGearTypeSlug: CollectionBeforeValidateHook = ({ data, originalDoc }) => {
  if (!data) return data
  if (typeof data.name === 'string') {
    data.name = data.name.trim()
  }
  const existingSlug = typeof data.slug === 'string' ? data.slug.trim() : ''
  if (existingSlug) {
    data.slug = slugifyGearType(existingSlug) || existingSlug
  } else {
    const generated = slugifyGearType(data.name ?? originalDoc?.name)
    if (generated) {
      data.slug = generated
    }
  }
  return data
}

export const NitfGearTypes: CollectionConfig = {
  slug: 'nitf_gear_types',
  admin: {
    useAsTitle: 'name',
    group: 'Nerd in the Forest',
    defaultColumns: ['name', 'slug'],
  },
  access: {
    read: () => true,
    create: nitfPublisher,
    update: nitfPublisher,
    delete: admin,
  },
  hooks: {
    beforeValidate: [populateGearTypeSlug],
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
      unique: true,
      admin: {
        placeholder: 'e.g., Tent, Tarp, Knife, Headlamp',
      },
    },
    {
      name: 'slug',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        description: 'URL-safe tag slug (auto-generated from name if left blank)',
      },
    },
  ],
  timestamps: true,
}
