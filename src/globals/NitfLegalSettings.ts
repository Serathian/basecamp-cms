import type { GlobalConfig } from 'payload'
import { anyone } from '../collections/users/access/anyone'
import nitfPublisher from '../collections/users/access/nitfPublisher'
import {
  DEFAULT_CONTACT_EMAIL,
  DEFAULT_LEGAL_LAST_UPDATED,
  DEFAULT_LOCATION_COUNTRY,
  DEFAULT_OPERATOR_NAME,
  DEFAULT_PRIVACY_MARKDOWN,
  DEFAULT_REFUND_MARKDOWN,
  DEFAULT_TERMS_MARKDOWN,
} from '../lib/fieldPass/legalDefaults'

export const NitfLegalSettings: GlobalConfig = {
  slug: 'nitf_legal_settings',
  label: 'Legal & Operator Settings',
  admin: {
    group: 'Nerd in the Forest',
  },
  access: {
    read: anyone,
    update: nitfPublisher,
  },
  fields: [
    {
      name: 'operator_name',
      type: 'text',
      required: true,
      defaultValue: DEFAULT_OPERATOR_NAME,
    },
    {
      name: 'contact_email',
      type: 'email',
      required: true,
      defaultValue: DEFAULT_CONTACT_EMAIL,
    },
    {
      name: 'location_country',
      type: 'text',
      required: true,
      defaultValue: DEFAULT_LOCATION_COUNTRY,
    },
    {
      name: 'postal_address',
      type: 'textarea',
      admin: {
        description: 'Optional postal address. Only displayed publicly when populated.',
      },
    },
    {
      name: 'business_id',
      type: 'text',
      admin: {
        description: 'Optional Business ID / Y-tunnus (leave blank if operating as an individual).',
      },
    },
    {
      name: 'last_updated',
      type: 'date',
      defaultValue: DEFAULT_LEGAL_LAST_UPDATED,
    },
    {
      name: 'terms_markdown',
      type: 'textarea',
      required: true,
      defaultValue: DEFAULT_TERMS_MARKDOWN,
    },
    {
      name: 'privacy_markdown',
      type: 'textarea',
      required: true,
      defaultValue: DEFAULT_PRIVACY_MARKDOWN,
    },
    {
      name: 'refund_markdown',
      type: 'textarea',
      required: true,
      defaultValue: DEFAULT_REFUND_MARKDOWN,
    },
  ],
}
