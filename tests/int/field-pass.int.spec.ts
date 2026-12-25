import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { getPayload, Payload, QueryError } from 'payload'
import { sql } from '@payloadcms/db-postgres'
import { REST_GET, REST_POST } from '@payloadcms/next/routes'
import { GRAPHQL_POST } from '@payloadcms/next/routes'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'
import getNearbyLocations from '@/lib/nearby'
import { clearDevOutboxEmails } from '@/lib/fieldPass/mail'
import {
  assertNoRestrictedSortPaths,
  assertNoRestrictedWherePaths,
} from '@/lib/fieldPass/redaction'
import {
  FIELD_PASS_CHECKOUT_PROOF_HEADER,
  FIELD_PASS_HEADER_NAME,
  hashFieldPassEmail,
  mintFieldPassSessionToken,
} from '@/lib/fieldPass/session'
import {
  down as fieldPassMigrationDown,
  up as fieldPassMigrationUp,
} from '@/migrations/20261206_124500_add_field_pass'
import {
  down as legalGdprMigrationDown,
  up as legalGdprMigrationUp,
} from '@/migrations/20261222_220500_field_pass_legal_and_gdpr'

let payload: Payload
let db: any
let restGet: ReturnType<typeof REST_GET>
let restPost: ReturnType<typeof REST_POST>
let graphqlPost: ReturnType<typeof GRAPHQL_POST>

const WEBHOOK_SECRET_RAW = Buffer.from('test-polar-webhook-secret-32-bytes!').toString('base64')
const TEST_WEBHOOK_SECRET = `whsec_${WEBHOOK_SECRET_RAW}`

function signPolarWebhook(rawBody: string, webhookId: string, timestampSec: number, secret = TEST_WEBHOOK_SECRET) {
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
  const req = new Request(url, {
    method,
    headers,
    body,
  })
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

describe('Field Pass — Membership, Redaction, Endpoints & Migration', () => {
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
    users: [] as number[],
  }

  let testAreaId: number
  let publicTrailheadId: number
  let publicLocId: number
  let privateLocId: number
  let publicDispatchId: number
  let privateViaLocationsDispatchId: number
  let privateViaGalleryDispatchId: number
  let gpxMediaId: number
  let publicMediaId: number
  let privateLocCoverMediaId: number
  let privateDispatchHeroMediaId: number
  let gearItemId: number
  let loadoutId: number
  let adminUser: any

  let gpxFilename: string
  let publicMediaFilename: string
  let privateMediaFilename: string
  let privateLocSlug: string
  let publicLocSlug: string
  let privateDispatchSlug: string
  let privateGalleryDispatchSlug: string
  let publicDispatchSlug: string

  const savedEnv = {
    POLAR_MOCK_MODE: process.env.POLAR_MOCK_MODE,
    POLAR_WEBHOOK_SECRET: process.env.POLAR_WEBHOOK_SECRET,
    POLAR_PRODUCT_ID: process.env.POLAR_PRODUCT_ID,
    POLAR_ACCESS_TOKEN: process.env.POLAR_ACCESS_TOKEN,
    FIELD_PASS_DEV_MODE: process.env.FIELD_PASS_DEV_MODE,
    FIELD_PASS_MAIL_TRANSPORT: process.env.FIELD_PASS_MAIL_TRANSPORT,
    FIELD_PASS_DEV_MAIL_FILE: process.env.FIELD_PASS_DEV_MAIL_FILE,
    FRONTEND_URL: process.env.FRONTEND_URL,
  }

  beforeAll(async () => {
    process.env.POLAR_MOCK_MODE = 'true'
    process.env.POLAR_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET
    process.env.POLAR_PRODUCT_ID = 'prod_field_pass_test'
    process.env.FIELD_PASS_DEV_MODE = 'true'
    process.env.FIELD_PASS_MAIL_TRANSPORT = 'dev'
    process.env.FRONTEND_URL = 'http://localhost:3103'

    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
    db = (payload.db as any).drizzle
    restGet = REST_GET(payloadConfig)
    restPost = REST_POST(payloadConfig)
    graphqlPost = GRAPHQL_POST(payloadConfig)

    clearDevOutboxEmails()

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

    adminUser = await payload.create({
      collection: 'users',
      data: {
        email: `fp-admin-${suffix}@test.com`,
        password: 'test123Password!',
        roles: 'admin',
      },
    })
    createdIds.users.push(Number(adminUser.id))

    const area = await payload.create({
      collection: 'nitf_areas',
      data: {
        name: `FP Test Region ${suffix}`,
        slug: `fp-region-${suffix}`,
        country: 'Finland',
        center_latitude: 61.5,
        center_longitude: 23.9,
        default_zoom: 11,
      },
    })
    testAreaId = Number(area.id)
    createdIds.areas.push(testAreaId)

    // Upload 3 media files: public image, private-only image, and GPX track
    const png1x1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    )
    const pubMedia = await payload.create({
      collection: 'nitf_media',
      data: { alt: 'Public trail image' },
      file: {
        data: png1x1,
        mimetype: 'image/png',
        name: `fp-public-${suffix}.png`,
        size: png1x1.length,
      },
    })
    publicMediaId = Number(pubMedia.id)
    publicMediaFilename = String(pubMedia.filename)
    createdIds.media.push(publicMediaId)

    const privLocMedia = await payload.create({
      collection: 'nitf_media',
      data: { alt: 'Private spot cover' },
      file: {
        data: png1x1,
        mimetype: 'image/png',
        name: `fp-priv-loc-${suffix}.png`,
        size: png1x1.length,
      },
    })
    privateLocCoverMediaId = Number(privLocMedia.id)
    privateMediaFilename = String(privLocMedia.filename)
    createdIds.media.push(privateLocCoverMediaId)

    const privDispMedia = await payload.create({
      collection: 'nitf_media',
      data: { alt: 'Private dispatch hero' },
      file: {
        data: png1x1,
        mimetype: 'image/png',
        name: `fp-priv-disp-${suffix}.png`,
        size: png1x1.length,
      },
    })
    privateDispatchHeroMediaId = Number(privDispMedia.id)
    createdIds.media.push(privateDispatchHeroMediaId)

    const gpxSample = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="test">
  <trk><trkseg>
    <trkpt lat="61.5000" lon="23.9000"><ele>110</ele></trkpt>
    <trkpt lat="61.5050" lon="23.9080"><ele>135</ele></trkpt>
  </trkseg></trk>
</gpx>`
    const gpxMedia = await payload.create({
      collection: 'nitf_media',
      data: { alt: 'Gated GPX track' },
      file: {
        data: Buffer.from(gpxSample, 'utf8'),
        mimetype: 'application/gpx+xml',
        name: `fp-track-${suffix}.gpx`,
        size: Buffer.byteLength(gpxSample, 'utf8'),
      },
    })
    gpxMediaId = Number(gpxMedia.id)
    gpxFilename = String(gpxMedia.filename)
    createdIds.media.push(gpxMediaId)

    const trailhead = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: `FP Public Trailhead ${suffix}`,
        slug: `fp-trailhead-${suffix}`,
        area: testAreaId,
        access_tier: 'public',
        category: 'trailhead',
        latitude: 61.501,
        longitude: 23.901,
      },
    })
    publicTrailheadId = Number(trailhead.id)
    createdIds.locations.push(publicTrailheadId)

    publicLocSlug = `fp-public-loc-${suffix}`
    const publicLoc = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: `FP Public Shelter ${suffix}`,
        slug: publicLocSlug,
        area: testAreaId,
        access_tier: 'public',
        category: 'lean_to',
        latitude: 61.502,
        longitude: 23.902,
        shelter_capacity: 4,
        tent_spaces: 2,
        trailhead: publicTrailheadId,
        cover_image: publicMediaId,
      },
    })
    publicLocId = Number(publicLoc.id)
    createdIds.locations.push(publicLocId)

    privateLocSlug = `fp-quiet-loc-${suffix}`
    const privateLoc = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: `FP Secret Quiet Tarn ${suffix}`,
        slug: privateLocSlug,
        area: testAreaId,
        access_tier: 'field_pass',
        category: 'lean_to',
        latitude: 61.512,
        longitude: 23.912,
        shelter_capacity: 2,
        tent_spaces: 3,
        trailhead: publicTrailheadId,
        cover_image: privateLocCoverMediaId,
      },
    })
    privateLocId = Number(privateLoc.id)
    createdIds.locations.push(privateLocId)

    const gear = await payload.create({
      collection: 'nitf_gear_items',
      data: {
        name: `FP Test Stove ${suffix}`,
        brand: 'Trangia',
        category: 'cook',
        weight_grams: 540,
      },
    })
    gearItemId = Number(gear.id)
    createdIds.gearItems.push(gearItemId)

    const loadout = await payload.create({
      collection: 'nitf_loadouts',
      data: {
        title: `FP Autumn Boreal Kit ${suffix}`,
        slug: `fp-loadout-${suffix}`,
        season: 'autumn',
        temp_range: '-4°C to 8°C',
        description: 'Open loadout for affiliate/review verification.',
        items: [
          {
            item: gearItemId,
            status: 'essential',
            custom_note: 'Carried in dry bag pocket.',
          },
        ],
      },
    })
    loadoutId = Number(loadout.id)
    createdIds.loadouts.push(loadoutId)

    publicDispatchSlug = `fp-pub-dispatch-${suffix}`
    const pubDispatch = await payload.create({
      collection: 'nitf_dispatches',
      data: {
        title: `FP Public Dispatch ${suffix}`,
        slug: publicDispatchSlug,
        status: 'published',
        published_at: new Date().toISOString(),
        excerpt: 'Public ridge walk with gated GPX track.',
        locations: [publicLocId],
        loadout: loadoutId,
        gpx_file: gpxMediaId,
        hero_image: publicMediaId,
      },
    })
    publicDispatchId = Number(pubDispatch.id)
    createdIds.dispatches.push(publicDispatchId)

    privateDispatchSlug = `fp-priv-dispatch-${suffix}`
    const privDispatch = await payload.create({
      collection: 'nitf_dispatches',
      data: {
        title: `FP Private Dispatch via Locations ${suffix}`,
        slug: privateDispatchSlug,
        status: 'published',
        published_at: new Date().toISOString(),
        excerpt: 'Private expedition linked via locations.',
        locations: [privateLocId],
        loadout: loadoutId,
        hero_image: privateDispatchHeroMediaId,
      },
    })
    privateViaLocationsDispatchId = Number(privDispatch.id)
    createdIds.dispatches.push(privateViaLocationsDispatchId)

    privateGalleryDispatchSlug = `fp-priv-gallery-dispatch-${suffix}`
    const privGalleryDispatch = await payload.create({
      collection: 'nitf_dispatches',
      data: {
        title: `FP Private Dispatch via Gallery ${suffix}`,
        slug: privateGalleryDispatchSlug,
        status: 'published',
        published_at: new Date().toISOString(),
        excerpt: 'Private expedition linked ONLY via gallery[].location.',
        locations: [publicLocId],
        gallery: [
          {
            image: privateDispatchHeroMediaId,
            location: privateLocId,
            caption: 'Quiet tarn photo',
          },
        ],
      },
    })
    privateViaGalleryDispatchId = Number(privGalleryDispatch.id)
    createdIds.dispatches.push(privateViaGalleryDispatchId)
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
    for (const id of createdIds.users) {
      await payload.delete({ collection: 'users', id }).catch(() => {})
    }

    if (payload?.db?.destroy) {
      await payload.db.destroy()
    }
  })

  describe('Polar Checkout, Webhook Fulfillment & Idempotency', () => {
    it('creates mock checkout session with signed checkoutProof and validates open-redirect returnTo', async () => {
      const res = await callRest('POST', 'field-pass/checkout', {
        body: { email: 'Hiker@Example.com', returnTo: 'https://evil.example/phish' },
      })
      expect(res.status).toBe(200)
      const json = await res.json()
      expect(json.mode).toBe('mock')
      expect(json.checkoutId).toMatch(/^mock_chk_/)
      expect(json.checkoutProof).toMatch(/^v1\./)
      expect(json.checkoutUrl).toContain(`returnTo=${encodeURIComponent('/')}`)
    })

    it('creates live Polar checkout via Polar REST API when POLAR_MOCK_MODE=false', async () => {
      process.env.POLAR_MOCK_MODE = 'false'
      process.env.POLAR_ACCESS_TOKEN = 'polar_oat_test_123'
      process.env.POLAR_PRODUCT_ID = 'prod_field_pass_test'

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'chk_live_123',
            url: 'https://checkout.polar.sh/chk_live_123',
          }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        ),
      )

      try {
        const res = await callRest('POST', 'field-pass/checkout', {
          body: { email: 'Live@Example.com', returnTo: '/dispatches/test' },
        })
        expect(res.status).toBe(200)
        const json = await res.json()
        expect(json.mode).toBe('polar')
        expect(json.checkoutId).toBe('chk_live_123')
        expect(json.checkoutUrl).toBe('https://checkout.polar.sh/chk_live_123')
        expect(json.checkoutProof).toMatch(/^v1\./)
        expect(fetchSpy).toHaveBeenCalledTimes(1)
      } finally {
        fetchSpy.mockRestore()
        process.env.POLAR_MOCK_MODE = 'true'
      }
    })

    it('rejects Polar webhooks with invalid signature or stale timestamp (>300s)', async () => {
      const payloadJson = JSON.stringify({
        type: 'order.paid',
        data: { id: 'ord_bad_sig', customer_email: 'bad@example.com' },
      })
      const nowSec = Math.floor(Date.now() / 1000)

      // Bad signature
      const badRes = await callRest('POST', 'field-pass/webhooks/polar', {
        body: payloadJson,
        headers: {
          'webhook-id': 'wh_bad_1',
          'webhook-timestamp': String(nowSec),
          'webhook-signature': 'v1,invalidSignatureBase64==',
          'content-type': 'application/json',
        },
      })
      expect(badRes.status).toBe(401)

      // Stale timestamp (400s old)
      const staleHeaders = signPolarWebhook(payloadJson, 'wh_stale_1', nowSec - 400)
      const staleRes = await callRest('POST', 'field-pass/webhooks/polar', {
        body: payloadJson,
        headers: staleHeaders,
      })
      expect(staleRes.status).toBe(401)
    })

    it('fulfills order.paid webhook idempotently, completes checkout with proof, and revokes on order.refunded', async () => {
      // 1. Start checkout to get checkoutId & checkoutProof
      const chkRes = await callRest('POST', 'field-pass/checkout', {
        body: { email: 'member1@example.com', returnTo: '/field-pass' },
      })
      const chkJson = await chkRes.json()
      const checkoutId = chkJson.checkoutId as string
      const checkoutProof = chkJson.checkoutProof as string

      // Before webhook arrives, checkout-complete returns activated: false
      const preRes = await callRest(
        'GET',
        `field-pass/checkout-complete?checkout_id=${encodeURIComponent(checkoutId)}`,
        { headers: { [FIELD_PASS_CHECKOUT_PROOF_HEADER]: checkoutProof } },
      )
      expect(preRes.status).toBe(200)
      expect(await preRes.json()).toEqual({ activated: false })

      // Rejects missing or wrong checkout proof
      const badProofRes = await callRest(
        'GET',
        `field-pass/checkout-complete?checkout_id=${encodeURIComponent(checkoutId)}`,
        { headers: { [FIELD_PASS_CHECKOUT_PROOF_HEADER]: 'v1.tampered.sig' } },
      )
      expect(badProofRes.status).toBe(401)

      // 2. Deliver signed Polar order.paid webhook
      const webhookId = `wh_paid_${Date.now()}`
      const orderId = `ord_paid_${Date.now()}`
      const rawWebhook = JSON.stringify({
        type: 'order.paid',
        data: {
          id: orderId,
          checkout_id: checkoutId,
          product_id: 'prod_field_pass_test',
          customer_id: 'cus_test_1',
          total_amount: 1900,
          currency: 'eur',
          customer: { email: 'Member1@Example.com' },
          metadata: { return_to: '/dispatches/test' },
        },
      })
      const nowSec = Math.floor(Date.now() / 1000)
      const whRes = await callRest('POST', 'field-pass/webhooks/polar', {
        body: rawWebhook,
        headers: signPolarWebhook(rawWebhook, webhookId, nowSec),
      })
      expect(whRes.status).toBe(200)
      expect(await whRes.json()).toEqual({ received: true })

      // 3. Duplicate webhook delivery is atomically ignored
      const dupRes = await callRest('POST', 'field-pass/webhooks/polar', {
        body: rawWebhook,
        headers: signPolarWebhook(rawWebhook, webhookId, nowSec),
      })
      expect(dupRes.status).toBe(200)
      expect(await dupRes.json()).toEqual({ received: true, duplicate: true })

      // Track DB records for cleanup
      const passQuery = await payload.find({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        where: { email_hash: { equals: hashFieldPassEmail('member1@example.com') } },
      })
      expect(passQuery.docs).toHaveLength(1)
      const passDoc = passQuery.docs[0]
      createdIds.fieldPasses.push(Number(passDoc.id))
      expect(passDoc.status).toBe('active')
      expect(passDoc.amount_cents).toBe(1900)
      expect((passDoc as unknown as Record<string, unknown>).email).toBeUndefined()

      const eventQuery = await payload.find({
        collection: 'nitf_polar_events',
        overrideAccess: true,
        where: { webhook_id: { equals: webhookId } },
      })
      expect(eventQuery.docs).toHaveLength(1)
      createdIds.polarEvents.push(Number(eventQuery.docs[0].id))

      // 4. Checkout-complete succeeds with valid proof and sets HTTP-only cookie
      const completeRes = await callRest(
        'GET',
        `field-pass/checkout-complete?checkout_id=${encodeURIComponent(checkoutId)}`,
        { headers: { [FIELD_PASS_CHECKOUT_PROOF_HEADER]: checkoutProof } },
      )
      expect(completeRes.status).toBe(200)
      const completeJson = await completeRes.json()
      expect(completeJson.activated).toBe(true)
      expect(completeJson.sessionToken).toMatch(/^v1\./)
      expect(completeJson.member.email).toBeNull()
      expect(completeRes.headers.get('set-cookie')).toContain('nitf_field_pass=')
      expect(completeRes.headers.get('set-cookie')).toContain('HttpOnly')

      // 5. Session endpoint recognizes token before refund
      const sessRes = await callRest('GET', 'field-pass/session', {
        headers: { [FIELD_PASS_HEADER_NAME]: completeJson.sessionToken },
      })
      expect(sessRes.status).toBe(200)
      const sessJson = await sessRes.json()
      expect(sessJson.authenticated).toBe(true)
      expect(sessJson.member.email).toBeNull()
      expect(sessJson.devCapabilities).toEqual({ mockCheckout: true, devOutbox: true })

      // 6. Deliver order.refunded webhook -> revokes pass & invalidates session immediately
      const refundWebhookId = `wh_refund_${Date.now()}`
      const refundBody = JSON.stringify({
        type: 'order.refunded',
        data: {
          id: orderId,
          checkout_id: checkoutId,
          customer: { email: 'member1@example.com' },
        },
      })
      const refundRes = await callRest('POST', 'field-pass/webhooks/polar', {
        body: refundBody,
        headers: signPolarWebhook(refundBody, refundWebhookId, nowSec),
      })
      expect(refundRes.status).toBe(200)

      const refundEventQuery = await payload.find({
        collection: 'nitf_polar_events',
        overrideAccess: true,
        where: { webhook_id: { equals: refundWebhookId } },
      })
      if (refundEventQuery.docs[0]) {
        createdIds.polarEvents.push(Number(refundEventQuery.docs[0].id))
      }

      const revokedSessRes = await callRest('GET', 'field-pass/session', {
        headers: { [FIELD_PASS_HEADER_NAME]: completeJson.sessionToken },
      })
      const revokedSessJson = await revokedSessRes.json()
      expect(revokedSessJson.authenticated).toBe(false)
      expect(revokedSessJson.member).toBeNull()
    })

    it('supports order.created when status=paid', async () => {
      const email = `created-paid-${Date.now()}@example.com`
      const webhookId = `wh_created_${Date.now()}`
      const rawBody = JSON.stringify({
        type: 'order.created',
        data: {
          id: `ord_created_${Date.now()}`,
          status: 'paid',
          product_id: 'prod_field_pass_test',
          customer_email: email,
          net_amount: 1500,
          currency: 'eur',
        },
      })
      const res = await callRest('POST', 'field-pass/webhooks/polar', {
        body: rawBody,
        headers: signPolarWebhook(rawBody, webhookId, Math.floor(Date.now() / 1000)),
      })
      expect(res.status).toBe(200)
      const pass = await payload.find({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        where: { email_hash: { equals: hashFieldPassEmail(email) } },
      })
      expect(pass.docs).toHaveLength(1)
      expect(pass.docs[0].status).toBe('active')
      createdIds.fieldPasses.push(Number(pass.docs[0].id))

      const ev = await payload.find({
        collection: 'nitf_polar_events',
        overrideAccess: true,
        where: { webhook_id: { equals: webhookId } },
      })
      if (ev.docs[0]) createdIds.polarEvents.push(Number(ev.docs[0].id))
    })

    it('activates on subscription.active and revokes on subscription.revoked', async () => {
      const email = `sub-member-${Date.now()}@example.com`
      const customerId = `cust_sub_${Date.now()}`
      const activeWhId = `wh_sub_active_${Date.now()}`
      const activeBody = JSON.stringify({
        type: 'subscription.active',
        data: {
          id: `sub_${Date.now()}`,
          status: 'active',
          product_id: 'prod_field_pass_test',
          customer_id: customerId,
          customer: { id: customerId, email },
          amount: 200,
          currency: 'eur',
        },
      })

      const activeRes = await callRest('POST', 'field-pass/webhooks/polar', {
        body: activeBody,
        headers: signPolarWebhook(activeBody, activeWhId, Math.floor(Date.now() / 1000)),
      })
      expect(activeRes.status).toBe(200)

      const passAfterActive = await payload.find({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        where: { email_hash: { equals: hashFieldPassEmail(email) } },
      })
      expect(passAfterActive.docs).toHaveLength(1)
      expect(passAfterActive.docs[0].status).toBe('active')
      createdIds.fieldPasses.push(Number(passAfterActive.docs[0].id))

      const activeEv = await payload.find({
        collection: 'nitf_polar_events',
        overrideAccess: true,
        where: { webhook_id: { equals: activeWhId } },
      })
      if (activeEv.docs[0]) createdIds.polarEvents.push(Number(activeEv.docs[0].id))

      // Deliver subscription.revoked -> revokes access by polarCustomerId/email
      const revokeWhId = `wh_sub_revoked_${Date.now()}`
      const revokeBody = JSON.stringify({
        type: 'subscription.revoked',
        data: {
          id: `sub_${Date.now()}`,
          status: 'revoked',
          product_id: 'prod_field_pass_test',
          customer_id: customerId,
          customer: { id: customerId, email },
        },
      })
      const revokeRes = await callRest('POST', 'field-pass/webhooks/polar', {
        body: revokeBody,
        headers: signPolarWebhook(revokeBody, revokeWhId, Math.floor(Date.now() / 1000)),
      })
      expect(revokeRes.status).toBe(200)

      const passAfterRevoke = await payload.find({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        where: { email_hash: { equals: hashFieldPassEmail(email) } },
      })
      expect(passAfterRevoke.docs[0].status).toBe('revoked')

      const revokeEv = await payload.find({
        collection: 'nitf_polar_events',
        overrideAccess: true,
        where: { webhook_id: { equals: revokeWhId } },
      })
      if (revokeEv.docs[0]) createdIds.polarEvents.push(Number(revokeEv.docs[0].id))
    })

    it('splits comma-separated POLAR_PRODUCT_ID in checkout and protects upgraded lifetime passes from old subscription revocation', async () => {
      const prevProductId = process.env.POLAR_PRODUCT_ID
      process.env.POLAR_PRODUCT_ID = 'prod_monthly, prod_yearly, prod_lifetime'
      process.env.POLAR_MOCK_MODE = 'false'
      process.env.POLAR_ACCESS_TOKEN = 'polar_oat_test_multi'

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({ id: 'chk_multi_1', url: 'https://checkout.polar.sh/chk_multi_1' }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        ),
      )

      try {
        const chkRes = await callRest('POST', 'field-pass/checkout', {
          body: { email: 'multi@example.com', returnTo: '/' },
        })
        expect(chkRes.status).toBe(200)
        const [, init] = fetchSpy.mock.calls[0]
        const sentBody = JSON.parse(String(init?.body || '{}'))
        expect(sentBody.products).toEqual(['prod_monthly', 'prod_yearly', 'prod_lifetime'])

        // Missing product_id on activation is ignored (no bypass)
        const noProdEmail = `noprod-${Date.now()}@example.com`
        const noProdWh = `wh_noprod_${Date.now()}`
        const noProdBody = JSON.stringify({
          type: 'order.paid',
          data: { id: `ord_noprod_${Date.now()}`, customer: { email: noProdEmail } },
        })
        const noProdRes = await callRest('POST', 'field-pass/webhooks/polar', {
          body: noProdBody,
          headers: signPolarWebhook(noProdBody, noProdWh, Math.floor(Date.now() / 1000)),
        })
        expect(noProdRes.status).toBe(200)
        expect((await noProdRes.json()).ignored).toBe(true)
        const noProdPass = await payload.find({
          collection: 'nitf_field_passes',
          overrideAccess: true,
          where: { email_hash: { equals: hashFieldPassEmail(noProdEmail) } },
        })
        expect(noProdPass.docs).toHaveLength(0)

        // Member upgrades to prod_lifetime -> later subscription.revoked for prod_monthly does NOT revoke lifetime pass
        const upgEmail = `lifetime-${Date.now()}@example.com`
        const upgCust = `cust_life_${Date.now()}`
        const lifeWh = `wh_life_${Date.now()}`
        const lifeBody = JSON.stringify({
          type: 'order.paid',
          data: {
            id: `ord_life_${Date.now()}`,
            product_id: 'prod_lifetime',
            customer_id: upgCust,
            customer: { id: upgCust, email: upgEmail },
            amount: 5000,
            currency: 'eur',
          },
        })
        expect(
          (
            await callRest('POST', 'field-pass/webhooks/polar', {
              body: lifeBody,
              headers: signPolarWebhook(lifeBody, lifeWh, Math.floor(Date.now() / 1000)),
            })
          ).status,
        ).toBe(200)

        const oldSubWh = `wh_old_sub_${Date.now()}`
        const oldSubBody = JSON.stringify({
          type: 'subscription.revoked',
          data: {
            id: `sub_old_${Date.now()}`,
            product_id: 'prod_monthly',
            customer_id: upgCust,
            customer: { id: upgCust, email: upgEmail },
          },
        })
        expect(
          (
            await callRest('POST', 'field-pass/webhooks/polar', {
              body: oldSubBody,
              headers: signPolarWebhook(oldSubBody, oldSubWh, Math.floor(Date.now() / 1000)),
            })
          ).status,
        ).toBe(200)

        const lifePass = await payload.find({
          collection: 'nitf_field_passes',
          overrideAccess: true,
          where: { email_hash: { equals: hashFieldPassEmail(upgEmail) } },
        })
        expect(lifePass.docs).toHaveLength(1)
        expect(lifePass.docs[0].status).toBe('active')
        createdIds.fieldPasses.push(Number(lifePass.docs[0].id))

        for (const wid of [noProdWh, lifeWh, oldSubWh]) {
          const ev = await payload.find({
            collection: 'nitf_polar_events',
            overrideAccess: true,
            where: { webhook_id: { equals: wid } },
          })
          if (ev.docs[0]) createdIds.polarEvents.push(Number(ev.docs[0].id))
        }
      } finally {
        fetchSpy.mockRestore()
        process.env.POLAR_PRODUCT_ID = prevProductId
        process.env.POLAR_MOCK_MODE = 'true'
      }
    })
  })

  describe('Magic-Link Auth, Single-Use Atomicity, Dev Outbox & Session Fallbacks', () => {
    it('completes mock purchase, captures dev outbox + JSONL mail file, and enforces atomic single-use magic links', async () => {
      const tmpMailFile = path.join(os.tmpdir(), `fp-dev-mail-${Date.now()}.jsonl`)
      process.env.FIELD_PASS_DEV_MAIL_FILE = tmpMailFile
      clearDevOutboxEmails()

      const email = `magic-${Date.now()}@example.com`
      const mockRes = await callRest('POST', 'field-pass/mock-complete', {
        body: { email, checkoutId: `mock_chk_test_${Date.now()}` },
      })
      expect(mockRes.status).toBe(200)
      expect(await mockRes.json()).toEqual({ ok: true })

      const passRes = await payload.find({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        where: { email_hash: { equals: hashFieldPassEmail(email) } },
      })
      const pass = passRes.docs[0]
      expect(pass).toBeDefined()
      createdIds.fieldPasses.push(Number(pass.id))

      // Request another magic link with unsafe redirectTo -> sanitized to '/'
      const reqUnsafe = await callRest('POST', 'field-pass/magic-link/request', {
        body: { email, redirectTo: '//evil.com/steal' },
      })
      expect(reqUnsafe.status).toBe(200)

      // Request magic link with safe redirectTo
      const reqSafe = await callRest('POST', 'field-pass/magic-link/request', {
        body: { email, redirectTo: `/locations/${privateLocSlug}` },
      })
      expect(reqSafe.status).toBe(200)

      // Unknown email returns identical anti-enumeration response without adding to outbox
      const unknownReq = await callRest('POST', 'field-pass/magic-link/request', {
        body: { email: 'nonexistent-user@example.com' },
      })
      expect(unknownReq.status).toBe(200)

      const outboxRes = await callRest('GET', `field-pass/dev/outbox?to=${encodeURIComponent(email)}`)
      expect(outboxRes.status).toBe(200)
      const outboxJson = await outboxRes.json()
      expect(outboxJson.emails.length).toBeGreaterThanOrEqual(2)
      const latestEmail = outboxJson.emails[0]
      expect(latestEmail.token).toBeTruthy()
      expect(latestEmail.verifyUrl).toContain('/field-pass/verify?token=')

      // Verify JSONL file written and plaintext token is NOT persisted in DB
      expect(fs.existsSync(tmpMailFile)).toBe(true)
      const jsonlLines = fs.readFileSync(tmpMailFile, 'utf8').trim().split('\n')
      expect(jsonlLines.length).toBeGreaterThanOrEqual(2)
      fs.unlinkSync(tmpMailFile)
      delete process.env.FIELD_PASS_DEV_MAIL_FILE

      const mlDocs = await payload.find({
        collection: 'nitf_magic_links',
        overrideAccess: true,
        where: { email: { equals: email } },
      })
      for (const doc of mlDocs.docs) {
        createdIds.magicLinks.push(Number(doc.id))
        expect(doc.token_hash).not.toBe(latestEmail.token)
      }

      // Concurrent atomic replay check: two simultaneous verifies with same token -> exactly 1 succeeds
      const [verifyA, verifyB] = await Promise.all([
        callRest('POST', 'field-pass/magic-link/verify', { body: { token: latestEmail.token } }),
        callRest('POST', 'field-pass/magic-link/verify', { body: { token: latestEmail.token } }),
      ])
      const statuses = [verifyA.status, verifyB.status].sort((a, b) => a - b)
      expect(statuses).toEqual([200, 401])

      const winnerRes = verifyA.status === 200 ? verifyA : verifyB
      const winnerJson = await winnerRes.json()
      expect(winnerJson.ok).toBe(true)
      expect(winnerJson.redirectTo).toBe(`/locations/${privateLocSlug}`)
      expect(winnerJson.sessionToken).toMatch(/^v1\./)
      expect(winnerRes.headers.get('set-cookie')).toContain('HttpOnly')

      // Verify HTTP-only cookie works on GET /api/field-pass/session
      const cookieHeader = `nitf_field_pass=${encodeURIComponent(winnerJson.sessionToken)}`
      const sessWithCookie = await callRest('GET', 'field-pass/session', {
        headers: { cookie: cookieHeader },
      })
      const sessWithCookieJson = await sessWithCookie.json()
      expect(sessWithCookieJson.authenticated).toBe(true)
      expect(sessWithCookieJson.member.email).toBe(email)

      // Verify unsafe redirect stored earlier was sanitized to '/'
      const unsafeToken = outboxJson.emails[1].token
      const unsafeVerify = await callRest('POST', 'field-pass/magic-link/verify', {
        body: { token: unsafeToken },
      })
      expect(unsafeVerify.status).toBe(200)
      expect((await unsafeVerify.json()).redirectTo).toBe('/')

      const remainingLinksAfterTwo = await payload.find({
        collection: 'nitf_magic_links',
        overrideAccess: true,
        where: { email: { equals: email } },
      })
      // mock-complete issued a welcome magic link (outboxJson.emails[2]) in addition to reqUnsafe/reqSafe
      expect(remainingLinksAfterTwo.docs).toHaveLength(1)

      const welcomeVerify = await callRest('POST', 'field-pass/magic-link/verify', {
        body: { token: outboxJson.emails[2].token },
      })
      expect(welcomeVerify.status).toBe(200)

      const remainingLinks = await payload.find({
        collection: 'nitf_magic_links',
        overrideAccess: true,
        where: { email: { equals: email } },
      })
      expect(remainingLinks.docs).toHaveLength(0)

      // Verify expired magic link is rejected
      const expiredRaw = crypto.randomBytes(32).toString('hex')
      const expiredHash = crypto.createHash('sha256').update(expiredRaw, 'utf8').digest('hex')
      const expiredLink = await payload.create({
        collection: 'nitf_magic_links',
        overrideAccess: true,
        data: {
          email,
          token_hash: expiredHash,
          membership: pass.id,
          expires_at: new Date(Date.now() - 60_000).toISOString(),
        },
      })
      createdIds.magicLinks.push(Number(expiredLink.id))

      const expiredVerify = await callRest('POST', 'field-pass/magic-link/verify', {
        body: { token: expiredRaw },
      })
      expect(expiredVerify.status).toBe(401)

      // Logout clears cookie
      const logoutRes = await callRest('POST', 'field-pass/logout')
      expect(logoutRes.status).toBe(200)
      expect(logoutRes.headers.get('set-cookie')).toContain('Max-Age=0')
    })

    it('gracefully falls back to unauthenticated for deleted membership or invalid sub claim', async () => {
      const deletedEmail = `deleted-${Date.now()}@example.com`
      const tempPass = await payload.create({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        data: {
          email_hash: hashFieldPassEmail(deletedEmail),
          status: 'active',
          source: 'test',
        },
      })
      const tokenForDeleted = mintFieldPassSessionToken({
        memberId: Number(tempPass.id),
        email: deletedEmail,
      })
      await payload.delete({
        collection: 'nitf_field_passes',
        id: tempPass.id,
        overrideAccess: true,
      })

      const resDeleted = await callRest('GET', 'field-pass/session', {
        headers: { [FIELD_PASS_HEADER_NAME]: tokenForDeleted },
      })
      expect(resDeleted.status).toBe(200)
      expect((await resDeleted.json()).authenticated).toBe(false)

      // Tampered/non-positive sub claim
      const badSubToken = mintFieldPassSessionToken({
        memberId: 0,
        email: 'bad@example.com',
      })
      const resBadSub = await callRest('GET', 'field-pass/session', {
        headers: { [FIELD_PASS_HEADER_NAME]: badSubToken },
      })
      expect(resBadSub.status).toBe(200)
      expect((await resBadSub.json()).authenticated).toBe(false)
    })

    it('disables dev endpoints when flags are off', async () => {
      process.env.POLAR_MOCK_MODE = 'false'
      process.env.FIELD_PASS_DEV_MODE = 'false'
      try {
        const mockRes = await callRest('POST', 'field-pass/mock-complete', {
          body: { email: 'test@example.com' },
        })
        expect(mockRes.status).toBe(404)

        const outboxRes = await callRest('GET', 'field-pass/dev/outbox')
        expect(outboxRes.status).toBe(404)

        const sessRes = await callRest('GET', 'field-pass/session')
        const sessJson = await sessRes.json()
        expect(sessJson.devCapabilities).toEqual({ mockCheckout: false, devOutbox: false })
      } finally {
        process.env.POLAR_MOCK_MODE = 'true'
        process.env.FIELD_PASS_DEV_MODE = 'true'
      }
    })
  })

  describe('Server-Side Redaction Across REST, GraphQL, Depth, Media, Nearby & Loadouts', () => {
    let memberToken: string

    beforeAll(async () => {
      const redactionEmail = `redaction-member-${Date.now()}@example.com`
      const member = await payload.create({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        data: {
          email_hash: hashFieldPassEmail(redactionEmail),
          status: 'active',
          source: 'test',
        },
      })
      createdIds.fieldPasses.push(Number(member.id))
      memberToken = mintFieldPassSessionToken({
        memberId: Number(member.id),
        email: redactionEmail,
      })
    })

    it('gates nitf_locations across REST, GraphQL, Local API, and depth expansion', async () => {
      // Anon REST list
      const anonLocsRes = await callRest('GET', `nitf_locations?where[area][equals]=${testAreaId}&limit=50`)
      expect(anonLocsRes.status).toBe(200)
      const anonLocs = await anonLocsRes.json()
      const anonSlugs = anonLocs.docs.map((d: any) => d.slug)
      expect(anonSlugs).toContain(publicLocSlug)
      expect(anonSlugs).not.toContain(privateLocSlug)

      // Anon REST direct slug lookup
      const anonPrivateLookup = await callRest('GET', `nitf_locations?where[slug][equals]=${privateLocSlug}`)
      expect((await anonPrivateLookup.json()).docs).toHaveLength(0)

      // Anon GraphQL query
      const gqlAnon = await callGraphql(`
        query {
          Nitf_locations(where: { area: { equals: ${testAreaId} } }, limit: 50) {
            docs { id slug access_tier latitude longitude }
          }
        }
      `)
      expect(gqlAnon.status).toBe(200)
      expect(gqlAnon.data.errors).toBeUndefined()
      const gqlAnonSlugs = gqlAnon.data.data.Nitf_locations.docs.map((d: any) => d.slug)
      expect(gqlAnonSlugs).toContain(publicLocSlug)
      expect(gqlAnonSlugs).not.toContain(privateLocSlug)

      // Anon Local API with overrideAccess: false
      const localAnon = await payload.find({
        collection: 'nitf_locations',
        overrideAccess: false,
        where: { id: { equals: privateLocId } },
      })
      expect(localAnon.docs).toHaveLength(0)

      // Member REST reveals full quiet location including coords, trailhead & capacities
      const memberLocsRes = await callRest('GET', `nitf_locations?where[slug][equals]=${privateLocSlug}&depth=1`, {
        headers: { [FIELD_PASS_HEADER_NAME]: memberToken },
      })
      const memberLocs = await memberLocsRes.json()
      expect(memberLocs.docs).toHaveLength(1)
      const unlockedLoc = memberLocs.docs[0]
      expect(unlockedLoc.latitude).toBe(61.512)
      expect(unlockedLoc.longitude).toBe(23.912)
      expect(unlockedLoc.shelter_capacity).toBe(2)
      expect(unlockedLoc.tent_spaces).toBe(3)
      expect(unlockedLoc.trailhead?.id ?? unlockedLoc.trailhead).toBe(publicTrailheadId)

      // Member GraphQL reveals quiet location
      const gqlMember = await callGraphql(
        `query {
          Nitf_locations(where: { slug: { equals: "${privateLocSlug}" } }) {
            docs { id slug latitude longitude shelter_capacity tent_spaces }
          }
        }`,
        { [FIELD_PASS_HEADER_NAME]: memberToken },
      )
      expect(gqlMember.data.errors).toBeUndefined()
      expect(gqlMember.data.data.Nitf_locations.docs).toHaveLength(1)
    })

    it('populates nitf_areas.locked_count accurately for anon and returns 0 for Field Pass & staff', async () => {
      const anonAreaRes = await callRest('GET', `nitf_areas/${testAreaId}`)
      expect(anonAreaRes.status).toBe(200)
      const anonArea = await anonAreaRes.json()
      expect(anonArea.locked_count).toBe(1)

      const memberAreaRes = await callRest('GET', `nitf_areas/${testAreaId}`, {
        headers: { [FIELD_PASS_HEADER_NAME]: memberToken },
      })
      const memberArea = await memberAreaRes.json()
      expect(memberArea.locked_count).toBe(0)

      const staffArea = await payload.findByID({
        collection: 'nitf_areas',
        id: testAreaId,
        user: adminUser,
        overrideAccess: false,
      })
      expect(staffArea.locked_count).toBe(0)
    })

    it('excludes dispatches linked via locations OR gallery[].location and strips gpx_file while setting has_gpx_file', async () => {
      // Anon REST
      const anonDispRes = await callRest('GET', 'nitf_dispatches?limit=100')
      expect(anonDispRes.status).toBe(200)
      const anonDocs = (await anonDispRes.json()).docs
      const anonPub = anonDocs.find((d: any) => d.slug === publicDispatchSlug)
      expect(anonPub).toBeDefined()
      expect(anonPub.has_gpx_file).toBe(true)
      expect(anonPub.gpx_file).toBeUndefined()
      expect(anonDocs.some((d: any) => d.slug === privateDispatchSlug)).toBe(false)
      expect(anonDocs.some((d: any) => d.slug === privateGalleryDispatchSlug)).toBe(false)

      // Anon GraphQL (also confirms gpx_file is stripped and private dispatches excluded)
      const gqlDisp = await callGraphql(`
        query {
          Nitf_dispatches(limit: 100) {
            docs {
              slug
              has_gpx_file
              gpx_file { id url filename }
            }
          }
        }
      `)
      expect(gqlDisp.data.errors).toBeUndefined()
      const gqlDocs = gqlDisp.data.data.Nitf_dispatches.docs
      const gqlPub = gqlDocs.find((d: any) => d.slug === publicDispatchSlug)
      expect(gqlPub).toBeDefined()
      expect(gqlPub.has_gpx_file).toBe(true)
      expect(gqlPub.gpx_file).toBeNull()
      expect(gqlDocs.some((d: any) => d.slug === privateDispatchSlug)).toBe(false)
      expect(gqlDocs.some((d: any) => d.slug === privateGalleryDispatchSlug)).toBe(false)

      // Member REST unlocks all 3 dispatches and populates gpx_file
      const memberDispRes = await callRest('GET', 'nitf_dispatches?limit=100&depth=1', {
        headers: { [FIELD_PASS_HEADER_NAME]: memberToken },
      })
      const memberDocs = (await memberDispRes.json()).docs
      const memberPub = memberDocs.find((d: any) => d.slug === publicDispatchSlug)
      expect(memberPub.has_gpx_file).toBe(true)
      expect(memberPub.gpx_file?.id).toBe(gpxMediaId)
      expect(memberDocs.some((d: any) => d.slug === privateDispatchSlug)).toBe(true)
      expect(memberDocs.some((d: any) => d.slug === privateGalleryDispatchSlug)).toBe(true)
    })

    it('gates .gpx media and exclusive private media on REST & file download routes while keeping public media open', async () => {
      // Public media remains accessible to anon
      const pubMediaRes = await callRest('GET', `nitf_media/${publicMediaId}`)
      expect(pubMediaRes.status).toBe(200)
      const pubFileRes = await callRest('GET', `nitf_media/file/${encodeURIComponent(publicMediaFilename)}`)
      expect(pubFileRes.status).toBe(200)

      // GPX media (even on public dispatch) is blocked for anon on list, by ID, and /file/
      const anonMediaList = await callRest('GET', 'nitf_media?limit=100')
      const anonMediaIds = (await anonMediaList.json()).docs.map((m: any) => m.id)
      expect(anonMediaIds).toContain(publicMediaId)
      expect(anonMediaIds).not.toContain(gpxMediaId)
      expect(anonMediaIds).not.toContain(privateLocCoverMediaId)
      // Published locked dispatch hero images remain publicly viewable for blurred teaser cards
      expect(anonMediaIds).toContain(privateDispatchHeroMediaId)

      const anonGpxById = await callRest('GET', `nitf_media/${gpxMediaId}`)
      expect([403, 404]).toContain(anonGpxById.status)

      const anonGpxFile = await callRest('GET', `nitf_media/file/${encodeURIComponent(gpxFilename)}`)
      expect([403, 404]).toContain(anonGpxFile.status)

      const anonPrivFile = await callRest('GET', `nitf_media/file/${encodeURIComponent(privateMediaFilename)}`)
      expect([403, 404]).toContain(anonPrivFile.status)

      // Member can fetch GPX media doc and file bytes
      const memberGpxById = await callRest('GET', `nitf_media/${gpxMediaId}`, {
        headers: { [FIELD_PASS_HEADER_NAME]: memberToken },
      })
      expect(memberGpxById.status).toBe(200)

      const memberGpxFile = await callRest('GET', `nitf_media/file/${encodeURIComponent(gpxFilename)}`, {
        headers: { [FIELD_PASS_HEADER_NAME]: memberToken },
      })
      expect(memberGpxFile.status).toBe(200)
      expect(await memberGpxFile.text()).toContain('<gpx')
    })

    it('filters nearby.ts by access_tier=public unless includeFieldPass=true', async () => {
      const defaultRes = await getNearbyLocations(61.512, 23.912, 5000, payload.db)
      expect(defaultRes.status).toBe(200)
      const defaultSlugs = (await defaultRes.json()).docs.map((d: any) => d.slug)
      expect(defaultSlugs).toContain(publicLocSlug)
      expect(defaultSlugs).not.toContain(privateLocSlug)

      const unlockedRes = await getNearbyLocations(61.512, 23.912, 5000, payload.db, {
        includeFieldPass: true,
      })
      expect(unlockedRes.status).toBe(200)
      const unlockedSlugs = (await unlockedRes.json()).docs.map((d: any) => d.slug)
      expect(unlockedSlugs).toContain(publicLocSlug)
      expect(unlockedSlugs).toContain(privateLocSlug)
    })

    it('returns zero-leak gate-status responses for locations and dispatches', async () => {
      const anonLocGate = await callRest(
        'GET',
        `field-pass/gate-status?type=location&slug=${encodeURIComponent(privateLocSlug)}`,
      )
      const anonLocJson = await anonLocGate.json()
      expect(anonLocJson).toEqual({ exists: true, locked: true })
      expect(Object.keys(anonLocJson).sort()).toEqual(['exists', 'locked'])

      const memberLocGate = await callRest(
        'GET',
        `field-pass/gate-status?type=location&slug=${encodeURIComponent(privateLocSlug)}`,
        { headers: { [FIELD_PASS_HEADER_NAME]: memberToken } },
      )
      expect(await memberLocGate.json()).toEqual({ exists: true, locked: false })

      const anonGalleryDispGate = await callRest(
        'GET',
        `field-pass/gate-status?type=dispatch&slug=${encodeURIComponent(privateGalleryDispatchSlug)}`,
      )
      expect(await anonGalleryDispGate.json()).toEqual({ exists: true, locked: true })

      const anonPubDispGate = await callRest(
        'GET',
        `field-pass/gate-status?type=dispatch&slug=${encodeURIComponent(publicDispatchSlug)}`,
      )
      expect(await anonPubDispGate.json()).toEqual({ exists: true, locked: false })

      const missingGate = await callRest(
        'GET',
        'field-pass/gate-status?type=location&slug=does-not-exist-999',
      )
      expect(await missingGate.json()).toEqual({ exists: false, locked: false })
    })

    it('keeps nitf_loadouts 100% unredacted for anonymous visitors while hiding private dispatches in join field', async () => {
      const anonLoadoutRes = await callRest('GET', `nitf_loadouts/${loadoutId}?depth=2`)
      expect(anonLoadoutRes.status).toBe(200)
      const loadout = await anonLoadoutRes.json()
      expect(loadout.season).toBe('autumn')
      expect(loadout.temp_range).toBe('-4°C to 8°C')
      expect(loadout.items).toHaveLength(1)
      expect(loadout.items[0].status).toBe('essential')
      expect(loadout.items[0].custom_note).toBe('Carried in dry bag pocket.')
      expect(loadout.items[0].item.id).toBe(gearItemId)

      // Join field dispatches should include the public dispatch and exclude private dispatch
      const joinedSlugs = (loadout.dispatches?.docs ?? []).map((d: any) => d.slug)
      expect(joinedSlugs).toContain(publicDispatchSlug)
      expect(joinedSlugs).not.toContain(privateDispatchSlug)
    })

    describe('Query-Oracle Blocking Across Relational Where, GraphQL __ & Join-Where Paths', () => {
      let oracleAreaId: number
      let privateTrailheadId: number
      let publicLocWithPrivateTrailheadId: number
      let publicDispatchWithPrivateTrailheadId: number

      beforeAll(async () => {
        const suffix = `oracle-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        const area = await payload.create({
          collection: 'nitf_areas',
          data: {
            name: `Oracle Test Area ${suffix}`,
            slug: `oracle-area-${suffix}`,
            country: 'Finland',
            center_latitude: 61.6,
            center_longitude: 24.0,
          },
        })
        oracleAreaId = Number(area.id)
        createdIds.areas.push(oracleAreaId)

        const privTh = await payload.create({
          collection: 'nitf_locations',
          data: {
            name: `Oracle Private Trailhead ${suffix}`,
            slug: `oracle-priv-th-${suffix}`,
            area: oracleAreaId,
            access_tier: 'field_pass',
            category: 'trailhead',
            latitude: 61.599,
            longitude: 23.999,
          },
        })
        privateTrailheadId = Number(privTh.id)
        createdIds.locations.push(privateTrailheadId)

        const pubLoc = await payload.create({
          collection: 'nitf_locations',
          data: {
            name: `Oracle Public Shelter ${suffix}`,
            slug: `oracle-pub-loc-${suffix}`,
            area: oracleAreaId,
            access_tier: 'public',
            category: 'lean_to',
            latitude: 61.595,
            longitude: 23.995,
            trailhead: privateTrailheadId,
          },
        })
        publicLocWithPrivateTrailheadId = Number(pubLoc.id)
        createdIds.locations.push(publicLocWithPrivateTrailheadId)

        const pubDisp = await payload.create({
          collection: 'nitf_dispatches',
          data: {
            title: `Oracle Public Dispatch ${suffix}`,
            slug: `oracle-pub-disp-${suffix}`,
            status: 'published',
            published_at: new Date().toISOString(),
            excerpt: 'Public dispatch referencing a public location with a private trailhead.',
            locations: [publicLocWithPrivateTrailheadId],
            loadout: loadoutId,
            gallery: [
              {
                image: publicMediaId,
                location: publicLocWithPrivateTrailheadId,
                caption: 'Public shelter photo',
              },
            ],
          },
        })
        publicDispatchWithPrivateTrailheadId = Number(pubDisp.id)
        createdIds.dispatches.push(publicDispatchWithPrivateTrailheadId)
      })

      it('normalizes GraphQL __ separators and nested and/or groups in assertNoRestrictedWherePaths', () => {
        expect(() =>
          assertNoRestrictedWherePaths(
            {
              AND: [
                {
                  or: [{ trailhead__latitude: { equals: 61.599 } }],
                },
              ],
            },
            ['trailhead'],
          ),
        ).toThrow(QueryError)

        expect(() =>
          assertNoRestrictedWherePaths(
            {
              dispatches__title: { contains: 'Private' },
            },
            ['dispatches'],
          ),
        ).toThrow(QueryError)

        expect(() =>
          assertNoRestrictedWherePaths(
            {
              locations__trailhead__latitude: { equals: 61.599 },
            },
            ['locations.trailhead'],
          ),
        ).toThrow(QueryError)

        expect(() =>
          assertNoRestrictedWherePaths(
            {
              slug: { equals: 'safe' },
              and: [{ category: { equals: 'lean_to' } }],
            },
            ['trailhead'],
          ),
        ).not.toThrow()
      })

      it('blocks trailhead where-oracles on nitf_locations for anonymous REST, count & GraphQL while preserving public trailhead expansion', async () => {
        const restDotProbe = await callRest(
          'GET',
          `nitf_locations?where[id][equals]=${publicLocWithPrivateTrailheadId}&where[trailhead.latitude][equals]=61.599`,
        )
        expect(restDotProbe.status).toBe(400)

        const restExactProbe = await callRest(
          'GET',
          `nitf_locations?where[trailhead][equals]=${privateTrailheadId}`,
        )
        expect(restExactProbe.status).toBe(400)

        const restNestedProbe = await callRest(
          'GET',
          `nitf_locations?where[and][0][trailhead.slug][contains]=oracle-priv-th`,
        )
        expect(restNestedProbe.status).toBe(400)

        const restCountProbe = await callRest(
          'GET',
          `nitf_locations/count?where[trailhead.latitude][equals]=61.599`,
        )
        expect(restCountProbe.status).toBe(400)

        const gqlProbe = await callGraphql(`
          query {
            Nitf_locations(where: { AND: [{ trailhead: { equals: ${privateTrailheadId} } }] }) {
              docs { id slug }
            }
          }
        `)
        expect(gqlProbe.data.errors?.length).toBeGreaterThan(0)

        // Public location with a public trailhead still expands trailhead normally at depth=2
        const pubWithPubTh = await callRest(
          'GET',
          `nitf_locations?where[id][equals]=${publicLocId}&depth=2`,
        )
        expect(pubWithPubTh.status).toBe(200)
        const pubJson = await pubWithPubTh.json()
        expect(pubJson.docs).toHaveLength(1)
        expect(pubJson.docs[0].trailhead?.id).toBe(publicTrailheadId)

        // Active Field Pass member can query trailhead.latitude
        const memberProbe = await callRest(
          'GET',
          `nitf_locations?where[trailhead.latitude][equals]=61.599`,
          { headers: { [FIELD_PASS_HEADER_NAME]: memberToken } },
        )
        expect(memberProbe.status).toBe(200)
        const memberJson = await memberProbe.json()
        expect(memberJson.docs.map((d: any) => Number(d.id))).toContain(publicLocWithPrivateTrailheadId)
      })

      it('blocks dispatches where-oracles and joins[dispatches][where] nested oracles on nitf_loadouts for anonymous callers', async () => {
        const whereTitleProbe = await callRest(
          'GET',
          `nitf_loadouts?where[id][equals]=${loadoutId}&where[dispatches.title][contains]=Private`,
        )
        expect(whereTitleProbe.status).toBe(400)

        const whereExactProbe = await callRest(
          'GET',
          `nitf_loadouts?where[dispatches][exists]=true`,
        )
        expect(whereExactProbe.status).toBe(400)

        const whereOrProbe = await callRest(
          'GET',
          `nitf_loadouts?where[or][0][dispatches.id][equals]=${privateViaLocationsDispatchId}`,
        )
        expect(whereOrProbe.status).toBe(400)

        const joinWhereTrailheadProbe = await callRest(
          'GET',
          `nitf_loadouts?where[id][equals]=${loadoutId}&joins[dispatches][where][locations.trailhead.latitude][equals]=61.599`,
        )
        expect(joinWhereTrailheadProbe.status).toBe(400)

        const joinByIdGpxProbe = await callRest(
          'GET',
          `nitf_loadouts/${loadoutId}?joins[dispatches][where][gpx_file.filename][contains]=fp-track`,
        )
        expect(joinByIdGpxProbe.status).toBe(400)

        const joinByIdGalleryTrailheadProbe = await callRest(
          'GET',
          `nitf_loadouts/${loadoutId}?joins[dispatches][where][gallery.location.trailhead.latitude][equals]=61.599`,
        )
        expect(joinByIdGalleryTrailheadProbe.status).toBe(400)

        // Active Field Pass member can query dispatches and joins[dispatches][where]
        const memberWhereProbe = await callRest(
          'GET',
          `nitf_loadouts?where[id][equals]=${loadoutId}&where[dispatches.title][contains]=Private`,
          { headers: { [FIELD_PASS_HEADER_NAME]: memberToken } },
        )
        expect(memberWhereProbe.status).toBe(200)

        const memberJoinProbe = await callRest(
          'GET',
          `nitf_loadouts/${loadoutId}?joins[dispatches][where][gpx_file][equals]=${gpxMediaId}`,
          { headers: { [FIELD_PASS_HEADER_NAME]: memberToken } },
        )
        expect(memberJoinProbe.status).toBe(200)
        const memberJoinDoc = await memberJoinProbe.json()
        expect(memberJoinDoc.dispatches?.docs?.map((d: any) => Number(d.id))).toContain(publicDispatchId)
      })

      it('blocks gpx_file, locations.trailhead, gallery.location.trailhead, and loadout.dispatches where-oracles on nitf_dispatches', async () => {
        const gpxProbe = await callRest(
          'GET',
          `nitf_dispatches?where[gpx_file][equals]=${gpxMediaId}`,
        )
        expect(gpxProbe.status).toBe(400)

        const locTrailheadProbe = await callRest(
          'GET',
          `nitf_dispatches?where[id][equals]=${publicDispatchWithPrivateTrailheadId}&where[locations.trailhead.latitude][equals]=61.599`,
        )
        expect(locTrailheadProbe.status).toBe(400)

        const galleryTrailheadProbe = await callRest(
          'GET',
          `nitf_dispatches?where[id][equals]=${publicDispatchWithPrivateTrailheadId}&where[gallery.location.trailhead.latitude][equals]=61.599`,
        )
        expect(galleryTrailheadProbe.status).toBe(400)

        const loadoutDispatchesProbe = await callRest(
          'GET',
          `nitf_dispatches?where[loadout.dispatches.title][contains]=Private`,
        )
        expect(loadoutDispatchesProbe.status).toBe(400)

        const gqlGpxProbe = await callGraphql(`
          query {
            Nitf_dispatches(where: { gpx_file: { equals: ${gpxMediaId} } }) {
              docs { id slug }
            }
          }
        `)
        expect(gqlGpxProbe.data.errors?.length).toBeGreaterThan(0)

        // Active Field Pass member can filter dispatches by locations.trailhead.latitude and gpx_file
        const memberLocTrailhead = await callRest(
          'GET',
          `nitf_dispatches?where[locations.trailhead.latitude][equals]=61.599`,
          { headers: { [FIELD_PASS_HEADER_NAME]: memberToken } },
        )
        expect(memberLocTrailhead.status).toBe(200)
        expect((await memberLocTrailhead.json()).docs.map((d: any) => Number(d.id))).toContain(
          publicDispatchWithPrivateTrailheadId,
        )
      })

      it('normalizes leading -, comma-separated lists, string[], and GraphQL __ in assertNoRestrictedSortPaths and blocks sort= oracles', async () => {
        expect(() =>
          assertNoRestrictedSortPaths('-trailhead__latitude', ['trailhead']),
        ).toThrow(QueryError)
        expect(() =>
          assertNoRestrictedSortPaths(['category', ' -trailhead.name '], ['trailhead']),
        ).toThrow(QueryError)
        expect(() =>
          assertNoRestrictedSortPaths('category,gpx_file.filename', ['gpx_file']),
        ).toThrow(QueryError)
        expect(() =>
          assertNoRestrictedSortPaths('category,-published_at', ['trailhead', 'gpx_file']),
        ).not.toThrow()

        // nitf_locations sort=
        expect(
          (await callRest('GET', 'nitf_locations?sort=trailhead.latitude')).status,
        ).toBe(400)
        expect(
          (await callRest('GET', 'nitf_locations?sort=category,-trailhead.name')).status,
        ).toBe(400)
        expect(
          (await callRest('GET', 'nitf_locations?sort[0]=trailhead.latitude')).status,
        ).toBe(400)
        const gqlLocSort = await callGraphql(`
          query {
            Nitf_locations(sort: "-trailhead.latitude") {
              docs { id slug }
            }
          }
        `)
        expect(gqlLocSort.data.errors?.length).toBeGreaterThan(0)

        // nitf_dispatches sort=
        expect(
          (await callRest('GET', 'nitf_dispatches?sort=gpx_file.filename')).status,
        ).toBe(400)
        expect(
          (await callRest('GET', 'nitf_dispatches?sort=-locations.trailhead.latitude')).status,
        ).toBe(400)
        expect(
          (await callRest('GET', 'nitf_dispatches?sort=gallery.location.trailhead.latitude')).status,
        ).toBe(400)

        // nitf_loadouts sort= and joins[dispatches][sort]=
        expect(
          (await callRest('GET', 'nitf_loadouts?sort=dispatches.title')).status,
        ).toBe(400)
        expect(
          (
            await callRest(
              'GET',
              `nitf_loadouts/${loadoutId}?joins[dispatches][sort]=gpx_file.filename`,
            )
          ).status,
        ).toBe(400)
        expect(
          (
            await callRest(
              'GET',
              `nitf_loadouts/${loadoutId}?joins[dispatches][sort]=-locations.trailhead.latitude`,
            )
          ).status,
        ).toBe(400)

        // Field Pass member retains sort access on relational fields and joins
        const memberLocSort = await callRest('GET', 'nitf_locations?sort=trailhead.latitude', {
          headers: { [FIELD_PASS_HEADER_NAME]: memberToken },
        })
        expect(memberLocSort.status).toBe(200)
        const memberDispSort = await callRest('GET', 'nitf_dispatches?sort=gpx_file.filename', {
          headers: { [FIELD_PASS_HEADER_NAME]: memberToken },
        })
        expect(memberDispSort.status).toBe(200)
        const memberJoinSort = await callRest(
          'GET',
          `nitf_loadouts/${loadoutId}?joins[dispatches][sort]=-title`,
          { headers: { [FIELD_PASS_HEADER_NAME]: memberToken } },
        )
        expect(memberJoinSort.status).toBe(200)
      })

      it('returns zero-leak anonymized dispatch teasers for anonymous callers and empty docs for Field Pass members', async () => {
        const anonRes = await callRest('GET', 'field-pass/dispatch-teasers')
        expect(anonRes.status).toBe(200)
        expect(anonRes.headers.get('cache-control')).toContain('no-store')

        const anonJson = await anonRes.json()
        expect(Array.isArray(anonJson.docs)).toBe(true)
        expect(anonJson.docs.length).toBeGreaterThanOrEqual(1)

        // Every teaser stub must ONLY carry the whitelisted non-sensitive keys
        const allowedKeys = ['areaName', 'heroImageUrl', 'id', 'locked', 'publishedAt']
        for (const doc of anonJson.docs) {
          expect(Object.keys(doc).sort()).toEqual(allowedKeys)
          expect(doc.locked).toBe(true)
          expect(doc.id).toMatch(/^locked-dispatch-\d+$/)
          if (doc.publishedAt !== null) {
            expect(doc.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
          }
        }

        // Serialized payload must NEVER leak private dispatch title, slug, excerpt, content, or private location name
        const serialized = JSON.stringify(anonJson)
        expect(serialized).not.toContain('Secret Ridge Night')
        expect(serialized).not.toContain(privateDispatchSlug)
        expect(serialized).not.toContain('Secret Ridge Shelter')
        expect(serialized).not.toContain('61.49')

        // Public area name of our test fixture should appear
        expect(
          anonJson.docs.some((d: { areaName: string | null }) => d.areaName?.startsWith('FP Test Region ')),
        ).toBe(true)

        // Field Pass members receive empty teasers (they get full dispatches from /api/nitf_dispatches)
        const memberRes = await callRest('GET', 'field-pass/dispatch-teasers', {
          headers: { [FIELD_PASS_HEADER_NAME]: memberToken },
        })
        expect(memberRes.status).toBe(200)
        const memberJson = await memberRes.json()
        expect(memberJson.docs).toEqual([])
      })

      it('returns zero-leak anonymized location teasers for anonymous callers and empty docs for Field Pass members', async () => {
        const anonRes = await callRest('GET', 'field-pass/location-teasers')
        expect(anonRes.status).toBe(200)
        expect(anonRes.headers.get('cache-control')).toContain('no-store')

        const anonJson = await anonRes.json()
        expect(Array.isArray(anonJson.docs)).toBe(true)
        expect(anonJson.docs.length).toBeGreaterThanOrEqual(1)

        const allowedKeys = ['areaName', 'areaSlug', 'id', 'locked', 'updatedAt']
        for (const doc of anonJson.docs) {
          expect(Object.keys(doc).sort()).toEqual(allowedKeys)
          expect(doc.locked).toBe(true)
          expect(doc.id).toMatch(/^locked-location-\d+$/)
          if (doc.updatedAt !== null) {
            expect(doc.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
          }
        }

        // Serialized payload must NEVER leak private location name, slug, coordinates, or summary
        const serialized = JSON.stringify(anonJson)
        expect(serialized).not.toContain('Secret Ridge Shelter')
        expect(serialized).not.toContain(privateLocSlug)
        expect(serialized).not.toContain('61.49')

        expect(
          anonJson.docs.some((d: { areaName: string | null }) => d.areaName?.startsWith('FP Test Region ')),
        ).toBe(true)

        // Field Pass members receive empty teasers (they get full locations from /api/nitf_locations)
        const memberRes = await callRest('GET', 'field-pass/location-teasers', {
          headers: { [FIELD_PASS_HEADER_NAME]: memberToken },
        })
        expect(memberRes.status).toBe(200)
        const memberJson = await memberRes.json()
        expect(memberJson.docs).toEqual([])
      })
    })
  })

  describe('Migration down() and up() Round-Trip & PostGIS Preservation', () => {
    it('runs field pass migration down() and up() cleanly while preserving nitf_locations.geom and trigger', async () => {
      // Snapshot existing field_pass location IDs so seeded quiet spots are restored after up()
      const snapshotRes = await db.execute(sql`
        SELECT id FROM nitf_locations WHERE access_tier = 'field_pass'
      `)
      const fieldPassLocationIds = (snapshotRes.rows ?? []).map((r: any) => Number(r.id))

      // Verify PostGIS trigger & column exist before down()
      const triggerBefore = await db.execute(sql`
        SELECT tgname FROM pg_trigger
        WHERE tgrelid = 'nitf_locations'::regclass AND tgname = 'trigger_update_nitf_locations_geom'
      `)
      expect(triggerBefore.rows).toHaveLength(1)

      await legalGdprMigrationDown({ db, payload } as any)
      await fieldPassMigrationDown({ db, payload } as any)

      const tablesAfterDown = await db.execute(sql`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN ('nitf_field_passes', 'nitf_magic_links', 'nitf_polar_events')
      `)
      expect(tablesAfterDown.rows).toHaveLength(0)

      // PostGIS geom column & trigger MUST still exist after down()
      const geomAfterDown = await db.execute(sql`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'nitf_locations' AND column_name = 'geom'
      `)
      expect(geomAfterDown.rows).toHaveLength(1)

      const triggerAfterDown = await db.execute(sql`
        SELECT tgname FROM pg_trigger
        WHERE tgrelid = 'nitf_locations'::regclass AND tgname = 'trigger_update_nitf_locations_geom'
      `)
      expect(triggerAfterDown.rows).toHaveLength(1)

      // Re-apply up() migrations in order so subsequent test files see the current schema
      await fieldPassMigrationUp({ db, payload } as any)
      await legalGdprMigrationUp({ db, payload } as any)

      for (const locId of fieldPassLocationIds) {
        await db.execute(sql`
          UPDATE nitf_locations SET access_tier = 'field_pass' WHERE id = ${locId}
        `)
      }

      const tablesAfterUp = await db.execute(sql`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN ('nitf_field_passes', 'nitf_magic_links', 'nitf_polar_events', 'nitf_legal_settings')
      `)
      expect(tablesAfterUp.rows).toHaveLength(4)

      const emailHashColAfterUp = await db.execute(sql`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'nitf_field_passes' AND column_name = 'email_hash'
      `)
      expect(emailHashColAfterUp.rows).toHaveLength(1)

      const colAfterUp = await db.execute(sql`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'nitf_locations' AND column_name = 'access_tier'
      `)
      expect(colAfterUp.rows).toHaveLength(1)

      // Clear tracked IDs that were cascade-deleted by down() and re-create private test location cleanup check
      createdIds.fieldPasses.length = 0
      createdIds.magicLinks.length = 0
      createdIds.polarEvents.length = 0
    })
  })
})
