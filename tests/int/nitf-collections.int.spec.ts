import fs from 'fs'
import path from 'path'
import { getPayload, Payload } from 'payload'
import config from '@/payload.config'
import { buildS3StoragePlugin, createPublicFileUrlGenerator } from '@/lib/s3StoragePlugin'
import { sql } from '@payloadcms/db-postgres'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'

let payload: Payload
let db: any

describe('Nerd in the Forest (NITF) 6-Model Architecture', () => {
  beforeAll(async () => {
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
    db = (payload.db as any).drizzle
  })

  afterAll(async () => {
    if (payload?.db?.destroy) {
      await payload.db.destroy()
    }
  })

  describe('Database Schema & PostGIS Geometry Verification', () => {
    const expectedTables = [
      'nitf_media',
      'nitf_areas',
      'nitf_locations',
      'nitf_locations_amenities',
      'nitf_dispatches',
      'nitf_gear_items',
      'nitf_gear_sets',
      'nitf_gear_sets_rels',
      'nitf_gear_reviews',
      'nitf_loadouts',
      'nitf_loadouts_items',
      'nitf_loadouts_gear_sets',
    ]

    for (const table of expectedTables) {
      it(`table "${table}" exists in PostgreSQL`, async () => {
        const res = await db.execute(sql`
          SELECT table_name FROM information_schema.tables
          WHERE table_name = ${table} AND table_schema = 'public'
        `)
        expect(res.rows, `table ${table} should exist`).toHaveLength(1)
      })
    }

    it('nitf_locations has PostGIS "geom" column and GIST index', async () => {
      const colRes = await db.execute(sql`
        SELECT column_name, udt_name FROM information_schema.columns
        WHERE table_name = 'nitf_locations' AND column_name = 'geom' AND table_schema = 'public'
      `)
      expect(colRes.rows).toHaveLength(1)
      expect(colRes.rows[0].udt_name).toBe('geometry')

      const idxRes = await db.execute(sql`
        SELECT indexname FROM pg_indexes
        WHERE tablename = 'nitf_locations' AND indexname = 'nitf_locations_geom_idx'
      `)
      expect(idxRes.rows).toHaveLength(1)
    })

    it('nitf_loadouts_gear_sets.gear_set_id is nullable and payload_locked_documents_rels has nitf_gear_sets_id', async () => {
      const gearSetColRes = await db.execute(sql`
        SELECT is_nullable FROM information_schema.columns
        WHERE table_name = 'nitf_loadouts_gear_sets'
          AND column_name = 'gear_set_id'
          AND table_schema = 'public'
      `)
      expect(gearSetColRes.rows).toHaveLength(1)
      expect(gearSetColRes.rows[0].is_nullable).toBe('YES')

      const lockedColRes = await db.execute(sql`
        SELECT column_name FROM information_schema.columns
        WHERE table_name = 'payload_locked_documents_rels'
          AND column_name = 'nitf_gear_sets_id'
          AND table_schema = 'public'
      `)
      expect(lockedColRes.rows).toHaveLength(1)
    })
  })

  describe('CRUD Operations & Relational Integrity', () => {
    let testAreaId: number | undefined
    let testTrailheadId: number | undefined
    let testLocationId: number | undefined
    let testDispatchId: number | undefined
    let testGearItemId: number | undefined
    let testCookPotId: number | undefined
    let testCookBurnerId: number | undefined
    let testGearSetId: number | undefined
    let testGearReviewId: number | undefined
    let testLoadoutId: number | undefined
    let testSetOnlyLoadoutId: number | undefined

    afterAll(async () => {
      const cleanupTargets: Array<{
        collection:
          | 'nitf_loadouts'
          | 'nitf_gear_sets'
          | 'nitf_gear_reviews'
          | 'nitf_gear_items'
          | 'nitf_dispatches'
          | 'nitf_locations'
          | 'nitf_areas'
        id?: number
      }> = [
        { collection: 'nitf_loadouts', id: testSetOnlyLoadoutId },
        { collection: 'nitf_loadouts', id: testLoadoutId },
        { collection: 'nitf_gear_sets', id: testGearSetId },
        { collection: 'nitf_gear_reviews', id: testGearReviewId },
        { collection: 'nitf_gear_items', id: testCookBurnerId },
        { collection: 'nitf_gear_items', id: testCookPotId },
        { collection: 'nitf_gear_items', id: testGearItemId },
        { collection: 'nitf_dispatches', id: testDispatchId },
        { collection: 'nitf_locations', id: testLocationId },
        { collection: 'nitf_locations', id: testTrailheadId },
        { collection: 'nitf_areas', id: testAreaId },
      ]

      for (const target of cleanupTargets) {
        if (target.id !== undefined) {
          try {
            await payload.delete({ collection: target.collection, id: target.id })
          } catch {
            // Document may already have been deleted during test execution
          }
        }
      }
    })

    it('creates an Area (nitf_areas)', async () => {
      const area = await payload.create({
        collection: 'nitf_areas',
        data: {
          name: 'Nordmarka Test Area',
          slug: `nordmarka-test-${Date.now()}`,
          country: 'Norway',
          description: 'Highland boreal lakes north of Oslo.',
          center_latitude: 60.27,
          center_longitude: 10.71,
          default_zoom: 11,
        },
      })
      expect(area.id).toBeDefined()
      expect(area.name).toBe('Nordmarka Test Area')
      testAreaId = Number(area.id)
    })

    it('creates a Trailhead Location and a Shelter Location linking to it', async () => {
      // 1. Trailhead Location
      const trailhead = await payload.create({
        collection: 'nitf_locations',
        data: {
          name: 'Langvatnet P-plass',
          slug: `langvatnet-p-${Date.now()}`,
          area: testAreaId,
          category: 'trailhead',
          latitude: 60.2785,
          longitude: 10.753,
          summary: 'Trailhead parking for Langvatnet gapahuk',
          amenities: [],
        },
      })
      expect(trailhead.id).toBeDefined()
      testTrailheadId = Number(trailhead.id)

      // 2. Destination Shelter Location linking to Trailhead
      const shelter = await payload.create({
        collection: 'nitf_locations',
        data: {
          name: 'Langvatnet Gapahuk',
          slug: `langvatnet-gapahuk-${Date.now()}`,
          area: testAreaId,
          category: 'lean_to',
          latitude: 60.271,
          longitude: 10.732,
          elevation: 501,
          summary: 'Hand-hewn timber lean-to on the southeastern cove.',
          amenities: ['timber_shelter', 'stone_hearth', 'potable_water', 'lake_view'],
          trailhead: testTrailheadId,
        },
      })
      expect(shelter.id).toBeDefined()
      testLocationId = Number(shelter.id)

      // Verify afterChange hook populated PostGIS geom
      const geomRes = await db.execute(sql`
        SELECT ST_AsText(geom) as geom_text FROM nitf_locations WHERE id = ${testLocationId}
      `)
      expect(geomRes.rows).toHaveLength(1)
      expect(geomRes.rows[0].geom_text).toBe('POINT(10.732 60.271)')
    })

    it('creates a Dispatch (nitf_dispatches) linking to the Location', async () => {
      const dispatch = await payload.create({
        collection: 'nitf_dispatches',
        data: {
          title: 'Autumn Frost & Morning Mist at Langvatnet',
          slug: `autumn-frost-${Date.now()}`,
          status: 'published',
          published_at: new Date().toISOString(),
          location: testLocationId,
          excerpt: 'Hand-hewn timber lean-to with double spruce notch joints.',
          weather: '4°C • MIST • BARO 1018 HPA',
          trail_geometry: [
            [10.753, 60.2785],
            [10.742, 60.275],
            [10.732, 60.271],
          ],
          distance_km: 2.1,
          elevation_gain_m: 85,
          elevation_loss_m: 10,
        },
      })
      expect(dispatch.id).toBeDefined()
      expect(dispatch.title).toContain('Langvatnet')
      expect(dispatch.trail_geometry).toHaveLength(3)
      expect(dispatch.distance_km).toBe(2.1)
      testDispatchId = Number(dispatch.id)
    })

    it('creates a Dispatch (nitf_dispatches) without an excerpt', async () => {
      const dispatch = await payload.create({
        collection: 'nitf_dispatches',
        data: {
          title: 'Excerptless Field Dispatch',
          slug: `excerptless-dispatch-${Date.now()}`,
          status: 'published',
          published_at: new Date().toISOString(),
          locations: [testLocationId],
        },
      })
      expect(dispatch.id).toBeDefined()
      expect(dispatch.excerpt == null || dispatch.excerpt === '').toBe(true)
      await payload.delete({ collection: 'nitf_dispatches', id: dispatch.id })
    })

    it('creates a Gear Item (nitf_gear_items)', async () => {
      const gearItem = await payload.create({
        collection: 'nitf_gear_items',
        data: {
          name: 'Akto 1P Tent',
          brand: 'Hilleberg',
          category: 'shelter',
          weight_grams: 1700,
          spec_note: 'Kerlon 1200 • 4-Season Solo Tunnel',
          notes: 'Proven in gale-force winds on exposed crags.',
        },
      })
      expect(gearItem.id).toBeDefined()
      expect(gearItem.weight_grams).toBe(1700)
      testGearItemId = Number(gearItem.id)
    })

    it('creates a Gear Review (nitf_gear_reviews) linking to the Gear Item', async () => {
      const review = await payload.create({
        collection: 'nitf_gear_reviews',
        data: {
          title: 'Hilleberg Kerlon 1200 Durability Report',
          slug: `kerlon-durability-${Date.now()}`,
          status: 'published',
          gear_item: testGearItemId!,
          topic: 'durability',
          published_at: new Date().toISOString(),
          duration_tested: '48 Backcountry Nights Across 4 Seasons',
          summary: 'Exhaustive assessment of siliconized nylon durability.',
          verdict: 'Mechanical integrity 100% after 4 years of hard use.',
          key_takeaways: [
            { takeaway: '12 kg tear strength prevents punctures from expanding.' },
            { takeaway: 'Zero sticky hydrolysis or delamination.' },
          ],
        },
      })
      expect(review.id).toBeDefined()
      expect(review.key_takeaways).toHaveLength(2)
      testGearReviewId = Number(review.id)
    })

    it('creates a Loadout (nitf_loadouts) linking to Gear Items', async () => {
      const loadout = await payload.create({
        collection: 'nitf_loadouts',
        data: {
          title: 'Autumn Taiga & Lake Bivouac',
          slug: `autumn-taiga-${Date.now()}`,
          season: 'autumn',
          temp_range: '-2°C to 10°C',
          description: 'Solo gapahuk bivouac, cold mist, and frost nights.',
          items: [
            {
              item: testGearItemId,
              status: 'packed',
              custom_note: 'Tested on Langvatnet ridge.',
            },
          ],
        },
      })
      expect(loadout.id).toBeDefined()
      expect(loadout.items).toHaveLength(1)
      testLoadoutId = Number(loadout.id)
    })

    it('creates a Gear Set (nitf_gear_sets) and a Loadout referencing it at depth=2 without standalone items', async () => {
      const pot = await payload.create({
        collection: 'nitf_gear_items',
        data: {
          name: 'Test Titanium Pot',
          brand: 'Toaks',
          category: 'cook',
          weight_grams: 110,
        },
      })
      testCookPotId = Number(pot.id)

      const burner = await payload.create({
        collection: 'nitf_gear_items',
        data: {
          name: 'Test Gas Burner',
          brand: 'Soto',
          category: 'cook',
          weight_grams: 67,
        },
      })
      testCookBurnerId = Number(burner.id)

      const gearSet = await payload.create({
        collection: 'nitf_gear_sets',
        data: {
          name: 'Test Cooking Set',
          slug: `test-cooking-set-${Date.now()}`,
          category: 'cook',
          spec_note: 'Pot + Burner',
          description: 'Compact canister boiling set.',
          items: [testCookPotId, testCookBurnerId],
        },
      })
      expect(gearSet.id).toBeDefined()
      expect(gearSet.items).toHaveLength(2)
      testGearSetId = Number(gearSet.id)

      const setOnlyLoadout = await payload.create({
        collection: 'nitf_loadouts',
        data: {
          title: 'Set-Only Cook Kit Loadout',
          slug: `set-only-loadout-${Date.now()}`,
          season: 'autumn',
          temp_range: '0°C to 10°C',
          gear_sets: [
            {
              gear_set: testGearSetId,
              status: 'packed',
              custom_note: 'Packed in mesh sack',
            },
          ],
        },
      })
      expect(setOnlyLoadout.id).toBeDefined()
      testSetOnlyLoadoutId = Number(setOnlyLoadout.id)

      const populated = await payload.findByID({
        collection: 'nitf_loadouts',
        id: testSetOnlyLoadoutId,
        depth: 2,
      })
      expect(populated.gear_sets).toHaveLength(1)
      const firstSet = populated.gear_sets?.[0]?.gear_set as any
      expect(firstSet?.slug).toContain('test-cooking-set-')
      expect(firstSet?.items).toHaveLength(2)
      expect(firstSet?.items?.[0]?.name).toBe('Test Titanium Pot')
      expect(firstSet?.items?.[1]?.name).toBe('Test Gas Burner')
    })

    it('cleans up test documents gracefully', async () => {
      await payload.delete({ collection: 'nitf_loadouts', id: testSetOnlyLoadoutId! })
      testSetOnlyLoadoutId = undefined
      await payload.delete({ collection: 'nitf_loadouts', id: testLoadoutId! })
      testLoadoutId = undefined
      await payload.delete({ collection: 'nitf_gear_sets', id: testGearSetId! })
      testGearSetId = undefined
      await payload.delete({ collection: 'nitf_gear_reviews', id: testGearReviewId! })
      testGearReviewId = undefined
      await payload.delete({ collection: 'nitf_gear_items', id: testCookBurnerId! })
      testCookBurnerId = undefined
      await payload.delete({ collection: 'nitf_gear_items', id: testCookPotId! })
      testCookPotId = undefined
      await payload.delete({ collection: 'nitf_gear_items', id: testGearItemId! })
      testGearItemId = undefined
      await payload.delete({ collection: 'nitf_dispatches', id: testDispatchId! })
      testDispatchId = undefined
      await payload.delete({ collection: 'nitf_locations', id: testLocationId! })
      testLocationId = undefined
      await payload.delete({ collection: 'nitf_locations', id: testTrailheadId! })
      testTrailheadId = undefined
      await payload.delete({ collection: 'nitf_areas', id: testAreaId! })
      testAreaId = undefined
    })
  })

  describe('Media Upload Storage & GPX Hook Integration', () => {
    let uploadedMediaId: number | undefined
    let gpxDispatchId: number | undefined

    afterAll(async () => {
      if (gpxDispatchId !== undefined) {
        try {
          await payload.delete({ collection: 'nitf_dispatches', id: gpxDispatchId })
        } catch {
          // Ignore if already deleted
        }
      }
      if (uploadedMediaId !== undefined) {
        try {
          await payload.delete({ collection: 'nitf_media', id: uploadedMediaId })
        } catch {
          // Ignore if already deleted
        }
      }
    })

    it('configures upload staticDir for nitf_media and jr_media under media/', () => {
      expect(payload.collections['nitf_media'].config.upload.staticDir).toBe('media/nitf_media')
      expect(payload.collections['jr_media'].config.upload.staticDir).toBe('media/jr_media')
    })

    it('includes prefix column on nitf_media and jr_media and builds S3 storage config from env', async () => {
      const prefixCols = await db.execute(sql`
        SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name IN ('nitf_media', 'jr_media')
          AND column_name = 'prefix'
      `)
      expect(prefixCols.rows).toHaveLength(2)

      const urlGen = createPublicFileUrlGenerator('https://media.jake-reddy.com/')
      expect(
        urlGen({
          collection: payload.collections['nitf_media'].config,
          filename: 'Birgitan polku.gpx',
          prefix: 'nitf_media',
        })
      ).toBe('https://media.jake-reddy.com/nitf_media/Birgitan%20polku.gpx')

      const disabledPlugin = buildS3StoragePlugin({} as NodeJS.ProcessEnv)
      const disabledResult = disabledPlugin(payload.config) as any
      const localNitfMedia = disabledResult.collections.find((c: any) => c.slug === 'nitf_media')
      expect(localNitfMedia.upload.disableLocalStorage).not.toBe(true)

      const enabledPlugin = buildS3StoragePlugin({
        S3_BUCKET: 'hot-media',
        S3_ACCESS_KEY_ID: 'key',
        S3_SECRET_ACCESS_KEY: 'secret',
        S3_ENDPOINT: 'https://example.r2.cloudflarestorage.com',
        S3_PUBLIC_URL: 'https://media.jake-reddy.com',
      } as unknown as NodeJS.ProcessEnv)
      const enabledResult = enabledPlugin(payload.config) as any
      const s3NitfMedia = enabledResult.collections.find((c: any) => c.slug === 'nitf_media')
      expect(s3NitfMedia.upload.disableLocalStorage).toBe(true)
    })

    it('registers all admin component providers (including S3ClientUploadHandler) in importMap', () => {
      const importMapPath = path.resolve(process.cwd(), 'src/app/(payload)/admin/importMap.js')
      const importMapSource = fs.readFileSync(importMapPath, 'utf8')
      const providers = payload.config.admin?.components?.providers ?? []
      expect(providers.length).toBeGreaterThan(0)
      for (const provider of providers) {
        const componentPath = typeof provider === 'string' ? provider : provider.path
        expect(importMapSource).toContain(`"${componentPath}"`)
      }
    })

    it('stores GPX uploads in media/nitf_media and computes dispatch trail stats', async () => {
      const gpxSample = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="test">
  <trk><trkseg>
    <trkpt lat="61.4045" lon="23.9085"><ele>130</ele></trkpt>
    <trkpt lat="61.4090" lon="23.9120"><ele>145</ele></trkpt>
  </trkseg></trk>
</gpx>`

      const filename = `test-track-${Date.now()}.gpx`
      const uploaded = await payload.create({
        collection: 'nitf_media',
        data: { alt: 'Test GPX Track' },
        file: {
          data: Buffer.from(gpxSample, 'utf8'),
          mimetype: 'application/gpx+xml',
          name: filename,
          size: Buffer.byteLength(gpxSample, 'utf8'),
        },
      })
      uploadedMediaId = Number(uploaded.id)

      const expectedFilePath = path.resolve(
        process.cwd(),
        'media/nitf_media',
        String(uploaded.filename)
      )
      expect(fs.existsSync(expectedFilePath)).toBe(true)

      const dispatch = await payload.create({
        collection: 'nitf_dispatches',
        data: {
          title: 'GPX Hook Storage Test',
          slug: `gpx-hook-storage-${Date.now()}`,
          status: 'draft',
          excerpt: 'GPX upload storage integration test',
          gpx_file: uploadedMediaId,
        },
      })
      gpxDispatchId = Number(dispatch.id)

      const reloaded = await payload.findByID({
        collection: 'nitf_dispatches',
        id: gpxDispatchId,
      })
      expect(reloaded.trail_geometry).toHaveLength(2)
      expect(reloaded.distance_km).toBeGreaterThan(0)
      expect(reloaded.elevation_gain_m).toBe(15)
      expect(reloaded.elevation_loss_m).toBe(0)
    })
  })

  describe('NitfGearSets Extra Non-Gear Items', () => {
    const createdItemIds: number[] = []
    const createdSetIds: number[] = []

    afterAll(async () => {
      for (const id of createdSetIds) {
        try {
          await payload.delete({ collection: 'nitf_gear_sets', id })
        } catch {
          // Ignore cleanup errors
        }
      }
      for (const id of createdItemIds) {
        try {
          await payload.delete({ collection: 'nitf_gear_items', id })
        } catch {
          // Ignore cleanup errors
        }
      }
    })

    it('stores and returns both tracked gear items and extra_items in a set', async () => {
      const pot = await payload.create({
        collection: 'nitf_gear_items',
        data: {
          name: 'Extra Items Test Pot',
          brand: 'Toaks',
          category: 'cook',
          weight_grams: 100,
        },
      })
      createdItemIds.push(Number(pot.id))

      const cookSet = await payload.create({
        collection: 'nitf_gear_sets',
        data: {
          name: 'Cook Kit With Lighter',
          slug: `cook-kit-lighter-${Date.now()}`,
          category: 'cook',
          items: [pot.id],
          extra_items: [
            {
              name: 'BIC Mini Lighter',
              weight_grams: 11,
              note: 'Stored inside pot',
            },
          ],
        },
      })
      createdSetIds.push(Number(cookSet.id))

      const fetched = await payload.findByID({
        collection: 'nitf_gear_sets',
        id: cookSet.id,
        depth: 1,
      })
      expect(fetched.items).toHaveLength(1)
      expect(fetched.extra_items).toHaveLength(1)
      expect(fetched.extra_items?.[0]?.name).toBe('BIC Mini Lighter')
      expect(fetched.extra_items?.[0]?.weight_grams).toBe(11)
      expect(fetched.extra_items?.[0]?.note).toBe('Stored inside pot')
    })

    it('allows creating a gear set with only extra_items and no tracked items', async () => {
      const utilityKit = await payload.create({
        collection: 'nitf_gear_sets',
        data: {
          name: 'Utility Cable Kit',
          slug: `utility-kit-${Date.now()}`,
          category: 'electronics',
          extra_items: [
            {
              name: 'USB-C Braided Cable',
              weight_grams: 18,
              note: 'Phone & headlamp charging',
            },
            {
              name: 'USB-A Micro Cable',
            },
          ],
        },
      })
      createdSetIds.push(Number(utilityKit.id))

      const fetched = await payload.findByID({
        collection: 'nitf_gear_sets',
        id: utilityKit.id,
        depth: 1,
      })
      expect(fetched.items || []).toHaveLength(0)
      expect(fetched.extra_items).toHaveLength(2)
      expect(fetched.extra_items?.[0]?.name).toBe('USB-C Braided Cable')
      expect(fetched.extra_items?.[0]?.weight_grams).toBe(18)
      expect(fetched.extra_items?.[1]?.name).toBe('USB-A Micro Cable')
      expect(fetched.extra_items?.[1]?.weight_grams).toBeNull()
    })

    it('stores seasonal_items and seasonal tags on extra_items in a gear set', async () => {
      const hammock = await payload.create({
        collection: 'nitf_gear_items',
        data: {
          name: 'Test Blackbird Hammock',
          brand: 'Warbonnet',
          category: 'shelter',
          weight_grams: 620,
        },
      })
      createdItemIds.push(Number(hammock.id))

      const tarp = await payload.create({
        collection: 'nitf_gear_items',
        data: {
          name: 'Test Dyneema Tarp',
          brand: 'DD',
          category: 'shelter',
          weight_grams: 340,
        },
      })
      createdItemIds.push(Number(tarp.id))

      const underquilt = await payload.create({
        collection: 'nitf_gear_items',
        data: {
          name: 'Test Revolt Underquilt',
          brand: 'Enlightened Equipment',
          category: 'sleep',
          weight_grams: 540,
        },
      })
      createdItemIds.push(Number(underquilt.id))

      const foamPad = await payload.create({
        collection: 'nitf_gear_items',
        data: {
          name: 'Test Z-Lite Foam Pad',
          brand: 'Therm-a-Rest',
          category: 'sleep',
          weight_grams: 410,
        },
      })
      createdItemIds.push(Number(foamPad.id))

      const hammockSet = await payload.create({
        collection: 'nitf_gear_sets',
        data: {
          name: 'Seasonal Hammock Setup',
          slug: `seasonal-hammock-setup-${Date.now()}`,
          category: 'shelter',
          items: [hammock.id, tarp.id],
          seasonal_items: [
            {
              seasons: ['spring', 'autumn', 'winter'],
              item: underquilt.id,
              note: 'Cold-season bottom quilt',
            },
            {
              seasons: ['summer'],
              item: foamPad.id,
              note: 'Warm-weather foam pad',
            },
          ],
          extra_items: [
            {
              name: 'Tree Straps',
              weight_grams: 48,
            },
            {
              name: 'Reflective Frost Skirt',
              weight_grams: 65,
              seasons: ['winter'],
            },
          ],
        },
      })
      createdSetIds.push(Number(hammockSet.id))

      const fetched = await payload.findByID({
        collection: 'nitf_gear_sets',
        id: hammockSet.id,
        depth: 1,
      })

      expect(fetched.items).toHaveLength(2)
      expect(fetched.seasonal_items).toHaveLength(2)
      expect(fetched.seasonal_items?.[0]?.seasons).toEqual(['spring', 'autumn', 'winter'])
      expect((fetched.seasonal_items?.[0]?.item as any)?.name).toBe('Test Revolt Underquilt')
      expect(fetched.seasonal_items?.[1]?.seasons).toEqual(['summer'])
      expect((fetched.seasonal_items?.[1]?.item as any)?.name).toBe('Test Z-Lite Foam Pad')
      expect(fetched.extra_items).toHaveLength(2)
      expect(fetched.extra_items?.[0]?.seasons ?? []).toEqual([])
      expect(fetched.extra_items?.[1]?.seasons).toEqual(['winter'])

      const loadout = await payload.create({
        collection: 'nitf_loadouts',
        data: {
          title: 'Chilly Summer Hang Override',
          slug: `chilly-summer-hang-${Date.now()}`,
          season: 'summer',
          temp_range: '4°C to 16°C',
          gear_sets: [
            {
              gear_set: hammockSet.id,
              season_variant: 'autumn',
              status: 'packed',
            },
          ],
        },
      })
      try {
        expect(loadout.gear_sets?.[0]?.season_variant).toBe('autumn')
      } finally {
        await payload.delete({ collection: 'nitf_loadouts', id: loadout.id })
      }
    })
  })

  describe('YouTube Dispatch Dossiers & Gear Affiliate Links', () => {
    let createdDispatchId: number | undefined
    let createdGearId: number | undefined

    afterAll(async () => {
      if (createdDispatchId !== undefined) {
        try {
          await payload.delete({ collection: 'nitf_dispatches', id: createdDispatchId })
        } catch {
          // Ignore cleanup errors
        }
      }
      if (createdGearId !== undefined) {
        try {
          await payload.delete({ collection: 'nitf_gear_items', id: createdGearId })
        } catch {
          // Ignore cleanup errors
        }
      }
    })

    it('auto-extracts youtube_id from youtube_url on nitf_dispatches and clears when removed', async () => {
      const dispatch = await payload.create({
        collection: 'nitf_dispatches',
        data: {
          title: 'Autumn Video Field Log',
          slug: `video-dispatch-${Date.now()}`,
          status: 'published',
          excerpt: 'Video dispatch integration test',
          youtube_url: 'https://youtu.be/dQw4w9WgXcQ',
        },
      })
      createdDispatchId = Number(dispatch.id)
      expect(dispatch.youtube_id).toBe('dQw4w9WgXcQ')

      const cleared = await payload.update({
        collection: 'nitf_dispatches',
        id: createdDispatchId,
        data: { youtube_url: '' },
      })
      expect(cleared.youtube_id).toBeNull()
    })

    it('stores affiliate_url, merchant_name, and is_affiliate on nitf_gear_items', async () => {
      const item = await payload.create({
        collection: 'nitf_gear_items',
        data: {
          name: 'Affiliate Test Stove',
          brand: 'Soto',
          category: 'cook',
          weight_grams: 80,
          affiliate_url: 'https://example.com/aff/soto',
          merchant_name: 'REI',
          is_affiliate: true,
        },
      })
      createdGearId = Number(item.id)
      expect(item.affiliate_url).toBe('https://example.com/aff/soto')
      expect(item.merchant_name).toBe('REI')
      expect(item.is_affiliate).toBe(true)
    })

    it('auto-populates slug and stores gear_type relation, buy_links, and gallery on nitf_gear_items', async () => {
      const suffix = Date.now()
      const gearType = await payload.create({
        collection: 'nitf_gear_types',
        data: {
          name: `Knife ${suffix}`,
        },
      })
      let createdId: number | string | undefined
      try {
        expect(gearType.slug).toBe(`knife-${suffix}`)

        const created = await payload.create({
          collection: 'nitf_gear_items',
          data: {
            name: `Jegermester ${suffix}`,
            brand: 'Helle',
            gear_type: gearType.id,
            category: 'navigation_tools',
            weight_grams: 188,
            buy_links: [
              { label: 'Varuste.net', url: 'https://varuste.net/helle', is_affiliate: true },
              { label: 'Helle Official', url: 'https://helle.com/jegermester', is_affiliate: false },
            ],
            gallery: [],
          },
        })
        createdId = created.id

        expect(created.slug).toBe(`helle-jegermester-${suffix}`)
        expect(created.buy_links).toHaveLength(2)
        expect(created.buy_links?.[0]?.label).toBe('Varuste.net')
        expect(created.buy_links?.[0]?.is_affiliate).toBe(true)
        expect(created.gallery).toEqual([])

        const populated = await payload.findByID({
          collection: 'nitf_gear_items',
          id: created.id,
          depth: 1,
        })
        expect(typeof populated.gear_type).toBe('object')
        expect((populated.gear_type as { name?: string })?.name).toBe(`Knife ${suffix}`)
      } finally {
        if (createdId !== undefined) {
          await payload.delete({ collection: 'nitf_gear_items', id: createdId })
        }
        await payload.delete({ collection: 'nitf_gear_types', id: gearType.id })
      }
    })
  })
})
