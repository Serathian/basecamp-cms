import type { Endpoint, PayloadRequest } from 'payload'
import type { NitfFieldPass } from '@/payload-types'
import { sql } from '@payloadcms/db-postgres'
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  FIELD_PASS_CHECKOUT_PROOF_HEADER,
  hashFieldPassEmail,
  mintCheckoutProof,
  mintFieldPassSessionToken,
  resolveFieldPassAccess,
  verifyCheckoutProof,
} from '@/lib/fieldPass/session'
import {
  createPolarCheckout,
  extractPolarAmountCents,
  extractPolarEmail,
  findPolarCustomerByEmail,
  getConfiguredPolarProductIds,
  getFrontendBaseUrl,
  isPolarMockMode,
  sanitizeReturnPath,
  verifyPolarWebhookSignature,
} from '@/lib/fieldPass/polar'
import {
  generateMagicLinkToken,
  getDevOutboxEmails,
  getMagicLinkTtlMinutes,
  hashMagicLinkToken,
  isDevOutboxEnabled,
  sendMagicLinkEmail,
} from '@/lib/fieldPass/mail'
import { getLockedDispatchIds } from '@/lib/fieldPass/redaction'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function isValidEmail(email: unknown): email is string {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim())
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

function getSearchParams(req: PayloadRequest): URLSearchParams {
  if (req.searchParams instanceof URLSearchParams) {
    return req.searchParams
  }
  if (req.url) {
    try {
      return new URL(req.url, 'http://localhost').searchParams
    } catch {
      // fall through
    }
  }
  const params = new URLSearchParams()
  if (req.query && typeof req.query === 'object') {
    for (const [key, val] of Object.entries(req.query)) {
      if (typeof val === 'string') params.set(key, val)
    }
  }
  return params
}

async function readJsonBody(req: PayloadRequest): Promise<Record<string, unknown>> {
  if (req.data && typeof req.data === 'object') {
    return req.data
  }
  if (typeof req.text === 'function') {
    const raw = await req.text()
    if (!raw || !raw.trim()) return {}
    try {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
    } catch {
      return {}
    }
  }
  if (typeof req.json === 'function') {
    try {
      const parsed = await req.json()
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
    } catch {
      return {}
    }
  }
  return {}
}

function buildVerifyUrl(rawToken: string): string {
  const frontendUrl = getFrontendBaseUrl()
  return `${frontendUrl}/field-pass/verify?token=${encodeURIComponent(rawToken)}`
}

async function issueMagicLinkForMember(args: {
  req: PayloadRequest
  email: string
  membershipId: number
  redirectTo: string
  kind: 'welcome' | 'signin'
}): Promise<void> {
  const { rawToken, tokenHash } = generateMagicLinkToken()
  const ttlMinutes = getMagicLinkTtlMinutes()
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString()

  await args.req.payload.create({
    collection: 'nitf_magic_links',
    overrideAccess: true,
    data: {
      email: args.email,
      token_hash: tokenHash,
      membership: args.membershipId,
      expires_at: expiresAt,
      redirect_to: args.redirectTo,
    },
  })

  await sendMagicLinkEmail({
    to: args.email,
    verifyUrl: buildVerifyUrl(rawToken),
    token: rawToken,
    kind: args.kind,
  })
}

async function upsertActiveFieldPass(args: {
  req: PayloadRequest
  email: string
  source: 'polar' | 'manual' | 'test'
  polarCustomerId?: string | null
  polarOrderId?: string | null
  polarCheckoutId?: string | null
  polarProductId?: string | null
  amountCents?: number | null
  currency?: string | null
}) {
  const { req, email } = args
  const emailHash = hashFieldPassEmail(email)
  let existing: NitfFieldPass | null = null

  if (args.polarOrderId) {
    const byOrder = await req.payload.find({
      collection: 'nitf_field_passes',
      overrideAccess: true,
      limit: 1,
      where: { polar_order_id: { equals: args.polarOrderId } },
    })
    existing = byOrder.docs[0] ?? null
  }

  if (!existing && args.polarCustomerId) {
    const byCustomer = await req.payload.find({
      collection: 'nitf_field_passes',
      overrideAccess: true,
      limit: 1,
      where: { polar_customer_id: { equals: args.polarCustomerId } },
    })
    existing = byCustomer.docs[0] ?? null
  }

  if (!existing) {
    const byEmailHash = await req.payload.find({
      collection: 'nitf_field_passes',
      overrideAccess: true,
      limit: 1,
      where: { email_hash: { equals: emailHash } },
    })
    existing = byEmailHash.docs[0] ?? null
  }

  const nowIso = new Date().toISOString()
  const data: {
    email_hash: string
    status: 'active' | 'revoked'
    source: 'polar' | 'manual' | 'test'
    purchased_at: string
    polar_customer_id?: string | null
    polar_order_id?: string | null
    polar_checkout_id?: string | null
    polar_product_id?: string | null
    amount_cents?: number | null
    currency?: string | null
  } = {
    email_hash: emailHash,
    status: 'active',
    source: args.source,
    purchased_at: existing?.purchased_at || nowIso,
  }
  if (args.polarCustomerId !== undefined) data.polar_customer_id = args.polarCustomerId
  if (args.polarOrderId !== undefined) data.polar_order_id = args.polarOrderId
  if (args.polarCheckoutId !== undefined) data.polar_checkout_id = args.polarCheckoutId
  if (args.polarProductId !== undefined) data.polar_product_id = args.polarProductId
  if (args.amountCents !== undefined) data.amount_cents = args.amountCents
  if (args.currency !== undefined) data.currency = args.currency

  if (existing) {
    return req.payload.update({
      collection: 'nitf_field_passes',
      id: existing.id,
      overrideAccess: true,
      data,
    })
  }

  return req.payload.create({
    collection: 'nitf_field_passes',
    overrideAccess: true,
    data,
  })
}

async function revokeFieldPass(args: {
  req: PayloadRequest
  polarOrderId?: string | null
  polarCheckoutId?: string | null
  polarCustomerId?: string | null
  polarProductId?: string | null
  isSubscriptionRevocation?: boolean
  email?: string | null
}) {
  const { req } = args
  let existing: NitfFieldPass | null = null

  if (args.polarOrderId) {
    const res = await req.payload.find({
      collection: 'nitf_field_passes',
      overrideAccess: true,
      limit: 1,
      where: { polar_order_id: { equals: args.polarOrderId } },
    })
    existing = res.docs[0] ?? null
  }

  if (!existing && args.polarCheckoutId) {
    const res = await req.payload.find({
      collection: 'nitf_field_passes',
      overrideAccess: true,
      limit: 1,
      where: { polar_checkout_id: { equals: args.polarCheckoutId } },
    })
    existing = res.docs[0] ?? null
  }

  if (!existing && args.polarCustomerId) {
    const res = await req.payload.find({
      collection: 'nitf_field_passes',
      overrideAccess: true,
      limit: 1,
      where: { polar_customer_id: { equals: args.polarCustomerId } },
    })
    existing = res.docs[0] ?? null
  }

  if (!existing && args.email) {
    const res = await req.payload.find({
      collection: 'nitf_field_passes',
      overrideAccess: true,
      limit: 1,
      where: { email_hash: { equals: hashFieldPassEmail(args.email) } },
    })
    existing = res.docs[0] ?? null
  }

  if (!existing) return null

  // Never let a Polar webhook revoke a manually granted pass
  if (existing.source === 'manual') {
    return null
  }

  // On subscription revocation, do not revoke if the member has since upgraded to a different product (e.g. lifetime)
  if (
    args.isSubscriptionRevocation &&
    existing.polar_product_id &&
    args.polarProductId &&
    existing.polar_product_id !== args.polarProductId
  ) {
    return null
  }

  return req.payload.update({
    collection: 'nitf_field_passes',
    id: existing.id,
    overrideAccess: true,
    data: { status: 'revoked' },
  })
}

export const fieldPassEndpoints: Endpoint[] = [
  // 1. POST /api/field-pass/checkout
  {
    path: '/field-pass/checkout',
    method: 'post',
    handler: async (req) => {
      const body = await readJsonBody(req)
      const email = isValidEmail(body.email) ? normalizeEmail(body.email) : undefined
      const safeReturnTo = sanitizeReturnPath(body.returnTo, '/')

      try {
        const result = await createPolarCheckout({
          email,
          returnTo: safeReturnTo,
        })
        const checkoutProof = mintCheckoutProof(result.checkoutId)
        return Response.json({
          checkoutUrl: result.checkoutUrl,
          checkoutId: result.checkoutId,
          checkoutProof,
          mode: result.mode,
        })
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Checkout initialization failed'
        const status = message.includes('not configured') ? 503 : 502
        return Response.json({ error: message }, { status })
      }
    },
  },

  // 2. POST /api/field-pass/webhooks/polar
  {
    path: '/field-pass/webhooks/polar',
    method: 'post',
    handler: async (req) => {
      const rawBody = typeof req.text === 'function' ? await req.text() : ''
      const verification = verifyPolarWebhookSignature({
        rawBody,
        headers: req.headers,
      })

      if (!verification.valid || !verification.webhookId) {
        return Response.json(
          { error: verification.reason || 'Invalid webhook signature' },
          { status: 401 },
        )
      }

      let event: Record<string, unknown>
      try {
        event = JSON.parse(rawBody) as Record<string, unknown>
      } catch {
        return Response.json({ error: 'Invalid JSON payload' }, { status: 400 })
      }

      const eventType = typeof event?.type === 'string' ? event.type : ''
      const data = (
        event?.data && typeof event.data === 'object' ? event.data : {}
      ) as Record<string, unknown>
      const customerObj =
        data.customer && typeof data.customer === 'object'
          ? (data.customer as Record<string, unknown>)
          : undefined
      const productObj =
        data.product && typeof data.product === 'object'
          ? (data.product as Record<string, unknown>)
          : undefined
      const metadataObj =
        data.metadata && typeof data.metadata === 'object'
          ? (data.metadata as Record<string, unknown>)
          : undefined

      const polarOrderId = typeof data.id === 'string' ? data.id : null
      const polarCheckoutId =
        typeof data.checkout_id === 'string' ? data.checkout_id : null
      const polarCustomerId =
        typeof data.customer_id === 'string'
          ? data.customer_id
          : typeof customerObj?.id === 'string'
            ? customerObj.id
            : null
      const polarProductId =
        typeof data.product_id === 'string'
          ? data.product_id
          : typeof productObj?.id === 'string'
            ? productObj.id
            : null

      const drizzle = (
        req.payload.db as {
          drizzle: {
            execute: (q: ReturnType<typeof sql>) => Promise<{ rows?: Array<Record<string, unknown>> }>
          }
        }
      ).drizzle
      const webhookId = verification.webhookId

      // Atomic idempotency claim via unique constraint on nitf_polar_events.webhook_id
      const summaryJson = JSON.stringify({
        type: eventType,
        orderId: polarOrderId,
        checkoutId: polarCheckoutId,
        productId: polarProductId,
        status: data.status ?? null,
      })

      let insertedEventId: number | null = null
      try {
        const insertRes = await drizzle.execute(sql`
          INSERT INTO nitf_polar_events (
            webhook_id,
            event_type,
            polar_order_id,
            polar_checkout_id,
            processed_at,
            payload_summary
          )
          VALUES (
            ${webhookId},
            ${eventType || 'unknown'},
            ${polarOrderId},
            ${polarCheckoutId},
            NOW(),
            ${summaryJson}::jsonb
          )
          ON CONFLICT (webhook_id) DO NOTHING
          RETURNING id
        `)
        if (!insertRes.rows || insertRes.rows.length === 0) {
          return Response.json({ received: true, duplicate: true })
        }
        insertedEventId = Number(insertRes.rows[0].id)
      } catch (err: unknown) {
        const pgErr = err as { code?: string; cause?: { code?: string } }
        if (pgErr?.code === '23505' || pgErr?.cause?.code === '23505') {
          return Response.json({ received: true, duplicate: true })
        }
        throw err
      }

      try {
        const isPaidOrder =
          eventType === 'order.paid' ||
          (eventType === 'order.created' && (data.paid === true || data.status === 'paid'))
        const isActiveSubscription =
          eventType === 'subscription.active' ||
          (eventType === 'subscription.updated' && data.status === 'active')
        const isRefundedOrder =
          eventType === 'order.refunded' ||
          (eventType === 'order.updated' && data.status === 'refunded')
        const isRevokedSubscription =
          eventType === 'subscription.revoked' ||
          (eventType === 'subscription.updated' &&
            (data.status === 'revoked' || data.status === 'unpaid'))

        const configuredProductIds = getConfiguredPolarProductIds()

        if (isPaidOrder || isActiveSubscription) {
          if (
            configuredProductIds.length > 0 &&
            (!polarProductId || !configuredProductIds.includes(polarProductId))
          ) {
            return Response.json({ received: true, ignored: true })
          }

          const email = extractPolarEmail(data)
          if (!email) {
            req.payload.logger.warn(
              `Polar webhook ${webhookId} (${eventType}) missing customer email`,
            )
            return Response.json({ received: true, ignored: true })
          }

          const amountCents = extractPolarAmountCents(data)
          const currency = typeof data.currency === 'string' ? data.currency.toLowerCase() : null

          const member = await upsertActiveFieldPass({
            req,
            email,
            source: 'polar',
            polarCustomerId,
            polarOrderId: isPaidOrder ? polarOrderId : undefined,
            polarCheckoutId,
            polarProductId,
            amountCents,
            currency,
          })

          if (isPaidOrder) {
            const safeReturnTo = sanitizeReturnPath(metadataObj?.return_to, '/')
            try {
              await issueMagicLinkForMember({
                req,
                email,
                membershipId: member.id,
                redirectTo: safeReturnTo,
                kind: 'welcome',
              })
            } catch (mailErr) {
              req.payload.logger.error(
                `Field Pass welcome email failed for member ${member.id}: ${mailErr}`,
              )
            }
          }

          return Response.json({ received: true })
        }

        if (isRefundedOrder || isRevokedSubscription) {
          if (
            configuredProductIds.length > 0 &&
            polarProductId &&
            !configuredProductIds.includes(polarProductId)
          ) {
            return Response.json({ received: true, ignored: true })
          }
          const email = extractPolarEmail(data)
          await revokeFieldPass({
            req,
            polarOrderId: isRefundedOrder ? polarOrderId : null,
            polarCheckoutId,
            polarCustomerId,
            polarProductId,
            isSubscriptionRevocation: isRevokedSubscription,
            email,
          })
          return Response.json({ received: true })
        }

        return Response.json({ received: true, ignored: true })
      } catch (err) {
        // Release idempotency claim on transient failure so Polar retries can succeed
        if (insertedEventId !== null) {
          try {
            await drizzle.execute(
              sql`DELETE FROM nitf_polar_events WHERE id = ${insertedEventId}`,
            )
          } catch {
            // ignore cleanup error
          }
        }
        req.payload.logger.error(`Polar webhook processing failed (${webhookId}): ${err}`)
        return Response.json({ error: 'Webhook processing failed' }, { status: 500 })
      }
    },
  },

  // 3. POST /api/field-pass/mock-complete (non-production mock mode only)
  {
    path: '/field-pass/mock-complete',
    method: 'post',
    handler: async (req) => {
      if (!isPolarMockMode()) {
        return Response.json({ error: 'Not found' }, { status: 404 })
      }

      const body = await readJsonBody(req)
      if (!isValidEmail(body.email)) {
        return Response.json({ error: 'Valid email is required' }, { status: 400 })
      }

      const email = normalizeEmail(body.email)
      const checkoutId =
        typeof body.checkoutId === 'string' && body.checkoutId.trim()
          ? body.checkoutId.trim()
          : undefined
      const safeReturnTo = sanitizeReturnPath(body.returnTo, '/')

      const member = await upsertActiveFieldPass({
        req,
        email,
        source: 'test',
        polarCheckoutId: checkoutId,
      })

      try {
        await issueMagicLinkForMember({
          req,
          email,
          membershipId: member.id,
          redirectTo: safeReturnTo,
          kind: 'welcome',
        })
      } catch (mailErr) {
        req.payload.logger.error(`Mock Field Pass magic link email failed: ${mailErr}`)
      }

      return Response.json({ ok: true })
    },
  },

  // 4. POST /api/field-pass/magic-link/request
  {
    path: '/field-pass/magic-link/request',
    method: 'post',
    handler: async (req) => {
      const body = await readJsonBody(req)
      if (!isValidEmail(body.email)) {
        return Response.json({ error: 'Please enter a valid email address' }, { status: 400 })
      }

      const email = normalizeEmail(body.email)
      const safeRedirectTo = sanitizeReturnPath(body.redirectTo, '/')
      const emailHash = hashFieldPassEmail(email)

      const drizzle = (
        req.payload.db as {
          drizzle?: {
            execute: (q: ReturnType<typeof sql>) => Promise<{ rows?: Array<Record<string, unknown>> }>
          }
        }
      ).drizzle
      if (drizzle) {
        await drizzle.execute(sql`
          DELETE FROM nitf_magic_links
          WHERE expires_at <= NOW()
        `)
      }

      const existing = await req.payload.find({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        limit: 1,
        where: {
          and: [
            { email_hash: { equals: emailHash } },
            { status: { equals: 'active' } },
          ],
        },
      })

      let member = existing.docs[0]
      if (!member) {
        const polarCustomer = await findPolarCustomerByEmail(email)
        if (polarCustomer) {
          const byPolarCustomer = await req.payload.find({
            collection: 'nitf_field_passes',
            overrideAccess: true,
            limit: 1,
            where: {
              and: [
                { polar_customer_id: { equals: polarCustomer.id } },
                { status: { equals: 'active' } },
              ],
            },
          })
          member = byPolarCustomer.docs[0]
        }
      }

      if (member) {
        try {
          await issueMagicLinkForMember({
            req,
            email,
            membershipId: member.id,
            redirectTo: safeRedirectTo,
            kind: 'signin',
          })
        } catch (err) {
          req.payload.logger.error(`Magic link delivery failed for member ${member.id}: ${err}`)
        }
      }

      return Response.json({
        ok: true,
        message: 'If an active Field Pass exists for that email, a sign-in link has been sent.',
      })
    },
  },

  // 5. POST /api/field-pass/magic-link/verify
  {
    path: '/field-pass/magic-link/verify',
    method: 'post',
    handler: async (req) => {
      const body = await readJsonBody(req)
      const rawToken = typeof body.token === 'string' ? body.token.trim() : ''
      if (!rawToken) {
        return Response.json({ error: 'Token is required' }, { status: 400 })
      }

      const tokenHash = hashMagicLinkToken(rawToken)
      const drizzle = (
        req.payload.db as {
          drizzle: {
            execute: (q: ReturnType<typeof sql>) => Promise<{ rows?: Array<Record<string, unknown>> }>
          }
        }
      ).drizzle

      // Purge expired magic links opportunistically
      await drizzle.execute(sql`
        DELETE FROM nitf_magic_links
        WHERE expires_at <= NOW()
      `)

      // Atomic conditional DELETE prevents concurrent replay of single-use tokens
      // and leaves zero consumed PII rows in Postgres.
      const deleteRes = await drizzle.execute(sql`
        DELETE FROM nitf_magic_links
        WHERE token_hash = ${tokenHash}
          AND consumed_at IS NULL
          AND expires_at > NOW()
        RETURNING id, email, membership_id, redirect_to
      `)

      const consumedRow = deleteRes.rows?.[0]
      if (!consumedRow) {
        return Response.json({ error: 'Invalid or expired sign-in link' }, { status: 401 })
      }

      let membership: NitfFieldPass | null = null
      if (consumedRow.membership_id != null) {
        membership = await req.payload.findByID({
          collection: 'nitf_field_passes',
          id: Number(consumedRow.membership_id),
          overrideAccess: true,
          disableErrors: true,
        })
      }

      if (!membership && typeof consumedRow.email === 'string') {
        const byEmailHash = await req.payload.find({
          collection: 'nitf_field_passes',
          overrideAccess: true,
          limit: 1,
          where: { email_hash: { equals: hashFieldPassEmail(consumedRow.email) } },
        })
        membership = byEmailHash.docs[0] ?? null
      }

      if (!membership || membership.status !== 'active') {
        return Response.json({ error: 'Field Pass is inactive or revoked' }, { status: 403 })
      }

      await req.payload.update({
        collection: 'nitf_field_passes',
        id: membership.id,
        overrideAccess: true,
        data: { last_login_at: new Date().toISOString() },
      })

      const redirectTo = sanitizeReturnPath(consumedRow.redirect_to, '/')
      const memberEmail =
        typeof consumedRow.email === 'string' && consumedRow.email.trim()
          ? normalizeEmail(consumedRow.email)
          : null
      const sessionToken = mintFieldPassSessionToken({
        memberId: Number(membership.id),
        email: memberEmail,
      })

      const headers = new Headers()
      headers.set('Set-Cookie', buildSessionCookieHeader(sessionToken, { req }))

      return Response.json(
        {
          ok: true,
          sessionToken,
          member: {
            email: memberEmail,
            status: membership.status,
          },
          redirectTo,
        },
        { headers },
      )
    },
  },

  // 6. GET /api/field-pass/session
  {
    path: '/field-pass/session',
    method: 'get',
    handler: async (req) => {
      const access = await resolveFieldPassAccess(req)
      const isProd = process.env.NODE_ENV === 'production'
      const devCapabilities = {
        mockCheckout: !isProd && isPolarMockMode(),
        devOutbox: !isProd && isDevOutboxEnabled(),
      }

      const member = access.member
        ? {
            email: access.email ?? null,
            status: access.member.status,
            purchasedAt: access.member.purchased_at ?? null,
          }
        : access.isStaff && req.user?.email
          ? {
              email: req.user.email,
              status: 'active',
              purchasedAt: null,
            }
          : null

      return Response.json({
        authenticated: access.hasAccess,
        member,
        devCapabilities,
      })
    },
  },

  // 7. POST /api/field-pass/logout
  {
    path: '/field-pass/logout',
    method: 'post',
    handler: async (req) => {
      const headers = new Headers()
      headers.set('Set-Cookie', buildClearSessionCookieHeader({ req }))
      return Response.json({ ok: true }, { headers })
    },
  },

  // 8. GET /api/field-pass/gate-status?type=location|dispatch&slug=<slug>
  {
    path: '/field-pass/gate-status',
    method: 'get',
    handler: async (req) => {
      const params = getSearchParams(req)
      const type = params.get('type')?.trim()
      const slug = params.get('slug')?.trim()

      if ((type !== 'location' && type !== 'dispatch') || !slug) {
        return Response.json(
          { error: 'Query params type (location|dispatch) and slug are required' },
          { status: 400 },
        )
      }

      const access = await resolveFieldPassAccess(req)
      const drizzle = (
        req.payload.db as {
          drizzle: {
            execute: (q: ReturnType<typeof sql>) => Promise<{ rows?: Array<Record<string, unknown>> }>
          }
        }
      ).drizzle

      if (type === 'location') {
        const res = await drizzle.execute(sql`
          SELECT id, access_tier
          FROM nitf_locations
          WHERE slug = ${slug}
          LIMIT 1
        `)
        const row = res.rows?.[0]
        if (!row) {
          return Response.json({ exists: false, locked: false })
        }
        return Response.json({
          exists: true,
          locked: row.access_tier === 'field_pass' && !access.hasAccess,
        })
      }

      const res = await drizzle.execute(sql`
        SELECT id, status
        FROM nitf_dispatches
        WHERE slug = ${slug}
        LIMIT 1
      `)
      const row = res.rows?.[0]
      if (!row) {
        return Response.json({ exists: false, locked: false })
      }
      if (row.status !== 'published') {
        return Response.json({
          exists: access.isStaff,
          locked: false,
        })
      }

      const lockedDispatchIds = await getLockedDispatchIds(req)
      const isLocked = lockedDispatchIds.includes(Number(row.id))
      return Response.json({
        exists: true,
        locked: isLocked && !access.hasAccess,
      })
    },
  },

  // 8b. GET /api/field-pass/dispatch-teasers
  // Returns anonymized teaser stubs for published locked dispatches so anonymous
  // visitors can see that quiet dispatches exist on /ledger (hero image + area tag)
  // without transferring any title, slug, excerpt, content, stats, or location details.
  {
    path: '/field-pass/dispatch-teasers',
    method: 'get',
    handler: async (req) => {
      const headers = new Headers({ 'Cache-Control': 'private, no-store' })
      const access = await resolveFieldPassAccess(req)
      if (access.hasAccess) {
        return Response.json({ docs: [] }, { headers })
      }

      const lockedDispatchIds = await getLockedDispatchIds(req)
      if (lockedDispatchIds.length === 0) {
        return Response.json({ docs: [] }, { headers })
      }

      const drizzle = (
        req.payload.db as unknown as {
          drizzle?: {
            execute: (query: ReturnType<typeof sql>) => Promise<{ rows?: Array<Record<string, unknown>> }>
          }
        }
      ).drizzle

      if (!drizzle) {
        return Response.json({ docs: [] }, { headers })
      }

      const idList = sql.join(
        lockedDispatchIds.map((id) => sql`${id}`),
        sql`, `,
      )

      const res = await drizzle.execute(sql`
        SELECT
          COALESCE(
            (
              SELECT a.name
              FROM nitf_dispatches_rels r
              INNER JOIN nitf_locations l ON l.id = r.nitf_locations_id
              INNER JOIN nitf_areas a ON a.id = l.area_id
              WHERE r.parent_id = d.id
                AND r.path = 'locations'
              ORDER BY r."order" ASC NULLS LAST, r.id ASC
              LIMIT 1
            ),
            (
              SELECT a.name
              FROM nitf_dispatches_gallery g
              INNER JOIN nitf_locations l ON l.id = g.location_id
              INNER JOIN nitf_areas a ON a.id = l.area_id
              WHERE g._parent_id = d.id
                AND g.location_id IS NOT NULL
              ORDER BY g._order ASC NULLS LAST, g.id ASC
              LIMIT 1
            )
          ) AS area_name,
          m.url AS hero_image_url,
          m.filename AS hero_image_filename,
          m.sizes_card_url AS hero_image_card_url,
          m.sizes_card_filename AS hero_image_card_filename,
          m.sizes_thumbnail_url AS hero_image_thumbnail_url,
          m.sizes_thumbnail_filename AS hero_image_thumbnail_filename,
          COALESCE(d.published_at, d.created_at) AS published_at
        FROM nitf_dispatches d
        LEFT JOIN nitf_media m ON m.id = d.hero_image_id
        WHERE d.status = 'published'
          AND d.id IN (${idList})
        ORDER BY COALESCE(d.published_at, d.created_at) DESC
      `)

      const docs = (res.rows ?? []).map((row, index) => {
        const pickMediaUrl = (urlVal: unknown, fileVal: unknown): string | null => {
          if (typeof urlVal === 'string' && urlVal.trim()) return urlVal.trim()
          if (typeof fileVal === 'string' && fileVal.trim()) {
            return `/api/nitf_media/file/${encodeURIComponent(fileVal.trim())}`
          }
          return null
        }
        const heroImageUrl =
          pickMediaUrl(row.hero_image_card_url, row.hero_image_card_filename) ??
          pickMediaUrl(row.hero_image_thumbnail_url, row.hero_image_thumbnail_filename) ??
          pickMediaUrl(row.hero_image_url, row.hero_image_filename)
        const areaName = typeof row.area_name === 'string' && row.area_name.trim()
          ? row.area_name.trim()
          : null
        let publishedAt: string | null = null
        if (row.published_at instanceof Date && !Number.isNaN(row.published_at.getTime())) {
          publishedAt = row.published_at.toISOString()
        } else if (typeof row.published_at === 'string' && row.published_at.trim()) {
          const parsed = new Date(row.published_at.trim().replace(' ', 'T'))
          publishedAt = !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : null
        }

        return {
          id: `locked-dispatch-${index + 1}`,
          locked: true as const,
          areaName,
          heroImageUrl,
          publishedAt,
        }
      })

      return Response.json({ docs }, { headers })
    },
  },

  // 8c. GET /api/field-pass/location-teasers
  // Returns anonymized teaser stubs for field_pass quiet locations so anonymous
  // visitors can see blurred quiet place cards in the Recently Updated carousel
  // without transferring name, slug, coordinates, amenities, category, or cover image.
  {
    path: '/field-pass/location-teasers',
    method: 'get',
    handler: async (req) => {
      const headers = new Headers({ 'Cache-Control': 'private, no-store' })
      const access = await resolveFieldPassAccess(req)
      if (access.hasAccess) {
        return Response.json({ docs: [] }, { headers })
      }

      const drizzle = (
        req.payload.db as unknown as {
          drizzle?: {
            execute: (query: ReturnType<typeof sql>) => Promise<{ rows?: Array<Record<string, unknown>> }>
          }
        }
      ).drizzle

      if (!drizzle) {
        return Response.json({ docs: [] }, { headers })
      }

      const res = await drizzle.execute(sql`
        SELECT
          a.name AS area_name,
          a.slug AS area_slug,
          COALESCE(
            (
              SELECT MAX(COALESCE(d.published_at, d.created_at))
              FROM nitf_dispatches_rels r
              INNER JOIN nitf_dispatches d ON d.id = r.parent_id
              WHERE r.nitf_locations_id = l.id
                AND r.path = 'locations'
                AND d.status = 'published'
            ),
            l.updated_at,
            l.created_at
          ) AS effective_updated_at
        FROM nitf_locations l
        LEFT JOIN nitf_areas a ON a.id = l.area_id
        WHERE l.access_tier = 'field_pass'
          AND LOWER(COALESCE(l.category::text, '')) <> 'trailhead'
        ORDER BY effective_updated_at DESC
      `)

      const docs = (res.rows ?? []).map((row, index) => {
        const areaName = typeof row.area_name === 'string' && row.area_name.trim()
          ? row.area_name.trim()
          : null
        const areaSlug = typeof row.area_slug === 'string' && row.area_slug.trim()
          ? row.area_slug.trim()
          : null
        let updatedAt: string | null = null
        if (row.effective_updated_at instanceof Date && !Number.isNaN(row.effective_updated_at.getTime())) {
          updatedAt = row.effective_updated_at.toISOString()
        } else if (typeof row.effective_updated_at === 'string' && row.effective_updated_at.trim()) {
          const parsed = new Date(row.effective_updated_at.trim().replace(' ', 'T'))
          updatedAt = !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : null
        }

        return {
          id: `locked-location-${index + 1}`,
          locked: true as const,
          areaName,
          areaSlug,
          updatedAt,
        }
      })

      return Response.json({ docs }, { headers })
    },
  },

  // 9. GET /api/field-pass/checkout-complete?checkout_id=...
  {
    path: '/field-pass/checkout-complete',
    method: 'get',
    handler: async (req) => {
      const params = getSearchParams(req)
      const checkoutId = params.get('checkout_id')?.trim() || ''
      if (!checkoutId) {
        return Response.json({ error: 'checkout_id is required' }, { status: 400 })
      }

      const proofToken = req.headers.get(FIELD_PASS_CHECKOUT_PROOF_HEADER)?.trim() || ''
      const verifiedProof = verifyCheckoutProof(proofToken, checkoutId)
      if (!verifiedProof) {
        return Response.json({ error: 'Invalid or missing checkout proof' }, { status: 401 })
      }

      const found = await req.payload.find({
        collection: 'nitf_field_passes',
        overrideAccess: true,
        limit: 1,
        where: {
          and: [
            { polar_checkout_id: { equals: checkoutId } },
            { status: { equals: 'active' } },
          ],
        },
      })

      const member = found.docs[0]
      if (!member) {
        return Response.json({ activated: false })
      }

      const sessionToken = mintFieldPassSessionToken({
        memberId: Number(member.id),
      })

      const headers = new Headers()
      headers.set('Set-Cookie', buildSessionCookieHeader(sessionToken, { req }))

      return Response.json(
        {
          activated: true,
          sessionToken,
          member: {
            email: null,
            status: member.status,
            purchasedAt: member.purchased_at ?? null,
          },
        },
        { headers },
      )
    },
  },

  // 10. GET /api/field-pass/dev/outbox (non-production dev mode only)
  {
    path: '/field-pass/dev/outbox',
    method: 'get',
    handler: async (req) => {
      if (!isDevOutboxEnabled()) {
        return Response.json({ error: 'Not found' }, { status: 404 })
      }

      const params = getSearchParams(req)
      const filterTo = params.get('to')?.trim().toLowerCase()
      const emails = getDevOutboxEmails()
      const filtered = filterTo
        ? emails.filter((entry) => entry.to.toLowerCase() === filterTo)
        : emails

      return Response.json({ emails: filtered })
    },
  },
]
