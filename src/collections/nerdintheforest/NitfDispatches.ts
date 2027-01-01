import type { AccessResult, Block, CollectionAfterReadHook, CollectionBeforeChangeHook, CollectionConfig } from 'payload'
import { BlocksFeature, lexicalEditor } from '@payloadcms/richtext-lexical'
import nitfPublisher from '../users/access/nitfPublisher'
import admin from '../users/access/admin'
import { createGpxStatsAfterChangeHook } from './utils/gpx'
import { hasFieldPassAccess } from '../users/access/fieldPass'
import { resolveFieldPassAccess } from '@/lib/fieldPass/session'
import {
  createRestrictedWhereBeforeOperationHook,
  getDispatchIdsWithGpx,
  getLockedDispatchIds,
} from '@/lib/fieldPass/redaction'

/** Extract an 11-char YouTube video ID from watch, youtu.be, shorts, live, or embed URLs. */
export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim()
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed

  try {
    const parsed = new URL(trimmed)
    const host = parsed.hostname.replace(/^www\./, '')
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0]
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'm.youtube.com') {
      const vParam = parsed.searchParams.get('v')
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam
      const segments = parsed.pathname.split('/').filter(Boolean)
      if ((segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live') && segments[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(segments[1]) ? segments[1] : null
      }
    }
  } catch {
    return null
  }
  return null
}

export const syncYouTubeId: CollectionBeforeChangeHook = ({ data }) => {
  if (!data) return data
  if (typeof data.youtube_url === 'string') {
    const trimmed = data.youtube_url.trim()
    data.youtube_id = trimmed ? extractYouTubeId(trimmed) : null
  } else if (data.youtube_url === null) {
    data.youtube_id = null
  }
  return data
}

const attachHasGpxFlag: CollectionAfterReadHook = async ({ doc, req }) => {
  if (!doc || doc.id == null) return doc
  const idsWithGpx = await getDispatchIdsWithGpx(req)
  doc.has_gpx_file = idsWithGpx.has(Number(doc.id))
  return doc
}

export const LocationUpdateBlock: Block = {
  slug: 'location_update',
  labels: {
    singular: 'Location Condition Update',
    plural: 'Location Condition Updates',
  },
  fields: [
    {
      name: 'location',
      type: 'relationship',
      relationTo: 'nitf_locations',
      required: true,
    },
    {
      name: 'condition_note',
      type: 'textarea',
      required: true,
      admin: {
        placeholder: 'e.g., Firewood stocked, roof dry, spring flowing well.',
      },
    },
    {
      name: 'date',
      type: 'date',
      admin: {
        description: 'Optional date of observation (defaults to dispatch start_date/published_at on frontend if omitted).',
        date: { pickerAppearance: 'dayOnly' },
      },
    },
  ],
}

// Stored inside the `content` rich text JSON, so it needs no migration.
// nerdintheforest.com renders the markup unsanitised: trusted editors only.
export const HtmlBlock: Block = {
  slug: 'html',
  labels: {
    singular: 'HTML Embed',
    plural: 'HTML Embeds',
  },
  fields: [
    {
      name: 'html',
      type: 'code',
      label: 'HTML',
      required: true,
      admin: {
        language: 'html',
        description: 'Embed markup such as an iframe. Script tags do not run on the site.',
      },
    },
  ],
}

export const NitfDispatches: CollectionConfig = {
  slug: 'nitf_dispatches',
  admin: {
    useAsTitle: 'title',
    group: 'NITF — Dispatches',
    defaultColumns: ['title', 'status', 'published_at', 'locations'],
  },
  access: {
    read: async ({ req }): Promise<AccessResult> => {
      const access = await resolveFieldPassAccess(req)
      if (access.isStaff) return true
      if (access.hasAccess) return { status: { equals: 'published' } }

      const lockedDispatchIds = await getLockedDispatchIds(req)
      if (lockedDispatchIds.length > 0) {
        return {
          and: [
            { status: { equals: 'published' } },
            { id: { not_in: lockedDispatchIds } },
          ],
        }
      }
      return { status: { equals: 'published' } }
    },
    create: nitfPublisher,
    update: nitfPublisher,
    delete: admin,
  },
  hooks: {
    beforeOperation: [
      createRestrictedWhereBeforeOperationHook({
        wherePrefixes: ['gpx_file', 'locations.trailhead', 'gallery.location.trailhead', 'loadout.dispatches'],
      }),
    ],
    beforeChange: [syncYouTubeId],
    afterChange: [createGpxStatsAfterChangeHook('nitf_dispatches')],
    afterRead: [attachHasGpxFlag],
  },
  fields: [
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
        { label: 'Archived', value: 'archived' },
      ],
    },
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true },
    {
      name: 'youtube_url',
      type: 'text',
      admin: {
        description: 'Optional YouTube URL (watch, youtu.be, shorts, or embed). Turns this dispatch into a Field Film video dossier and auto-populates youtube_id.',
      },
    },
    {
      name: 'youtube_id',
      type: 'text',
      admin: {
        description: 'Auto-extracted 11-character YouTube video ID.',
      },
    },
    {
      name: 'published_at',
      type: 'date',
      admin: {
        description: 'Date and time the article was published',
        date: { pickerAppearance: 'dayAndTime' },
      },
    },
    {
      name: 'start_date',
      type: 'date',
      admin: {
        description: 'Start date of the field expedition / hike',
        date: { pickerAppearance: 'dayOnly' },
      },
    },
    {
      name: 'end_date',
      type: 'date',
      admin: {
        description: 'End date of the field expedition (leave empty or same as start date for single-day outings)',
        date: { pickerAppearance: 'dayOnly' },
      },
    },
    {
      name: 'gpx_file',
      type: 'upload',
      relationTo: 'nitf_media',
      access: {
        read: async ({ req }) => hasFieldPassAccess(req),
      },
      admin: {
        description: 'Upload GPX track file recorded during this dispatch outing. Auto-populates trail_geometry and statistics.',
      },
    },
    {
      name: 'has_gpx_file',
      type: 'checkbox',
      virtual: true,
      admin: {
        hidden: true,
        readOnly: true,
      },
    },
    {
      name: 'trail_geometry',
      type: 'json',
      admin: {
        hidden: true,
        readOnly: true,
        description: 'Array of [lng, lat] coordinate pairs defining the traversed GPS route (auto-generated from GPX or manual).',
      },
    },
    {
      name: 'distance_km',
      type: 'number',
      admin: {
        description: 'Total distance traversed in kilometers (auto-computed from GPX or manual).',
      },
    },
    {
      name: 'elevation_gain_m',
      type: 'number',
      admin: {
        description: 'Total elevation gain in meters (auto-computed from GPX or manual).',
      },
    },
    {
      name: 'elevation_loss_m',
      type: 'number',
      admin: {
        description: 'Total elevation loss in meters (auto-computed from GPX or manual).',
      },
    },
    {
      name: 'duration_hours',
      type: 'number',
      admin: {
        description: 'Total moving or outing duration in hours.',
      },
    },
    {
      name: 'locations',
      type: 'relationship',
      relationTo: 'nitf_locations',
      hasMany: true,
      admin: {
        description: 'Select all surveyed locations passed or visited during this hike',
      },
    },
    {
      name: 'loadout',
      type: 'relationship',
      relationTo: 'nitf_loadouts',
      admin: {
        description: 'Optional: Gear loadout carried during this field expedition',
      },
    },
    {
      name: 'trip',
      type: 'relationship',
      relationTo: 'nitf_trips',
      admin: {
        description: 'Optional: Multi-day expedition / trip series this dispatch belongs to',
      },
    },
    {
      name: 'day_number',
      type: 'number',
      min: 1,
      admin: {
        description: 'Optional: Day number within the linked multi-day trip (1-based)',
      },
    },
    { name: 'excerpt', type: 'textarea' },
    { name: 'weather', type: 'text' },
    { name: 'hero_image', type: 'upload', relationTo: 'nitf_media' },
    {
      name: 'gallery',
      type: 'array',
      label: 'Trip Gallery & Survey Photos',
      admin: {
        description: 'Photos taken during this outing. Tag individual locations to link them to location dossiers.',
      },
      fields: [
        {
          name: 'image',
          type: 'upload',
          relationTo: 'nitf_media',
          required: true,
        },
        {
          name: 'location',
          type: 'relationship',
          relationTo: 'nitf_locations',
          admin: {
            description: 'Optional: Surveyed location shown in this photo',
          },
        },
        {
          name: 'caption',
          type: 'text',
          admin: {
            placeholder: 'e.g., Early morning frost on the timber lean-to',
          },
        },
      ],
    },
    {
      name: 'location_updates',
      type: 'array',
      label: 'Location Condition Updates',
      admin: {
        description: 'Chronological condition notes for specific surveyed locations observed during this outing (keeps location summaries timeless).',
      },
      fields: [
        {
          name: 'location',
          type: 'relationship',
          relationTo: 'nitf_locations',
          required: true,
        },
        {
          name: 'condition_note',
          type: 'textarea',
          required: true,
          admin: {
            placeholder: 'e.g., Firewood stocked, roof dry, spring flowing well.',
          },
        },
        {
          name: 'date',
          type: 'date',
          admin: {
            description: 'Optional date of observation (defaults to dispatch start_date/published_at on frontend if omitted).',
            date: { pickerAppearance: 'dayOnly' },
          },
        },
      ],
    },
    {
      name: 'content',
      type: 'richText',
      editor: lexicalEditor({
        features: ({ defaultFeatures }) => [
          ...defaultFeatures,
          BlocksFeature({ blocks: [LocationUpdateBlock, HtmlBlock] }),
        ],
      }),
    },
  ],
  timestamps: true,
}
