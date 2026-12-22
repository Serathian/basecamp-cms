import 'dotenv/config'
import { getPayload, type Payload } from 'payload'
import config from './payload.config'
import {
  DEFAULT_CONTACT_EMAIL,
  DEFAULT_LEGAL_LAST_UPDATED,
  DEFAULT_LOCATION_COUNTRY,
  DEFAULT_OPERATOR_NAME,
  DEFAULT_PRIVACY_MARKDOWN,
  DEFAULT_REFUND_MARKDOWN,
  DEFAULT_TERMS_MARKDOWN,
} from './lib/fieldPass/legalDefaults'

export const SEED_USER = {
  email: process.env.ADMIN_EMAIL || 'dev@payloadcms.com',
  password: process.env.ADMIN_PASSWORD || 'test',
  roles: 'admin' as const,
}

export async function seed(existingPayload?: Payload) {
  const payload = existingPayload || (await getPayload({ config }))

  console.log('--- Starting Basecamp CMS Database Seed (Pirkanmaa, Finland Focus) ---')

  // 1. Seed Admin User
  const existingUsers = await payload.find({
    collection: 'users',
    where: { email: { equals: SEED_USER.email } },
    limit: 1,
  })

  let adminUser: any = existingUsers.docs[0]
  if (!adminUser) {
    adminUser = await payload.create({
      collection: 'users',
      data: {
        email: SEED_USER.email,
        password: SEED_USER.password,
        roles: SEED_USER.roles,
      },
    })
    console.log(`✓ Created admin user: ${SEED_USER.email}`)
  } else {
    console.log(`ℹ Admin user already exists: ${SEED_USER.email}`)
  }

  // 2. Seed Authors
  const existingAuthor = await payload.find({
    collection: 'authors',
    where: { slug: { equals: 'jake-reddy' } },
    limit: 1,
  })

  let author: any = existingAuthor.docs[0]
  if (!author) {
    author = await payload.create({
      collection: 'authors',
      data: {
        name: 'Jake Reddy',
        slug: 'jake-reddy',
        bio: 'Software engineer, hiker, and builder of modern type-safe web systems. Exploring the boreal trails of Pirkanmaa, Finland.',
        sites: ['jake-reddy', 'nerdintheforest', 'reddyontheroad'],
      },
    })
    console.log('✓ Created author: Jake Reddy')
  }

  // 3. Seed JrProjects
  const projectsData = [
    {
      title: 'Basecamp CMS',
      slug: 'basecamp-cms',
      description: 'Unified headless CMS for personal multisite stack powered by Payload CMS v3 and PostgreSQL with PostGIS.',
      featured: true,
      tags: [{ name: 'Payload CMS' }, { name: 'PostgreSQL' }, { name: 'TypeScript' }],
      links: [{ label: 'GitHub', url: 'https://github.com/Serathian/basecamp-cms' }],
    },
    {
      title: 'Nerd in the Forest',
      slug: 'nerd-in-the-forest',
      description: 'Backcountry field guide and Nordic shelter navigation platform for Pirkanmaa, Finland, with PostGIS geospatial queries.',
      featured: true,
      tags: [{ name: 'Nuxt' }, { name: 'PostGIS' }, { name: 'Vue' }],
      links: [{ label: 'Live', url: 'https://nerdintheforest.com' }],
    },
    {
      title: 'jake-reddy.com',
      slug: 'jake-reddy-com',
      description: 'Personal portfolio and engineering journal built with Next.js and Tailwind CSS.',
      featured: true,
      tags: [{ name: 'Next.js' }, { name: 'React' }, { name: 'Tailwind CSS' }],
      links: [{ label: 'Live', url: 'https://jake-reddy.com' }],
    },
  ]

  for (const proj of projectsData) {
    const existing = await payload.find({
      collection: 'jr_projects',
      where: { slug: { equals: proj.slug } },
      limit: 1,
    })
    if (existing.docs.length === 0) {
      await payload.create({
        collection: 'jr_projects',
        data: proj,
      })
      console.log(`✓ Created jr_project: ${proj.title}`)
    }
  }

  // 4. Seed JrPosts
  const postsData = [
    {
      title: 'Mapping Pirkanmaa Trails with PostGIS and Payload CMS',
      slug: 'mapping-pirkanmaa-trails-postgis',
      status: 'published' as const,
      published_at: '2026-03-10T10:00:00Z',
      excerpt: 'How I use PostGIS spatial queries in PostgreSQL to navigate shelters like Vähä-Riutta and Vähä-Kauas across Pirkanmaa.',
      body: 'Surveying the Birgitan polku trail system in Lempäälä and building nearest-shelter discovery using PostGIS ST_DWithin and ST_Distance.',
      featured: true,
      reading_time_minutes: 6,
      tags: [{ name: 'PostGIS' }, { name: 'Pirkanmaa' }, { name: 'Payload CMS' }],
    },
    {
      title: 'Building My Personal Site with Next.js and Payload CMS',
      slug: 'building-personal-site-nextjs-payload-cms',
      status: 'published' as const,
      published_at: '2026-02-01T10:00:00Z',
      excerpt: 'How I built a fully type-safe personal website and blog using Next.js 15, Payload CMS 3, and PostgreSQL.',
      body: 'A deep dive into building a fast, type-safe headless content platform using Payload CMS v3 and Next.js App Router.',
      featured: true,
      reading_time_minutes: 5,
      tags: [{ name: 'Next.js' }, { name: 'Payload CMS' }, { name: 'TypeScript' }],
    },
    {
      title: 'Why I Switched from Jest to Vitest',
      slug: 'switching-from-jest-to-vitest',
      status: 'published' as const,
      published_at: '2025-11-20T08:00:00Z',
      excerpt: 'Vitest is Jest-compatible, runs in parallel by default, and starts in a fraction of the time.',
      body: 'Experiences and benchmarks migrating an active TypeScript integration suite from Jest to Vitest.',
      featured: false,
      reading_time_minutes: 4,
      tags: [{ name: 'Vitest' }, { name: 'TypeScript' }],
    },
    {
      title: 'Upcoming Basecamp CMS Roadmap',
      slug: 'upcoming-basecamp-cms-roadmap',
      status: 'draft' as const,
      excerpt: 'Draft outline of upcoming capabilities including live search and sync workflows.',
      body: 'Draft notes on upcoming features and enhancements.',
      featured: false,
      reading_time_minutes: 2,
      tags: [{ name: 'Roadmap' }],
    },
  ]

  for (const post of postsData) {
    const existing = await payload.find({
      collection: 'jr_posts',
      where: { slug: { equals: post.slug } },
      limit: 1,
    })
    if (existing.docs.length === 0) {
      await payload.create({
        collection: 'jr_posts',
        data: post,
      })
      console.log(`✓ Created jr_post: ${post.title}`)
    }
  }

  // 5. Seed NitfAreas (Pirkanmaa, Finland as primary focus)
  const areasData = [
    {
      name: 'Pirkanmaa',
      slug: 'pirkanmaa',
      country: 'Finland',
      description: 'Boreal forest lakes, rugged fault gorges, and primeval pine peatlands in western Finland, spanning Tampere, Lempäälä, Helvetinjärvi, and Seitseminen.',
      center_latitude: 61.498,
      center_longitude: 23.761,
      default_zoom: 10,
    },
    {
      name: 'Koli National Park',
      slug: 'koli-national-park',
      country: 'Finland',
      description: 'Iconic Karelian quartzite peaks overlooking Lake Pielinen with ancient pine stands and historic lean-tos.',
      center_latitude: 63.09,
      center_longitude: 29.80,
      default_zoom: 12,
    },
  ]

  const areaMap: Record<string, any> = {}
  for (const area of areasData) {
    const existing = await payload.find({
      collection: 'nitf_areas',
      where: { slug: { equals: area.slug } },
      limit: 1,
    })
    if (existing.docs.length === 0) {
      const created = await payload.create({
        collection: 'nitf_areas',
        data: area,
      })
      areaMap[area.slug] = created
      console.log(`✓ Created nitf_area: ${area.name}`)
    } else {
      areaMap[area.slug] = existing.docs[0]
    }
  }

  // 6. Seed NitfLocations in Pirkanmaa, Finland
  const pirkanmaaId = areaMap['pirkanmaa']?.id
  const koliId = areaMap['koli-national-park']?.id

  // 6a. Trailhead: Savontie P-alue (Birgitan polku, Lempäälä)
  let savontieTrailhead: any
  const existingSavontie = await payload.find({
    collection: 'nitf_locations',
    where: { slug: { equals: 'savontie-trailhead' } },
    limit: 1,
  })
  if (existingSavontie.docs.length === 0 && pirkanmaaId) {
    savontieTrailhead = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: 'Savontie P-alue (Birgitan polku)',
        slug: 'savontie-trailhead',
        area: pirkanmaaId,
        access_tier: 'public',
        category: 'trailhead',
        latitude: 61.398,
        longitude: 23.892,
        elevation: 125,
        summary: 'Pysäköintialue Savontien varrella Lempäälässä. Päälähtöpiste Birgitan polulle kohti Vähä-Riutan ja Vähä-Kauas laavuja.',
        amenities: ['parking'],
      },
    })
    console.log('✓ Created nitf_location: Savontie P-alue')
  } else {
    savontieTrailhead = existingSavontie.docs[0]
  }

  // 6b. Trailhead: Kankimäki P-alue (Helvetinjärvi, Ruovesi)
  let kankimakiTrailhead: any
  const existingKankimaki = await payload.find({
    collection: 'nitf_locations',
    where: { slug: { equals: 'kankimaki-trailhead' } },
    limit: 1,
  })
  if (existingKankimaki.docs.length === 0 && pirkanmaaId) {
    kankimakiTrailhead = await payload.create({
      collection: 'nitf_locations',
      data: {
        name: 'Kankimäki P-alue (Helvetinjärvi)',
        slug: 'kankimaki-trailhead',
        area: pirkanmaaId,
        access_tier: 'public',
        category: 'trailhead',
        latitude: 62.038,
        longitude: 23.832,
        elevation: 180,
        summary: 'Pääportti ja taukokeskus Helvetinjärven kansallispuistoon Ruovedellä.',
        amenities: ['parking'],
      },
    })
    console.log('✓ Created nitf_location: Kankimäki P-alue')
  } else {
    kankimakiTrailhead = existingKankimaki.docs[0]
  }

  const locationsData = [
    {
      name: 'Vähä-Riutan laavu',
      slug: 'vaha-riutta-laavu',
      area: pirkanmaaId,
      access_tier: 'public' as const,
      category: 'double_lean_to' as const,
      latitude: 61.4045,
      longitude: 23.9085,
      elevation: 138,
      summary: 'Suosittu ja tilava hirsirakenteinen tuplalaavu ja kota Iso-Riutan ja Vähä-Riutan järvien välisellä kannaksella Birgitan polun varrella Lempäälässä. Uimalaituri, nuotiopaikka ja puuvaja.',
      amenities: ['timber_shelter' as const, 'stone_hearth' as const, 'outhouse' as const, 'lake_view' as const, 'lake_water' as const],
      trailhead: savontieTrailhead?.id,
    },
    {
      name: 'Vähä-Kauas laavu',
      slug: 'vaha-kauas-laavu',
      area: pirkanmaaId,
      access_tier: 'public' as const,
      category: 'lean_to' as const,
      latitude: 61.3665,
      longitude: 23.9246,
      elevation: 132,
      summary: 'Rauhallinen rantalaavu ja kamiinalla varustettu laavukota Vähä-Kausjärven itärannalla Birgitan polun erämaisella osuudella Lempäälässä. Rantanuotiopaikka ja kuivakäymälä.',
      amenities: ['timber_shelter' as const, 'stone_hearth' as const, 'outhouse' as const, 'lake_view' as const, 'lake_water' as const],
      trailhead: savontieTrailhead?.id,
    },
    {
      name: 'Kirskaanniemi laavu',
      slug: 'kirskaanniemi-laavu',
      area: pirkanmaaId,
      access_tier: 'public' as const,
      category: 'lean_to' as const,
      latitude: 61.4079,
      longitude: 23.7745,
      elevation: 115,
      summary: 'Kaunis kallioinen niemenkärki ja useampi laavu Höytämönjärven rannalla Birgitan polun reitistöllä.',
      amenities: ['timber_shelter' as const, 'stone_hearth' as const, 'outhouse' as const, 'lake_view' as const, 'lake_water' as const],
    },
    {
      name: 'Helvetinkolu laavu',
      slug: 'helvetinkolu-laavu',
      area: pirkanmaaId,
      access_tier: 'public' as const,
      category: 'lean_to' as const,
      latitude: 62.0306,
      longitude: 23.8447,
      elevation: 172,
      summary: 'Hirsilaavu mahtavan 40-metrisen Helvetinkolun murroslaakson partaalla Helvetinjärven kansallispuistossa Ruovedellä.',
      amenities: ['timber_shelter' as const, 'stone_hearth' as const, 'lake_view' as const],
      trailhead: kankimakiTrailhead?.id,
    },
    {
      name: 'Kintulammi lähde',
      slug: 'kintulammi-lahde',
      area: pirkanmaaId,
      access_tier: 'public' as const,
      category: 'wild_camp' as const,
      latitude: 61.608,
      longitude: 23.982,
      elevation: 155,
      summary: 'Kirkasvetinen luonnonlähde Kintulammen retkeilyalueen polun varrella Tampereen Teiskossa.',
      amenities: ['potable_water' as const],
    },
    {
      name: 'Pirunkirkko näköalapaikka',
      slug: 'pirunkirkko-nakoalapaikka',
      area: pirkanmaaId,
      access_tier: 'public' as const,
      category: 'wild_camp' as const,
      latitude: 61.996,
      longitude: 23.812,
      elevation: 195,
      summary: 'Karun kaunis kalliomaisema ja siirtolohkareluola Helvetinjärven jyrkänteillä.',
      amenities: ['lake_view' as const],
      trailhead: kankimakiTrailhead?.id,
    },
    {
      name: 'Pirkanmaa Quiet Ridge Bivouac',
      slug: 'pirkanmaa-quiet-ridge',
      area: pirkanmaaId,
      access_tier: 'field_pass' as const,
      category: 'wild_camp' as const,
      latitude: 61.7142,
      longitude: 23.9415,
      elevation: 178,
      shelter_capacity: 2,
      tent_spaces: 2,
      summary: 'Secluded pine-ridge bivouac bench overlooking an unnamed kettle tarn well off the signed trails in northern Pirkanmaa.',
      amenities: ['stone_hearth' as const, 'tent_pitch' as const, 'lake_water' as const],
      trailhead: kankimakiTrailhead?.id,
    },
    {
      name: 'Korteniemi Umpilaavu',
      slug: 'korteniemi-umpilaavu',
      area: pirkanmaaId,
      access_tier: 'public' as const,
      category: 'enclosed_lean_to' as const,
      latitude: 61.425,
      longitude: 23.865,
      elevation: 142,
      shelter_capacity: 4,
      tent_spaces: 2,
      summary: 'Wind-sheltered enclosed timber lean-to with sleeping bunks and a sheltered front porch on the eastern pine ridge.',
      amenities: ['timber_shelter' as const, 'stone_hearth' as const, 'outhouse' as const],
      trailhead: savontieTrailhead?.id,
    },
    {
      name: 'Haukkajärvi Kota',
      slug: 'haukkajarvi-kota',
      area: pirkanmaaId,
      access_tier: 'public' as const,
      category: 'lappish_hut' as const,
      latitude: 62.012,
      longitude: 23.862,
      elevation: 176,
      shelter_capacity: 8,
      tent_spaces: 3,
      summary: 'Traditional hexagonal timber kota with central stone fire ring and smoke flue overlooking Haukkajärvi.',
      amenities: ['timber_shelter' as const, 'stone_hearth' as const, 'outhouse' as const, 'lake_view' as const, 'lake_water' as const],
      trailhead: kankimakiTrailhead?.id,
    },
    {
      name: 'Iso-Riutta Keittokatos',
      slug: 'iso-riutta-keittokatos',
      area: pirkanmaaId,
      access_tier: 'public' as const,
      category: 'cooking_shelter' as const,
      latitude: 61.4125,
      longitude: 23.918,
      elevation: 136,
      shelter_capacity: 0,
      tent_spaces: 2,
      summary: 'Open-sided timber cooking shelter with cast-iron stove grates, prep benches, and stacked birch firewood.',
      amenities: ['stone_hearth' as const, 'lake_water' as const],
      trailhead: savontieTrailhead?.id,
    },
    {
      name: 'Kintulammi Telttailualue',
      slug: 'kintulammi-camp-site',
      area: pirkanmaaId,
      access_tier: 'public' as const,
      category: 'camp_site' as const,
      latitude: 61.618,
      longitude: 23.968,
      elevation: 158,
      shelter_capacity: 0,
      tent_spaces: 6,
      summary: 'Designated forest campsite on flat mossy pine needles with six tent pads and shared fire ring.',
      amenities: ['tent_pitch' as const, 'large_tent_pitch' as const, 'stone_hearth' as const, 'potable_water' as const, 'outhouse' as const],
    },
    {
      name: 'Kalliojärvi Nuotiopaikka',
      slug: 'kalliojarvi-fire-pit',
      area: pirkanmaaId,
      access_tier: 'public' as const,
      category: 'fire_pit' as const,
      latitude: 61.635,
      longitude: 23.945,
      elevation: 162,
      shelter_capacity: 0,
      tent_spaces: 1,
      summary: 'Lakeside granite stone hearth with log benches and open sunset views across Kalliojärvi.',
      amenities: ['stone_hearth' as const, 'lake_view' as const, 'lake_water' as const],
    },
    ...(koliId
      ? [
          {
            name: 'Koli Quiet Tarn Clearing',
            slug: 'koli-quiet-tarn',
            area: koliId,
            access_tier: 'field_pass' as const,
            category: 'wild_camp' as const,
            latitude: 63.0725,
            longitude: 29.8315,
            elevation: 285,
            shelter_capacity: 0,
            tent_spaces: 1,
            summary: 'Quiet quartzite ledge above a forest tarn on the lesser-walked southern flank of Koli.',
            amenities: ['lake_view' as const, 'tent_pitch' as const],
          },
        ]
      : []),
  ]

  const locationMap: Record<string, any> = {
    'savontie-trailhead': savontieTrailhead,
    'kankimaki-trailhead': kankimakiTrailhead,
  }
  for (const loc of locationsData) {
    if (!loc.area) continue
    const existing = await payload.find({
      collection: 'nitf_locations',
      where: { slug: { equals: loc.slug } },
      limit: 1,
    })
    if (existing.docs.length === 0) {
      const created = await payload.create({
        collection: 'nitf_locations',
        data: loc,
      })
      locationMap[loc.slug] = created
      console.log(`✓ Created nitf_location: ${loc.name}`)
    } else {
      locationMap[loc.slug] = existing.docs[0]
    }
  }

  // 7. Seed NitfGearItems
  const gearItemsData = [
    {
      name: 'Akto 1P Tent',
      brand: 'Hilleberg',
      category: 'shelter' as const,
      weight_grams: 1700,
      spec_note: 'Kerlon 1200 fabric • 4-Season Solo Tunnel',
      notes: 'Proven in high Nordic gale winds and driving taiga snow.',
    },
    {
      name: 'OmniLite Ti Stove',
      brand: 'Primus',
      category: 'cook' as const,
      weight_grams: 340,
      spec_note: 'Titanium casing • White gas / Canister gas',
      notes: 'Burns white gas reliably down to -25°C in Finnish sub-zero conditions.',
    },
    {
      name: 'Kånken No. 2 Rucksack 30L',
      brand: 'Fjällräven',
      category: 'pack' as const,
      weight_grams: 950,
      spec_note: 'G-1000 HeavyDuty Eco',
      notes: 'Durable bushcraft and trail reconnaissance pack.',
    },
    {
      name: 'Toaks Titanium 750ml Pot',
      brand: 'Toaks',
      category: 'cook' as const,
      weight_grams: 110,
      spec_note: '750ml Titanium • Bail Handle & Lid',
      notes: 'Ultralight titanium pot sized for boiling snow or trail meals.',
    },
    {
      name: 'Soto WindMaster Gas Burner',
      brand: 'Soto',
      category: 'cook' as const,
      weight_grams: 67,
      spec_note: 'Micro Regulator • 4Flex Pot Support',
      notes: 'Wind-resistant canister burner with steady pressure regulation in cold air.',
    },
    {
      name: 'Primus Folding Gas Stand',
      brand: 'Primus',
      category: 'cook' as const,
      weight_grams: 25,
      spec_note: 'Folding Tri-Leg • 100g/230g/450g Canisters',
      notes: 'Stabilizes gas canisters on uneven forest floor and moss.',
    },
    {
      name: 'Warbonnet Blackbird Hammock',
      brand: 'Warbonnet',
      category: 'shelter' as const,
      weight_grams: 620,
      spec_note: 'Asymmetric gathered-end • Integrated bugnet & dyneema suspension',
      notes: 'Core gathered-end hammock pitched between mature pine trunks year-round.',
    },
    {
      name: 'DD SuperLight Tarp 3x3',
      brand: 'DD Hammocks',
      category: 'shelter' as const,
      weight_grams: 460,
      spec_note: '3000mm hydrostatic head • Ripstop Nylon • Ridgeline kit',
      notes: 'Generous diamond/A-frame rain fly over hammock pitch.',
    },
    {
      name: 'Enlightened Equipment Revolt Underquilt',
      brand: 'Enlightened Equipment',
      category: 'sleep' as const,
      weight_grams: 540,
      spec_note: '850FP Down • -6°C rating • Shock-cord suspension',
      notes: 'Cold-season underside insulation preventing convective heat loss beneath hammock.',
    },
    {
      name: 'Therm-a-Rest Z Lite Sol Foam Pad',
      brand: 'Therm-a-Rest',
      category: 'sleep' as const,
      weight_grams: 410,
      spec_note: 'Closed-cell reflective foam • R-2.0',
      notes: 'Lightweight summer bottom pad used inside hammock instead of full down underquilt.',
    },
  ]

  const gearMap: Record<string, any> = {}
  for (const gear of gearItemsData) {
    const existing = await payload.find({
      collection: 'nitf_gear_items',
      where: { name: { equals: gear.name } },
      limit: 1,
    })
    if (existing.docs.length === 0) {
      const created = await payload.create({
        collection: 'nitf_gear_items',
        data: gear,
      })
      gearMap[gear.name] = created
      console.log(`✓ Created nitf_gear_item: ${gear.name}`)
    } else {
      gearMap[gear.name] = existing.docs[0]
    }
  }

  // 8. Seed NitfGearReviews
  const aktoId = gearMap['Akto 1P Tent']?.id
  if (aktoId) {
    const existingReview = await payload.find({
      collection: 'nitf_gear_reviews',
      where: { slug: { equals: 'hilleberg-akto-taiga-review' } },
      limit: 1,
    })
    if (existingReview.docs.length === 0) {
      await payload.create({
        collection: 'nitf_gear_reviews',
        data: {
          title: 'Hilleberg Akto: Four Seasons in the Finnish Taiga',
          slug: 'hilleberg-akto-taiga-review',
          gear_item: aktoId,
          status: 'published',
          topic: 'durability',
          published_at: '2026-03-01T12:00:00Z',
          duration_tested: '3 years, 45+ nights in Pirkanmaa backcountry',
          summary: 'The quintessential solo shelter for harsh Finnish winter and autumn conditions.',
          verdict: 'Indispensable gear for serious solo wilderness expeditions.',
          key_takeaways: [
            { takeaway: 'Exceptional wind and snow resistance in exposed boreal forests' },
            { takeaway: 'Quick all-in-one pitch keeps inner tent dry during downpours' },
          ],
        },
      })
      console.log('✓ Created nitf_gear_review: Hilleberg Akto')
    }
  }

  // 8b. Seed NitfGearSets
  const potItem = gearMap['Toaks Titanium 750ml Pot']
  const burnerItem = gearMap['Soto WindMaster Gas Burner']
  const standItem = gearMap['Primus Folding Gas Stand']
  let cookingSet: any
  if (potItem && burnerItem && standItem) {
    const existingSet = await payload.find({
      collection: 'nitf_gear_sets',
      where: { slug: { equals: 'cooking-set' } },
      limit: 1,
    })
    if (existingSet.docs.length === 0) {
      cookingSet = await payload.create({
        collection: 'nitf_gear_sets',
        data: {
          name: 'Cooking Set',
          slug: 'cooking-set',
          category: 'cook',
          spec_note: '3-piece ultralight canister cooking system',
          description: 'Compact solo boil kit pairing titanium pot, wind-regulated canister burner, and stabilizer stand.',
          items: [potItem.id, burnerItem.id, standItem.id],
          extra_items: [
            {
              name: 'BIC Mini Lighter',
              weight_grams: 11,
              note: 'Backup piezo-independent ignition stored inside pot',
            },
          ],
        },
      })
      console.log('✓ Created nitf_gear_set: Cooking Set')
    } else {
      cookingSet = existingSet.docs[0]
    }
  }

  const hammockItem = gearMap['Warbonnet Blackbird Hammock']
  const tarpItem = gearMap['DD SuperLight Tarp 3x3']
  const underquiltItem = gearMap['Enlightened Equipment Revolt Underquilt']
  const foamPadItem = gearMap['Therm-a-Rest Z Lite Sol Foam Pad']
  let hammockSet: any
  if (hammockItem && tarpItem && underquiltItem && foamPadItem) {
    const existingHammockSet = await payload.find({
      collection: 'nitf_gear_sets',
      where: { slug: { equals: 'hammock-setup' } },
      limit: 1,
    })
    if (existingHammockSet.docs.length === 0) {
      hammockSet = await payload.create({
        collection: 'nitf_gear_sets',
        data: {
          name: 'Hammock Setup',
          slug: 'hammock-setup',
          category: 'shelter',
          spec_note: 'Modular tree shelter + seasonal underside insulation',
          description:
            'Core hammock and rain tarp carried year-round, paired dynamically with a down underquilt in cool weather or a closed-cell foam pad in summer.',
          items: [hammockItem.id, tarpItem.id],
          seasonal_items: [
            {
              seasons: ['spring', 'autumn', 'winter'],
              item: underquiltItem.id,
              note: 'Underside down insulation for cool & sub-freezing nights',
            },
            {
              seasons: ['summer'],
              item: foamPadItem.id,
              note: 'Minimal closed-cell foam pad for warm boreal nights',
            },
          ],
          extra_items: [
            {
              name: 'Dyneema Tree Hugger Straps',
              weight_grams: 48,
              note: 'Core bark-safe webbing carried in all seasons',
            },
          ],
        },
      })
      console.log('✓ Created nitf_gear_set: Hammock Setup')
    } else {
      hammockSet = existingHammockSet.docs[0]
    }
  }

  // 9. Seed NitfLoadouts
  let autumnSoloLoadout: any
  let autumnReconLoadout: any
  if (gearMap['Akto 1P Tent'] && gearMap['OmniLite Ti Stove'] && gearMap['Kånken No. 2 Rucksack 30L']) {
    const existingLoadout = await payload.find({
      collection: 'nitf_loadouts',
      where: { slug: { equals: 'autumn-taiga-solo' } },
      limit: 1,
    })
    if (existingLoadout.docs.length === 0) {
      autumnSoloLoadout = await payload.create({
        collection: 'nitf_loadouts',
        data: {
          title: 'Pirkanmaa Weekend Solo Loadout',
          slug: 'autumn-taiga-solo',
          season: 'autumn',
          temp_range: '-2°C to 8°C',
          description: 'Minimalist cold-weather setup for 2-3 day exploratory field trips in Birgitan polku and Helvetinjärvi.',
          items: [
            {
              item: gearMap['Akto 1P Tent'].id,
              status: 'packed',
              custom_note: 'Packed with 8 titanium V-pegs',
            },
            {
              item: gearMap['OmniLite Ti Stove'].id,
              status: 'packed',
              custom_note: '0.6L fuel bottle filled with white gas',
            },
            {
              item: gearMap['Kånken No. 2 Rucksack 30L'].id,
              status: 'worn',
              custom_note: 'Worn on back',
            },
          ],
          ...(cookingSet
            ? {
                gear_sets: [
                  {
                    gear_set: cookingSet.id,
                    status: 'packed' as const,
                    custom_note: 'Nested inside 750ml titanium pot with 100g gas canister',
                  },
                ],
              }
            : {}),
        },
      })
      console.log('✓ Created nitf_loadout: Pirkanmaa Weekend Solo Loadout')
    } else {
      autumnSoloLoadout = existingLoadout.docs[0]
      if (cookingSet) {
        const existingGearSets = Array.isArray(autumnSoloLoadout.gear_sets)
          ? autumnSoloLoadout.gear_sets
          : []
        const hasCookingSet = existingGearSets.some((entry: any) => {
          const setId =
            typeof entry?.gear_set === 'object' && entry?.gear_set !== null
              ? entry.gear_set.id
              : entry?.gear_set
          return String(setId) === String(cookingSet.id)
        })
        if (!hasCookingSet) {
          autumnSoloLoadout = await payload.update({
            collection: 'nitf_loadouts',
            id: autumnSoloLoadout.id,
            data: {
              gear_sets: [
                ...existingGearSets.map((entry: any) => ({
                  gear_set:
                    typeof entry?.gear_set === 'object' && entry?.gear_set !== null
                      ? entry.gear_set.id
                      : entry?.gear_set,
                  status: entry?.status || 'packed',
                  ...(entry?.custom_note ? { custom_note: entry.custom_note } : {}),
                })),
                {
                  gear_set: cookingSet.id,
                  status: 'packed',
                  custom_note: 'Nested inside 750ml titanium pot with 100g gas canister',
                },
              ],
            },
          })
          console.log('✓ Attached Cooking Set to existing nitf_loadout: autumn-taiga-solo')
        }
      }
    }

    const existingRecon = await payload.find({
      collection: 'nitf_loadouts',
      where: { slug: { equals: 'helvetinjarvi-day-recon' } },
      limit: 1,
    })
    if (existingRecon.docs.length === 0) {
      autumnReconLoadout = await payload.create({
        collection: 'nitf_loadouts',
        data: {
          title: 'Helvetinjärvi Gorge & Ridge Recon Kit',
          slug: 'helvetinjarvi-day-recon',
          season: 'autumn',
          temp_range: '0°C to 10°C',
          description: 'Fast-moving day & shelter-to-shelter reconnaissance setup for rugged granite fault gorges.',
          items: [
            {
              item: gearMap['OmniLite Ti Stove'].id,
              status: 'packed',
              custom_note: 'Carried for hot coffee & trail rations at Helvetinkolu shelter',
            },
            {
              item: gearMap['Kånken No. 2 Rucksack 30L'].id,
              status: 'worn',
              custom_note: 'Primary day reconnaissance pack',
            },
          ],
        },
      })
      console.log('✓ Created nitf_loadout: Helvetinjärvi Gorge & Ridge Recon Kit')
    } else {
      autumnReconLoadout = existingRecon.docs[0]
    }
  }

  if (hammockSet && gearMap['Kånken No. 2 Rucksack 30L']) {
    const existingSummerHammock = await payload.find({
      collection: 'nitf_loadouts',
      where: { slug: { equals: 'summer-hammock-overnighter' } },
      limit: 1,
    })
    if (existingSummerHammock.docs.length === 0) {
      await payload.create({
        collection: 'nitf_loadouts',
        data: {
          title: 'Boreal Lake Hammock Overnighter',
          slug: 'summer-hammock-overnighter',
          season: 'summer',
          temp_range: '10°C to 22°C',
          description:
            'Lightweight summer tree-camp kit running the Hammock Setup in its Summer foam-pad variant alongside the compact titanium boil kit.',
          items: [
            {
              item: gearMap['Kånken No. 2 Rucksack 30L'].id,
              status: 'packed',
              custom_note: 'Fits hammock, tarp, foam pad, and stove cleanly',
            },
          ],
          gear_sets: [
            {
              gear_set: hammockSet.id,
              season_variant: 'summer',
              status: 'packed',
              custom_note: 'Summer variant swaps out the down underquilt for the Z Lite foam pad',
            },
            ...(cookingSet
              ? [
                  {
                    gear_set: cookingSet.id,
                    status: 'packed' as const,
                    custom_note: 'Morning coffee & dehydrated trail dinner kit',
                  },
                ]
              : []),
          ],
        },
      })
      console.log('✓ Created nitf_loadout: Boreal Lake Hammock Overnighter')
    }
  }

  // 10. Seed NitfDispatches focused on Pirkanmaa
  const vahaRiuttaLoc = locationMap['vaha-riutta-laavu']
  const vahaKauasLoc = locationMap['vaha-kauas-laavu']
  const helvetinkoluLoc = locationMap['helvetinkolu-laavu']
  const savontieLoc = locationMap['savontie-trailhead']
  const kankimakiLoc = locationMap['kankimaki-trailhead']
  const kirskaanniemiLoc = locationMap['kirskaanniemi-laavu']
  const kintulammiLoc = locationMap['kintulammi-lahde']
  const pirunkirkkoLoc = locationMap['pirunkirkko-nakoalapaikka']

  // 10a. Multi-Location Dispatch (3 locations): Birgitan Polku Circuit
  if (savontieLoc && vahaRiuttaLoc && vahaKauasLoc) {
    const existingDispatch = await payload.find({
      collection: 'nitf_dispatches',
      where: { slug: { equals: 'birgitan-polku-circuit' } },
      limit: 1,
    })
    if (existingDispatch.docs.length === 0) {
      await payload.create({
        collection: 'nitf_dispatches',
        data: {
          title: 'Birgitan Polku Lake Circuit & Ridge Traverse',
          slug: 'birgitan-polku-circuit',
          status: 'published',
          published_at: '2026-10-10T09:15:00Z',
          excerpt: 'Three-stage autumn trek beginning at Savontie trailhead, traversing north along pine ridges to the double timber shelter at Vähä-Riutta, and concluding at the remote lakeside kota at Vähä-Kauas.',
          weather: '4°C • CRISP AUTUMN • BARO 1024 HPA',
          locations: [savontieLoc.id, vahaRiuttaLoc.id, vahaKauasLoc.id],
          loadout: autumnSoloLoadout?.id,
        },
      })
      console.log('✓ Created nitf_dispatch: Birgitan Polku Lake Circuit (3 locations)')
    } else if (autumnSoloLoadout && !existingDispatch.docs[0].loadout) {
      await payload.update({
        collection: 'nitf_dispatches',
        id: existingDispatch.docs[0].id,
        data: { loadout: autumnSoloLoadout.id },
      })
      console.log('✓ Linked Birgitan Polku dispatch to Pirkanmaa Weekend Solo Loadout')
    }
  }

  // 10b. Multi-Location Dispatch (5 locations): Helvetinjärvi & Pirkanmaa Grand Taiga Traverse
  if (kankimakiLoc && helvetinkoluLoc && pirunkirkkoLoc && kintulammiLoc && kirskaanniemiLoc) {
    const existingDispatch = await payload.find({
      collection: 'nitf_dispatches',
      where: { slug: { equals: 'helvetinjarvi-taiga-traverse' } },
      limit: 1,
    })
    if (existingDispatch.docs.length === 0) {
      await payload.create({
        collection: 'nitf_dispatches',
        data: {
          title: 'Helvetinjärvi & Pirkanmaa Grand Taiga Traverse',
          slug: 'helvetinjarvi-taiga-traverse',
          status: 'published',
          published_at: '2026-10-15T08:00:00Z',
          excerpt: 'Comprehensive five-point expedition surveying the fault valley staircase at Helvetinkolu, the precipitous cleft of Pirunkirkko, natural springheads at Kintulammi, and the rocky pine peninsula of Kirskaanniemi.',
          weather: '5°C • MIST & SPRUCE CANOPY • BARO 1018 HPA',
          locations: [
            kankimakiLoc.id,
            helvetinkoluLoc.id,
            pirunkirkkoLoc.id,
            kintulammiLoc.id,
            kirskaanniemiLoc.id,
          ],
          loadout: autumnReconLoadout?.id,
        },
      })
      console.log('✓ Created nitf_dispatch: Helvetinjärvi & Pirkanmaa Grand Taiga Traverse (5 locations)')
    } else if (autumnReconLoadout && !existingDispatch.docs[0].loadout) {
      await payload.update({
        collection: 'nitf_dispatches',
        id: existingDispatch.docs[0].id,
        data: { loadout: autumnReconLoadout.id },
      })
      console.log('✓ Linked Helvetinjärvi dispatch to Helvetinjärvi Gorge & Ridge Recon Kit')
    }
  }

  if (vahaRiuttaLoc) {
    const existingDispatch = await payload.find({
      collection: 'nitf_dispatches',
      where: { slug: { equals: 'autumn-night-vaha-riutta' } },
      limit: 1,
    })
    if (existingDispatch.docs.length === 0) {
      await payload.create({
        collection: 'nitf_dispatches',
        data: {
          title: 'Autumn Night at Vähä-Riutan Laavu',
          slug: 'autumn-night-vaha-riutta',
          status: 'published',
          published_at: '2026-10-04T06:40:00Z',
          excerpt: 'Overnight solo camp at the Vähä-Riutta double lean-to nestled between Iso-Riutta and Vähä-Riutta lakes along Birgitan polku in Lempäälä.',
          weather: '2°C • CALM • BARO 1022 HPA',
          locations: [vahaRiuttaLoc.id],
        },
      })
      console.log('✓ Created nitf_dispatch: Autumn Night at Vähä-Riutan Laavu')
    }
  }

  if (vahaKauasLoc) {
    const existingDispatch = await payload.find({
      collection: 'nitf_dispatches',
      where: { slug: { equals: 'winter-trek-vaha-kauas' } },
      limit: 1,
    })
    if (existingDispatch.docs.length === 0) {
      await payload.create({
        collection: 'nitf_dispatches',
        data: {
          title: 'Winter Reconnaissance at Vähä-Kauas Laavu',
          slug: 'winter-trek-vaha-kauas',
          status: 'published',
          published_at: '2026-10-18T14:20:00Z',
          excerpt: 'Early season frost survey inspecting the lakeside kota and firewood reserve at Vähä-Kauas on Birgitan polku.',
          weather: '-3°C • LIGHT SNOW • BARO 1019 HPA',
          locations: [vahaKauasLoc.id],
        },
      })
      console.log('✓ Created nitf_dispatch: Winter Reconnaissance at Vähä-Kauas Laavu')
    }
  }

  if (helvetinkoluLoc) {
    const existingDispatch = await payload.find({
      collection: 'nitf_dispatches',
      where: { slug: { equals: 'surveying-glacial-cleft-helvetinkolu' } },
      limit: 1,
    })
    if (existingDispatch.docs.length === 0) {
      await payload.create({
        collection: 'nitf_dispatches',
        data: {
          title: 'Surveying the Granite Cleft of Helvetinkolu',
          slug: 'surveying-glacial-cleft-helvetinkolu',
          status: 'draft',
          excerpt: 'Route notes assessing ice accumulation along the 40-meter granite fault cleft stairs in Helvetinjärvi.',
          weather: '0°C • OVERCAST',
          locations: [helvetinkoluLoc.id],
        },
      })
      console.log('✓ Created nitf_dispatch: Surveying the Granite Cleft of Helvetinkolu')
    }
  }

  const quietRidgeLoc = locationMap['pirkanmaa-quiet-ridge']
  if (quietRidgeLoc) {
    const existingDispatch = await payload.find({
      collection: 'nitf_dispatches',
      where: { slug: { equals: 'quiet-ridge-bivouac' } },
      limit: 1,
    })
    if (existingDispatch.docs.length === 0) {
      await payload.create({
        collection: 'nitf_dispatches',
        data: {
          title: 'Quiet Ridge Bivouac Above the Kettle Tarn',
          slug: 'quiet-ridge-bivouac',
          status: 'published',
          published_at: '2026-11-02T07:30:00Z',
          excerpt: 'An off-trail reconnaissance overnight on a pine ridge in northern Pirkanmaa, documenting wind shelter and water access for Field Pass members.',
          weather: '-1°C • STILL TAIGA • BARO 1027 HPA',
          locations: [quietRidgeLoc.id],
          loadout: autumnSoloLoadout?.id,
        },
      })
      console.log('✓ Created nitf_dispatch: Quiet Ridge Bivouac Above the Kettle Tarn')
    }
  }

  // Seed NITF Legal Settings global if not yet populated
  const existingLegal = await payload.findGlobal({
    slug: 'nitf_legal_settings',
  })
  if (!existingLegal?.terms_markdown) {
    await payload.updateGlobal({
      slug: 'nitf_legal_settings',
      data: {
        operator_name: DEFAULT_OPERATOR_NAME,
        contact_email: DEFAULT_CONTACT_EMAIL,
        location_country: DEFAULT_LOCATION_COUNTRY,
        last_updated: DEFAULT_LEGAL_LAST_UPDATED,
        terms_markdown: DEFAULT_TERMS_MARKDOWN,
        privacy_markdown: DEFAULT_PRIVACY_MARKDOWN,
        refund_markdown: DEFAULT_REFUND_MARKDOWN,
      },
    })
    console.log('✓ Seeded nitf_legal_settings global')
  }

  console.log('--- Basecamp CMS Database Seed Finished Successfully ---')
}

// Auto-run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  seed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed error:', err)
      process.exit(1)
    })
}
