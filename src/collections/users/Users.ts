import type { CollectionConfig } from 'payload'
import admin from './access/admin'
import user from './access/user'
import { checkRole } from './access/checkrole'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
    group: 'Admin',
  },
  auth: {
    useAPIKey: true,
  },
  access: {
    admin: ({ req: { user: reqUser } }) => checkRole(['admin'], reqUser),
    read: user,
    create: admin,
    update: admin,
    delete: admin,
  },
  fields: [
    {
      name: 'roles',
      type: 'select',
      saveToJWT: true,
      required: true,
      defaultValue: 'admin',
      options: [
        { label: 'Admin', value: 'admin' },
        { label: 'NITF Publisher', value: 'nitf_publisher' },
      ],
    },
  ],
}
