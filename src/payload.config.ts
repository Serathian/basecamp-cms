import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/users/Users'
import { Authors } from './collections/shared/Authors'
import { JrMedia } from './collections/jake-reddy/JrMedia'
import { JrPosts } from './collections/jake-reddy/JrPosts'
import { JrProjects } from './collections/jake-reddy/JrProjects'
import { NitfMedia } from './collections/nerdintheforest/NitfMedia'
import { NitfAreas } from './collections/nerdintheforest/NitfAreas'
import { NitfLocations } from './collections/nerdintheforest/NitfLocations'
import { NitfDispatches } from './collections/nerdintheforest/NitfDispatches'
import { NitfTrips } from './collections/nerdintheforest/NitfTrips'
import { NitfGearTypes } from './collections/nerdintheforest/NitfGearTypes'
import { NitfGearItems } from './collections/nerdintheforest/NitfGearItems'
import { NitfGearSets } from './collections/nerdintheforest/NitfGearSets'
import { NitfGearReviews } from './collections/nerdintheforest/NitfGearReviews'
import { NitfLoadouts } from './collections/nerdintheforest/NitfLoadouts'
import { NitfFieldPasses } from './collections/nerdintheforest/NitfFieldPasses'
import { NitfMagicLinks } from './collections/nerdintheforest/NitfMagicLinks'
import { NitfPolarEvents } from './collections/nerdintheforest/NitfPolarEvents'
import { NitfLegalSettings } from './globals/NitfLegalSettings'
import { buildS3StoragePlugin } from './lib/s3StoragePlugin'
import { fieldPassEndpoints } from './endpoints/fieldPass'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [
    // Admin
    Users,
    Authors,
    // Jake Reddy
    JrPosts,
    JrProjects,
    JrMedia,
    // NITF — Dispatches
    NitfDispatches,
    NitfTrips,
    NitfMedia,
    // NITF — Locations
    NitfLocations,
    NitfAreas,
    // NITF — Items
    NitfGearItems,
    NitfGearTypes,
    NitfGearSets,
    NitfGearReviews,
    NitfLoadouts,
    // NITF — Polar
    NitfFieldPasses,
    NitfMagicLinks,
    NitfPolarEvents,
  ],
  globals: [NitfLegalSettings],
  endpoints: fieldPassEndpoints,
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || 'dev-secret-must-be-at-least-32-chars-long',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString:
        process.env.DATABASE_URL ||
        process.env.DATABASE_URI ||
        'postgresql://payload:payload@localhost:5432/payload',
    },
    extensions: ['postgis'],
    migrationDir: path.resolve(dirname, 'migrations'),
    push: false,
  }),
  sharp,
  plugins: [buildS3StoragePlugin()],
})
