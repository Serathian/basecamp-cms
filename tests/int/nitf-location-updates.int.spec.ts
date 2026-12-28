import { getPayload, Payload } from 'payload'
import config from '@/payload.config'
import { sql } from '@payloadcms/db-postgres'
import { up, down } from '@/migrations/20261228_123000_add_dispatch_location_updates'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'

let payload: Payload
let db: any

describe('NITF Dispatch Location Updates (location_updates)', () => {
  const createdDispatchIds: number[] = []
  const createdLocationIds: number[] = []
  const createdAreaIds: number[] = []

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
    for (const id of createdLocationIds) {
      try {
        await payload.delete({ collection: 'nitf_locations', id })
      } catch {
        // Ignore cleanup errors
      }
    }
    for (const id of createdAreaIds) {
      try {
        await payload.delete({ collection: 'nitf_areas', id })
      } catch {
        // Ignore cleanup errors
      }
    }
    if (payload?.db?.destroy) {
      await payload.db.destroy()
    }
  })

  it('supports location_updates CRUD and relation population on nitf_dispatches', async () => {
    const suffix = Date.now()

    const area = await payload.create({
      collection: 'nitf_areas',
      data: {
        name: `Test Area ${suffix}`,
        slug: `test-area-loc-upd-${suffix}`,
        country: 'Norway',
        center_latitude: 60.27,
        center_longitude: 10.71,
      },
    })
    createdAreaIds.push(Number(area.id))

    const locationA = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: `Timber Lean-to ${suffix}`,
        slug: `timber-lean-to-${suffix}`,
        area: area.id,
        category: 'lean_to',
        latitude: 60.28,
        longitude: 10.75,
        summary: 'Timeless summary of the lean-to.',
        amenities: [],
      },
    })
    createdLocationIds.push(Number(locationA.id))

    const locationB = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: `Forest Spring ${suffix}`,
        slug: `forest-spring-${suffix}`,
        area: area.id,
        category: 'trailhead',
        latitude: 60.285,
        longitude: 10.755,
        summary: 'Timeless summary of the spring.',
        amenities: [],
      },
    })
    createdLocationIds.push(Number(locationB.id))

    // Create dispatch with location_updates (one with explicit date, one omitting optional date)
    const created = await payload.create({
      collection: 'nitf_dispatches',
      data: {
        title: `Autumn Condition Survey ${suffix}`,
        slug: `autumn-condition-survey-${suffix}`,
        status: 'published',
        start_date: '2026-10-12T00:00:00.000Z',
        location_updates: [
          {
            location: locationA.id,
            condition_note: 'Firewood stocked, roof dry.',
            date: '2026-10-12T00:00:00.000Z',
          },
          {
            location: locationB.id,
            condition_note: 'Spring flowing well.',
          },
        ],
      },
    })
    createdDispatchIds.push(Number(created.id))

    expect(created.location_updates).toHaveLength(2)
    expect(created.location_updates?.[0].condition_note).toBe('Firewood stocked, roof dry.')
    expect(created.location_updates?.[0].date).toBe('2026-10-12T00:00:00.000Z')
    expect(created.location_updates?.[1].condition_note).toBe('Spring flowing well.')
    expect(created.location_updates?.[1].date ?? null).toBeNull()

    // Verify relation population via findByID with depth: 1
    const populated = await payload.findByID({
      collection: 'nitf_dispatches',
      id: created.id,
      depth: 1,
    })
    expect(populated.location_updates).toHaveLength(2)
    const firstLoc = populated.location_updates?.[0].location as { id: number; name: string; slug: string }
    const secondLoc = populated.location_updates?.[1].location as { id: number; name: string; slug: string }
    expect(typeof firstLoc).toBe('object')
    expect(firstLoc.id).toBe(locationA.id)
    expect(firstLoc.name).toBe(`Timber Lean-to ${suffix}`)
    expect(typeof secondLoc).toBe('object')
    expect(secondLoc.id).toBe(locationB.id)
    expect(secondLoc.slug).toBe(`forest-spring-${suffix}`)

    // Public read access (unauthenticated, overrideAccess: false)
    const publicRead = await payload.find({
      collection: 'nitf_dispatches',
      where: { id: { equals: created.id } },
      depth: 1,
      overrideAccess: false,
    })
    expect(publicRead.docs).toHaveLength(1)
    expect(publicRead.docs[0].location_updates).toHaveLength(2)

    // Update location_updates
    const updated = await payload.update({
      collection: 'nitf_dispatches',
      id: created.id,
      data: {
        location_updates: [
          {
            location: locationA.id,
            condition_note: 'Firewood low, roof dry.',
            date: '2026-10-13T00:00:00.000Z',
          },
        ],
      },
    })
    expect(updated.location_updates).toHaveLength(1)
    expect(updated.location_updates?.[0].condition_note).toBe('Firewood low, roof dry.')

    // Delete dispatch
    await payload.delete({ collection: 'nitf_dispatches', id: created.id })
    const afterDelete = await payload.find({
      collection: 'nitf_dispatches',
      where: { id: { equals: created.id } },
    })
    expect(afterDelete.docs).toHaveLength(0)
  })

  it('supports inline location_update Lexical block in content and populates location at depth 1', async () => {
    const suffix = Date.now()

    const area = await payload.create({
      collection: 'nitf_areas',
      data: {
        name: `Block Test Area ${suffix}`,
        slug: `block-test-area-${suffix}`,
        country: 'Norway',
        center_latitude: 60.27,
        center_longitude: 10.71,
      },
    })
    createdAreaIds.push(Number(area.id))

    const location = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: `Block Shelter ${suffix}`,
        slug: `block-shelter-${suffix}`,
        area: area.id,
        category: 'lean_to',
        latitude: 60.281,
        longitude: 10.751,
        summary: 'Timeless summary for inline block test.',
        amenities: [],
      },
    })
    createdLocationIds.push(Number(location.id))

    const created = await payload.create({
      collection: 'nitf_dispatches',
      data: {
        title: `Inline Block Dispatch ${suffix}`,
        slug: `inline-block-dispatch-${suffix}`,
        status: 'published',
        content: {
          root: {
            type: 'root',
            children: [
              {
                type: 'block',
                version: 2,
                fields: {
                  blockType: 'location_update',
                  location: location.id,
                  condition_note: 'Inline block: woodpile replenished, stove intact.',
                  date: '2026-10-12T00:00:00.000Z',
                },
              },
            ],
            direction: 'ltr',
            format: '',
            indent: 0,
            version: 1,
          },
        },
      },
    })
    createdDispatchIds.push(Number(created.id))

    const populated = await payload.findByID({
      collection: 'nitf_dispatches',
      id: created.id,
      depth: 1,
    })

    const blockNode = (populated.content as { root?: { children?: Array<{ type: string; fields?: { blockType?: string; location?: unknown; condition_note?: string; date?: string } }> } })
      ?.root?.children?.[0]
    expect(blockNode?.type).toBe('block')
    expect(blockNode?.fields?.blockType).toBe('location_update')
    expect(blockNode?.fields?.condition_note).toBe('Inline block: woodpile replenished, stove intact.')
    expect(blockNode?.fields?.date).toBe('2026-10-12T00:00:00.000Z')

    const populatedLoc = blockNode?.fields?.location as { id: number; name: string; slug: string }
    expect(typeof populatedLoc).toBe('object')
    expect(populatedLoc.id).toBe(location.id)
    expect(populatedLoc.name).toBe(`Block Shelter ${suffix}`)
    expect(populatedLoc.slug).toBe(`block-shelter-${suffix}`)
  })

  it('supports idempotent migration down() and up() round-trip', async () => {
    await down({ db, payload, req: {} as any })

    const tableAfterDown = await db.execute(sql`
      SELECT table_name FROM information_schema.tables
      WHERE table_name = 'nitf_dispatches_location_updates' AND table_schema = 'public'
    `)
    expect(tableAfterDown.rows).toHaveLength(0)

    // Restore via up() and verify idempotency on second up()
    await up({ db, payload, req: {} as any })
    await up({ db, payload, req: {} as any })

    const tableAfterUp = await db.execute(sql`
      SELECT table_name FROM information_schema.tables
      WHERE table_name = 'nitf_dispatches_location_updates' AND table_schema = 'public'
    `)
    expect(tableAfterUp.rows).toHaveLength(1)

    const colsAfterUp = await db.execute(sql`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'nitf_dispatches_location_updates' AND table_schema = 'public'
    `)
    const colNames = colsAfterUp.rows.map((r: { column_name: string }) => r.column_name)
    expect(colNames).toEqual(
      expect.arrayContaining(['_order', '_parent_id', 'id', 'location_id', 'condition_note', 'date']),
    )
  })
})
