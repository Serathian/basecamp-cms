import type { CollectionBeforeValidateHook, CollectionConfig } from 'payload'
import admin from '../users/access/admin'
import nitfPublisher from '../users/access/nitfPublisher'

export function slugifyGearItem(brand: unknown, name: unknown): string {
  const combined = [brand, name]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join(' ')
    .trim()
  if (!combined) return ''
  return combined
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const populateGearItemSlug: CollectionBeforeValidateHook = async ({ data, originalDoc, req }) => {
  if (!data) return data
  const existingSlug = typeof data.slug === 'string' ? data.slug.trim() : ''
  if (existingSlug) {
    data.slug = existingSlug
    return data
  }

  const base = slugifyGearItem(
    data.brand ?? originalDoc?.brand,
    data.name ?? originalDoc?.name,
  )
  if (!base) return data

  let candidate = base
  if (req?.payload) {
    const currentId = originalDoc?.id
    let suffix = 2
    while (suffix <= 50) {
      const existing = await req.payload.find({
        collection: 'nitf_gear_items',
        overrideAccess: true,
        depth: 0,
        limit: 1,
        where: currentId != null
          ? { and: [{ slug: { equals: candidate } }, { id: { not_equals: currentId } }] }
          : { slug: { equals: candidate } },
      })
      if (existing.docs.length === 0) break
      candidate = `${base}-${suffix}`
      suffix += 1
    }
  }

  data.slug = candidate
  return data
}

export const NitfGearItems: CollectionConfig = {
  slug: 'nitf_gear_items',
  admin: {
    useAsTitle: 'name',
    group: 'Nerd in the Forest',
    defaultColumns: ['name', 'brand', 'gear_type', 'category', 'weight_grams'],
  },
  access: {
    read: () => true,
    create: nitfPublisher,
    update: nitfPublisher,
    delete: admin,
  },
  hooks: {
    beforeValidate: [populateGearItemSlug],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      name: 'slug',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        description: 'URL slug for the gear product page (auto-generated from brand + name if left blank)',
      },
    },
    { name: 'brand', type: 'text', required: true },
    {
      name: 'gear_type',
      type: 'relationship',
      relationTo: 'nitf_gear_types',
      admin: {
        description: 'Specific gear type tag shown under the name and used for tag filtering (e.g., Tent, Tarp, Knife)',
      },
    },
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
    { name: 'weight_grams', type: 'number', required: true },
    { name: 'spec_note', type: 'text' },
    { name: 'notes', type: 'textarea' },
    { name: 'image', type: 'upload', relationTo: 'nitf_media' },
    {
      name: 'gallery',
      type: 'array',
      label: 'Product Photo Gallery',
      admin: {
        description: 'Additional photos displayed on the gear product page.',
      },
      fields: [
        {
          name: 'image',
          type: 'upload',
          relationTo: 'nitf_media',
          required: true,
        },
        {
          name: 'caption',
          type: 'text',
        },
      ],
    },
    { name: 'product_url', type: 'text' },
    {
      name: 'affiliate_url',
      type: 'text',
      admin: {
        description: 'Optional affiliate link URL (overrides product_url when present)',
      },
    },
    {
      name: 'merchant_name',
      type: 'text',
      admin: {
        description: 'Optional merchant/retailer label shown on outbound links (e.g., REI, Fjällräven)',
      },
    },
    {
      name: 'is_affiliate',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Mark true when outbound link is an affiliate link (adds sponsored rel & disclosure)',
      },
    },
    {
      name: 'buy_links',
      type: 'array',
      label: 'Where to Buy Links',
      admin: {
        description: 'Optional retailer / affiliate links shown on the gear product page.',
      },
      fields: [
        {
          name: 'label',
          type: 'text',
          required: true,
          admin: {
            placeholder: 'e.g., Varuste.net, REI, Helle Official',
          },
        },
        {
          name: 'url',
          type: 'text',
          required: true,
        },
        {
          name: 'is_affiliate',
          type: 'checkbox',
          defaultValue: false,
        },
      ],
    },
    {
      name: 'reviews',
      type: 'join',
      collection: 'nitf_gear_reviews',
      on: 'gear_item',
      admin: {
        description: 'Field reviews and durability logs linked to this gear item',
      },
    },
  ],
  timestamps: true,
}
