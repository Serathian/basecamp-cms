import crypto from 'node:crypto'
import type { PayloadRequest } from 'payload'
import type { NitfFieldPass } from '@/payload-types'
import { checkRole } from '@/collections/users/access/checkrole'

export const FIELD_PASS_COOKIE_NAME = 'nitf_field_pass'
export const FIELD_PASS_HEADER_NAME = 'x-field-pass-session'
export const FIELD_PASS_CHECKOUT_PROOF_HEADER = 'x-field-pass-checkout-proof'
const DEFAULT_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60 // 30 days
const DEFAULT_CHECKOUT_PROOF_TTL_SECONDS = 30 * 60 // 30 minutes

export interface FieldPassSessionPayload {
  typ: 'field_pass'
  sub: number
  email?: string
  iat: number
  exp: number
}

export interface CheckoutProofPayload {
  typ: 'checkout_proof'
  checkoutId: string
  iat: number
  exp: number
}

export interface FieldPassAccessResult {
  hasAccess: boolean
  isStaff: boolean
  member: NitfFieldPass | null
  email?: string | null
}

function getSigningSecret(): string {
  return (
    process.env.FIELD_PASS_SESSION_SECRET ||
    process.env.PAYLOAD_SECRET ||
    'dev-secret-must-be-at-least-32-chars-long'
  )
}

export function getFieldPassSessionTtlSeconds(): number {
  const parsed = Number(process.env.FIELD_PASS_SESSION_TTL_SECONDS)
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.floor(parsed)
  }
  return DEFAULT_SESSION_TTL_SECONDS
}

function signHmacSha256(data: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(data, 'utf8').digest('base64url')
}

export function hashFieldPassEmail(email: string): string {
  const normalized = email.trim().toLowerCase()
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`field_pass_email:${normalized}`, 'utf8')
    .digest('hex')
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function mintSignedToken(payload: object): string {
  const payloadB64Url = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const body = `v1.${payloadB64Url}`
  const sig = signHmacSha256(body, getSigningSecret())
  return `${body}.${sig}`
}

function verifySignedToken<T extends Record<string, unknown>>(token: string): T | null {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3 || parts[0] !== 'v1') return null

  const [, payloadB64Url, sigB64Url] = parts
  if (!payloadB64Url || !sigB64Url) return null

  const expectedSig = signHmacSha256(`v1.${payloadB64Url}`, getSigningSecret())
  if (!safeEqualStrings(sigB64Url, expectedSig)) return null

  try {
    const decoded = Buffer.from(payloadB64Url, 'base64url').toString('utf8')
    const parsed = JSON.parse(decoded)
    if (!parsed || typeof parsed !== 'object') return null
    return parsed as T
  } catch {
    return null
  }
}

export function mintFieldPassSessionToken(args: {
  memberId: number
  email?: string | null
  ttlSeconds?: number
}): string {
  const nowSec = Math.floor(Date.now() / 1000)
  const ttl = args.ttlSeconds ?? getFieldPassSessionTtlSeconds()
  const normalizedEmail = typeof args.email === 'string' && args.email.trim()
    ? args.email.trim().toLowerCase()
    : undefined
  const payload: FieldPassSessionPayload = {
    typ: 'field_pass',
    sub: args.memberId,
    ...(normalizedEmail ? { email: normalizedEmail } : {}),
    iat: nowSec,
    exp: nowSec + ttl,
  }
  return mintSignedToken(payload)
}

export function verifyFieldPassSessionToken(token: string): FieldPassSessionPayload | null {
  const payload = verifySignedToken<Record<string, unknown>>(token)
  if (!payload) return null

  const nowSec = Math.floor(Date.now() / 1000)
  if (payload.typ !== 'field_pass') return null
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
    return null
  }

  const subId = typeof payload.sub === 'number' ? payload.sub : Number(payload.sub)
  if (!Number.isInteger(subId) || subId <= 0) {
    return null
  }

  const email = typeof payload.email === 'string' && payload.email.trim()
    ? payload.email.trim().toLowerCase()
    : undefined

  return {
    typ: 'field_pass',
    sub: subId,
    ...(email ? { email } : {}),
    iat: typeof payload.iat === 'number' ? payload.iat : nowSec,
    exp: payload.exp,
  }
}

export function mintCheckoutProof(checkoutId: string, ttlSeconds = DEFAULT_CHECKOUT_PROOF_TTL_SECONDS): string {
  const nowSec = Math.floor(Date.now() / 1000)
  const payload: CheckoutProofPayload = {
    typ: 'checkout_proof',
    checkoutId,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  }
  return mintSignedToken(payload)
}

export function verifyCheckoutProof(token: string, expectedCheckoutId: string): CheckoutProofPayload | null {
  if (!expectedCheckoutId) return null
  const payload = verifySignedToken<Record<string, unknown>>(token)
  if (!payload) return null

  const nowSec = Math.floor(Date.now() / 1000)
  if (payload.typ !== 'checkout_proof') return null
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
    return null
  }
  if (typeof payload.checkoutId !== 'string' || payload.checkoutId !== expectedCheckoutId) {
    return null
  }

  return {
    typ: 'checkout_proof',
    checkoutId: payload.checkoutId,
    iat: typeof payload.iat === 'number' ? payload.iat : nowSec,
    exp: payload.exp,
  }
}

export function parseCookieHeader(cookieHeader: string | null | undefined, cookieName: string): string | null {
  if (!cookieHeader) return null
  const pairs = cookieHeader.split(';')
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=')
    if (eqIndex <= 0) continue
    const name = pair.slice(0, eqIndex).trim()
    if (name !== cookieName) continue
    const rawValue = pair.slice(eqIndex + 1).trim()
    if (!rawValue) return null
    try {
      return decodeURIComponent(rawValue)
    } catch {
      return rawValue
    }
  }
  return null
}

export function extractFieldPassToken(req: Pick<PayloadRequest, 'headers'> | { headers?: Headers }): string | null {
  const headers = req?.headers
  if (!headers || typeof headers.get !== 'function') return null

  const headerToken = headers.get(FIELD_PASS_HEADER_NAME)?.trim()
  if (headerToken) return headerToken

  const cookieHeader = headers.get('cookie')
  return parseCookieHeader(cookieHeader, FIELD_PASS_COOKIE_NAME)
}

function shouldUseSecureCookie(req?: Pick<PayloadRequest, 'headers' | 'protocol'>): boolean {
  if (process.env.COOKIE_SECURE === 'true') return true
  if (process.env.COOKIE_SECURE === 'false') return false
  const forwardedProto = req?.headers?.get?.('x-forwarded-proto')?.toLowerCase()
  if (forwardedProto) {
    return forwardedProto.split(',')[0].trim() === 'https'
  }
  if (req?.protocol === 'https:' || req?.protocol === 'https') return true
  return process.env.NODE_ENV === 'production'
}

export function buildSessionCookieHeader(
  token: string,
  options?: { req?: Pick<PayloadRequest, 'headers' | 'protocol'>; maxAgeSeconds?: number },
): string {
  const maxAge = options?.maxAgeSeconds ?? getFieldPassSessionTtlSeconds()
  const parts = [
    `${FIELD_PASS_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ]
  if (shouldUseSecureCookie(options?.req)) {
    parts.push('Secure')
  }
  return parts.join('; ')
}

export function buildClearSessionCookieHeader(options?: {
  req?: Pick<PayloadRequest, 'headers' | 'protocol'>
}): string {
  const parts = [
    `${FIELD_PASS_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=0',
  ]
  if (shouldUseSecureCookie(options?.req)) {
    parts.push('Secure')
  }
  return parts.join('; ')
}

export async function resolveFieldPassAccess(req?: PayloadRequest | null): Promise<FieldPassAccessResult> {
  if (!req) {
    return { hasAccess: false, isStaff: false, member: null }
  }

  const context = (req.context ??= {}) as Record<string, unknown>
  if (context.__fieldPassAccess) {
    return context.__fieldPassAccess as FieldPassAccessResult
  }

  if (checkRole(['admin', 'nitf_publisher'], req.user)) {
    const result: FieldPassAccessResult = { hasAccess: true, isStaff: true, member: null }
    context.__fieldPassAccess = result
    return result
  }

  const token = extractFieldPassToken(req)
  if (!token) {
    const result: FieldPassAccessResult = { hasAccess: false, isStaff: false, member: null }
    context.__fieldPassAccess = result
    return result
  }

  const verified = verifyFieldPassSessionToken(token)
  if (!verified || !req.payload) {
    const result: FieldPassAccessResult = { hasAccess: false, isStaff: false, member: null }
    context.__fieldPassAccess = result
    return result
  }

  try {
    const doc = await req.payload.findByID({
      collection: 'nitf_field_passes',
      id: verified.sub,
      depth: 0,
      overrideAccess: true,
      disableErrors: true,
      req,
    })

    if (doc && doc.status === 'active') {
      const result: FieldPassAccessResult = {
        hasAccess: true,
        isStaff: false,
        member: doc,
        email: verified.email ?? null,
      }
      context.__fieldPassAccess = result
      return result
    }
  } catch {
    // Gracefully fall back to no access if membership lookup fails or record was deleted
  }

  const result: FieldPassAccessResult = { hasAccess: false, isStaff: false, member: null }
  context.__fieldPassAccess = result
  return result
}
