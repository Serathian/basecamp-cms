import type { CollectionConfig } from 'payload'
import admin from '../users/access/admin'
import nitfPublisher from '../users/access/nitfPublisher'

export const NitfGearItems: CollectionConfig = {
  slug: 'nitf_gear_items',
  admin: {
    useAsTitle: 'name',
    group: 'Nerd in the Forest',
    defaultColumns: ['name', 'brand', 'category', 'weight_grams'],
  },
  access: {
    read: () => true,
    create: nitfPublisher,
    update: nitfPublisher,
    delete: admin,
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'brand', type: 'text', required: true },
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
