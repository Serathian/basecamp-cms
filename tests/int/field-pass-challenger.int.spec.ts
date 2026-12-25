import crypto from 'node:crypto'
import { getPayload, Payload } from 'payload'
import { REST_GET, REST_POST } from '@payloadcms/next/routes'
import { GRAPHQL_POST } from '@payloadcms/next/routes'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import getNearbyLocations from '@/lib/nearby'
import { clearDevOutboxEmails } from '@/lib/fieldPass/mail'
import {
  FIELD_PASS_CHECKOUT_PROOF_HEADER,
  FIELD_PASS_COOKIE_NAME,
  FIELD_PASS_HEADER_NAME,
  hashFieldPassEmail,
  mintCheckoutProof,
  mintFieldPassSessionToken,
} from '@/lib/fieldPass/session'

let payload: Payload
let restGet: ReturnType<typeof REST_GET>
let restPost: ReturnType<typeof REST_POST>
let graphqlPost: ReturnType<typeof GRAPHQL_POST>

const WEBHOOK_SECRET_RAW = Buffer.from('challenger-polar-webhook-secret-32b!').toString('base64')
const TEST_WEBHOOK_SECRET = `whsec_${WEBHOOK_SECRET_RAW}`

function signPolarWebhook(
  rawBody: string,
  webhookId: string,
  timestampSec: number,
  secret = TEST_WEBHOOK_SECRET,
) {
  const key = Buffer.from(secret.slice('whsec_'.length), 'base64')
  const sig = crypto
    .createHmac('sha256', key)
    .update(`${webhookId}.${timestampSec}.${rawBody}`, 'utf8')
    .digest('base64')
  return {
    'webhook-id': webhookId,
    'webhook-timestamp': String(timestampSec),
    'webhook-signature': `v1,${sig}`,
    'content-type': 'application/json',
  }
}

async function callRest(
  method: 'GET' | 'POST',
  apiRelativePath: string,
  options?: {
    body?: string | Record<string, unknown>
    headers?: Record<string, string>
  },
): Promise<Response> {
  const [pathnameOnly] = apiRelativePath.split('?')
  const slugParts = pathnameOnly.replace(/^\/+/, '').split('/').filter(Boolean)
  const url = `http://localhost:3100/api/${apiRelativePath.replace(/^\/+/, '')}`
  const headers = new Headers(options?.headers || {})
  let body: string | undefined
  if (options?.body !== undefined) {
    if (typeof options.body === 'string') {
      body = options.body
    } else {
      body = JSON.stringify(options.body)
      if (!headers.has('content-type')) {
        headers.set('content-type', 'application/json')
      }
    }
  }
  const req = new Request(url, { method, headers, body })
  const handler = method === 'GET' ? restGet : restPost
  return handler(req, { params: Promise.resolve({ slug: slugParts }) })
}

async function callGraphql(
  query: string,
  headers?: Record<string, string>,
): Promise<{ status: number; data: any }> {
  const req = new Request('http://localhost:3100/api/graphql', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(headers || {}),
    },
    body: JSON.stringify({ query }),
  })
  const res = await graphqlPost(req, { params: Promise.resolve({}) })
  const json = await res.json()
  return { status: res.status, data: json }
}

describe('Field Pass Empirical Challenger Probes (basecamp-cms)', () => {
  const createdIds = {
    fieldPasses: [] as number[],
    magicLinks: [] as number[],
    polarEvents: [] as number[],
    dispatches: [] as number[],
    locations: [] as number[],
    areas: [] as number[],
    media: [] as number[],
    gearItems: [] as number[],
    loadouts: [] as number[],
  }

  let areaAId: number
  let areaBId: number
  let publicTrailheadId: number
  let privateTrailheadId: number
  let publicLocWithPrivateTrailheadId: number
  let privateLocWithPublicTrailheadId: number
  let privateLoc2Id: number
  let sharedMediaId: number
  let exclusivePrivateMediaId: number
  let gpxMediaId: number
  let publicDispatchId: number
  let galleryOnlyPrivateDispatchId: number
  let bothPrivateDispatchId: number
  let gearItemId: number
  const loadoutIdsBySeason: Record<string, number> = {}

  let sharedMediaFilename: string
  let exclusivePrivateMediaFilename: string
  let gpxFilename: string
  let publicLocWithPrivateTrailheadSlug: string
  let privateLocSlug1: string
  let privateLocSlug2: string
  let publicDispatchSlug: string
  let galleryOnlyPrivateDispatchSlug: string
  let bothPrivateDispatchSlug: string

  const savedEnv = {
    POLAR_MOCK_MODE: process.env.POLAR_MOCK_MODE,
    POLAR_WEBHOOK_SECRET: process.env.POLAR_WEBHOOK_SECRET,
    POLAR_PRODUCT_ID: process.env.POLAR_PRODUCT_ID,
    FIELD_PASS_DEV_MODE: process.env.FIELD_PASS_DEV_MODE,
    FIELD_PASS_MAIL_TRANSPORT: process.env.FIELD_PASS_MAIL_TRANSPORT,
    FRONTEND_URL: process.env.FRONTEND_URL,
  }

  beforeAll(async () => {
    process.env.POLAR_MOCK_MODE = 'true'
    process.env.POLAR_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET
    process.env.POLAR_PRODUCT_ID = 'prod_challenger_pass'
    process.env.FIELD_PASS_DEV_MODE = 'true'
    process.env.FIELD_PASS_MAIL_TRANSPORT = 'dev'
    process.env.FRONTEND_URL = 'http://localhost:3103'

    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
    restGet = REST_GET(payloadConfig)
    restPost = REST_POST(payloadConfig)
    graphqlPost = GRAPHQL_POST(payloadConfig)
    clearDevOutboxEmails()

    const suffix = `ch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

    const areaA = await payload.create({
      collection: 'nitf_areas',
      data: {
        name: `Challenger Area A ${suffix}`,
        slug: `ch-area-a-${suffix}`,
        country: 'Finland',
        center_latitude: 62.1,
        center_longitude: 25.1,
      },
    })
    areaAId = Number(areaA.id)
    createdIds.areas.push(areaAId)

    const areaB = await payload.create({
      collection: 'nitf_areas',
      data: {
        name: `Challenger Area B ${suffix}`,
        slug: `ch-area-b-${suffix}`,
        country: 'Finland',
        center_latitude: 64.1,
        center_longitude: 27.1,
      },
    })
    areaBId = Number(areaB.id)
    createdIds.areas.push(areaBId)

    const png1x1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    )

    const sharedMedia = await payload.create({
      collection: 'nitf_media',
      data: { alt: 'Shared cover image' },
      file: {
        data: png1x1,
        mimetype: 'image/png',
        name: `ch-shared-${suffix}.png`,
        size: png1x1.length,
      },
    })
    sharedMediaId = Number(sharedMedia.id)
    sharedMediaFilename = String(sharedMedia.filename)
    createdIds.media.push(sharedMediaId)

    const exclMedia = await payload.create({
      collection: 'nitf_media',
      data: { alt: 'Exclusive private cover image' },
      file: {
        data: png1x1,
        mimetype: 'image/png',
        name: `ch-exclusive-${suffix}.png`,
        size: png1x1.length,
      },
    })
    exclusivePrivateMediaId = Number(exclMedia.id)
    exclusivePrivateMediaFilename = String(exclMedia.filename)
    createdIds.media.push(exclusivePrivateMediaId)

    const gpxSample = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="challenger">
  <trk><trkseg>
    <trkpt lat="62.1000" lon="25.1000"><ele>150</ele></trkpt>
    <trkpt lat="62.1050" lon="25.1060"><ele>175</ele></trkpt>
  </trkseg></trk>
</gpx>`
    const gpxMedia = await payload.create({
      collection: 'nitf_media',
      data: { alt: 'Challenger GPX track' },
      file: {
        data: Buffer.from(gpxSample, 'utf8'),
        mimetype: 'application/gpx+xml',
        name: `ch-track-${suffix}.gpx`,
        size: Buffer.byteLength(gpxSample, 'utf8'),
      },
    })
    gpxMediaId = Number(gpxMedia.id)
    gpxFilename = String(gpxMedia.filename)
    createdIds.media.push(gpxMediaId)

    const pubTrailhead = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: `CH Public Trailhead ${suffix}`,
        slug: `ch-pub-th-${suffix}`,
        area: areaAId,
        access_tier: 'public',
        category: 'trailhead',
        latitude: 62.101,
        longitude: 25.101,
      },
    })
    publicTrailheadId = Number(pubTrailhead.id)
    createdIds.locations.push(publicTrailheadId)

    const privTrailhead = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: `CH Private Trailhead ${suffix}`,
        slug: `ch-priv-th-${suffix}`,
        area: areaAId,
        access_tier: 'field_pass',
        category: 'trailhead',
        latitude: 62.222,
        longitude: 25.222,
        cover_image: exclusivePrivateMediaId,
      },
    })
    privateTrailheadId = Number(privTrailhead.id)
    createdIds.locations.push(privateTrailheadId)

    // Public location whose trailhead points to a field_pass trailhead & shares cover_image
    publicLocWithPrivateTrailheadSlug = `ch-pub-with-priv-th-${suffix}`
    const pubLoc = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: `CH Public Shelter Private TH ${suffix}`,
        slug: publicLocWithPrivateTrailheadSlug,
        area: areaAId,
        access_tier: 'public',
        category: 'lean_to',
        latitude: 62.105,
        longitude: 25.105,
        trailhead: privateTrailheadId,
        cover_image: sharedMediaId,
      },
    })
    publicLocWithPrivateTrailheadId = Number(pubLoc.id)
    createdIds.locations.push(publicLocWithPrivateTrailheadId)

    // Private location whose trailhead is public & shares cover_image with public location
    privateLocSlug1 = `ch-priv-loc-1-${suffix}`
    const privLoc1 = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: `CH Quiet Tarn 1 ${suffix}`,
        slug: privateLocSlug1,
        area: areaAId,
        access_tier: 'field_pass',
        category: 'lean_to',
        latitude: 62.155,
        longitude: 25.155,
        trailhead: publicTrailheadId,
        cover_image: sharedMediaId,
      },
    })
    privateLocWithPublicTrailheadId = Number(privLoc1.id)
    createdIds.locations.push(privateLocWithPublicTrailheadId)

    // Second private location with exclusive cover image in Area A (Area A now has 3 private locations, Area B has 0)
    privateLocSlug2 = `ch-priv-loc-2-${suffix}`
    const privLoc2 = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: `CH Quiet Ridge 2 ${suffix}`,
        slug: privateLocSlug2,
        area: areaAId,
        access_tier: 'field_pass',
        category: 'wild_camp',
        latitude: 62.165,
        longitude: 25.165,
        cover_image: exclusivePrivateMediaId,
      },
    })
    privateLoc2Id = Number(privLoc2.id)
    createdIds.locations.push(privateLoc2Id)

    const gear = await payload.create({
      collection: 'nitf_gear_items',
      data: {
        name: `CH Tarp ${suffix}`,
        brand: 'Hilleberg',
        category: 'shelter',
        weight_grams: 480,
      },
    })
    gearItemId = Number(gear.id)
    createdIds.gearItems.push(gearItemId)

    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      const loadout = await payload.create({
        collection: 'nitf_loadouts',
        data: {
          title: `CH ${season} Loadout ${suffix}`,
          slug: `ch-loadout-${season}-${suffix}`,
          season,
          temp_range: season === 'winter' ? '-20°C to -5°C' : '0°C to 15°C',
          description: `Seasonal ${season} breakdown`,
          items: [
            {
              item: gearItemId,
              status: season === 'winter' ? 'essential' : 'packed',
              custom_note: `Custom note for ${season}`,
            },
          ],
        },
      })
      loadoutIdsBySeason[season] = Number(loadout.id)
      createdIds.loadouts.push(Number(loadout.id))
    }

    publicDispatchSlug = `ch-pub-dispatch-${suffix}`
    const pubDisp = await payload.create({
      collection: 'nitf_dispatches',
      data: {
        title: `CH Public Dispatch ${suffix}`,
        slug: publicDispatchSlug,
        status: 'published',
        published_at: new Date().toISOString(),
        excerpt: 'Public dispatch with GPX and loadout.',
        locations: [publicLocWithPrivateTrailheadId],
        loadout: loadoutIdsBySeason.autumn,
        gpx_file: gpxMediaId,
        hero_image: sharedMediaId,
      },
    })
    publicDispatchId = Number(pubDisp.id)
    createdIds.dispatches.push(publicDispatchId)

    galleryOnlyPrivateDispatchSlug = `ch-gal-priv-dispatch-${suffix}`
    const galPrivDisp = await payload.create({
      collection: 'nitf_dispatches',
      data: {
        title: `CH Gallery-Only Private Dispatch ${suffix}`,
        slug: galleryOnlyPrivateDispatchSlug,
        status: 'published',
        published_at: new Date().toISOString(),
        excerpt: 'Links private location ONLY via gallery[0].location.',
        locations: [publicLocWithPrivateTrailheadId],
        loadout: loadoutIdsBySeason.autumn,
        gallery: [
          {
            image: exclusivePrivateMediaId,
            location: privateLoc2Id,
            caption: 'Secret ridge view',
          },
        ],
      },
    })
    galleryOnlyPrivateDispatchId = Number(galPrivDisp.id)
    createdIds.dispatches.push(galleryOnlyPrivateDispatchId)

    bothPrivateDispatchSlug = `ch-both-priv-dispatch-${suffix}`
    const bothPrivDisp = await payload.create({
      collection: 'nitf_dispatches',
      data: {
        title: `CH Both-Linked Private Dispatch ${suffix}`,
        slug: bothPrivateDispatchSlug,
        status: 'published',
        published_at: new Date().toISOString(),
        excerpt: 'Links private location via both locations and gallery.',
        locations: [privateLocWithPublicTrailheadId],
        loadout: loadoutIdsBySeason.autumn,
        gallery: [
          {
            image: exclusivePrivateMediaId,
            location: privateLoc2Id,
            caption: 'Quiet tarn camp',
          },
        ],
      },
    })
    bothPrivateDispatchId = Number(bothPrivDisp.id)
    createdIds.dispatches.push(bothPrivateDispatchId)
  })

  afterAll(async () => {
    Object.assign(process.env, savedEnv)
    clearDevOutboxEmails()

    for (const id of createdIds.magicLinks) {
      await payload.delete({ collection: 'nitf_magic_links', id }).catch(() => {})
    }
    for (const id of createdIds.polarEvents) {
      await payload.delete({ collection: 'nitf_polar_events', id }).catch(() => {})
    }
    for (const id of createdIds.fieldPasses) {
      await payload.delete({ collection: 'nitf_field_passes', id }).catch(() => {})
    }
    for (const id of createdIds.dispatches) {
      await payload.delete({ collection: 'nitf_dispatches', id }).catch(() => {})
    }
    for (const id of createdIds.loadouts) {
      await payload.delete({ collection: 'nitf_loadouts', id }).catch(() => {})
    }
    for (const id of createdIds.gearItems) {
      await payload.delete({ collection: 'nitf_gear_items', id }).catch(() => {})
    }
    for (const id of createdIds.locations) {
      await payload.delete({ collection: 'nitf_locations', id }).catch(() => {})
    }
    for (const id of createdIds.media) {
      await payload.delete({ collection: 'nitf_media', id }).catch(() => {})
    }
    for (const id of createdIds.areas) {
      await payload.delete({ collection: 'nitf_areas', id }).catch(() => {})
    }
    if (payload?.db?.destroy) {
      await payload.db.destroy()
    }
  })

  describe('1. Redaction & Triangulation Bypass Probes', () => {
    it('blocks where[access_tier][equals]=field_pass and where[latitude][greater_than]=0 from revealing private locations', async () => {
      const tierProbe = await callRest('GET', 'nitf_locations?where[access_tier][equals]=field_pass&limit=50')
      expect(tierProbe.status).toBe(200)
      const tierJson = await tierProbe.json()
      expect(tierJson.totalDocs).toBe(0)
      expect(tierJson.docs).toEqual([])

      const latProbe = await callRest('GET', `nitf_locations?where[area][equals]=${areaAId}&where[latitude][greater_than]=0&limit=50`)
      expect(latProbe.status).toBe(200)
      const latSlugs = (await latProbe.json()).docs.map((d: any) => d.slug)
      expect(latSlugs).not.toContain(privateLocSlug1)
      expect(latSlugs).not.toContain(privateLocSlug2)
      expect(latSlugs).toContain(publicLocWithPrivateTrailheadSlug)
    })

    it('prevents trailhead depth=2 expansion and GraphQL from leaking field_pass trailhead details on public locations', async () => {
      const pubRes = await callRest('GET', `nitf_locations/${publicLocWithPrivateTrailheadId}?depth=2`)
      expect(pubRes.status).toBe(200)
      const pubDoc = await pubRes.json()
      // Must NOT expand private trailhead object (no name/slug/latitude/longitude)
      expect(typeof pubDoc.trailhead).not.toBe('object')

      const gqlRes = await callGraphql(`
        query {
          Nitf_location(id: ${publicLocWithPrivateTrailheadId}) {
            id
            slug
            trailhead { id slug name latitude longitude }
          }
        }
      `)
      expect(gqlRes.status).toBe(200)
      expect(gqlRes.data.data.Nitf_location.trailhead).toBeNull()
    })

    it('blocks where[gpx_file] and where[gpx_file.filename] queries on nitf_dispatches by anonymous callers', async () => {
      const gpxIdProbe = await callRest(
        'GET',
        `nitf_dispatches?where[id][equals]=${publicDispatchId}&where[gpx_file][equals]=${gpxMediaId}`,
      )
      expect(gpxIdProbe.status).toBe(400)

      const gpxFilenameProbe = await callRest(
        'GET',
        `nitf_dispatches?where[id][equals]=${publicDispatchId}&where[gpx_file.filename][contains]=ch-track`,
      )
      expect(gpxFilenameProbe.status).toBe(400)
    })

    it('BUG REPRO 1: leaks field_pass trailhead coordinates via where[trailhead.latitude] on public locations', async () => {
      // Public location points to a field_pass trailhead (lat 62.222).
      // Anonymous REST query filters by trailhead.latitude and receives 200 with docs=[publicLoc] (oracle).
      const trailheadLatProbe = await callRest(
        'GET',
        `nitf_locations?where[id][equals]=${publicLocWithPrivateTrailheadId}&where[trailhead.latitude][equals]=62.222`,
      )
      const trailheadLatJson = await trailheadLatProbe.json()
      expect(trailheadLatProbe.status === 400 || trailheadLatJson.docs?.length === 0).toBe(true)
    })

    it('BUG REPRO 2: leaks private dispatch existence/titles/coords via where[dispatches.*] on nitf_loadouts', async () => {
      const loadoutJoinProbe = await callRest(
        'GET',
        `nitf_loadouts?where[id][equals]=${loadoutIdsBySeason.autumn}&where[dispatches.title][contains]=Private`,
      )
      const loadoutJoinJson = await loadoutJoinProbe.json()
      expect(loadoutJoinProbe.status === 400 || loadoutJoinJson.docs?.length === 0).toBe(true)
    })

    it('BUG REPRO 3: leaks field_pass trailhead coordinates/names via sort=trailhead.* on nitf_locations (REST & GraphQL)', async () => {
      const s = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      const tempArea = await payload.create({
        collection: 'nitf_areas',
        data: {
          name: `CH Sort Area ${s}`,
          slug: `ch-sort-area-${s}`,
          country: 'Finland',
          center_latitude: 63.0,
          center_longitude: 26.0,
        },
      })
      const tempLocIds: number[] = []
      try {
        const lowPubTh = await payload.create({
          collection: 'nitf_locations',
          data: {
            name: `AAA Sort Pub TH ${s}`,
            slug: `ch-sort-pub-th-${s}`,
            area: tempArea.id,
            access_tier: 'public',
            category: 'trailhead',
            latitude: 60.111,
            longitude: 24.111,
          },
        })
        tempLocIds.push(Number(lowPubTh.id))

        const highPrivTh = await payload.create({
          collection: 'nitf_locations',
          data: {
            name: `ZZZ Sort Priv TH ${s}`,
            slug: `ch-sort-priv-th-${s}`,
            area: tempArea.id,
            access_tier: 'field_pass',
            category: 'trailhead',
            latitude: 68.888,
            longitude: 28.888,
          },
        })
        tempLocIds.push(Number(highPrivTh.id))

        // Create in reverse order (high first, low second) so ID order differs from latitude order
        const pubWithHighPrivTh = await payload.create({
          collection: 'nitf_locations',
          data: {
            name: `Sort Loc High ${s}`,
            slug: `ch-sort-loc-h-${s}`,
            area: tempArea.id,
            access_tier: 'public',
            category: 'lean_to',
            latitude: 62.0,
            longitude: 25.0,
            trailhead: highPrivTh.id,
          },
        })
        tempLocIds.push(Number(pubWithHighPrivTh.id))

        const pubWithLowPubTh = await payload.create({
          collection: 'nitf_locations',
          data: {
            name: `Sort Loc Low ${s}`,
            slug: `ch-sort-loc-l-${s}`,
            area: tempArea.id,
            access_tier: 'public',
            category: 'lean_to',
            latitude: 62.0,
            longitude: 25.0,
            trailhead: lowPubTh.id,
          },
        })
        tempLocIds.push(Number(pubWithLowPubTh.id))

        const idsParam = `${pubWithHighPrivTh.id},${pubWithLowPubTh.id}`
        const sortAsc = await callRest(
          'GET',
          `nitf_locations?where[id][in]=${idsParam}&sort=trailhead.latitude`,
        )
        const sortDesc = await callRest(
          'GET',
          `nitf_locations?where[id][in]=${idsParam}&sort=-trailhead.latitude`,
        )
        const sortMulti = await callRest(
          'GET',
          `nitf_locations?where[id][in]=${idsParam}&sort=category,trailhead.name`,
        )
        const sortArr = await callRest(
          'GET',
          `nitf_locations?where[id][in]=${idsParam}&sort[0]=trailhead.latitude`,
        )

        expect(sortAsc.status).toBe(400)
        expect(sortDesc.status).toBe(400)
        expect(sortMulti.status).toBe(400)
        expect(sortArr.status).toBe(400)

        const gqlSort = await callGraphql(`
          query {
            Nitf_locations(sort: "trailhead.latitude") {
              docs { id slug }
            }
          }
        `)
        expect(gqlSort.data.errors?.length).toBeGreaterThan(0)
      } finally {
        for (const id of tempLocIds.reverse()) {
          await payload.delete({ collection: 'nitf_locations', id }).catch(() => {})
        }
        await payload.delete({ collection: 'nitf_areas', id: tempArea.id }).catch(() => {})
      }
    })

    it('BUG REPRO 4: leaks gated gpx_file filenames and private dispatch titles via sort= on nitf_dispatches and nitf_loadouts', async () => {
      const s = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      const tempDispIds: number[] = []
      const tempLoadoutIds: number[] = []
      const tempMediaIds: number[] = []
      try {
        const gpxXml = `<?xml version="1.0"?><gpx version="1.1"><trk><trkseg><trkpt lat="62.0" lon="25.0"><ele>100</ele></trkpt><trkpt lat="62.1" lon="25.1"><ele>120</ele></trkpt></trkseg></trk></gpx>`
        const gpxA = await payload.create({
          collection: 'nitf_media',
          data: { alt: 'Sort GPX A' },
          file: {
            data: Buffer.from(gpxXml, 'utf8'),
            mimetype: 'application/gpx+xml',
            name: `aaa-sort-${s}.gpx`,
            size: Buffer.byteLength(gpxXml, 'utf8'),
          },
        })
        tempMediaIds.push(Number(gpxA.id))

        const gpxZ = await payload.create({
          collection: 'nitf_media',
          data: { alt: 'Sort GPX Z' },
          file: {
            data: Buffer.from(gpxXml, 'utf8'),
            mimetype: 'application/gpx+xml',
            name: `zzz-sort-${s}.gpx`,
            size: Buffer.byteLength(gpxXml, 'utf8'),
          },
        })
        tempMediaIds.push(Number(gpxZ.id))

        const dispZ = await payload.create({
          collection: 'nitf_dispatches',
          data: {
            title: `Sort Disp Same ${s}`,
            slug: `ch-sort-disp-z-${s}`,
            status: 'published',
            published_at: new Date().toISOString(),
            excerpt: 'z',
            locations: [publicLocWithPrivateTrailheadId],
            gpx_file: gpxZ.id,
          },
        })
        tempDispIds.push(Number(dispZ.id))

        const dispA = await payload.create({
          collection: 'nitf_dispatches',
          data: {
            title: `Sort Disp Same ${s}`,
            slug: `ch-sort-disp-a-${s}`,
            status: 'published',
            published_at: new Date().toISOString(),
            excerpt: 'a',
            locations: [publicLocWithPrivateTrailheadId],
            gpx_file: gpxA.id,
          },
        })
        tempDispIds.push(Number(dispA.id))

        const dispSortGpx = await callRest(
          'GET',
          `nitf_dispatches?where[id][in]=${dispZ.id},${dispA.id}&sort=gpx_file.filename`,
        )
        expect(dispSortGpx.status).toBe(400)

        const dispSortTrailhead = await callRest(
          'GET',
          `nitf_dispatches?where[id][in]=${dispZ.id},${dispA.id}&sort=locations.trailhead.latitude`,
        )
        expect(dispSortTrailhead.status).toBe(400)

        const loZ = await payload.create({
          collection: 'nitf_loadouts',
          data: {
            title: `Sort Loadout Same ${s}`,
            slug: `ch-sort-lo-z-${s}`,
            season: 'winter',
            temp_range: '-10C',
            items: [{ item: gearItemId, status: 'essential' }],
          },
        })
        tempLoadoutIds.push(Number(loZ.id))

        const loA = await payload.create({
          collection: 'nitf_loadouts',
          data: {
            title: `Sort Loadout Same ${s}`,
            slug: `ch-sort-lo-a-${s}`,
            season: 'winter',
            temp_range: '-10C',
            items: [{ item: gearItemId, status: 'essential' }],
          },
        })
        tempLoadoutIds.push(Number(loA.id))

        const privDispZ = await payload.create({
          collection: 'nitf_dispatches',
          data: {
            title: `ZZZ Secret Sort ${s}`,
            slug: `ch-sort-privd-z-${s}`,
            status: 'published',
            published_at: new Date().toISOString(),
            excerpt: 'priv z',
            locations: [privateLocWithPublicTrailheadId],
            loadout: loZ.id,
          },
        })
        tempDispIds.push(Number(privDispZ.id))

        const privDispA = await payload.create({
          collection: 'nitf_dispatches',
          data: {
            title: `AAA Secret Sort ${s}`,
            slug: `ch-sort-privd-a-${s}`,
            status: 'published',
            published_at: new Date().toISOString(),
            excerpt: 'priv a',
            locations: [privateLocWithPublicTrailheadId],
            loadout: loA.id,
          },
        })
        tempDispIds.push(Number(privDispA.id))

        const loSortDispTitle = await callRest(
          'GET',
          `nitf_loadouts?where[id][in]=${loZ.id},${loA.id}&sort=dispatches.title`,
        )
        expect(loSortDispTitle.status).toBe(400)

        const loJoinSortGpx = await callRest(
          'GET',
          `nitf_loadouts/${loadoutIdsBySeason.autumn}?joins[dispatches][sort]=gpx_file.filename`,
        )
        expect(loJoinSortGpx.status).toBe(400)
      } finally {
        for (const id of tempDispIds) {
          await payload.delete({ collection: 'nitf_dispatches', id }).catch(() => {})
        }
        for (const id of tempLoadoutIds) {
          await payload.delete({ collection: 'nitf_loadouts', id }).catch(() => {})
        }
        for (const id of tempMediaIds) {
          await payload.delete({ collection: 'nitf_media', id }).catch(() => {})
        }
      }
    })

    it('keeps nitf_loadouts joins redacted of private dispatches (both gallery-only and top-level) while returning 100% unredacted loadout fields', async () => {
      for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
        const res = await callRest(
          'GET',
          `nitf_loadouts/${loadoutIdsBySeason[season]}?depth=2&joins[dispatches][limit]=50`,
        )
        expect(res.status).toBe(200)
        const doc = await res.json()
        expect(doc.season).toBe(season)
        expect(doc.temp_range).toBe(season === 'winter' ? '-20°C to -5°C' : '0°C to 15°C')
        expect(doc.items).toHaveLength(1)
        expect(doc.items[0].status).toBe(season === 'winter' ? 'essential' : 'packed')
        expect(doc.items[0].custom_note).toBe(`Custom note for ${season}`)

        if (season === 'autumn') {
          const joinedSlugs = (doc.dispatches?.docs ?? []).map((d: any) => d.slug)
          expect(joinedSlugs).toContain(publicDispatchSlug)
          expect(joinedSlugs).not.toContain(galleryOnlyPrivateDispatchSlug)
          expect(joinedSlugs).not.toContain(bothPrivateDispatchSlug)
        }
      }
    })

    it('gates exclusive private cover_image while preserving shared cover_image used by a public location', async () => {
      // Shared image used by both public and field_pass locations must stay accessible
      const sharedRes = await callRest('GET', `nitf_media/${sharedMediaId}`)
      expect(sharedRes.status).toBe(200)
      const sharedFileRes = await callRest('GET', `nitf_media/file/${encodeURIComponent(sharedMediaFilename)}`)
      expect(sharedFileRes.status).toBe(200)

      // Exclusive image on field_pass location / private dispatch must be blocked
      const exclRes = await callRest('GET', `nitf_media/${exclusivePrivateMediaId}`)
      expect([403, 404]).toContain(exclRes.status)
      const exclFileRes = await callRest(
        'GET',
        `nitf_media/file/${encodeURIComponent(exclusivePrivateMediaFilename)}`,
      )
      expect([403, 404]).toContain(exclFileRes.status)
    })

    it('rejects forged, expired, wrong-typ (checkoutProof), and revoked tokens on /api/nitf_media and /file/<gpx>', async () => {
      const probeEmail = `media-probe-${Date.now()}@example.com`
      const tempMember = await payload.create({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        data: {
          email_hash: hashFieldPassEmail(probeEmail),
          status: 'active',
          source: 'test',
        },
      })
      createdIds.fieldPasses.push(Number(tempMember.id))

      const expiredToken = mintFieldPassSessionToken({
        memberId: Number(tempMember.id),
        email: probeEmail,
        ttlSeconds: -30,
      })
      const checkoutProofToken = mintCheckoutProof('mock_chk_not_a_session')
      const forgedToken = 'v1.eyJ0eXAiOiJmaWVsZF9wYXNzIiwic3ViIjoxLCJlbWFpbCI6ImFAYi5jb20iLCJleHAiOjk5OTk5OTk5OTl9.invalidSig'

      for (const badToken of [expiredToken, checkoutProofToken, forgedToken]) {
        const resHeader = await callRest('GET', `nitf_media/file/${encodeURIComponent(gpxFilename)}`, {
          headers: { [FIELD_PASS_HEADER_NAME]: badToken },
        })
        expect([403, 404]).toContain(resHeader.status)

        const resCookie = await callRest('GET', `nitf_media/file/${encodeURIComponent(gpxFilename)}`, {
          headers: { cookie: `${FIELD_PASS_COOKIE_NAME}=${encodeURIComponent(badToken)}` },
        })
        expect([403, 404]).toContain(resCookie.status)
      }

      // Valid token works, then fails immediately when revoked
      const validToken = mintFieldPassSessionToken({
        memberId: Number(tempMember.id),
        email: probeEmail,
      })
      const okRes = await callRest('GET', `nitf_media/file/${encodeURIComponent(gpxFilename)}`, {
        headers: { [FIELD_PASS_HEADER_NAME]: validToken },
      })
      expect(okRes.status).toBe(200)

      // Bad header + valid cookie must NOT fall back to cookie
      const badHeaderRes = await callRest('GET', `nitf_media/file/${encodeURIComponent(gpxFilename)}`, {
        headers: {
          [FIELD_PASS_HEADER_NAME]: forgedToken,
          cookie: `${FIELD_PASS_COOKIE_NAME}=${encodeURIComponent(validToken)}`,
        },
      })
      expect([403, 404]).toContain(badHeaderRes.status)

      await payload.update({
        collection: 'nitf_field_passes',
        id: tempMember.id,
        overrideAccess: true,
        data: { status: 'revoked' },
      })
      const revokedRes = await callRest('GET', `nitf_media/file/${encodeURIComponent(gpxFilename)}`, {
        headers: { cookie: `${FIELD_PASS_COOKIE_NAME}=${encodeURIComponent(validToken)}` },
      })
      expect([403, 404]).toContain(revokedRes.status)
    })

    it('ensures has_gpx_file leaks zero filename/ID/URL and nearby.ts obeys includeFieldPass', async () => {
      const dispRes = await callRest('GET', `nitf_dispatches/${publicDispatchId}?depth=2`)
      expect(dispRes.status).toBe(200)
      const dispText = await dispRes.text()
      const dispJson = JSON.parse(dispText)
      expect(dispJson.has_gpx_file).toBe(true)
      expect(dispJson.gpx_file).toBeUndefined()
      expect(dispText).not.toContain(gpxFilename)
      expect(dispText).not.toContain(`/api/nitf_media/file/${gpxFilename}`)

      const nearbyDefault = await getNearbyLocations(62.155, 25.155, 10000, payload.db)
      const defaultSlugs = (await nearbyDefault.json()).docs.map((d: any) => d.slug)
      expect(defaultSlugs).toContain(publicLocWithPrivateTrailheadSlug)
      expect(defaultSlugs).not.toContain(privateLocSlug1)
      expect(defaultSlugs).not.toContain(privateLocSlug2)

      const nearbyUnlocked = await getNearbyLocations(62.155, 25.155, 10000, payload.db, {
        includeFieldPass: true,
      })
      const unlockedSlugs = (await nearbyUnlocked.json()).docs.map((d: any) => d.slug)
      expect(unlockedSlugs).toContain(privateLocSlug1)
      expect(unlockedSlugs).toContain(privateLocSlug2)
    })

    it('reports exact aggregated locked_count per area (3 in Area A, 0 in Area B)', async () => {
      const areaARes = await callRest('GET', `nitf_areas/${areaAId}`)
      expect((await areaARes.json()).locked_count).toBe(3)
      const areaBRes = await callRest('GET', `nitf_areas/${areaBId}`)
      expect((await areaBRes.json()).locked_count).toBe(0)
    })
  })

  describe('2. Auth, Crypto & Polar Webhook Edge Probes', () => {
    it('enforces single-use atomicity under 5-way concurrent magic-link/verify race', async () => {
      const email = `race-${Date.now()}@example.com`
      await callRest('POST', 'field-pass/mock-complete', {
        body: { email },
      })
      const passRes = await payload.find({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        where: { email_hash: { equals: hashFieldPassEmail(email) } },
      })
      createdIds.fieldPasses.push(Number(passRes.docs[0].id))

      const outboxRes = await callRest('GET', `field-pass/dev/outbox?to=${encodeURIComponent(email)}`)
      const token = (await outboxRes.json()).emails[0].token as string
      const mlDocs = await payload.find({
        collection: 'nitf_magic_links',
        overrideAccess: true,
        where: { email: { equals: email } },
      })
      mlDocs.docs.forEach((d) => createdIds.magicLinks.push(Number(d.id)))

      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          callRest('POST', 'field-pass/magic-link/verify', { body: { token } }),
        ),
      )
      const statuses = results.map((r) => r.status).sort((a, b) => a - b)
      expect(statuses).toEqual([200, 401, 401, 401, 401])
    })

    it('rejects Polar webhooks with future timestamp (>300s), tampered signature, or wrong product_id, and handles concurrent duplicate webhook_id atomically', async () => {
      const nowSec = Math.floor(Date.now() / 1000)

      // 1. Future timestamp (+400s)
      const futureBody = JSON.stringify({
        type: 'order.paid',
        data: { id: `ord_fut_${Date.now()}`, product_id: 'prod_challenger_pass', customer_email: 'fut@example.com' },
      })
      const futureRes = await callRest('POST', 'field-pass/webhooks/polar', {
        body: futureBody,
        headers: signPolarWebhook(futureBody, `wh_fut_${Date.now()}`, nowSec + 400),
      })
      expect(futureRes.status).toBe(401)

      // 2. Tampered body against valid signature for original body
      const origBody = JSON.stringify({
        type: 'order.paid',
        data: { id: `ord_tamp_${Date.now()}`, product_id: 'prod_challenger_pass', customer_email: 'tamp@example.com' },
      })
      const tamperedHeaders = signPolarWebhook(origBody, `wh_tamp_${Date.now()}`, nowSec)
      const tamperedRes = await callRest('POST', 'field-pass/webhooks/polar', {
        body: origBody.replace('tamp@example.com', 'evil@example.com'),
        headers: tamperedHeaders,
      })
      expect(tamperedRes.status).toBe(401)

      // 3. Wrong product_id -> ignored, no Field Pass created
      const wrongProdWhId = `wh_wrong_prod_${Date.now()}`
      const wrongProdEmail = `wrongprod-${Date.now()}@example.com`
      const wrongProdBody = JSON.stringify({
        type: 'order.paid',
        data: {
          id: `ord_wrong_${Date.now()}`,
          product_id: 'prod_some_other_tier',
          customer_email: wrongProdEmail,
        },
      })
      const wrongProdRes = await callRest('POST', 'field-pass/webhooks/polar', {
        body: wrongProdBody,
        headers: signPolarWebhook(wrongProdBody, wrongProdWhId, nowSec),
      })
      expect(wrongProdRes.status).toBe(200)
      expect(await wrongProdRes.json()).toEqual({ received: true, ignored: true })
      const wrongPass = await payload.find({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        where: { email_hash: { equals: hashFieldPassEmail(wrongProdEmail) } },
      })
      expect(wrongPass.docs).toHaveLength(0)
      const wrongEv = await payload.find({
        collection: 'nitf_polar_events',
        overrideAccess: true,
        where: { webhook_id: { equals: wrongProdWhId } },
      })
      wrongEv.docs.forEach((d) => createdIds.polarEvents.push(Number(d.id)))

      // 4. Concurrent duplicate webhook_id -> 1 processes, others get duplicate: true
      const dupWhId = `wh_conc_dup_${Date.now()}`
      const dupEmail = `concdup-${Date.now()}@example.com`
      const dupOrderId = `ord_conc_${Date.now()}`
      const dupBody = JSON.stringify({
        type: 'order.paid',
        data: {
          id: dupOrderId,
          checkout_id: `chk_conc_${Date.now()}`,
          product_id: 'prod_challenger_pass',
          customer_email: dupEmail,
        },
      })
      const dupHeaders = signPolarWebhook(dupBody, dupWhId, nowSec)
      const dupResponses = await Promise.all([
        callRest('POST', 'field-pass/webhooks/polar', { body: dupBody, headers: dupHeaders }),
        callRest('POST', 'field-pass/webhooks/polar', { body: dupBody, headers: dupHeaders }),
        callRest('POST', 'field-pass/webhooks/polar', { body: dupBody, headers: dupHeaders }),
      ])
      expect(dupResponses.every((r) => r.status === 200)).toBe(true)
      const dupJsons = await Promise.all(dupResponses.map((r) => r.json()))
      const nonDupCount = dupJsons.filter((j) => j.received === true && !j.duplicate).length
      const dupCount = dupJsons.filter((j) => j.received === true && j.duplicate === true).length
      expect(nonDupCount).toBe(1)
      expect(dupCount).toBe(2)

      const concPass = await payload.find({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        where: { email_hash: { equals: hashFieldPassEmail(dupEmail) } },
      })
      concPass.docs.forEach((d) => createdIds.fieldPasses.push(Number(d.id)))
      const concMl = await payload.find({
        collection: 'nitf_magic_links',
        overrideAccess: true,
        where: { email: { equals: dupEmail } },
      })
      concMl.docs.forEach((d) => createdIds.magicLinks.push(Number(d.id)))
      const concEv = await payload.find({
        collection: 'nitf_polar_events',
        overrideAccess: true,
        where: { webhook_id: { equals: dupWhId } },
      })
      concEv.docs.forEach((d) => createdIds.polarEvents.push(Number(d.id)))

      // 5. order.refunded immediately invalidates active session token
      const memberToken = mintFieldPassSessionToken({
        memberId: Number(concPass.docs[0].id),
        email: dupEmail,
      })
      expect(
        (
          await (
            await callRest('GET', 'field-pass/session', {
              headers: { [FIELD_PASS_HEADER_NAME]: memberToken },
            })
          ).json()
        ).authenticated,
      ).toBe(true)

      const refundWhId = `wh_conc_ref_${Date.now()}`
      const refundBody = JSON.stringify({
        type: 'order.refunded',
        data: { id: dupOrderId, customer_email: dupEmail },
      })
      const refundRes = await callRest('POST', 'field-pass/webhooks/polar', {
        body: refundBody,
        headers: signPolarWebhook(refundBody, refundWhId, nowSec),
      })
      expect(refundRes.status).toBe(200)
      const refEv = await payload.find({
        collection: 'nitf_polar_events',
        overrideAccess: true,
        where: { webhook_id: { equals: refundWhId } },
      })
      refEv.docs.forEach((d) => createdIds.polarEvents.push(Number(d.id)))

      const afterRefundSess = await callRest('GET', 'field-pass/session', {
        headers: { [FIELD_PASS_HEADER_NAME]: memberToken },
      })
      expect((await afterRefundSess.json()).authenticated).toBe(false)
    })

    it('rejects mismatched checkout_id vs checkoutProof, expired checkoutProof, and sessionToken masquerading as checkoutProof', async () => {
      const proofForA = mintCheckoutProof('chk_alpha')
      const expiredProof = mintCheckoutProof('chk_alpha', -10)
      const sessionAsProof = mintFieldPassSessionToken({ memberId: 1, email: 'a@b.com' })

      const mismatchRes = await callRest(
        'GET',
        'field-pass/checkout-complete?checkout_id=chk_beta',
        { headers: { [FIELD_PASS_CHECKOUT_PROOF_HEADER]: proofForA } },
      )
      expect(mismatchRes.status).toBe(401)

      const expiredRes = await callRest(
        'GET',
        'field-pass/checkout-complete?checkout_id=chk_alpha',
        { headers: { [FIELD_PASS_CHECKOUT_PROOF_HEADER]: expiredProof } },
      )
      expect(expiredRes.status).toBe(401)

      const wrongTypRes = await callRest(
        'GET',
        'field-pass/checkout-complete?checkout_id=chk_alpha',
        { headers: { [FIELD_PASS_CHECKOUT_PROOF_HEADER]: sessionAsProof } },
      )
      expect(wrongTypRes.status).toBe(401)
    })

    it('sanitizes dangerous redirectTo / returnTo payloads (//evil, /\\evil, https://, javascript:) across checkout and magic-link', async () => {
      const email = `redir-${Date.now()}@example.com`
      await callRest('POST', 'field-pass/mock-complete', { body: { email } })
      const passRes = await payload.find({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        where: { email_hash: { equals: hashFieldPassEmail(email) } },
      })
      createdIds.fieldPasses.push(Number(passRes.docs[0].id))

      for (const badRedirect of [
        '//evil.com',
        '/\\evil.com',
        'https://evil.com',
        'javascript:alert(1)',
        '///evil.com',
      ]) {
        const chkRes = await callRest('POST', 'field-pass/checkout', {
          body: { email, returnTo: badRedirect },
        })
        const chkJson = await chkRes.json()
        expect(chkJson.checkoutUrl).toContain(`returnTo=${encodeURIComponent('/')}`)

        clearDevOutboxEmails()
        await callRest('POST', 'field-pass/magic-link/request', {
          body: { email, redirectTo: badRedirect },
        })
        const outbox = await (
          await callRest('GET', `field-pass/dev/outbox?to=${encodeURIComponent(email)}`)
        ).json()
        const verifyRes = await callRest('POST', 'field-pass/magic-link/verify', {
          body: { token: outbox.emails[0].token },
        })
        expect(verifyRes.status).toBe(200)
        expect((await verifyRes.json()).redirectTo).toBe('/')
      }

      const mlDocs = await payload.find({
        collection: 'nitf_magic_links',
        overrideAccess: true,
        where: { email: { equals: email } },
      })
      mlDocs.docs.forEach((d) => createdIds.magicLinks.push(Number(d.id)))
    })
  })
})
