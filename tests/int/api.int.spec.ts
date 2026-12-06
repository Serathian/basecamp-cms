import { getPayload, Payload } from 'payload'
import config from '@/payload.config'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import getNearbyLocations from '@/lib/nearby'

let payload: Payload
let adminUser: any
let nitfPublisherUser: any
const publisherApiKey = `nitf-test-key-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`

beforeAll(async () => {
  const payloadConfig = await config
  payload = await getPayload({ config: payloadConfig })

  // Create admin user for authenticated tests
  adminUser = await payload.create({
    collection: 'users',
    data: {
      email: `admin-${Date.now()}@test.com`,
      password: 'test123Password!',
      roles: 'admin',
    },
  })

  // Create scoped nitf_publisher user with API key enabled
  nitfPublisherUser = await payload.create({
    collection: 'users',
    data: {
      email: `nitf-publisher-${Date.now()}@test.com`,
      password: 'test123Password!',
      roles: 'nitf_publisher',
      enableAPIKey: true,
      apiKey: publisherApiKey,
    },
  })
})

afterAll(async () => {
  if (adminUser?.id) {
    await payload.delete({
      collection: 'users',
      where: { id: { equals: adminUser.id } },
    })
  }
  if (nitfPublisherUser?.id) {
    await payload.delete({
      collection: 'users',
      where: { id: { equals: nitfPublisherUser.id } },
    })
  }
})

describe('Access control — authenticated admin sees drafts, unauthenticated sees published only', () => {
  it('jr_posts: admin user sees drafts, anon user sees published only', async () => {
    const draft = await payload.create({
      collection: 'jr_posts',
      data: {
        title: 'Draft Post Access Test',
        slug: `draft-post-${Date.now()}`,
        status: 'draft',
        body: 'Draft body content',
      },
    })

    const published = await payload.create({
      collection: 'jr_posts',
      data: {
        title: 'Published Post Access Test',
        slug: `published-post-${Date.now()}`,
        status: 'published',
        published_at: new Date().toISOString(),
        body: 'Published body content',
      },
    })

    // Unauthenticated read (no user) - should NOT see draft
    const anonResult = await payload.find({
      collection: 'jr_posts',
      overrideAccess: false,
    })
    const anonIds = anonResult.docs.map((d: any) => d.id)
    expect(anonIds.includes(draft.id)).toBe(false)
    expect(anonIds.includes(published.id)).toBe(true)

    // Authenticated read (with admin user) - SHOULD see draft
    const adminResult = await payload.find({
      collection: 'jr_posts',
      overrideAccess: false,
      user: adminUser,
    })
    const adminIds = adminResult.docs.map((d: any) => d.id)
    expect(adminIds.includes(draft.id)).toBe(true)
    expect(adminIds.includes(published.id)).toBe(true)

    // Cleanup
    await payload.delete({ collection: 'jr_posts', where: { id: { equals: draft.id } } })
    await payload.delete({ collection: 'jr_posts', where: { id: { equals: published.id } } })
  })

  it('nitf_dispatches: admin user sees drafts, anon user sees published only', async () => {
    const draft = await payload.create({
      collection: 'nitf_dispatches',
      data: {
        title: 'Draft Dispatch Access Test',
        slug: `draft-dispatch-${Date.now()}`,
        status: 'draft',
        excerpt: 'Draft excerpt',
      },
    })

    const published = await payload.create({
      collection: 'nitf_dispatches',
      data: {
        title: 'Published Dispatch Access Test',
        slug: `published-dispatch-${Date.now()}`,
        status: 'published',
        published_at: new Date().toISOString(),
        excerpt: 'Published excerpt',
      },
    })

    const anonResult = await payload.find({
      collection: 'nitf_dispatches',
      overrideAccess: false,
    })
    const anonIds = anonResult.docs.map((d: any) => d.id)
    expect(anonIds.includes(draft.id)).toBe(false)
    expect(anonIds.includes(published.id)).toBe(true)

    const adminResult = await payload.find({
      collection: 'nitf_dispatches',
      overrideAccess: false,
      user: adminUser,
    })
    const adminIds = adminResult.docs.map((d: any) => d.id)
    expect(adminIds.includes(draft.id)).toBe(true)
    expect(adminIds.includes(published.id)).toBe(true)

    await payload.delete({ collection: 'nitf_dispatches', where: { id: { equals: draft.id } } })
    await payload.delete({ collection: 'nitf_dispatches', where: { id: { equals: published.id } } })
  })
})

describe('Access control — nitf_publisher RBAC & API key auth', () => {
  it('authenticates nitf_publisher via users API-Key header and rejects invalid keys', async () => {
    const authResult = await payload.auth({
      headers: new Headers({ Authorization: `users API-Key ${publisherApiKey}` }),
    })
    expect(authResult.user).toBeDefined()
    expect(authResult.user?.id).toBe(nitfPublisherUser.id)
    expect((authResult.user as any)?.roles).toBe('nitf_publisher')

    const badAuth = await payload.auth({
      headers: new Headers({ Authorization: 'users API-Key invalid-key-value' }),
    })
    expect(badAuth.user).toBeNull()
  })

  it('denies admin UI, user management, and non-nitf mutations or draft reads to nitf_publisher', async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const usersAccess = payload.collections['users'].config.access
    expect(await usersAccess?.admin?.({ req: { user: adminUser } as any })).toBe(true)
    expect(await usersAccess?.admin?.({ req: { user: nitfPublisherUser } as any })).toBe(false)

    const visibleUsers = await payload.find({
      collection: 'users',
      user: nitfPublisherUser,
      overrideAccess: false,
    })
    expect(visibleUsers.docs.map((u) => u.id)).toEqual([nitfPublisherUser.id])

    await expect(
      payload.create({
        collection: 'users',
        user: nitfPublisherUser,
        overrideAccess: false,
        data: {
          email: `unauthorized-${suffix}@test.com`,
          password: 'test123Password!',
          roles: 'admin',
        },
      }),
    ).rejects.toThrow()

    await expect(
      payload.update({
        collection: 'users',
        id: adminUser.id,
        user: nitfPublisherUser,
        overrideAccess: false,
        data: { roles: 'nitf_publisher' },
      }),
    ).rejects.toThrow()

    await expect(
      payload.delete({
        collection: 'users',
        id: adminUser.id,
        user: nitfPublisherUser,
        overrideAccess: false,
      }),
    ).rejects.toThrow()

    const cleanup: Array<{ collection: 'jr_posts' | 'jr_projects' | 'authors'; id: number }> = []
    try {
      const jrDraft = await payload.create({
        collection: 'jr_posts',
        data: { status: 'draft', title: `JR Draft ${suffix}`, slug: `jr-draft-${suffix}` },
      })
      cleanup.push({ collection: 'jr_posts', id: jrDraft.id })

      const jrPublished = await payload.create({
        collection: 'jr_posts',
        data: { status: 'published', title: `JR Pub ${suffix}`, slug: `jr-pub-${suffix}` },
      })
      cleanup.push({ collection: 'jr_posts', id: jrPublished.id })

      const jrProject = await payload.create({
        collection: 'jr_projects',
        data: {
          title: `JR Project ${suffix}`,
          slug: `jr-proj-${suffix}`,
          description: 'RBAC isolation test project',
        },
      })
      cleanup.push({ collection: 'jr_projects', id: jrProject.id })

      const author = await payload.create({
        collection: 'authors',
        data: { name: `Author ${suffix}`, slug: `author-${suffix}` },
      })
      cleanup.push({ collection: 'authors', id: author.id })

      const visibleJrPosts = await payload.find({
        collection: 'jr_posts',
        user: nitfPublisherUser,
        overrideAccess: false,
        where: { id: { in: [jrDraft.id, jrPublished.id] } },
      })
      expect(visibleJrPosts.docs.map((doc) => doc.id)).toEqual([jrPublished.id])

      await expect(
        payload.create({
          collection: 'jr_posts',
          user: nitfPublisherUser,
          overrideAccess: false,
          data: { status: 'draft', title: `Blocked ${suffix}`, slug: `blocked-jr-${suffix}` },
        }),
      ).rejects.toThrow()

      await expect(
        payload.update({
          collection: 'jr_projects',
          id: jrProject.id,
          user: nitfPublisherUser,
          overrideAccess: false,
          data: { title: 'Blocked Update' },
        }),
      ).rejects.toThrow()

      await expect(
        payload.update({
          collection: 'authors',
          id: author.id,
          user: nitfPublisherUser,
          overrideAccess: false,
          data: { name: 'Blocked Author' },
        }),
      ).rejects.toThrow()

      await expect(
        payload.delete({
          collection: 'authors',
          id: author.id,
          user: nitfPublisherUser,
          overrideAccess: false,
        }),
      ).rejects.toThrow()
    } finally {
      for (const entry of cleanup.reverse()) {
        await payload.delete({
          collection: entry.collection,
          where: { id: { equals: entry.id } },
        })
      }
    }
  })

  it('allows read (including drafts), create, and update on nitf_* collections but denies delete to nitf_publisher', async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const nitfMediaAccess = payload.collections['nitf_media'].config.access
    expect(await nitfMediaAccess?.create?.({ req: { user: nitfPublisherUser } as any })).toBe(true)
    expect(await nitfMediaAccess?.update?.({ req: { user: nitfPublisherUser } as any })).toBe(true)
    expect(await nitfMediaAccess?.delete?.({ req: { user: nitfPublisherUser } as any })).toBe(false)
    expect(await nitfMediaAccess?.delete?.({ req: { user: adminUser } as any })).toBe(true)

    const cleanup: Array<{
      collection:
        | 'nitf_areas'
        | 'nitf_locations'
        | 'nitf_dispatches'
        | 'nitf_gear_items'
        | 'nitf_gear_sets'
        | 'nitf_loadouts'
        | 'nitf_gear_reviews'
      id: number
    }> = []

    try {
      const area = await payload.create({
        collection: 'nitf_areas',
        user: nitfPublisherUser,
        overrideAccess: false,
        data: {
          name: `Test Area ${suffix}`,
          slug: `test-area-${suffix}`,
          country: 'Finland',
          center_latitude: 60.2934,
          center_longitude: 24.5578,
        },
      })
      cleanup.push({ collection: 'nitf_areas', id: area.id })
      const updatedArea = await payload.update({
        collection: 'nitf_areas',
        id: area.id,
        user: nitfPublisherUser,
        overrideAccess: false,
        data: { name: `Updated Area ${suffix}` },
      })
      expect(updatedArea.name).toBe(`Updated Area ${suffix}`)
      await expect(
        payload.delete({
          collection: 'nitf_areas',
          id: area.id,
          user: nitfPublisherUser,
          overrideAccess: false,
        }),
      ).rejects.toThrow()

      const location = await payload.create({
        collection: 'nitf_locations',
        user: nitfPublisherUser,
        overrideAccess: false,
        data: {
          name: `Test Shelter ${suffix}`,
          slug: `test-shelter-${suffix}`,
          area: area.id,
          category: 'shelter',
          latitude: 60.3,
          longitude: 24.56,
        },
      })
      cleanup.push({ collection: 'nitf_locations', id: location.id })
      const updatedLocation = await payload.update({
        collection: 'nitf_locations',
        id: location.id,
        user: nitfPublisherUser,
        overrideAccess: false,
        data: { summary: 'Verified shelter access' },
      })
      expect(updatedLocation.summary).toBe('Verified shelter access')
      await expect(
        payload.delete({
          collection: 'nitf_locations',
          id: location.id,
          user: nitfPublisherUser,
          overrideAccess: false,
        }),
      ).rejects.toThrow()

      const gear = await payload.create({
        collection: 'nitf_gear_items',
        user: nitfPublisherUser,
        overrideAccess: false,
        data: {
          name: `Test Tarp ${suffix}`,
          brand: 'FjallRaven',
          category: 'shelter',
          weight_grams: 450,
        },
      })
      cleanup.push({ collection: 'nitf_gear_items', id: gear.id })
      const updatedGear = await payload.update({
        collection: 'nitf_gear_items',
        id: gear.id,
        user: nitfPublisherUser,
        overrideAccess: false,
        data: { weight_grams: 440 },
      })
      expect(updatedGear.weight_grams).toBe(440)
      await expect(
        payload.delete({
          collection: 'nitf_gear_items',
          id: gear.id,
          user: nitfPublisherUser,
          overrideAccess: false,
        }),
      ).rejects.toThrow()

      const gearSet = await payload.create({
        collection: 'nitf_gear_sets',
        user: nitfPublisherUser,
        overrideAccess: false,
        data: {
          name: `Test Gear Set ${suffix}`,
          slug: `test-gear-set-${suffix}`,
          category: 'shelter',
          spec_note: 'Tarp kit',
          items: [gear.id],
        },
      })
      cleanup.push({ collection: 'nitf_gear_sets', id: gearSet.id })

      const anonGearSets = await payload.find({
        collection: 'nitf_gear_sets',
        overrideAccess: false,
        where: { id: { equals: gearSet.id } },
      })
      expect(anonGearSets.docs.map((s) => s.id)).toEqual([gearSet.id])

      const updatedGearSet = await payload.update({
        collection: 'nitf_gear_sets',
        id: gearSet.id,
        user: nitfPublisherUser,
        overrideAccess: false,
        data: { spec_note: 'Updated tarp kit' },
      })
      expect(updatedGearSet.spec_note).toBe('Updated tarp kit')

      await expect(
        payload.delete({
          collection: 'nitf_gear_sets',
          id: gearSet.id,
          user: nitfPublisherUser,
          overrideAccess: false,
        }),
      ).rejects.toThrow()

      const loadout = await payload.create({
        collection: 'nitf_loadouts',
        user: nitfPublisherUser,
        overrideAccess: false,
        data: {
          title: `Test Loadout ${suffix}`,
          slug: `test-loadout-${suffix}`,
          season: 'autumn',
          temp_range: '0C to 10C',
          items: [{ item: gear.id, status: 'packed' }],
          gear_sets: [{ gear_set: gearSet.id, status: 'packed' }],
        },
      })
      cleanup.push({ collection: 'nitf_loadouts', id: loadout.id })
      const updatedLoadout = await payload.update({
        collection: 'nitf_loadouts',
        id: loadout.id,
        user: nitfPublisherUser,
        overrideAccess: false,
        data: { description: 'Updated autumn kit' },
      })
      expect(updatedLoadout.description).toBe('Updated autumn kit')
      await expect(
        payload.delete({
          collection: 'nitf_loadouts',
          id: loadout.id,
          user: nitfPublisherUser,
          overrideAccess: false,
        }),
      ).rejects.toThrow()

      const dispatch = await payload.create({
        collection: 'nitf_dispatches',
        user: nitfPublisherUser,
        overrideAccess: false,
        data: {
          status: 'draft',
          title: `Draft Dispatch ${suffix}`,
          slug: `draft-dispatch-${suffix}`,
          excerpt: 'Draft field dispatch for RBAC verification',
          locations: [location.id],
          loadout: loadout.id,
        },
      })
      cleanup.push({ collection: 'nitf_dispatches', id: dispatch.id })

      const publisherDispatches = await payload.find({
        collection: 'nitf_dispatches',
        user: nitfPublisherUser,
        overrideAccess: false,
        where: { id: { equals: dispatch.id } },
      })
      expect(publisherDispatches.docs.map((d) => d.id)).toEqual([dispatch.id])

      const anonDispatches = await payload.find({
        collection: 'nitf_dispatches',
        overrideAccess: false,
        where: { id: { equals: dispatch.id } },
      })
      expect(anonDispatches.docs).toHaveLength(0)

      const updatedDispatch = await payload.update({
        collection: 'nitf_dispatches',
        id: dispatch.id,
        user: nitfPublisherUser,
        overrideAccess: false,
        data: { weather: 'Clear, -2C' },
      })
      expect(updatedDispatch.weather).toBe('Clear, -2C')
      await expect(
        payload.delete({
          collection: 'nitf_dispatches',
          id: dispatch.id,
          user: nitfPublisherUser,
          overrideAccess: false,
        }),
      ).rejects.toThrow()

      const review = await payload.create({
        collection: 'nitf_gear_reviews',
        user: nitfPublisherUser,
        overrideAccess: false,
        data: {
          status: 'draft',
          title: `Draft Review ${suffix}`,
          slug: `draft-review-${suffix}`,
          gear_item: gear.id,
          topic: 'durability',
          summary: 'Draft gear review summary',
          verdict: 'Solid stitching',
        },
      })
      cleanup.push({ collection: 'nitf_gear_reviews', id: review.id })

      const publisherReviews = await payload.find({
        collection: 'nitf_gear_reviews',
        user: nitfPublisherUser,
        overrideAccess: false,
        where: { id: { equals: review.id } },
      })
      expect(publisherReviews.docs.map((r) => r.id)).toEqual([review.id])

      const anonReviews = await payload.find({
        collection: 'nitf_gear_reviews',
        overrideAccess: false,
        where: { id: { equals: review.id } },
      })
      expect(anonReviews.docs).toHaveLength(0)

      const updatedReview = await payload.update({
        collection: 'nitf_gear_reviews',
        id: review.id,
        user: nitfPublisherUser,
        overrideAccess: false,
        data: { verdict: 'Verified seam durability' },
      })
      expect(updatedReview.verdict).toBe('Verified seam durability')
      await expect(
        payload.delete({
          collection: 'nitf_gear_reviews',
          id: review.id,
          user: nitfPublisherUser,
          overrideAccess: false,
        }),
      ).rejects.toThrow()
    } finally {
      for (const entry of cleanup.reverse()) {
        await payload.delete({
          collection: entry.collection,
          where: { id: { equals: entry.id } },
        })
      }
    }
  })
})

describe('API — basic queries across all active collections', () => {
  it('fetches users', async () => {
    const users = await payload.find({ collection: 'users' })
    expect(users).toBeDefined()
    expect(users.docs.length).toBeGreaterThan(0)
  })

  it('fetches authors', async () => {
    const authors = await payload.find({ collection: 'authors' })
    expect(authors).toBeDefined()
    expect(authors.docs.length).toBeGreaterThan(0)
  })

  it('fetches jr_projects', async () => {
    const projects = await payload.find({ collection: 'jr_projects' })
    expect(projects).toBeDefined()
    expect(projects.docs.length).toBeGreaterThan(0)
  })

  it('fetches nitf_areas', async () => {
    const areas = await payload.find({ collection: 'nitf_areas' })
    expect(areas).toBeDefined()
    expect(areas.docs.length).toBeGreaterThan(0)
  })

  it('fetches nitf_locations', async () => {
    const locations = await payload.find({ collection: 'nitf_locations' })
    expect(locations).toBeDefined()
    expect(locations.docs.length).toBeGreaterThan(0)
  })

  it('fetches nitf_gear_items', async () => {
    const gear = await payload.find({ collection: 'nitf_gear_items' })
    expect(gear).toBeDefined()
    expect(gear.docs.length).toBeGreaterThan(0)
  })

  it('fetches nitf_gear_sets', async () => {
    const gearSets = await payload.find({ collection: 'nitf_gear_sets' })
    expect(gearSets).toBeDefined()
    expect(Array.isArray(gearSets.docs)).toBe(true)
  })
})

describe('PostGIS Spatial Query', () => {
  it('returns nearby locations ordered by distance from query point', async () => {
    // Query near Vähä-Riutan laavu (61.4045, 23.9085) with 20km radius in Pirkanmaa
    const response = await getNearbyLocations(61.4045, 23.9085, 20000, payload.db)
    expect(response.status).toBe(200)

    const data = await response.json()
    expect(Array.isArray(data.docs)).toBe(true)
    expect(data.docs.length).toBeGreaterThan(0)

    // Verify distance_m is present and monotonically increasing
    for (let i = 0; i < data.docs.length - 1; i++) {
      expect(Number(data.docs[i].distance_m)).toBeLessThanOrEqual(Number(data.docs[i + 1].distance_m))
    }
  })
})
