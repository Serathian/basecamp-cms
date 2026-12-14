import type { AccessResult, CollectionConfig } from 'payload'
import admin from '../users/access/admin'
import nitfPublisher from '../users/access/nitfPublisher'
import { syncYouTubeId } from './NitfDispatches'
import { hasFieldPassAccess } from '../users/access/fieldPass'
import { createRestrictedWhereBeforeOperationHook } from '@/lib/fieldPass/redaction'

export const NitfLocations: CollectionConfig = {
  slug: 'nitf_locations',
  admin: {
    useAsTitle: 'name',
    group: 'Nerd in the Forest',
    defaultColumns: ['name', 'category', 'area', 'access_tier', 'latitude', 'longitude'],
  },
  access: {
    read: async ({ req }): Promise<AccessResult> => {
      if (await hasFieldPassAccess(req)) return true
      return { access_tier: { equals: 'public' } }
    },
    create: nitfPublisher,
    update: nitfPublisher,
    delete: admin,
  },
  hooks: {
    beforeOperation: [
      createRestrictedWhereBeforeOperationHook({
        wherePrefixes: ['trailhead'],
      }),
    ],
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
      name: 'access_tier',
      type: 'select',
      required: true,
      defaultValue: 'public',
      options: [
        { label: 'Public', value: 'public' },
        { label: 'Field Pass', value: 'field_pass' },
      ],
      admin: {
        position: 'sidebar',
        description: 'Public spots appear on the open atlas. Field Pass spots stay hidden behind membership.',
      },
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
