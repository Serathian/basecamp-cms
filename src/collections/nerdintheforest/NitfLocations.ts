import type { CollectionBeforeChangeHook, CollectionConfig } from 'payload'
import admin from '../users/access/admin'
import nitfPublisher from '../users/access/nitfPublisher'
import { extractYouTubeId } from './NitfDispatches'

const syncYouTubeId: CollectionBeforeChangeHook = ({ data }) => {
  if (!data) return data
  if (typeof data.youtube_url === 'string') {
    const trimmed = data.youtube_url.trim()
    if (!trimmed) {
      data.youtube_id = null
    } else {
      const extracted = extractYouTubeId(trimmed)
      if (extracted) {
        data.youtube_id = extracted
      }
    }
  } else if (data.youtube_url === null) {
    data.youtube_id = null
  }
  return data
}

export const NitfLocations: CollectionConfig = {
  slug: 'nitf_locations',
  admin: {
    useAsTitle: 'name',
    group: 'Nerd in the Forest',
    defaultColumns: ['name', 'category', 'area', 'latitude', 'longitude'],
  },
  access: {
    read: () => true,
    create: nitfPublisher,
    update: nitfPublisher,
    delete: admin,
  },
  hooks: {
    beforeChange: [syncYouTubeId],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true },
    {
      name: 'area',
      type: 'relationship',
      relationTo: 'nitf_areas',
      required: true,
    },
    {
      name: 'category',
      type: 'select',
      required: true,
      options: [
        { label: 'Shelter / Gapahuk', value: 'shelter' },
        { label: 'Stone Hearth / Campfire', value: 'hearth' },
        { label: 'Potable Spring', value: 'springhead' },
        { label: 'Mountain Summit', value: 'summit' },
        { label: 'Viewpoint / Vista', value: 'viewpoint' },
        { label: 'Trailhead / Access Point', value: 'trailhead' },
      ],
    },
    { name: 'latitude', type: 'number', required: true },
    { name: 'longitude', type: 'number', required: true },
    { name: 'elevation', type: 'number' },
    {
      name: 'shelter_capacity',
      type: 'number',
      min: 0,
      admin: {
        description: 'Number of people who fit inside the shelter (0 or empty if no shelter)',
      },
    },
    {
      name: 'tent_spaces',
      type: 'number',
      min: 0,
      admin: {
        description: 'Approximate number of tent pitching spaces at the location',
      },
    },
    { name: 'summary', type: 'textarea' },
    {
      name: 'amenities',
      type: 'select',
      hasMany: true,
      options: [
        { label: 'Timber Shelter', value: 'timber_shelter' },
        { label: 'Stone Hearth', value: 'stone_hearth' },
        { label: 'Potable Spring Water', value: 'potable_water' },
        { label: 'Dry Firewood', value: 'dry_wood' },
        { label: 'Lake Vista / View', value: 'lake_view' },
        { label: 'Lake Water', value: 'lake_water' },
        { label: 'Tent Pitching Ground', value: 'tent_pitch' },
        { label: 'Parking / Trailhead', value: 'parking' },
      ],
    },
    {
      name: 'trailhead',
      type: 'relationship',
      relationTo: 'nitf_locations',
      filterOptions: {
        category: { equals: 'trailhead' },
      },
      admin: {
        description: 'Link to a trailhead/parking access point (leave empty if this location itself is a trailhead or has parking)',
      },
    },
    { name: 'elevation_gain', type: 'number' },
    { name: 'elevation_loss', type: 'number' },
    {
      name: 'hammock_approved',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Display the Hammock Camping Approved surveyor stamp on this location.',
      },
    },
    {
      name: 'hero_video',
      type: 'upload',
      relationTo: 'nitf_media',
      filterOptions: {
        mimeType: { contains: 'video' },
      },
      admin: {
        description: 'Optional hero video (MP4/WebM) uploaded directly to CMS/CDN. Takes priority over cover image and YouTube URL on the location page.',
      },
    },
    {
      name: 'youtube_url',
      type: 'text',
      admin: {
        description: 'Optional YouTube URL (watch, youtu.be, shorts, or embed). Renders a hero Field Film video on the location page when no hero_video is uploaded, and auto-populates youtube_id.',
      },
    },
    {
      name: 'youtube_id',
      type: 'text',
      admin: {
        description: 'Auto-extracted 11-character YouTube video ID.',
      },
    },
    { name: 'cover_image', type: 'upload', relationTo: 'nitf_media' },
  ],
  timestamps: true,
}
