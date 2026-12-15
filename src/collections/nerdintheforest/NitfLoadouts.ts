import type { CollectionConfig } from 'payload'
import admin from '../users/access/admin'
import nitfPublisher from '../users/access/nitfPublisher'
import { createRestrictedWhereBeforeOperationHook } from '@/lib/fieldPass/redaction'

export const NitfLoadouts: CollectionConfig = {
  slug: 'nitf_loadouts',
  admin: {
    useAsTitle: 'title',
    group: 'Nerd in the Forest',
    defaultColumns: ['title', 'season', 'temp_range'],
  },
  access: {
    read: () => true,
    create: nitfPublisher,
    update: nitfPublisher,
    delete: admin,
  },
  hooks: {
    beforeOperation: [
      createRestrictedWhereBeforeOperationHook({
        wherePrefixes: ['dispatches'],
        joinWherePrefixes: {
          dispatches: ['gpx_file', 'locations.trailhead', 'gallery.location.trailhead', 'loadout.dispatches'],
        },
      }),
    ],
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true },
    {
      name: 'season',
      type: 'select',
      required: true,
      options: [
        { label: 'Spring / Thaw', value: 'spring' },
        { label: 'Summer / Boreal', value: 'summer' },
        { label: 'Autumn / Taiga', value: 'autumn' },
        { label: 'Winter / Sub-Zero', value: 'winter' },
      ],
    },
    { name: 'temp_range', type: 'text', required: true },
    { name: 'description', type: 'textarea' },
    {
      name: 'hero_image',
      type: 'upload',
      relationTo: 'nitf_media',
      admin: {
        description: 'Primary hero image displayed in the loadout header.',
      },
    },
    {
      name: 'gallery',
      type: 'array',
      label: 'Loadout Photo Gallery',
      admin: {
        description: 'Additional photos displayed in the loadout hero carousel.',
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
    {
      name: 'items',
      type: 'array',
      fields: [
        {
          name: 'item',
          type: 'relationship',
          relationTo: 'nitf_gear_items',
          required: true,
        },
        {
          name: 'status',
          type: 'select',
          required: true,
          defaultValue: 'packed',
          options: [
            { label: 'Packed (carried in rucksack)', value: 'packed' },
            { label: 'Essential (safety/nav gear)', value: 'essential' },
            { label: 'Worn (worn on body/boots)', value: 'worn' },
            { label: 'Consumable (food/fuel/water)', value: 'consumable' },
          ],
        },
        { name: 'custom_note', type: 'text' },
      ],
    },
    {
      name: 'gear_sets',
      type: 'array',
      admin: {
        description: 'Optional: Whole gear sets carried in this loadout (all member items are included)',
      },
      fields: [
        {
          name: 'gear_set',
          type: 'relationship',
          relationTo: 'nitf_gear_sets',
          required: true,
        },
        {
          name: 'season_variant',
          type: 'select',
          required: false,
          options: [
            { label: 'Spring', value: 'spring' },
            { label: 'Summer', value: 'summer' },
            { label: 'Autumn', value: 'autumn' },
            { label: 'Winter', value: 'winter' },
          ],
          admin: {
            description:
              'Optional seasonal variant to pack for this gear set (defaults to the loadout season when left blank)',
          },
        },
        {
          name: 'status',
          type: 'select',
          required: true,
          defaultValue: 'packed',
          options: [
            { label: 'Packed (carried in rucksack)', value: 'packed' },
            { label: 'Essential (safety/nav gear)', value: 'essential' },
            { label: 'Worn (worn on body/boots)', value: 'worn' },
            { label: 'Consumable (food/fuel/water)', value: 'consumable' },
          ],
        },
        { name: 'custom_note', type: 'text' },
      ],
    },
    {
      name: 'dispatches',
      type: 'join',
      collection: 'nitf_dispatches',
      on: 'loadout',
      admin: {
        description: 'Field dispatches where this loadout was carried',
      },
    },
  ],
  timestamps: true,
}
