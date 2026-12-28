import { getPayload, Payload, PayloadRequest } from 'payload'
import config from '@/payload.config'
import { sql } from '@payloadcms/db-postgres'
import { up, down } from '@/migrations/20261228_103000_add_location_local_name'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'

type MigrationDb = Parameters<typeof up>[0]['db']

let payload: Payload
let db: MigrationDb

describe('NITF Location local_name (nitf_locations)', () => {
  const createdLocationIds: number[] = []
  const createdAreaIds: number[] = []

  beforeAll(async () => {
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
    db = (payload.db as unknown as { drizzle: MigrationDb }).drizzle
  })

  afterAll(async () => {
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

  it('persists and reads optional local_name on nitf_locations', async () => {
    const suffix = Date.now()
    const area = await payload.create({
      collection: 'nitf_areas',
      data: {
        name: `Helvetinjärvi Test Area ${suffix}`,
        slug: `helvetinjarvi-test-area-${suffix}`,
        country: 'Finland',
        center_latitude: 62.067,
        center_longitude: 23.851,
      },
    })
    createdAreaIds.push(Number(area.id))

    const withLocalName = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: `Little Riutta Lean-to ${suffix}`,
        local_name: 'Vähä-Riutan laavu',
        slug: `little-riutta-lean-to-${suffix}`,
        area: area.id,
        access_tier: 'public',
        category: 'lean_to',
        latitude: 62.067,
        longitude: 23.851,
      },
    })
    createdLocationIds.push(Number(withLocalName.id))

    expect(withLocalName.local_name).toBe('Vähä-Riutan laavu')

    const publicRead = await payload.find({
      collection: 'nitf_locations',
      where: { id: { equals: withLocalName.id } },
      overrideAccess: false,
    })
    expect(publicRead.docs).toHaveLength(1)
    expect(publicRead.docs[0].local_name).toBe('Vähä-Riutan laavu')

    const withoutLocalName = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: `No Local Name Spot ${suffix}`,
        slug: `no-local-name-spot-${suffix}`,
        area: area.id,
        access_tier: 'public',
        category: 'camp_site',
        latitude: 62.07,
        longitude: 23.86,
      },
    })
    createdLocationIds.push(Number(withoutLocalName.id))

    expect(withoutLocalName.local_name ?? null).toBeNull()
  })

  it('supports idempotent migration down() and up() round-trip', async () => {
    const req = {} as PayloadRequest
    await down({ db, payload, req })

    const colsAfterDown = await db.execute(sql`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'nitf_locations'
        AND column_name = 'local_name'
        AND table_schema = 'public'
    `)
    expect(colsAfterDown.rows).toHaveLength(0)

    await up({ db, payload, req })
    await up({ db, payload, req })

    const colsAfterUp = await db.execute(sql`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'nitf_locations'
        AND column_name = 'local_name'
        AND table_schema = 'public'
    `)
    expect(colsAfterUp.rows).toHaveLength(1)
  })
})
