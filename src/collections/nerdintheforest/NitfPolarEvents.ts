import type { CollectionConfig } from 'payload'
import admin from '../users/access/admin'

export const NitfPolarEvents: CollectionConfig = {
  slug: 'nitf_polar_events',
  admin: {
    useAsTitle: 'webhook_id',
    group: 'Nerd in the Forest',
    defaultColumns: ['webhook_id', 'event_type', 'polar_order_id', 'processed_at'],
  },
  access: {
    read: admin,
    create: admin,
    update: admin,
    delete: admin,
  },
  fields: [
    {
      name: 'webhook_id',
      type: 'text',
      required: true,
      unique: true,
    },
    {
      name: 'event_type',
      type: 'text',
      required: true,
    },
    {
      name: 'polar_order_id',
      type: 'text',
      index: true,
    },
    {
      name: 'polar_checkout_id',
      type: 'text',
      index: true,
    },
    {
      name: 'processed_at',
      type: 'date',
      required: true,
    },
    {
      name: 'payload_summary',
      type: 'json',
    },
  ],
  timestamps: true,
}
