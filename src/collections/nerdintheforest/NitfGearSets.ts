import type { CollectionConfig } from 'payload'
import admin from '../users/access/admin'
import nitfPublisher from '../users/access/nitfPublisher'

const SEASON_OPTIONS = [
  { label: 'Spring', value: 'spring' },
  { label: 'Summer', value: 'summer' },
  { label: 'Autumn', value: 'autumn' },
  { label: 'Winter', value: 'winter' },
]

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
      required: false,
      admin: {
        description: 'Core tracked gear items always included in this set across all seasons',
      },
    },
    {
      name: 'seasonal_items',
      type: 'array',
      label: 'Seasonal Variation Items',
      admin: {
        description:
          'Tracked gear items conditionally included only in specific seasons (e.g., Underquilt for spring/autumn/winter or Foam Pad for summer)',
      },
      fields: [
        {
          name: 'seasons',
          type: 'select',
          hasMany: true,
          required: true,
          options: SEASON_OPTIONS,
        },
        {
          name: 'item',
          type: 'relationship',
          relationTo: 'nitf_gear_items',
          required: true,
        },
        { name: 'note', type: 'text' },
      ],
    },
    {
      name: 'extra_items',
      type: 'array',
      label: 'Additional Non-Gear Items',
      admin: {
        description: 'Lightweight accessories, cables, or consumables inside this set that are not tracked as standalone gear items (e.g., BIC lighter, USB-C cable)',
      },
      fields: [
        { name: 'name', type: 'text', required: true },
        {
          name: 'weight_grams',
          type: 'number',
          min: 0,
          admin: {
            description: 'Optional weight in grams (included in set weight when provided)',
          },
        },
        { name: 'note', type: 'text' },
        {
          name: 'seasons',
          type: 'select',
          hasMany: true,
          required: false,
          options: SEASON_OPTIONS,
          admin: {
            description: 'Optional seasons when this item applies (leave empty if included in all seasons)',
          },
        },
      ],
    },
  ],
  timestamps: true,
}
