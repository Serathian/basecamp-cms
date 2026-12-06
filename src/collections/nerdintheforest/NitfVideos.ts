import type { CollectionBeforeChangeHook, CollectionConfig } from 'payload'
import nitfPublished from '../users/access/nitfPublished'
import nitfPublisher from '../users/access/nitfPublisher'
import admin from '../users/access/admin'
import { createGpxStatsAfterChangeHook } from './utils/gpx'

/** Extract an 11-char YouTube video ID from watch, youtu.be, shorts, or embed URLs. */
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

const syncYouTubeId: CollectionBeforeChangeHook = ({ data }) => {
  if (data && typeof data.youtube_url === 'string' && data.youtube_url.trim()) {
    const extracted = extractYouTubeId(data.youtube_url)
    if (extracted) {
      data.youtube_id = extracted
    }
  }
  return data
}

export const NitfVideos: CollectionConfig = {
  slug: 'nitf_videos',
  admin: {
    useAsTitle: 'title',
    group: 'Nerd in the Forest',
    defaultColumns: ['title', 'status', 'published_at', 'youtube_id'],
  },
  access: {
    read: nitfPublished,
    create: nitfPublisher,
    update: nitfPublisher,
    delete: admin,
  },
  hooks: {
    beforeChange: [syncYouTubeId],
    afterChange: [createGpxStatsAfterChangeHook('nitf_videos')],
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
      required: true,
      admin: {
        description: 'Full YouTube URL (watch, youtu.be, shorts, or embed). Auto-populates youtube_id.',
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
        date: { pickerAppearance: 'dayAndTime' },
      },
    },
    {
      name: 'gpx_file',
      type: 'upload',
      relationTo: 'nitf_media',
      admin: {
        description: 'Optional GPX track file for this video dossier. Auto-populates trail_geometry and stats.',
      },
    },
    {
      name: 'trail_geometry',
      type: 'json',
      admin: {
        description: 'Array of [lng, lat] or [lng, lat, ele] tuples defining the traversed GPS route.',
      },
    },
    { name: 'distance_km', type: 'number' },
    { name: 'elevation_gain_m', type: 'number' },
    { name: 'elevation_loss_m', type: 'number' },
    { name: 'duration_hours', type: 'number' },
    {
      name: 'locations',
      type: 'relationship',
      relationTo: 'nitf_locations',
      hasMany: true,
      admin: {
        description: 'Surveyed locations visited or featured in this video',
      },
    },
    {
      name: 'loadout',
      type: 'relationship',
      relationTo: 'nitf_loadouts',
      admin: {
        description: 'Optional gear loadout carried in this video',
      },
    },
    {
      name: 'gear_items',
      type: 'relationship',
      relationTo: 'nitf_gear_items',
      hasMany: true,
      admin: {
        description: 'Featured gear items (with affiliate/product links) shown in this video dossier',
      },
    },
    { name: 'summary', type: 'textarea', required: true },
    { name: 'hero_image', type: 'upload', relationTo: 'nitf_media' },
    { name: 'content', type: 'richText' },
  ],
  timestamps: true,
}
