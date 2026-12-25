import { getPayload, Payload } from 'payload'
import config from '@/payload.config'
import { sql } from '@payloadcms/db-postgres'
import { up, down } from '@/migrations/20261225_081500_add_nitf_trips'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'

let payload: Payload
let db: any

describe('NITF Multi-day Trips (nitf_trips)', () => {
  const createdDispatchIds: number[] = []
  const createdTripIds: number[] = []

  beforeAll(async () => {
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
    db = (payload.db as any).drizzle
  })

  afterAll(async () => {
    for (const id of createdDispatchIds) {
      try {
        await payload.delete({ collection: 'nitf_dispatches', id })
      } catch {
        // Ignore cleanup errors
      }
    }
    for (const id of createdTripIds) {
      try {
        await payload.delete({ collection: 'nitf_trips', id })
      } catch {
        // Ignore cleanup errors
      }
    }
    if (payload?.db?.destroy) {
      await payload.db.destroy()
    }
  })

  it('supports nitf_trips CRUD and public read access', async () => {
    const suffix = Date.now()
    const created = await payload.create({
      collection: 'nitf_trips',
      data: {
        title: `Karhunkierros Expedition ${suffix}`,
        slug: `karhunkierros-expedition-${suffix}`,
        summary: 'Five-day autumn traverse along the Bear Trail in Oulanka National Park.',
        total_days: 5,
        start_date: '2026-09-14T00:00:00.000Z',
        end_date: '2026-09-18T00:00:00.000Z',
      },
    })
    createdTripIds.push(Number(created.id))

    expect(created.title).toBe(`Karhunkierros Expedition ${suffix}`)
    expect(created.slug).toBe(`karhunkierros-expedition-${suffix}`)
    expect(created.total_days).toBe(5)

    // Public read access (unauthenticated, overrideAccess: false)
    const publicRead = await payload.find({
      collection: 'nitf_trips',
      where: { id: { equals: created.id } },
      overrideAccess: false,
    })
    expect(publicRead.docs).toHaveLength(1)
    expect(publicRead.docs[0].id).toBe(created.id)

    // Unauthenticated create should be rejected
    await expect(
      payload.create({
        collection: 'nitf_trips',
        overrideAccess: false,
        data: {
          title: 'Unauthorized Trip',
          slug: `unauthorized-trip-${suffix}`,
          total_days: 2,
        },
      }),
    ).rejects.toThrow()

    // Update
    const updated = await payload.update({
      collection: 'nitf_trips',
      id: created.id,
      data: { total_days: 6 },
    })
    expect(updated.total_days).toBe(6)

    // Delete
    await payload.delete({ collection: 'nitf_trips', id: created.id })
    const afterDelete = await payload.find({
      collection: 'nitf_trips',
      where: { id: { equals: created.id } },
    })
    expect(afterDelete.docs).toHaveLength(0)
  })

  it('links nitf_dispatches to nitf_trips with day_number', async () => {
    const suffix = Date.now()
    const trip = await payload.create({
      collection: 'nitf_trips',
      data: {
        title: `Kevo Canyon Trek ${suffix}`,
        slug: `kevo-canyon-trek-${suffix}`,
        summary: 'Three-day canyon loop.',
        total_days: 3,
        start_date: '2026-08-01T00:00:00.000Z',
        end_date: '2026-08-03T00:00:00.000Z',
      },
    })
    createdTripIds.push(Number(trip.id))

    const day1 = await payload.create({
      collection: 'nitf_dispatches',
      data: {
        title: `Kevo Day 1 ${suffix}`,
        slug: `kevo-day-1-${suffix}`,
        status: 'published',
        trip: trip.id,
        day_number: 1,
      },
    })
    createdDispatchIds.push(Number(day1.id))

    const day2 = await payload.create({
      collection: 'nitf_dispatches',
      data: {
        title: `Kevo Day 2 ${suffix}`,
        slug: `kevo-day-2-${suffix}`,
        status: 'published',
        trip: trip.id,
        day_number: 2,
      },
    })
    createdDispatchIds.push(Number(day2.id))

    const populated = await payload.findByID({
      collection: 'nitf_dispatches',
      id: day1.id,
      depth: 1,
    })
    expect(typeof populated.trip).toBe('object')
    expect((populated.trip as { id: number; title: string }).id).toBe(trip.id)
    expect((populated.trip as { title: string }).title).toBe(`Kevo Canyon Trek ${suffix}`)
    expect(populated.day_number).toBe(1)

    const tripDispatches = await payload.find({
      collection: 'nitf_dispatches',
      where: { trip: { equals: trip.id } },
      sort: 'day_number',
      overrideAccess: false,
    })
    expect(tripDispatches.docs).toHaveLength(2)
    expect(tripDispatches.docs.map((d) => d.day_number)).toEqual([1, 2])
  })

  it('supports idempotent migration down() and up() round-trip', async () => {
    await down({ db, payload, req: {} as any })

    const tableAfterDown = await db.execute(sql`
      SELECT table_name FROM information_schema.tables
      WHERE table_name = 'nitf_trips' AND table_schema = 'public'
    `)
    expect(tableAfterDown.rows).toHaveLength(0)

    const dispatchColsAfterDown = await db.execute(sql`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'nitf_dispatches'
        AND column_name IN ('trip_id', 'day_number')
        AND table_schema = 'public'
    `)
    expect(dispatchColsAfterDown.rows).toHaveLength(0)

    // Restore via up() and verify idempotency on second up()
    await up({ db, payload, req: {} as any })
    await up({ db, payload, req: {} as any })

    const tableAfterUp = await db.execute(sql`
      SELECT table_name FROM information_schema.tables
      WHERE table_name = 'nitf_trips' AND table_schema = 'public'
    `)
    expect(tableAfterUp.rows).toHaveLength(1)

    const dispatchColsAfterUp = await db.execute(sql`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'nitf_dispatches'
        AND column_name IN ('trip_id', 'day_number')
        AND table_schema = 'public'
    `)
    expect(dispatchColsAfterUp.rows).toHaveLength(2)
  })
})
