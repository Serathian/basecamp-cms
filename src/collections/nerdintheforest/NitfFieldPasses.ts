import type { CollectionConfig } from 'payload'
import admin from '../users/access/admin'

export const NitfFieldPasses: CollectionConfig = {
  slug: 'nitf_field_passes',
  admin: {
    useAsTitle: 'email_hash',
    group: 'Nerd in the Forest',
    defaultColumns: ['email_hash', 'status', 'source', 'purchased_at', 'last_login_at'],
  },
  access: {
    read: admin,
    create: admin,
    update: admin,
    delete: admin,
  },
  fields: [
    {
      name: 'email_hash',
      type: 'text',
      required: true,
      unique: true,
      index: true,
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'active',
      options: [
        { label: 'Active', value: 'active' },
        { label: 'Revoked', value: 'revoked' },
      ],
    },
    {
      name: 'polar_customer_id',
      type: 'text',
      index: true,
    },
    {
      name: 'polar_order_id',
      type: 'text',
      unique: true,
    },
    {
      name: 'polar_checkout_id',
      type: 'text',
      index: true,
    },
    {
      name: 'polar_product_id',
      type: 'text',
    },
    {
      name: 'amount_cents',
      type: 'number',
    },
    {
      name: 'currency',
      type: 'text',
    },
    {
      name: 'source',
      type: 'select',
      required: true,
      defaultValue: 'polar',
      options: [
        { label: 'Polar', value: 'polar' },
        { label: 'Manual', value: 'manual' },
        { label: 'Test', value: 'test' },
      ],
    },
    {
      name: 'purchased_at',
      type: 'date',
    },
    {
      name: 'last_login_at',
      type: 'date',
    },
  ],
  timestamps: true,
}
