import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export interface DevOutboxEmail {
  to: string
  subject: string
  verifyUrl: string
  token: string
  sentAt: string
}

const MAX_DEV_OUTBOX_ENTRIES = 100
const devOutboxBuffer: DevOutboxEmail[] = []

export function generateMagicLinkToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('hex')
  const tokenHash = hashMagicLinkToken(rawToken)
  return { rawToken, tokenHash }
}

export function hashMagicLinkToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex')
}

export function getMagicLinkTtlMinutes(): number {
  const parsed = Number(process.env.FIELD_PASS_MAGIC_LINK_TTL_MINUTES)
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed
  }
  return 15
}

export function isDevOutboxEnabled(): boolean {
  return process.env.FIELD_PASS_DEV_MODE === 'true' && process.env.NODE_ENV !== 'production'
}

export function getMailTransport(): 'resend' | 'dev' {
  const configured = process.env.FIELD_PASS_MAIL_TRANSPORT?.trim().toLowerCase()
  if (configured === 'dev') return 'dev'
  if (configured === 'resend') {
    if (!process.env.RESEND_API_KEY && process.env.NODE_ENV !== 'production') {
      return 'dev'
    }
    return 'resend'
  }
  if (!process.env.RESEND_API_KEY && process.env.NODE_ENV !== 'production') {
    return 'dev'
  }
  return 'resend'
}

export function getDevOutboxEmails(): DevOutboxEmail[] {
  return [...devOutboxBuffer]
}

export function clearDevOutboxEmails(): void {
  devOutboxBuffer.length = 0
}

function recordDevEmail(entry: DevOutboxEmail): void {
  devOutboxBuffer.unshift(entry)
  if (devOutboxBuffer.length > MAX_DEV_OUTBOX_ENTRIES) {
    devOutboxBuffer.length = MAX_DEV_OUTBOX_ENTRIES
  }

  const mailFile = process.env.FIELD_PASS_DEV_MAIL_FILE?.trim()
  if (mailFile) {
    try {
      const resolved = path.resolve(mailFile)
      fs.mkdirSync(path.dirname(resolved), { recursive: true })
      fs.appendFileSync(resolved, `${JSON.stringify(entry)}\n`, 'utf8')
    } catch {
      // Non-fatal in dev mode
    }
  }
}

export async function sendMagicLinkEmail(args: {
  to: string
  verifyUrl: string
  token: string
  kind?: 'welcome' | 'signin'
}): Promise<{ transport: 'resend' | 'dev' }> {
  const subject =
    args.kind === 'welcome'
      ? 'Your Nerd in the Forest Field Pass is active — sign in link'
      : 'Sign in to Nerd in the Forest Field Pass'

  const transport = getMailTransport()
  const sentAt = new Date().toISOString()

  if (transport === 'dev') {
    recordDevEmail({
      to: args.to,
      subject,
      verifyUrl: args.verifyUrl,
      token: args.token,
      sentAt,
    })
    return { transport: 'dev' }
  }

  const apiKey = process.env.RESEND_API_KEY?.trim()
  if (!apiKey) {
    throw new Error('RESEND_API_KEY is required when FIELD_PASS_MAIL_TRANSPORT=resend')
  }

  const from =
    process.env.FIELD_PASS_EMAIL_FROM?.trim() ||
    'Nerd in the Forest <fieldpass@nerdintheforest.com>'

  const ttlMinutes = getMagicLinkTtlMinutes()
  const text = [
    args.kind === 'welcome'
      ? 'Thank you for supporting Nerd in the Forest with a Field Pass.'
      : 'Use this link to sign in to your Nerd in the Forest Field Pass.',
    '',
    `Sign in link (valid for ${ttlMinutes} minutes, single-use):`,
    args.verifyUrl,
    '',
    'If you did not request this email, you can safely ignore it.',
  ].join('\n')

  const html = `
    <div style="font-family: Georgia, serif; max-width: 560px; margin: 0 auto; color: #1c241e;">
      <p style="font-size: 16px; line-height: 1.5;">
        ${
          args.kind === 'welcome'
            ? 'Thank you for supporting Nerd in the Forest with a Field Pass.'
            : 'Use the link below to sign in to your Nerd in the Forest Field Pass.'
        }
      </p>
      <p style="margin: 24px 0;">
        <a href="${args.verifyUrl}" style="display: inline-block; padding: 12px 20px; background: #2d4739; color: #f6f3ea; text-decoration: none; font-family: monospace;">
          SIGN IN TO FIELD PASS
        </a>
      </p>
      <p style="font-size: 13px; color: #556159;">
        This single-use link expires in ${ttlMinutes} minutes.<br />
        Or paste into your browser: ${args.verifyUrl}
      </p>
    </div>
  `.trim()

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [args.to],
      subject,
      text,
      html,
    }),
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Resend email delivery failed (${response.status}): ${detail || response.statusText}`)
  }

  return { transport: 'resend' }
}
