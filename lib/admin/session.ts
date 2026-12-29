import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

const COOKIE = 'psy_admin'
const HOURS = 12

/** With no database connected, `npm run dev` shows sample data. Never true in production. */
export function isPreview(): boolean {
  return (
    process.env.NODE_ENV === 'development' &&
    !process.env.SUPABASE_URL &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL
  )
}

export function isAllowedAdmin(email: string): boolean {
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase())
}

function sign(value: string): string {
  const secret = process.env.ADMIN_SESSION_SECRET ?? ''
  if (secret.length < 32) throw new Error('ADMIN_SESSION_SECRET must be at least 32 characters')
  return createHmac('sha256', secret).update(value).digest('base64url')
}

export async function startSession(email: string): Promise<void> {
  const payload = Buffer.from(
    JSON.stringify({ email: email.toLowerCase(), expires: Date.now() + HOURS * 3_600_000 })
  ).toString('base64url')
  const jar = await cookies()
  jar.set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/admin',
    maxAge: HOURS * 3600,
  })
}

export async function endSession(): Promise<void> {
  const jar = await cookies()
  jar.set(COOKIE, '', { path: '/admin', maxAge: 0 })
}

/** The signed-in admin's email, or null. Removing someone from ADMIN_EMAILS locks them out at once. */
export async function currentAdmin(): Promise<string | null> {
  if (isPreview()) return 'preview'
  const [payload, signature] = ((await cookies()).get(COOKIE)?.value ?? '').split('.')
  if (!payload || !signature) return null

  const expected = Buffer.from(sign(payload))
  const received = Buffer.from(signature)
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null

  const { email, expires } = JSON.parse(Buffer.from(payload, 'base64url').toString()) as {
    email: string
    expires: number
  }
  return expires > Date.now() && isAllowedAdmin(email) ? email : null
}
