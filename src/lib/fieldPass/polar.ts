import crypto from 'node:crypto'

const REPLAY_WINDOW_SECONDS = 300

export function getPolarBaseUrl(): string {
  return process.env.POLAR_SERVER === 'sandbox'
    ? 'https://sandbox-api.polar.sh/v1'
    : 'https://api.polar.sh/v1'
}

export function isPolarMockMode(): boolean {
  return process.env.POLAR_MOCK_MODE === 'true' && process.env.NODE_ENV !== 'production'
}

export function sanitizeReturnPath(value: unknown, fallback = '/'): string {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (!trimmed) return fallback
  if (/^\/(?![/\\])/.test(trimmed)) {
    return trimmed
  }
  return fallback
}

export function getFrontendBaseUrl(): string {
  const raw = process.env.FRONTEND_URL || 'http://localhost:3003'
  return raw.replace(/\/+$/, '')
}

export interface CreateCheckoutResult {
  checkoutUrl: string
  checkoutId: string
  mode: 'mock' | 'polar'
}

export function getConfiguredPolarProductIds(): string[] {
  return (process.env.POLAR_PRODUCT_ID || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
}

export async function createPolarCheckout(args: {
  email?: string
  returnTo?: string
}): Promise<CreateCheckoutResult> {
  const safeReturnTo = sanitizeReturnPath(args.returnTo, '/')
  const frontendUrl = getFrontendBaseUrl()
  const normalizedEmail =
    typeof args.email === 'string' && args.email.trim().length > 0
      ? args.email.trim().toLowerCase()
      : undefined

  if (isPolarMockMode()) {
    const checkoutId = `mock_chk_${crypto.randomUUID()}`
    const checkoutUrl = `${frontendUrl}/field-pass?checkout=success&checkout_id=${encodeURIComponent(checkoutId)}&mock=1&returnTo=${encodeURIComponent(safeReturnTo)}`
    return {
      checkoutUrl,
      checkoutId,
      mode: 'mock',
    }
  }

  const accessToken = process.env.POLAR_ACCESS_TOKEN?.trim()
  const productIds = getConfiguredPolarProductIds()
  if (!accessToken || productIds.length === 0) {
    throw new Error('Polar checkout is not configured (missing POLAR_ACCESS_TOKEN or POLAR_PRODUCT_ID)')
  }

  const successUrl = `${frontendUrl}/field-pass?checkout=success&checkout_id={CHECKOUT_ID}&returnTo=${encodeURIComponent(safeReturnTo)}`
  const body: Record<string, unknown> = {
    products: productIds,
    success_url: successUrl,
    metadata: {
      tier: 'field_pass',
      return_to: safeReturnTo,
    },
  }
  if (normalizedEmail) {
    body.customer_email = normalizedEmail
  }

  const response = await fetch(`${getPolarBaseUrl()}/checkouts/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Polar checkout creation failed (${response.status}): ${detail || response.statusText}`)
  }

  const data = (await response.json()) as { id?: string; url?: string }
  if (!data?.id || !data?.url) {
    throw new Error('Polar checkout response missing id or url')
  }

  return {
    checkoutUrl: data.url,
    checkoutId: data.id,
    mode: 'polar',
  }
}

function decodeWebhookSecret(secret: string): Buffer {
  const trimmed = secret.trim()
  if (trimmed.startsWith('whsec_')) {
    return Buffer.from(trimmed.slice('whsec_'.length), 'base64')
  }
  return Buffer.from(trimmed, 'utf8')
}

export interface WebhookSignatureVerification {
  valid: boolean
  webhookId?: string
  reason?: string
}

export function verifyPolarWebhookSignature(args: {
  rawBody: string
  headers: Headers
  secret?: string
  nowSeconds?: number
}): WebhookSignatureVerification {
  const secret = args.secret ?? process.env.POLAR_WEBHOOK_SECRET
  if (!secret) {
    return { valid: false, reason: 'Missing POLAR_WEBHOOK_SECRET' }
  }

  const webhookId = args.headers.get('webhook-id')?.trim()
  const webhookTimestamp = args.headers.get('webhook-timestamp')?.trim()
  const webhookSignature = args.headers.get('webhook-signature')?.trim()

  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    return { valid: false, reason: 'Missing Standard Webhooks headers' }
  }

  const timestampSec = Number(webhookTimestamp)
  if (!Number.isFinite(timestampSec) || !Number.isInteger(timestampSec)) {
    return { valid: false, reason: 'Invalid webhook-timestamp header' }
  }

  const nowSec = args.nowSeconds ?? Math.floor(Date.now() / 1000)
  if (Math.abs(nowSec - timestampSec) > REPLAY_WINDOW_SECONDS) {
    return { valid: false, reason: 'Webhook timestamp outside replay tolerance' }
  }

  const signedContent = `${webhookId}.${webhookTimestamp}.${args.rawBody}`
  const key = decodeWebhookSecret(secret)
  const expectedSigBase64 = crypto
    .createHmac('sha256', key)
    .update(signedContent, 'utf8')
    .digest('base64')
  const expectedBuf = Buffer.from(expectedSigBase64, 'utf8')

  const signatures = webhookSignature.split(/\s+/).filter(Boolean)
  for (const entry of signatures) {
    const [version, sigValue] = entry.split(',', 2)
    if (version !== 'v1' || !sigValue) continue
    const sigBuf = Buffer.from(sigValue, 'utf8')
    if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return { valid: true, webhookId }
    }
  }

  return { valid: false, reason: 'Invalid webhook signature' }
}

export function extractPolarEmail(data: Record<string, unknown> | null | undefined): string | null {
  if (!data || typeof data !== 'object') return null
  const customer = data.customer as Record<string, unknown> | undefined
  const billingAddress = data.billing_address as Record<string, unknown> | undefined
  const user = data.user as Record<string, unknown> | undefined
  const candidates = [
    customer?.email,
    data.customer_email,
    billingAddress?.email,
    user?.email,
    data.email,
  ]
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().includes('@')) {
      return candidate.trim().toLowerCase()
    }
  }
  return null
}

export function extractPolarAmountCents(data: Record<string, unknown> | null | undefined): number | null {
  if (!data || typeof data !== 'object') return null
  const candidates = [data.total_amount, data.net_amount, data.amount]
  for (const candidate of candidates) {
    if (typeof candidate === 'number' && Number.isFinite(candidate)) {
      return Math.round(candidate)
    }
  }
  return null
}

export interface PolarCustomerLookupResult {
  id: string
  email: string
}

/**
 * Look up a Polar customer by email using the Polar Customers API when
 * POLAR_ACCESS_TOKEN is configured and mock mode is disabled.
 * Returns null gracefully when unconfigured, in mock mode, or on API failure.
 */
export async function findPolarCustomerByEmail(
  email: string,
): Promise<PolarCustomerLookupResult | null> {
  if (isPolarMockMode()) return null
  const accessToken = process.env.POLAR_ACCESS_TOKEN?.trim()
  if (!accessToken) return null

  const normalized = email.trim().toLowerCase()
  if (!normalized) return null

  try {
    const url = `${getPolarBaseUrl()}/customers/?email=${encodeURIComponent(normalized)}&limit=1`
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    })
    if (!response.ok) return null

    const data = (await response.json()) as {
      items?: Array<{ id?: unknown; email?: unknown }>
    }
    const items = Array.isArray(data?.items) ? data.items : []
    for (const item of items) {
      if (
        typeof item?.id === 'string' &&
        typeof item?.email === 'string' &&
        item.email.trim().toLowerCase() === normalized
      ) {
        return { id: item.id, email: normalized }
      }
    }
    return null
  } catch {
    return null
  }
}
