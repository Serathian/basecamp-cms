import { getPayload, Payload } from 'payload'
import config from '@/payload.config'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'

let payload: Payload

describe('NITF Dispatch HTML block', () => {
  const createdIds: number[] = []

  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    for (const id of createdIds) await payload.delete({ collection: 'nitf_dispatches', id })
    if (payload?.db?.destroy) await payload.db.destroy()
  })

  it('stores and returns an html block inside dispatch content', async () => {
    const html = '<iframe src="https://retkihub.app/embed/spot/x" height="152"></iframe>'
    const suffix = Date.now()

    const created = await payload.create({
      collection: 'nitf_dispatches',
      data: {
        title: `HTML Block ${suffix}`,
        slug: `html-block-${suffix}`,
        status: 'published',
        published_at: new Date().toISOString(),
        content: {
          root: {
            type: 'root',
            format: '',
            indent: 0,
            version: 1,
            direction: null,
            children: [
              { type: 'block', format: '', version: 2, fields: { id: `b${suffix}`, blockName: '', blockType: 'html', html } },
            ],
          },
        },
      },
    })
    createdIds.push(Number(created.id))

    const found = await payload.findByID({ collection: 'nitf_dispatches', id: created.id })
    expect((found.content as any).root.children[0].fields).toMatchObject({ blockType: 'html', html })
  })
})
