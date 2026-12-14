import type { CollectionBeforeValidateHook, CollectionConfig } from 'payload'
import admin from '../users/access/admin'

const normalizeEmail: CollectionBeforeValidateHook = ({ data }) => {
  if (data && typeof data.email === 'string') {
    data.email = data.email.trim().toLowerCase()
  }
  return data
}

export const NitfFieldPasses: CollectionConfig = {
  slug: 'nitf_field_passes',
  admin: {
    useAsTitle: 'email',
    group: 'Nerd in the Forest',
    defaultColumns: ['email', 'status', 'source', 'purchased_at', 'last_login_at'],
  },
  access: {
    read: admin,
    create: admin,
    update: admin,
    delete: admin,
  },
  hooks: {
    beforeValidate: [normalizeEmail],
  },
  fields: [
    {
      name: 'email',
      type: 'email',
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
